import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, QueryFilter, Model, Types } from 'mongoose';
import {
  APPLICATION_TRANSITIONS,
  ApiErrorCode,
  ApplicationNoteDto,
  ApplicationStatus,
  CandidateApplicationDto,
  CompanyRole,
  EmployerApplicationDto,
  JobAlertDto,
  JobStatus,
  OutboxStatus,
  ResumeScanStatus,
  assertTransition,
} from '@job-portal/shared';
import { AppException } from '../../common/errors/app.exception';
import { runInTransaction, tenantFilter } from '../../common/database/transaction.helper';
import { generateRandomToken, hashToken } from '../../common/utils/crypto.util';
import {
  Application,
  ApplicationDocument,
  ApplicationNote,
  ApplicationNoteDocument,
  Interview,
  InterviewDocument,
  JobAlert,
  JobAlertDocument,
  SavedJob,
  SavedJobDocument,
} from '../../database/schemas/application.schema';
import { Job, JobDocument, JobQuestion, JobQuestionDocument } from '../../database/schemas/job.schema';
import { Company, CompanyDocument } from '../../database/schemas/company.schema';
import { CandidateProfile, CandidateProfileDocument, Resume, ResumeDocument } from '../../database/schemas/candidate.schema';
import { User, UserDocument } from '../../database/schemas/user.schema';
import { OutboxEvent, OutboxEventDocument } from '../../database/schemas/platform.schema';
import { AuditService } from '../audit/audit.service';
import { TenantContextPayload } from '../auth/decorators/auth.decorators';
import {
  CreateApplicationDto,
  CreateApplicationNoteDto,
  CreateJobAlertDto,
  UpdateApplicationStatusDto,
  UpdateJobAlertDto,
} from './applications.dto';

@Injectable()
export class ApplicationsService {
  private readonly pepper: string;

  constructor(
    private readonly config: ConfigService,
    private readonly auditService: AuditService,
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Application.name)
    private readonly appModel: Model<ApplicationDocument>,
    @InjectModel(ApplicationNote.name)
    private readonly noteModel: Model<ApplicationNoteDocument>,
    @InjectModel(Interview.name)
    private readonly interviewModel: Model<InterviewDocument>,
    @InjectModel(SavedJob.name)
    private readonly savedJobModel: Model<SavedJobDocument>,
    @InjectModel(JobAlert.name)
    private readonly alertModel: Model<JobAlertDocument>,
    @InjectModel(Job.name) private readonly jobModel: Model<JobDocument>,
    @InjectModel(JobQuestion.name)
    private readonly questionModel: Model<JobQuestionDocument>,
    @InjectModel(Company.name) private readonly companyModel: Model<CompanyDocument>,
    @InjectModel(Resume.name) private readonly resumeModel: Model<ResumeDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(CandidateProfile.name)
    private readonly profileModel: Model<CandidateProfileDocument>,
    @InjectModel(OutboxEvent.name)
    private readonly outboxModel: Model<OutboxEventDocument>,
  ) {
    this.pepper = this.config.get<string>('TOKEN_HASH_PEPPER', 'dev-pepper');
  }

  async applyToJob(
    candidateId: string,
    jobId: string,
    dto: CreateApplicationDto,
    requestId?: string,
  ): Promise<CandidateApplicationDto> {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }

    const cid = new Types.ObjectId(candidateId);
    const jid = new Types.ObjectId(jobId);

    const [candidateUser, job, resume, questions] = await Promise.all([
      this.userModel.findById(cid).lean(),
      this.jobModel.findById(jid).lean(),
      this.resumeModel
        .findOne({
          _id: new Types.ObjectId(dto.resumeId),
          candidateId: cid,
          deletedAt: null,
        })
        .lean(),
      this.questionModel.find({ jobId: jid }).sort({ sortOrder: 1 }).lean(),
    ]);

    if (!candidateUser || !candidateUser.emailVerified || !candidateUser.name?.trim()) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Verified email and candidate name are required to apply.',
      );
    }

    const now = new Date();
    if (
      !job ||
      job.status !== JobStatus.PUBLISHED ||
      !job.publicVisibility ||
      (job.expiresAt && job.expiresAt <= now) ||
      (job.deadline && job.deadline <= now)
    ) {
      throw new AppException(
        ApiErrorCode.CONFLICT,
        'This job is no longer accepting applications.',
      );
    }

    const company = await this.companyModel.findById(job.companyId).lean();
    if (!company || company.isSuspended) {
      throw new AppException(
        ApiErrorCode.CONFLICT,
        'This job is currently unavailable.',
      );
    }

    if (!resume) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Selected resume does not belong to your account.',
      );
    }

    if (resume.scanStatus !== ResumeScanStatus.CLEAN) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        `Selected resume is not ready (current scan status: ${resume.scanStatus}).`,
        { resumeId: 'Please choose a clean, scanned resume.' },
      );
    }

    // Validate required custom screening questions
    const answerMap = new Map(
      (dto.answers ?? []).map((a) => [a.questionId, a.value]),
    );
    const questionFields: Record<string, string> = {};
    const formattedAnswers = questions
      .map((q) => {
        const qid = q._id.toString();
        const val = answerMap.get(qid);
        const isEmpty =
          val === undefined ||
          val === null ||
          (typeof val === 'string' && val.trim() === '') ||
          (Array.isArray(val) && val.length === 0);
        if (q.required && isEmpty) {
          questionFields[`question_${qid}`] = 'This question is required.';
        }
        return val !== undefined ? { questionId: q._id, prompt: q.prompt, value: val } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (Object.keys(questionFields).length > 0) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Please answer all required screening questions.',
        questionFields,
      );
    }

    const existing = await this.appModel
      .findOne({ jobId: jid, candidateId: cid })
      .lean();
    if (existing) {
      throw new AppException(
        ApiErrorCode.CONFLICT,
        'You have already applied to this job.',
      );
    }

    const createdApp = await runInTransaction(this.connection, async (session) => {
      const [app] = await this.appModel.create(
        [
          {
            jobId: jid,
            companyId: job.companyId,
            candidateId: cid,
            resumeId: resume._id,
            status: ApplicationStatus.APPLIED,
            answers: formattedAnswers,
            statusHistory: [
              {
                from: null,
                to: ApplicationStatus.APPLIED,
                actorId: cid,
                changedAt: now,
              },
            ],
            source: dto.source ?? 'job_detail',
            submittedAt: now,
          },
        ],
        { session },
      );

      await this.outboxModel.create(
        [
          {
            eventType: 'application.submitted',
            aggregateType: 'Application',
            aggregateId: app._id.toString(),
            payload: {
              applicationId: app._id.toString(),
              jobId: job._id.toString(),
              jobTitle: job.title,
              companyId: job.companyId.toString(),
              companyName: company.name,
              candidateId,
              candidateEmail: candidateUser.email,
              candidateName: candidateUser.name,
            },
            status: OutboxStatus.PENDING,
            idempotencyKey: `app-submit:${app._id.toString()}`,
          },
        ],
        { session },
      );

      await this.auditService.record(
        {
          actorId: candidateId,
          actorEmail: candidateUser.email,
          companyId: job.companyId,
          action: 'application.submitted',
          resource: 'Application',
          resourceId: app._id.toString(),
          newState: { status: ApplicationStatus.APPLIED, jobId: job._id.toString() },
          requestId,
        },
        session,
      );

      return app;
    });

    return this.getCandidateApplicationById(candidateId, createdApp._id.toString());
  }

  async listCandidateApplications(
    candidateId: string,
    page: number,
    limit: number,
  ): Promise<{ items: CandidateApplicationDto[]; total: number }> {
    const cid = new Types.ObjectId(candidateId);
    const skip = (page - 1) * limit;

    const [apps, total] = await Promise.all([
      this.appModel
        .find({ candidateId: cid })
        .sort({ submittedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.appModel.countDocuments({ candidateId: cid }),
    ]);

    const items = await this.hydrateCandidateApplications(apps);
    return { items, total };
  }

  async getCandidateApplicationById(
    candidateId: string,
    applicationId: string,
  ): Promise<CandidateApplicationDto> {
    if (!Types.ObjectId.isValid(applicationId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Application not found.');
    }
    const app = await this.appModel
      .findOne({
        _id: new Types.ObjectId(applicationId),
        candidateId: new Types.ObjectId(candidateId),
      })
      .lean();
    if (!app) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Application not found.');
    }
    const [dto] = await this.hydrateCandidateApplications([app]);
    return dto;
  }

  async withdrawApplication(
    candidateId: string,
    applicationId: string,
    requestId?: string,
  ): Promise<CandidateApplicationDto> {
    if (!Types.ObjectId.isValid(applicationId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Application not found.');
    }

    const app = await this.appModel.findOne({
      _id: new Types.ObjectId(applicationId),
      candidateId: new Types.ObjectId(candidateId),
    });
    if (!app) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Application not found.');
    }

    const oldStatus = app.status;
    assertTransition(
      APPLICATION_TRANSITIONS,
      oldStatus,
      ApplicationStatus.WITHDRAWN,
      'Application',
    );

    await runInTransaction(this.connection, async (session) => {
      app.status = ApplicationStatus.WITHDRAWN;
      app.statusHistory.push({
        from: oldStatus,
        to: ApplicationStatus.WITHDRAWN,
        actorId: new Types.ObjectId(candidateId),
        reason: 'Withdrawn by candidate',
        changedAt: new Date(),
      });
      await app.save({ session });

      await this.auditService.record(
        {
          actorId: candidateId,
          companyId: app.companyId,
          action: 'application.withdrawn',
          resource: 'Application',
          resourceId: app._id.toString(),
          oldState: { status: oldStatus },
          newState: { status: ApplicationStatus.WITHDRAWN },
          requestId,
        },
        session,
      );
    });

    return this.getCandidateApplicationById(candidateId, applicationId);
  }

  // Employer ATS Pipeline
  async listEmployerApplications(
    tenant: TenantContextPayload,
    params: {
      jobId?: string;
      status?: ApplicationStatus;
      fromDate?: string;
      toDate?: string;
      page: number;
      limit: number;
    },
  ): Promise<{ items: EmployerApplicationDto[]; total: number }> {
    const filter: QueryFilter<ApplicationDocument> = tenantFilter(tenant.companyId);

    if (params.jobId) {
      if (!Types.ObjectId.isValid(params.jobId)) {
        throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
      }
      const jid = new Types.ObjectId(params.jobId);
      this.assertJobAccess(tenant, jid);
      filter.jobId = jid;
    } else if (tenant.role === CompanyRole.VIEWER) {
      if (tenant.assignedJobIds.length === 0) {
        return { items: [], total: 0 };
      }
      filter.jobId = { $in: tenant.assignedJobIds };
    } else if (
      tenant.role === CompanyRole.RECRUITER &&
      tenant.assignedJobIds.length > 0
    ) {
      filter.jobId = { $in: tenant.assignedJobIds };
    }

    if (params.status) filter.status = params.status;
    if (params.fromDate || params.toDate) {
      const dateCond: Record<string, Date> = {};
      if (params.fromDate) {
        const d = new Date(params.fromDate);
        if (!Number.isNaN(d.getTime())) dateCond.$gte = d;
      }
      if (params.toDate) {
        const d = new Date(`${params.toDate}T23:59:59.999Z`);
        if (!Number.isNaN(d.getTime())) dateCond.$lte = d;
      }
      if (Object.keys(dateCond).length > 0) filter.submittedAt = dateCond;
    }

    const skip = (params.page - 1) * params.limit;
    const [apps, total] = await Promise.all([
      this.appModel
        .find(filter)
        .sort({ submittedAt: -1 })
        .skip(skip)
        .limit(params.limit)
        .lean(),
      this.appModel.countDocuments(filter),
    ]);

    const items = await this.hydrateEmployerApplications(apps);
    return { items, total };
  }

  async getEmployerApplication(
    tenant: TenantContextPayload,
    applicationId: string,
  ): Promise<EmployerApplicationDto> {
    if (!Types.ObjectId.isValid(applicationId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Application not found.');
    }
    const app = await this.appModel
      .findOne(
        tenantFilter(tenant.companyId, {
          _id: new Types.ObjectId(applicationId),
        }),
      )
      .lean();
    if (!app) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Application not found.');
    }
    this.assertJobAccess(tenant, app.jobId);

    const [dto] = await this.hydrateEmployerApplications([app]);
    return dto;
  }

  async updateApplicationStatus(
    tenant: TenantContextPayload,
    applicationId: string,
    actorId: string,
    dto: UpdateApplicationStatusDto,
    requestId?: string,
  ): Promise<EmployerApplicationDto> {
    if (!Types.ObjectId.isValid(applicationId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Application not found.');
    }

    const app = await this.appModel.findOne(
      tenantFilter(tenant.companyId, {
        _id: new Types.ObjectId(applicationId),
      }),
    );
    if (!app) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Application not found.');
    }
    this.assertJobAccess(tenant, app.jobId);

    if (dto.status === ApplicationStatus.WITHDRAWN) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Only candidates can withdraw their application.',
      );
    }

    const oldStatus = app.status;
    assertTransition(APPLICATION_TRANSITIONS, oldStatus, dto.status, 'Application');

    const [candidate, job] = await Promise.all([
      this.userModel.findById(app.candidateId).lean(),
      this.jobModel.findById(app.jobId).lean(),
    ]);

    await runInTransaction(this.connection, async (session) => {
      app.status = dto.status;
      app.statusHistory.push({
        from: oldStatus,
        to: dto.status,
        actorId: new Types.ObjectId(actorId),
        reason: dto.reason?.trim() ?? null,
        changedAt: new Date(),
      });
      await app.save({ session });

      await this.outboxModel.create(
        [
          {
            eventType: 'application.status_changed',
            aggregateType: 'Application',
            aggregateId: app._id.toString(),
            payload: {
              applicationId: app._id.toString(),
              candidateId: app.candidateId.toString(),
              candidateEmail: candidate?.email,
              candidateName: candidate?.name,
              jobTitle: job?.title ?? 'Job',
              oldStatus,
              newStatus: dto.status,
            },
            status: OutboxStatus.PENDING,
            idempotencyKey: `app-status:${app._id.toString()}:${dto.status}:${Date.now()}`,
          },
        ],
        { session },
      );

      await this.auditService.record(
        {
          actorId,
          companyId: tenant.companyId,
          action: 'application.status_changed',
          resource: 'Application',
          resourceId: app._id.toString(),
          oldState: { status: oldStatus },
          newState: { status: dto.status },
          reason: dto.reason ?? null,
          requestId,
        },
        session,
      );
    });

    return this.getEmployerApplication(tenant, applicationId);
  }

  // Private Recruiter Notes (separate collection, NEVER exposed to candidate DTO)
  async listNotes(
    tenant: TenantContextPayload,
    applicationId: string,
  ): Promise<ApplicationNoteDto[]> {
    if (!Types.ObjectId.isValid(applicationId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Application not found.');
    }
    const app = await this.appModel
      .findOne(
        tenantFilter(tenant.companyId, {
          _id: new Types.ObjectId(applicationId),
        }),
      )
      .lean();
    if (!app) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Application not found.');
    }
    this.assertJobAccess(tenant, app.jobId);

    const notes = await this.noteModel
      .find(tenantFilter(tenant.companyId, { applicationId: app._id }))
      .sort({ createdAt: -1 })
      .lean();

    const authorIds = [...new Set(notes.map((n) => n.authorId))];
    const authors = authorIds.length
      ? await this.userModel.find({ _id: { $in: authorIds } }).lean()
      : [];
    const authorMap = new Map(authors.map((a) => [a._id.toString(), a.name]));

    return notes.map((n) => ({
      id: n._id.toString(),
      applicationId: n.applicationId.toString(),
      authorId: n.authorId.toString(),
      authorName: authorMap.get(n.authorId.toString()) ?? 'Team Member',
      body: n.body,
      createdAt: (n as unknown as { createdAt: Date }).createdAt.toISOString(),
    }));
  }

  async addNote(
    tenant: TenantContextPayload,
    applicationId: string,
    actorId: string,
    dto: CreateApplicationNoteDto,
  ): Promise<ApplicationNoteDto> {
    if (!Types.ObjectId.isValid(applicationId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Application not found.');
    }
    const app = await this.appModel
      .findOne(
        tenantFilter(tenant.companyId, {
          _id: new Types.ObjectId(applicationId),
        }),
      )
      .lean();
    if (!app) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Application not found.');
    }
    this.assertJobAccess(tenant, app.jobId);

    const [note, author] = await Promise.all([
      this.noteModel.create({
        applicationId: app._id,
        companyId: tenant.companyId,
        authorId: new Types.ObjectId(actorId),
        body: dto.body.trim(),
      }),
      this.userModel.findById(actorId).lean(),
    ]);

    return {
      id: note._id.toString(),
      applicationId: note.applicationId.toString(),
      authorId: note.authorId.toString(),
      authorName: author?.name ?? 'Team Member',
      body: note.body,
      createdAt: (note as unknown as { createdAt: Date }).createdAt.toISOString(),
    };
  }

  // Saved Jobs (Module 09)
  async saveJob(candidateId: string, jobId: string) {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }
    const job = await this.jobModel
      .findOne({ _id: new Types.ObjectId(jobId), status: JobStatus.PUBLISHED })
      .lean();
    if (!job) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }

    await this.savedJobModel.findOneAndUpdate(
      {
        candidateId: new Types.ObjectId(candidateId),
        jobId: job._id,
      },
      {
        $setOnInsert: {
          candidateId: new Types.ObjectId(candidateId),
          jobId: job._id,
          companyId: job.companyId,
          savedAt: new Date(),
        },
      },
      { upsert: true, new: true },
    );

    return { saved: true, jobId: job._id.toString() };
  }

  async unsaveJob(candidateId: string, jobId: string) {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }
    await this.savedJobModel.deleteOne({
      candidateId: new Types.ObjectId(candidateId),
      jobId: new Types.ObjectId(jobId),
    });
    return { saved: false, jobId };
  }

  async listSavedJobs(candidateId: string) {
    const saved = await this.savedJobModel
      .find({ candidateId: new Types.ObjectId(candidateId) })
      .sort({ savedAt: -1 })
      .lean();

    const jobIds = saved.map((s) => s.jobId);
    const jobs = jobIds.length
      ? await this.jobModel.find({ _id: { $in: jobIds } }).lean()
      : [];
    const companyIds = [...new Set(jobs.map((j) => j.companyId))];
    const companies = companyIds.length
      ? await this.companyModel.find({ _id: { $in: companyIds } }).lean()
      : [];

    const jobMap = new Map(jobs.map((j) => [j._id.toString(), j]));
    const companyMap = new Map(companies.map((c) => [c._id.toString(), c]));
    const now = new Date();

    return saved.map((s) => {
      const j = jobMap.get(s.jobId.toString());
      const c = j ? companyMap.get(j.companyId.toString()) : undefined;
      const isOpen =
        j &&
        j.status === JobStatus.PUBLISHED &&
        (!j.expiresAt || j.expiresAt > now);
      return {
        id: s._id.toString(),
        jobId: s.jobId.toString(),
        jobSlug: j?.slug ?? '',
        jobTitle: j?.title ?? 'Unavailable Vacancy',
        companyName: c?.name ?? 'Company',
        status: j?.status ?? JobStatus.CLOSED,
        isOpen: Boolean(isOpen),
        savedAt: s.savedAt.toISOString(),
      };
    });
  }

  // Job Alerts (Module 09)
  async listJobAlerts(candidateId: string): Promise<JobAlertDto[]> {
    const alerts = await this.alertModel
      .find({ candidateId: new Types.ObjectId(candidateId) })
      .sort({ createdAt: -1 })
      .lean();
    return alerts.map((a) => ({
      id: a._id.toString(),
      name: a.name,
      keyword: a.keyword ?? null,
      location: a.location ?? null,
      workMode: a.workMode ?? null,
      frequency: a.frequency,
      active: a.active,
      lastSentAt: a.lastSentAt ? a.lastSentAt.toISOString() : null,
      createdAt: (a as unknown as { createdAt: Date }).createdAt.toISOString(),
    }));
  }

  async createJobAlert(
    candidateId: string,
    dto: CreateJobAlertDto,
  ): Promise<JobAlertDto> {
    const rawUnsub = generateRandomToken(24);
    const unsubscribeTokenHash = hashToken(rawUnsub, this.pepper);

    const a = await this.alertModel.create({
      candidateId: new Types.ObjectId(candidateId),
      name: dto.name.trim(),
      keyword: dto.keyword?.trim() ?? null,
      location: dto.location?.trim() ?? null,
      workMode: dto.workMode ?? null,
      frequency: dto.frequency,
      active: true,
      unsubscribeTokenHash,
    });

    return {
      id: a._id.toString(),
      name: a.name,
      keyword: a.keyword ?? null,
      location: a.location ?? null,
      workMode: a.workMode ?? null,
      frequency: a.frequency,
      active: a.active,
      lastSentAt: null,
      createdAt: (a as unknown as { createdAt: Date }).createdAt.toISOString(),
    };
  }

  async updateJobAlert(
    candidateId: string,
    alertId: string,
    dto: UpdateJobAlertDto,
  ) {
    if (!Types.ObjectId.isValid(alertId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job alert not found.');
    }
    const alert = await this.alertModel.findOneAndUpdate(
      {
        _id: new Types.ObjectId(alertId),
        candidateId: new Types.ObjectId(candidateId),
      },
      {
        $set: {
          ...(dto.active !== undefined ? { active: dto.active } : {}),
          ...(dto.frequency !== undefined ? { frequency: dto.frequency } : {}),
        },
      },
      { new: true },
    );
    if (!alert) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job alert not found.');
    }
    return {
      id: alert._id.toString(),
      active: alert.active,
      frequency: alert.frequency,
    };
  }

  async deleteJobAlert(candidateId: string, alertId: string) {
    if (!Types.ObjectId.isValid(alertId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job alert not found.');
    }
    const res = await this.alertModel.deleteOne({
      _id: new Types.ObjectId(alertId),
      candidateId: new Types.ObjectId(candidateId),
    });
    if (res.deletedCount === 0) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job alert not found.');
    }
    return { deleted: true };
  }

  async unsubscribeAlertByToken(rawToken: string) {
    const tokenHash = hashToken(rawToken.trim(), this.pepper);
    const res = await this.alertModel.updateOne(
      { unsubscribeTokenHash: tokenHash },
      { $set: { active: false } },
    );
    if (res.matchedCount === 0) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Alert subscription not found.');
    }
    return { unsubscribed: true };
  }

  private async hydrateCandidateApplications(
    apps: Array<Application & { _id: Types.ObjectId }>,
  ): Promise<CandidateApplicationDto[]> {
    if (apps.length === 0) return [];
    const jobIds = [...new Set(apps.map((a) => a.jobId))];
    const companyIds = [...new Set(apps.map((a) => a.companyId))];
    const resumeIds = [...new Set(apps.map((a) => a.resumeId))];
    const appIds = apps.map((a) => a._id);

    const [jobs, companies, resumes, interviews] = await Promise.all([
      this.jobModel.find({ _id: { $in: jobIds } }).lean(),
      this.companyModel.find({ _id: { $in: companyIds } }).lean(),
      this.resumeModel.find({ _id: { $in: resumeIds } }).lean(),
      this.interviewModel
        .find({ applicationId: { $in: appIds } })
        .sort({ startAt: 1 })
        .lean(),
    ]);

    const jobMap = new Map(jobs.map((j) => [j._id.toString(), j]));
    const companyMap = new Map(companies.map((c) => [c._id.toString(), c]));
    const resumeMap = new Map(resumes.map((r) => [r._id.toString(), r]));

    // Permitted candidate status updates only; never expose recruiter notes or actorId
    return apps.map((a) => {
      const j = jobMap.get(a.jobId.toString());
      const c = companyMap.get(a.companyId.toString());
      const r = resumeMap.get(a.resumeId.toString());
      const appInterviews = interviews
        .filter((iv) => iv.applicationId.equals(a._id))
        .map((iv) => ({
          id: iv._id.toString(),
          applicationId: iv.applicationId.toString(),
          jobId: iv.jobId.toString(),
          jobTitle: j?.title,
          startAt: iv.startAt.toISOString(),
          timezone: iv.timezone,
          durationMinutes: iv.durationMinutes,
          mode: iv.mode,
          meetingUrlOrLocation: iv.meetingUrlOrLocation,
          interviewerNames: iv.interviewerNames ?? [],
          status: iv.status,
          notes: null, // Never expose private recruiter interview notes to candidate
          createdAt: (iv as unknown as { createdAt: Date }).createdAt.toISOString(),
        }));

      return {
        id: a._id.toString(),
        jobId: a.jobId.toString(),
        jobSlug: j?.slug ?? '',
        jobTitle: j?.title ?? 'Job',
        companyName: c?.name ?? 'Company',
        companySlug: c?.slug ?? '',
        status: a.status,
        resumeId: a.resumeId.toString(),
        resumeFilename: r?.filename ?? null,
        submittedAt: a.submittedAt.toISOString(),
        statusHistory: (a.statusHistory ?? []).map((h) => ({
          from: h.from ?? null,
          to: h.to,
          changedAt: h.changedAt.toISOString(),
        })),
        interviews: appInterviews,
      };
    });
  }

  private async hydrateEmployerApplications(
    apps: Array<Application & { _id: Types.ObjectId }>,
  ): Promise<EmployerApplicationDto[]> {
    if (apps.length === 0) return [];
    const jobIds = [...new Set(apps.map((a) => a.jobId))];
    const candidateIds = [...new Set(apps.map((a) => a.candidateId))];
    const resumeIds = [...new Set(apps.map((a) => a.resumeId))];

    const [jobs, users, profiles, resumes] = await Promise.all([
      this.jobModel.find({ _id: { $in: jobIds } }).lean(),
      this.userModel.find({ _id: { $in: candidateIds } }).lean(),
      this.profileModel.find({ userId: { $in: candidateIds } }).lean(),
      this.resumeModel.find({ _id: { $in: resumeIds } }).lean(),
    ]);

    const jobMap = new Map(jobs.map((j) => [j._id.toString(), j]));
    const userMap = new Map(users.map((u) => [u._id.toString(), u]));
    const profileMap = new Map(profiles.map((p) => [p.userId.toString(), p]));
    const resumeMap = new Map(resumes.map((r) => [r._id.toString(), r]));

    return apps.map((a) => {
      const j = jobMap.get(a.jobId.toString());
      const u = userMap.get(a.candidateId.toString());
      const p = profileMap.get(a.candidateId.toString());
      const r = resumeMap.get(a.resumeId.toString());

      return {
        id: a._id.toString(),
        jobId: a.jobId.toString(),
        jobTitle: j?.title ?? 'Job',
        companyId: a.companyId.toString(),
        candidateId: a.candidateId.toString(),
        candidateName: u?.name ?? 'Candidate',
        candidateHeadline: p?.headline ?? null,
        candidateEmail: u?.email ?? null,
        candidatePhone: u?.phone ?? null,
        resumeId: a.resumeId.toString(),
        resumeFilename: r?.filename ?? null,
        resumeScanStatus: r?.scanStatus ?? ResumeScanStatus.QUARANTINED,
        status: a.status,
        answers: (a.answers ?? []).map((ans) => ({
          questionId: ans.questionId.toString(),
          prompt: ans.prompt,
          value: ans.value,
        })),
        submittedAt: a.submittedAt.toISOString(),
        statusHistory: (a.statusHistory ?? []).map((h) => ({
          from: h.from ?? null,
          to: h.to,
          actorId: h.actorId.toString(),
          reason: h.reason ?? null,
          changedAt: h.changedAt.toISOString(),
        })),
      };
    });
  }

  private assertJobAccess(
    tenant: TenantContextPayload,
    jobId: Types.ObjectId,
  ): void {
    if (tenant.role === CompanyRole.VIEWER) {
      if (
        tenant.assignedJobIds.length === 0 ||
        !tenant.assignedJobIds.some((id) => id.equals(jobId))
      ) {
        throw new AppException(
          ApiErrorCode.FORBIDDEN,
          'Viewer access is restricted to explicitly assigned jobs.',
        );
      }
      return;
    }
    if (
      tenant.role === CompanyRole.RECRUITER &&
      tenant.assignedJobIds.length > 0 &&
      !tenant.assignedJobIds.some((id) => id.equals(jobId))
    ) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'You do not have access to this job.',
      );
    }
  }
}
