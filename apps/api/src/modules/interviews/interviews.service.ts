import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Queue } from 'bullmq';
import { Connection, Model, Types } from 'mongoose';
import {
  ApiErrorCode,
  CompanyRole,
  INTERVIEW_TRANSITIONS,
  InterviewDto,
  InterviewStatus,
  OutboxStatus,
  assertTransition,
} from '@job-portal/shared';
import { AppException } from '../../common/errors/app.exception';
import { runInTransaction, tenantFilter } from '../../common/database/transaction.helper';
import {
  Application,
  ApplicationDocument,
  Interview,
  InterviewDocument,
} from '../../database/schemas/application.schema';
import { Job, JobDocument } from '../../database/schemas/job.schema';
import { User, UserDocument } from '../../database/schemas/user.schema';
import { OutboxEvent, OutboxEventDocument } from '../../database/schemas/platform.schema';
import { AuditService } from '../audit/audit.service';
import { TenantContextPayload } from '../auth/decorators/auth.decorators';
import { QUEUE_NAMES } from '../workers/queues.constants';
import {
  CancelInterviewDto,
  RescheduleInterviewDto,
  ScheduleInterviewDto,
} from './interviews.dto';

@Injectable()
export class InterviewsService implements OnModuleDestroy {
  private readonly reminderQueue: Queue | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly auditService: AuditService,
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Interview.name)
    private readonly interviewModel: Model<InterviewDocument>,
    @InjectModel(Application.name)
    private readonly appModel: Model<ApplicationDocument>,
    @InjectModel(Job.name) private readonly jobModel: Model<JobDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(OutboxEvent.name)
    private readonly outboxModel: Model<OutboxEventDocument>,
  ) {
    const redisUrl = this.config.get<string>('REDIS_URL');
    if (redisUrl && this.config.get<string>('REDIS_ENABLED', 'true') !== 'false') {
      this.reminderQueue = new Queue(QUEUE_NAMES.INTERVIEW_REMINDER, {
        connection: { url: redisUrl, enableOfflineQueue: false, lazyConnect: true },
      });
      this.reminderQueue.on('error', () => undefined);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.reminderQueue) {
      await this.reminderQueue.close().catch(() => undefined);
    }
  }

  async scheduleInterview(
    tenant: TenantContextPayload,
    applicationId: string,
    actorId: string,
    dto: ScheduleInterviewDto,
    requestId?: string,
  ): Promise<InterviewDto> {
    if (!Types.ObjectId.isValid(applicationId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Application not found.');
    }

    const startAt = new Date(dto.startAt);
    if (Number.isNaN(startAt.getTime()) || startAt <= new Date()) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Interview start time must be in the future.',
        { startAt: 'Select a future date and time.' },
      );
    }

    this.validateTimezone(dto.timezone);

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

    const [job, candidate] = await Promise.all([
      this.jobModel.findById(app.jobId).lean(),
      this.userModel.findById(app.candidateId).lean(),
    ]);

    const interview = await runInTransaction(this.connection, async (session) => {
      const [created] = await this.interviewModel.create(
        [
          {
            applicationId: app._id,
            jobId: app.jobId,
            companyId: tenant.companyId,
            candidateId: app.candidateId,
            interviewerNames: dto.interviewerNames,
            startAt,
            timezone: dto.timezone,
            durationMinutes: dto.durationMinutes,
            mode: dto.mode,
            meetingUrlOrLocation: dto.meetingUrlOrLocation.trim(),
            status: InterviewStatus.SCHEDULED,
            notes: dto.notes?.trim() ?? null,
          },
        ],
        { session },
      );

      await this.outboxModel.create(
        [
          {
            eventType: 'interview.scheduled',
            aggregateType: 'Interview',
            aggregateId: created._id.toString(),
            payload: {
              interviewId: created._id.toString(),
              candidateId: app.candidateId.toString(),
              candidateEmail: candidate?.email,
              candidateName: candidate?.name,
              jobTitle: job?.title ?? 'Job',
              startAt: startAt.toISOString(),
              timezone: dto.timezone,
              mode: dto.mode,
              meetingUrlOrLocation: created.meetingUrlOrLocation,
            },
            status: OutboxStatus.PENDING,
            idempotencyKey: `interview-scheduled:${created._id.toString()}`,
          },
        ],
        { session },
      );

      await this.auditService.record(
        {
          actorId,
          companyId: tenant.companyId,
          action: 'interview.scheduled',
          resource: 'Interview',
          resourceId: created._id.toString(),
          newState: {
            applicationId: app._id.toString(),
            startAt: startAt.toISOString(),
            timezone: dto.timezone,
          },
          requestId,
        },
        session,
      );

      return created;
    });

    const reminderJobIds = await this.enqueueReminders(interview);
    if (reminderJobIds.length > 0) {
      interview.reminderJobIds = reminderJobIds;
      await interview.save();
    }

    return this.toDto(interview, job?.title, candidate?.name);
  }

  async rescheduleInterview(
    tenant: TenantContextPayload,
    interviewId: string,
    actorId: string,
    dto: RescheduleInterviewDto,
    requestId?: string,
  ): Promise<InterviewDto> {
    if (!Types.ObjectId.isValid(interviewId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Interview not found.');
    }

    const startAt = new Date(dto.startAt);
    if (Number.isNaN(startAt.getTime()) || startAt <= new Date()) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'New interview start time must be in the future.',
        { startAt: 'Select a future date and time.' },
      );
    }
    this.validateTimezone(dto.timezone);

    const interview = await this.interviewModel.findOne(
      tenantFilter(tenant.companyId, { _id: new Types.ObjectId(interviewId) }),
    );
    if (!interview) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Interview not found.');
    }
    this.assertJobAccess(tenant, interview.jobId);

    const oldStatus = interview.status;
    assertTransition(
      INTERVIEW_TRANSITIONS,
      oldStatus,
      InterviewStatus.RESCHEDULED,
      'Interview',
    );

    // Cancel existing reminder tasks before scheduling new ones
    await this.cancelExistingReminders(interview.reminderJobIds ?? []);

    const [job, candidate] = await Promise.all([
      this.jobModel.findById(interview.jobId).lean(),
      this.userModel.findById(interview.candidateId).lean(),
    ]);

    await runInTransaction(this.connection, async (session) => {
      interview.startAt = startAt;
      interview.timezone = dto.timezone;
      if (dto.durationMinutes !== undefined)
        interview.durationMinutes = dto.durationMinutes;
      if (dto.meetingUrlOrLocation !== undefined) {
        interview.meetingUrlOrLocation = dto.meetingUrlOrLocation.trim();
      }
      interview.status = InterviewStatus.RESCHEDULED;
      interview.reminderJobIds = [];
      await interview.save({ session });

      await this.outboxModel.create(
        [
          {
            eventType: 'interview.rescheduled',
            aggregateType: 'Interview',
            aggregateId: interview._id.toString(),
            payload: {
              interviewId: interview._id.toString(),
              candidateId: interview.candidateId.toString(),
              candidateEmail: candidate?.email,
              candidateName: candidate?.name,
              jobTitle: job?.title ?? 'Job',
              startAt: startAt.toISOString(),
              timezone: dto.timezone,
              reason: dto.reason ?? null,
            },
            status: OutboxStatus.PENDING,
            idempotencyKey: `interview-rescheduled:${interview._id.toString()}:${Date.now()}`,
          },
        ],
        { session },
      );

      await this.auditService.record(
        {
          actorId,
          companyId: tenant.companyId,
          action: 'interview.rescheduled',
          resource: 'Interview',
          resourceId: interview._id.toString(),
          oldState: { status: oldStatus },
          newState: {
            status: InterviewStatus.RESCHEDULED,
            startAt: startAt.toISOString(),
            timezone: dto.timezone,
          },
          reason: dto.reason ?? null,
          requestId,
        },
        session,
      );
    });

    const reminderJobIds = await this.enqueueReminders(interview);
    if (reminderJobIds.length > 0) {
      interview.reminderJobIds = reminderJobIds;
      await interview.save();
    }

    return this.toDto(interview, job?.title, candidate?.name);
  }

  async completeInterview(
    tenant: TenantContextPayload,
    interviewId: string,
    actorId: string,
    requestId?: string,
  ): Promise<InterviewDto> {
    if (!Types.ObjectId.isValid(interviewId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Interview not found.');
    }
    const interview = await this.interviewModel.findOne(
      tenantFilter(tenant.companyId, { _id: new Types.ObjectId(interviewId) }),
    );
    if (!interview) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Interview not found.');
    }
    this.assertJobAccess(tenant, interview.jobId);

    const oldStatus = interview.status;
    assertTransition(
      INTERVIEW_TRANSITIONS,
      oldStatus,
      InterviewStatus.COMPLETED,
      'Interview',
    );
    await this.cancelExistingReminders(interview.reminderJobIds ?? []);

    interview.status = InterviewStatus.COMPLETED;
    interview.reminderJobIds = [];
    await interview.save();

    await this.auditService.record({
      actorId,
      companyId: tenant.companyId,
      action: 'interview.completed',
      resource: 'Interview',
      resourceId: interview._id.toString(),
      oldState: { status: oldStatus },
      newState: { status: InterviewStatus.COMPLETED },
      requestId,
    });

    const [job, candidate] = await Promise.all([
      this.jobModel.findById(interview.jobId).lean(),
      this.userModel.findById(interview.candidateId).lean(),
    ]);
    return this.toDto(interview, job?.title, candidate?.name);
  }

  async cancelInterview(
    tenant: TenantContextPayload,
    interviewId: string,
    actorId: string,
    dto: CancelInterviewDto,
    requestId?: string,
  ): Promise<InterviewDto> {
    if (!Types.ObjectId.isValid(interviewId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Interview not found.');
    }
    const interview = await this.interviewModel.findOne(
      tenantFilter(tenant.companyId, { _id: new Types.ObjectId(interviewId) }),
    );
    if (!interview) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Interview not found.');
    }
    this.assertJobAccess(tenant, interview.jobId);

    const oldStatus = interview.status;
    assertTransition(
      INTERVIEW_TRANSITIONS,
      oldStatus,
      InterviewStatus.CANCELLED,
      'Interview',
    );
    await this.cancelExistingReminders(interview.reminderJobIds ?? []);

    const [job, candidate] = await Promise.all([
      this.jobModel.findById(interview.jobId).lean(),
      this.userModel.findById(interview.candidateId).lean(),
    ]);

    await runInTransaction(this.connection, async (session) => {
      interview.status = InterviewStatus.CANCELLED;
      interview.cancelReason = dto.reason.trim();
      interview.reminderJobIds = [];
      await interview.save({ session });

      await this.outboxModel.create(
        [
          {
            eventType: 'interview.cancelled',
            aggregateType: 'Interview',
            aggregateId: interview._id.toString(),
            payload: {
              interviewId: interview._id.toString(),
              candidateId: interview.candidateId.toString(),
              candidateEmail: candidate?.email,
              candidateName: candidate?.name,
              jobTitle: job?.title ?? 'Job',
              reason: dto.reason,
            },
            status: OutboxStatus.PENDING,
            idempotencyKey: `interview-cancelled:${interview._id.toString()}`,
          },
        ],
        { session },
      );

      await this.auditService.record(
        {
          actorId,
          companyId: tenant.companyId,
          action: 'interview.cancelled',
          resource: 'Interview',
          resourceId: interview._id.toString(),
          oldState: { status: oldStatus },
          newState: { status: InterviewStatus.CANCELLED },
          reason: dto.reason,
          requestId,
        },
        session,
      );
    });

    return this.toDto(interview, job?.title, candidate?.name);
  }

  async listEmployerInterviews(tenant: TenantContextPayload): Promise<InterviewDto[]> {
    const filter: Record<string, unknown> = tenantFilter(tenant.companyId);
    if (
      (tenant.role === CompanyRole.RECRUITER ||
        tenant.role === CompanyRole.VIEWER) &&
      tenant.assignedJobIds.length > 0
    ) {
      filter.jobId = { $in: tenant.assignedJobIds };
    }

    const rows = await this.interviewModel
      .find(filter)
      .sort({ startAt: 1 })
      .limit(200)
      .lean();

    const jobIds = [...new Set(rows.map((r) => r.jobId))];
    const candidateIds = [...new Set(rows.map((r) => r.candidateId))];
    const [jobs, users] = await Promise.all([
      jobIds.length ? this.jobModel.find({ _id: { $in: jobIds } }).lean() : [],
      candidateIds.length
        ? this.userModel.find({ _id: { $in: candidateIds } }).lean()
        : [],
    ]);
    const jobMap = new Map(jobs.map((j) => [j._id.toString(), j.title]));
    const userMap = new Map(users.map((u) => [u._id.toString(), u.name]));

    return rows.map((iv) =>
      this.toDto(
        iv,
        jobMap.get(iv.jobId.toString()),
        userMap.get(iv.candidateId.toString()),
      ),
    );
  }

  private async enqueueReminders(interview: InterviewDocument): Promise<string[]> {
    if (!this.reminderQueue) return [];
    const ids: string[] = [];
    const now = Date.now();
    const startMs = interview.startAt.getTime();
    const offsets = [
      { label: '24h', msBefore: 24 * 60 * 60 * 1000 },
      { label: '1h', msBefore: 60 * 60 * 1000 },
    ];

    for (const off of offsets) {
      const fireAt = startMs - off.msBefore;
      if (fireAt > now) {
        try {
          const delay = fireAt - now;
          const job = await this.reminderQueue.add(
            'interview-reminder',
            {
              interviewId: interview._id.toString(),
              windowLabel: off.label,
            },
            { delay, attempts: 3, removeOnComplete: true },
          );
          if (job.id) ids.push(String(job.id));
        } catch {
          // Non-fatal if Redis is temporarily unavailable
        }
      }
    }
    return ids;
  }

  private async cancelExistingReminders(jobIds: string[]): Promise<void> {
    if (!this.reminderQueue) return;
    for (const id of jobIds) {
      try {
        const j = await this.reminderQueue.getJob(id);
        if (j) await j.remove();
      } catch {
        // Safe to ignore if already processed or absent
      }
    }
  }

  private validateTimezone(tz: string): void {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: tz });
    } catch {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        `Invalid IANA timezone: ${tz}`,
        { timezone: 'Provide a valid IANA timezone (e.g. Asia/Kolkata).' },
      );
    }
  }

  private assertJobAccess(
    tenant: TenantContextPayload,
    jobId: Types.ObjectId,
  ): void {
    if (
      (tenant.role === CompanyRole.RECRUITER ||
        tenant.role === CompanyRole.VIEWER) &&
      tenant.assignedJobIds.length > 0 &&
      !tenant.assignedJobIds.some((id) => id.equals(jobId))
    ) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'You do not have access to this job.',
      );
    }
  }

  private toDto(
    iv: Interview & { _id: Types.ObjectId; createdAt?: Date },
    jobTitle?: string,
    candidateName?: string,
  ): InterviewDto {
    return {
      id: iv._id.toString(),
      applicationId: iv.applicationId.toString(),
      jobId: iv.jobId.toString(),
      jobTitle,
      candidateName,
      startAt: iv.startAt.toISOString(),
      timezone: iv.timezone,
      durationMinutes: iv.durationMinutes,
      mode: iv.mode,
      meetingUrlOrLocation: iv.meetingUrlOrLocation,
      interviewerNames: iv.interviewerNames ?? [],
      status: iv.status,
      notes: iv.notes ?? null,
      createdAt: (iv.createdAt ?? new Date()).toISOString(),
    };
  }
}
