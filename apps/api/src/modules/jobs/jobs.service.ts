import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import * as crypto from 'node:crypto';
import { Connection, QueryFilter, Model, SortOrder, Types } from 'mongoose';
import {
  ApiErrorCode,
  CompanyRole,
  CompanyVerificationStatus,
  EmployerJobDto,
  EmploymentType,
  FIELD_LIMITS,
  JOB_TRANSITIONS,
  JobStatus,
  JobStatusHistoryDto,
  MembershipStatus,
  OutboxStatus,
  PayPeriod,
  PublicJobCardDto,
  PublicJobDetailDto,
  SubscriptionStatus,
  WorkMode,
  assertTransition,
  hasCompanyPermission,
  CompanyPermission,
} from '@job-portal/shared';
import { AppException } from '../../common/errors/app.exception';
import { runInTransaction, tenantFilter } from '../../common/database/transaction.helper';
import {
  isNonEmptyTrimmed,
  sanitizeRichText,
  slugify,
  stripHtmlToPlainText,
} from '../../common/utils/sanitize.util';
import {
  Job,
  JobDocument,
  JobQuestion,
  JobQuestionDocument,
  JobStatusHistory,
  JobStatusHistoryDocument,
} from '../../database/schemas/job.schema';
import { Company, CompanyDocument, CompanyMembership, CompanyMembershipDocument } from '../../database/schemas/company.schema';
import {
  Category,
  CategoryDocument,
  Industry,
  IndustryDocument,
} from '../../database/schemas/taxonomy.schema';
import {
  Application,
  ApplicationDocument,
  SavedJob,
  SavedJobDocument,
} from '../../database/schemas/application.schema';
import {
  Subscription,
  SubscriptionDocument,
} from '../../database/schemas/billing.schema';
import {
  OutboxEvent,
  OutboxEventDocument,
  PlatformSetting,
  PlatformSettingDocument,
} from '../../database/schemas/platform.schema';
import { StorageService } from '../../infrastructure/storage.service';
import { AuditService } from '../audit/audit.service';
import { TenantContextPayload } from '../auth/decorators/auth.decorators';
import { CreateJobDraftDto, UpdateJobDto } from './jobs.dto';

export interface PublicJobSearchQuery {
  q?: string;
  city?: string;
  category?: string;
  industry?: string;
  minSalary?: number;
  maxSalary?: number;
  currency?: string;
  minExperienceMonths?: number;
  maxExperienceMonths?: number;
  workMode?: WorkMode;
  employmentType?: EmploymentType;
  qualification?: string;
  postedWindow?: '24h' | '7d' | '30d';
  companySlug?: string;
  sort?: 'relevance' | 'newest' | 'salary_desc' | 'salary_asc';
  page: number;
  limit: number;
}

@Injectable()
export class JobsService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Job.name) private readonly jobModel: Model<JobDocument>,
    @InjectModel(JobQuestion.name)
    private readonly questionModel: Model<JobQuestionDocument>,
    @InjectModel(JobStatusHistory.name)
    private readonly historyModel: Model<JobStatusHistoryDocument>,
    @InjectModel(Company.name) private readonly companyModel: Model<CompanyDocument>,
    @InjectModel(CompanyMembership.name)
    private readonly membershipModel: Model<CompanyMembershipDocument>,
    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,
    @InjectModel(Industry.name)
    private readonly industryModel: Model<IndustryDocument>,
    @InjectModel(Application.name)
    private readonly applicationModel: Model<ApplicationDocument>,
    @InjectModel(SavedJob.name)
    private readonly savedJobModel: Model<SavedJobDocument>,
    @InjectModel(Subscription.name)
    private readonly subscriptionModel: Model<SubscriptionDocument>,
    @InjectModel(PlatformSetting.name)
    private readonly settingModel: Model<PlatformSettingDocument>,
    @InjectModel(OutboxEvent.name)
    private readonly outboxModel: Model<OutboxEventDocument>,
    private readonly storageService: StorageService,
    private readonly auditService: AuditService,
  ) {}

  async createDraft(
    tenant: TenantContextPayload,
    actorId: string,
    dto: CreateJobDraftDto,
    requestId?: string,
  ): Promise<EmployerJobDto> {
    this.validateJobFields(dto);

    const category = await this.categoryModel
      .findOne({ _id: new Types.ObjectId(dto.categoryId), active: true })
      .lean();
    if (!category) {
      throw new AppException(ApiErrorCode.VALIDATION_ERROR, 'Selected category is invalid or inactive.', {
        categoryId: 'Select an active category.',
      });
    }

    const baseSlug = slugify(dto.title) || 'job';
    const slug = `${baseSlug}-${crypto.randomBytes(4).toString('hex')}`;
    const descHtml = sanitizeRichText(dto.description ?? '');
    const descPlain = stripHtmlToPlainText(descHtml);

    const job = await runInTransaction(this.connection, async (session) => {
      const [created] = await this.jobModel.create(
        [
          {
            companyId: tenant.companyId,
            createdBy: new Types.ObjectId(actorId),
            title: dto.title.trim(),
            slug,
            categoryId: new Types.ObjectId(dto.categoryId),
            industryId: dto.industryId
              ? new Types.ObjectId(dto.industryId)
              : null,
            department: dto.department?.trim() ?? null,
            descriptionHtml: descHtml,
            descriptionPlain: descPlain,
            responsibilitiesHtml: dto.responsibilities
              ? sanitizeRichText(dto.responsibilities)
              : null,
            requirementsHtml: dto.requirements
              ? sanitizeRichText(dto.requirements)
              : null,
            vacancies: dto.vacancies ?? 1,
            employmentType: dto.employmentType,
            workMode: dto.workMode,
            location: dto.location ?? {},
            salary: dto.salary ?? {},
            isSalaryHidden: dto.isSalaryHidden ?? true,
            experienceMinMonths: dto.experienceMinMonths ?? 0,
            experienceMaxMonths: dto.experienceMaxMonths ?? 0,
            educationRequirement: dto.educationRequirement?.trim() ?? null,
            requiredSkills: (dto.requiredSkills ?? []).slice(
              0,
              FIELD_LIMITS.MAX_SKILLS_PER_JOB,
            ),
            preferredSkills: (dto.preferredSkills ?? []).slice(
              0,
              FIELD_LIMITS.MAX_SKILLS_PER_JOB,
            ),
            benefitsHtml: dto.benefits ? sanitizeRichText(dto.benefits) : null,
            workingConditions: dto.workingConditions ?? {},
            deadline: dto.deadline ? new Date(dto.deadline) : null,
            deadlineTimezone: dto.deadlineTimezone ?? 'Asia/Kolkata',
            expiresAt: dto.deadline ? new Date(dto.deadline) : null,
            applicationSettings: {
              requireResume: dto.applicationSettings?.requireResume ?? true,
              requirePortfolio: dto.applicationSettings?.requirePortfolio ?? false,
              requireCertificates:
                dto.applicationSettings?.requireCertificates ?? false,
              externalApplyUrl: dto.applicationSettings?.externalApplyUrl ?? null,
            },
            status: JobStatus.DRAFT,
            wizardStepCompleted: dto.wizardStepCompleted ?? 1,
          },
        ],
        { session },
      );

      if (dto.questions && dto.questions.length > 0) {
        await this.questionModel.insertMany(
          dto.questions
            .slice(0, FIELD_LIMITS.MAX_CUSTOM_QUESTIONS_PER_JOB)
            .map((q, idx) => ({
              jobId: created._id,
              companyId: tenant.companyId,
              prompt: q.prompt.trim(),
              type: q.type,
              options: q.options ?? [],
              required: Boolean(q.required),
              sortOrder: idx,
            })),
          { session },
        );
      }

      await this.historyModel.create(
        [
          {
            jobId: created._id,
            companyId: tenant.companyId,
            fromStatus: null,
            toStatus: JobStatus.DRAFT,
            actorId: new Types.ObjectId(actorId),
          },
        ],
        { session },
      );

      await this.auditService.record(
        {
          actorId,
          companyId: tenant.companyId,
          action: 'job.draft_created',
          resource: 'Job',
          resourceId: created._id.toString(),
          newState: { status: JobStatus.DRAFT, title: created.title },
          requestId,
        },
        session,
      );

      return created;
    });

    return this.getPrivateJob(tenant, job._id.toString());
  }

  async updateJob(
    tenant: TenantContextPayload,
    jobId: string,
    actorId: string,
    dto: UpdateJobDto,
    requestId?: string,
  ): Promise<EmployerJobDto> {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }

    const job = await this.jobModel.findOne(
      tenantFilter(tenant.companyId, { _id: new Types.ObjectId(jobId) }),
    );
    if (!job) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }

    this.assertJobAssignmentAccess(tenant, job._id);
    this.validateJobFields({
      title: dto.title ?? job.title,
      salary: dto.salary ?? job.salary,
      experienceMinMonths: dto.experienceMinMonths ?? job.experienceMinMonths,
      experienceMaxMonths: dto.experienceMaxMonths ?? job.experienceMaxMonths,
      workMode: dto.workMode ?? job.workMode,
      location: dto.location ?? job.location,
      deadline: dto.deadline !== undefined ? dto.deadline : job.deadline?.toISOString(),
      deadlineTimezone:
        dto.deadlineTimezone !== undefined
          ? dto.deadlineTimezone
          : job.deadlineTimezone,
    });

    let materialChangeOnPublished = false;
    if (job.status === JobStatus.PUBLISHED) {
      if (
        (dto.title && dto.title.trim() !== job.title) ||
        (dto.workMode && dto.workMode !== job.workMode) ||
        (dto.description &&
          stripHtmlToPlainText(sanitizeRichText(dto.description)) !==
            job.descriptionPlain) ||
        (dto.requirements !== undefined &&
          (dto.requirements ? sanitizeRichText(dto.requirements) : null) !==
            job.requirementsHtml) ||
        (dto.responsibilities !== undefined &&
          (dto.responsibilities
            ? sanitizeRichText(dto.responsibilities)
            : null) !== job.responsibilitiesHtml) ||
        (dto.requiredSkills !== undefined &&
          JSON.stringify(dto.requiredSkills) !==
            JSON.stringify(job.requiredSkills)) ||
        (dto.salary &&
          (dto.salary.minMinor !== job.salary.minMinor ||
            dto.salary.maxMinor !== job.salary.maxMinor ||
            dto.salary.currency !== job.salary.currency ||
            dto.salary.payPeriod !== job.salary.payPeriod)) ||
        (dto.location &&
          (dto.location.city !== job.location.city ||
            dto.location.country !== job.location.country ||
            dto.location.eligibleRegion !== job.location.eligibleRegion))
      ) {
        materialChangeOnPublished = true;
      }
    }

    const oldStatus = job.status;

    await runInTransaction(this.connection, async (session) => {
      if (dto.title !== undefined) job.title = dto.title.trim();
      if (dto.categoryId !== undefined)
        job.categoryId = new Types.ObjectId(dto.categoryId);
      if (dto.industryId !== undefined) {
        job.industryId = dto.industryId
          ? new Types.ObjectId(dto.industryId)
          : null;
      }
      if (dto.department !== undefined)
        job.department = dto.department ? dto.department.trim() : null;
      if (dto.description !== undefined) {
        job.descriptionHtml = sanitizeRichText(dto.description);
        job.descriptionPlain = stripHtmlToPlainText(job.descriptionHtml);
      }
      if (dto.responsibilities !== undefined) {
        job.responsibilitiesHtml = dto.responsibilities
          ? sanitizeRichText(dto.responsibilities)
          : null;
      }
      if (dto.requirements !== undefined) {
        job.requirementsHtml = dto.requirements
          ? sanitizeRichText(dto.requirements)
          : null;
      }
      if (dto.vacancies !== undefined) job.vacancies = dto.vacancies;
      if (dto.employmentType !== undefined)
        job.employmentType = dto.employmentType;
      if (dto.workMode !== undefined) job.workMode = dto.workMode;
      if (dto.location !== undefined) job.location = dto.location;
      if (dto.salary !== undefined) job.salary = dto.salary;
      if (dto.isSalaryHidden !== undefined)
        job.isSalaryHidden = dto.isSalaryHidden;
      if (dto.experienceMinMonths !== undefined)
        job.experienceMinMonths = dto.experienceMinMonths;
      if (dto.experienceMaxMonths !== undefined)
        job.experienceMaxMonths = dto.experienceMaxMonths;
      if (dto.educationRequirement !== undefined)
        job.educationRequirement = dto.educationRequirement;
      if (dto.requiredSkills !== undefined) {
        job.requiredSkills = dto.requiredSkills.slice(
          0,
          FIELD_LIMITS.MAX_SKILLS_PER_JOB,
        );
      }
      if (dto.preferredSkills !== undefined) {
        job.preferredSkills = dto.preferredSkills.slice(
          0,
          FIELD_LIMITS.MAX_SKILLS_PER_JOB,
        );
      }
      if (dto.benefits !== undefined) {
        job.benefitsHtml = dto.benefits ? sanitizeRichText(dto.benefits) : null;
      }
      if (dto.workingConditions !== undefined)
        job.workingConditions = dto.workingConditions;
      if (dto.deadline !== undefined) {
        job.deadline = dto.deadline ? new Date(dto.deadline) : null;
        job.expiresAt = job.deadline;
      }
      if (dto.deadlineTimezone !== undefined) {
        job.deadlineTimezone = dto.deadlineTimezone;
      }
      if (dto.applicationSettings !== undefined) {
        job.applicationSettings = {
          requireResume:
            dto.applicationSettings.requireResume ??
            job.applicationSettings.requireResume,
          requirePortfolio:
            dto.applicationSettings.requirePortfolio ??
            job.applicationSettings.requirePortfolio,
          requireCertificates:
            dto.applicationSettings.requireCertificates ??
            job.applicationSettings.requireCertificates ??
            false,
          externalApplyUrl:
            dto.applicationSettings.externalApplyUrl ??
            job.applicationSettings.externalApplyUrl,
        };
      }
      if (dto.wizardStepCompleted !== undefined) {
        job.wizardStepCompleted = Math.max(
          job.wizardStepCompleted,
          dto.wizardStepCompleted,
        );
      }

      if (dto.questions !== undefined) {
        await this.questionModel.deleteMany(
          tenantFilter(tenant.companyId, { jobId: job._id }),
          { session },
        );
        if (dto.questions.length > 0) {
          await this.questionModel.insertMany(
            dto.questions
              .slice(0, FIELD_LIMITS.MAX_CUSTOM_QUESTIONS_PER_JOB)
              .map((q, idx) => ({
                jobId: job._id,
                companyId: tenant.companyId,
                prompt: q.prompt.trim(),
                type: q.type,
                options: q.options ?? [],
                required: Boolean(q.required),
                sortOrder: idx,
              })),
            { session },
          );
        }
      }

      if (materialChangeOnPublished) {
        const reModerateSetting = await this.settingModel
          .findOne({ key: 'moderation.reModerateOnMaterialEdit' })
          .lean();
        const shouldReModerate =
          reModerateSetting?.currentValue !== undefined
            ? Boolean(reModerateSetting.currentValue)
            : true;

        if (shouldReModerate) {
          assertTransition(
            JOB_TRANSITIONS,
            job.status,
            JobStatus.PENDING,
            'Job',
          );
          job.status = JobStatus.PENDING;
          await this.historyModel.create(
            [
              {
                jobId: job._id,
                companyId: tenant.companyId,
                fromStatus: oldStatus,
                toStatus: JobStatus.PENDING,
                actorId: new Types.ObjectId(actorId),
                reason: 'Material edit triggered re-moderation',
              },
            ],
            { session },
          );
        }
      }

      await job.save({ session });

      await this.auditService.record(
        {
          actorId,
          companyId: tenant.companyId,
          action: 'job.updated',
          resource: 'Job',
          resourceId: job._id.toString(),
          oldState: { status: oldStatus },
          newState: { status: job.status, materialChangeOnPublished },
          requestId,
        },
        session,
      );
    });

    return this.getPrivateJob(tenant, job._id.toString());
  }

  async submitForModeration(
    tenant: TenantContextPayload,
    jobId: string,
    actorId: string,
    requestId?: string,
  ): Promise<EmployerJobDto> {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }

    const job = await this.jobModel.findOne(
      tenantFilter(tenant.companyId, { _id: new Types.ObjectId(jobId) }),
    );
    if (!job) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }
    this.assertJobAssignmentAccess(tenant, job._id);

    // Re-check required fields before submit (Module 04)
    const fieldErrors: Record<string, string> = {};
    if (!isNonEmptyTrimmed(job.title) || job.title.trim().length < 2) {
      fieldErrors.title = 'Job title (2-200 chars) is required.';
    }
    if (
      !isNonEmptyTrimmed(job.descriptionPlain) ||
      job.descriptionPlain.length < FIELD_LIMITS.JOB_DESCRIPTION_MIN
    ) {
      fieldErrors.description = `Job description must be at least ${FIELD_LIMITS.JOB_DESCRIPTION_MIN} characters.`;
    }
    if (
      (job.workMode === WorkMode.OFFICE || job.workMode === WorkMode.HYBRID) &&
      !isNonEmptyTrimmed(job.location?.city)
    ) {
      fieldErrors.location = 'City is required for office or hybrid work modes.';
    }
    if (Object.keys(fieldErrors).length > 0) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Please complete all required job fields before submitting.',
        fieldErrors,
      );
    }

    // Check plan limit / quota if enforced by owner policy
    await this.checkQuotaOnSubmit(tenant.companyId);

    const company = await this.companyModel.findById(tenant.companyId).lean();
    const requireApprovalSetting = await this.settingModel
      .findOne({ key: 'moderation.requireApprovalForJobs' })
      .lean();
    const requireApproval =
      requireApprovalSetting?.currentValue !== undefined
        ? Boolean(requireApprovalSetting.currentValue)
        : true;

    const autoApprove =
      !requireApproval ||
      (company?.verificationStatus === CompanyVerificationStatus.APPROVED &&
        company?.trustedAutoApproveJobs === true);

    const targetStatus = autoApprove ? JobStatus.PUBLISHED : JobStatus.PENDING;
    const oldStatus = job.status;
    assertTransition(JOB_TRANSITIONS, oldStatus, targetStatus, 'Job');

    await runInTransaction(this.connection, async (session) => {
      job.status = targetStatus;
      job.moderationReason = null;
      if (targetStatus === JobStatus.PUBLISHED && !job.publishedAt) {
        job.publishedAt = new Date();
      }
      await job.save({ session });

      await this.historyModel.create(
        [
          {
            jobId: job._id,
            companyId: tenant.companyId,
            fromStatus: oldStatus,
            toStatus: targetStatus,
            actorId: new Types.ObjectId(actorId),
            reason: autoApprove ? 'Trusted-employer auto-approval' : 'Submitted for moderation',
          },
        ],
        { session },
      );

      await this.outboxModel.create(
        [
          {
            eventType:
              targetStatus === JobStatus.PUBLISHED
                ? 'job.published'
                : 'job.submitted_moderation',
            aggregateType: 'Job',
            aggregateId: job._id.toString(),
            payload: {
              jobId: job._id.toString(),
              companyId: tenant.companyIdStr,
              title: job.title,
            },
            status: OutboxStatus.PENDING,
            idempotencyKey: `job-submit:${job._id.toString()}:${Date.now()}`,
          },
        ],
        { session },
      );

      await this.auditService.record(
        {
          actorId,
          companyId: tenant.companyId,
          action: 'job.submitted',
          resource: 'Job',
          resourceId: job._id.toString(),
          oldState: { status: oldStatus },
          newState: { status: targetStatus },
          requestId,
        },
        session,
      );
    });

    return this.getPrivateJob(tenant, job._id.toString());
  }

  async transitionLifecycle(
    tenant: TenantContextPayload,
    jobId: string,
    targetStatus: JobStatus.PAUSED | JobStatus.CLOSED | JobStatus.ARCHIVED | JobStatus.PUBLISHED,
    actorId: string,
    requestId?: string,
  ): Promise<EmployerJobDto> {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }

    const job = await this.jobModel.findOne(
      tenantFilter(tenant.companyId, { _id: new Types.ObjectId(jobId) }),
    );
    if (!job) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }
    this.assertJobAssignmentAccess(tenant, job._id);

    const oldStatus = job.status;
    assertTransition(JOB_TRANSITIONS, oldStatus, targetStatus, 'Job');

    await runInTransaction(this.connection, async (session) => {
      job.status = targetStatus;
      if (targetStatus === JobStatus.PUBLISHED && !job.publishedAt) {
        job.publishedAt = new Date();
      }
      await job.save({ session });

      await this.historyModel.create(
        [
          {
            jobId: job._id,
            companyId: tenant.companyId,
            fromStatus: oldStatus,
            toStatus: targetStatus,
            actorId: new Types.ObjectId(actorId),
          },
        ],
        { session },
      );

      await this.auditService.record(
        {
          actorId,
          companyId: tenant.companyId,
          action: `job.${targetStatus}`,
          resource: 'Job',
          resourceId: job._id.toString(),
          oldState: { status: oldStatus },
          newState: { status: targetStatus },
          requestId,
        },
        session,
      );
    });

    return this.getPrivateJob(tenant, job._id.toString());
  }

  async listEmployerJobs(
    tenant: TenantContextPayload,
    params: { status?: JobStatus; q?: string; page: number; limit: number },
  ) {
    const filter: QueryFilter<JobDocument> = tenantFilter(tenant.companyId);

    if (tenant.role === CompanyRole.VIEWER) {
      if (tenant.assignedJobIds.length === 0) {
        return { items: [], total: 0 };
      }
      filter._id = { $in: tenant.assignedJobIds };
    } else if (
      tenant.role === CompanyRole.RECRUITER &&
      tenant.assignedJobIds.length > 0
    ) {
      filter._id = { $in: tenant.assignedJobIds };
    }
    if (params.status) filter.status = params.status;
    if (params.q?.trim()) {
      const escaped = params.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.title = { $regex: escaped, $options: 'i' };
    }

    const skip = (params.page - 1) * params.limit;
    const [jobs, total] = await Promise.all([
      this.jobModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(params.limit)
        .lean(),
      this.jobModel.countDocuments(filter),
    ]);

    const items = await Promise.all(
      jobs.map(async (j) => {
        const applicantCount = await this.applicationModel.countDocuments(
          tenantFilter(tenant.companyId, { jobId: j._id }),
        );
        return this.toEmployerDto(j, [], applicantCount);
      }),
    );

    return { items, total };
  }

  async getPrivateJobForUser(
    userId: string,
    requestedCompanyId: string | null | undefined,
    jobId: string,
  ): Promise<EmployerJobDto> {
    const uid = new Types.ObjectId(userId);
    let membership: CompanyMembershipDocument | null = null;
    if (requestedCompanyId) {
      if (!Types.ObjectId.isValid(requestedCompanyId)) {
        throw new AppException(ApiErrorCode.FORBIDDEN, 'Invalid company context.');
      }
      membership = await this.membershipModel.findOne({
        companyId: new Types.ObjectId(requestedCompanyId),
        userId: uid,
        status: MembershipStatus.ACTIVE,
      });
    } else {
      const memberships = await this.membershipModel
        .find({ userId: uid, status: MembershipStatus.ACTIVE })
        .limit(2);
      if (memberships.length > 1) {
        throw new AppException(
          ApiErrorCode.FORBIDDEN,
          'Multiple company memberships found. Select an active company.',
        );
      }
      membership = memberships[0] ?? null;
    }

    if (
      !membership ||
      !hasCompanyPermission(
        membership.role,
        membership.permissions,
        CompanyPermission.JOBS_READ,
      )
    ) {
      throw new AppException(ApiErrorCode.FORBIDDEN, 'No company job permission.');
    }

    return this.getPrivateJob(
      {
        companyId: membership.companyId,
        companyIdStr: membership.companyId.toString(),
        membershipId: membership._id.toString(),
        role: membership.role,
        permissions: membership.permissions,
        assignedJobIds: membership.assignedJobIds ?? [],
      },
      jobId,
    );
  }

  async getPrivateJob(
    tenant: TenantContextPayload,
    jobId: string,
  ): Promise<EmployerJobDto> {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }

    const job = await this.jobModel
      .findOne(tenantFilter(tenant.companyId, { _id: new Types.ObjectId(jobId) }))
      .lean();
    if (!job) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }

    this.assertJobAssignmentAccess(tenant, job._id);

    const [questions, applicantCount] = await Promise.all([
      this.questionModel
        .find(tenantFilter(tenant.companyId, { jobId: job._id }))
        .sort({ sortOrder: 1 })
        .lean(),
      this.applicationModel.countDocuments(
        tenantFilter(tenant.companyId, { jobId: job._id }),
      ),
    ]);

    return this.toEmployerDto(job, questions, applicantCount);
  }

  async getJobStatusHistory(
    tenant: TenantContextPayload,
    jobId: string,
  ): Promise<JobStatusHistoryDto[]> {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }
    const jid = new Types.ObjectId(jobId);
    const job = await this.jobModel
      .findOne(tenantFilter(tenant.companyId, { _id: jid }))
      .lean();
    if (!job) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }
    this.assertJobAssignmentAccess(tenant, job._id);

    const rows = await this.historyModel
      .find(tenantFilter(tenant.companyId, { jobId: jid }))
      .sort({ createdAt: -1 })
      .lean();
    return rows.map((r) => ({
      id: r._id.toString(),
      fromStatus: r.fromStatus ?? null,
      toStatus: r.toStatus,
      actorId: r.actorId.toString(),
      reason: r.reason ?? null,
      createdAt: (r as unknown as { createdAt: Date }).createdAt.toISOString(),
    }));
  }

  // Public Job Search Algorithm (Module 06, Page 7)
  async searchPublicJobs(
    query: PublicJobSearchQuery,
    candidateUserId?: string,
  ): Promise<{ items: PublicJobCardDto[]; total: number }> {
    const now = new Date();
    const baseFilter: QueryFilter<JobDocument> = {
      status: JobStatus.PUBLISHED,
      publishedAt: { $ne: null },
      publicVisibility: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    };

    // Exclude suspended companies
    const activeCompanies = await this.companyModel
      .find({ isSuspended: false })
      .select('_id')
      .lean();
    const activeCompanyIds = activeCompanies.map((c) => c._id);
    if (activeCompanyIds.length === 0) {
      return { items: [], total: 0 };
    }
    baseFilter.companyId = { $in: activeCompanyIds };

    if (query.companySlug) {
      const comp = await this.companyModel
        .findOne({ slug: query.companySlug.toLowerCase(), isSuspended: false })
        .lean();
      if (!comp) return { items: [], total: 0 };
      baseFilter.companyId = comp._id;
    }

    if (query.category) {
      if (Types.ObjectId.isValid(query.category)) {
        baseFilter.categoryId = new Types.ObjectId(query.category);
      } else {
        const cat = await this.categoryModel
          .findOne({ slug: query.category.toLowerCase(), active: true })
          .lean();
        if (!cat) return { items: [], total: 0 };
        baseFilter.categoryId = cat._id;
      }
    }

    if (query.industry) {
      if (Types.ObjectId.isValid(query.industry)) {
        baseFilter.industryId = new Types.ObjectId(query.industry);
      } else {
        const ind = await this.industryModel
          .findOne({ slug: query.industry.toLowerCase(), active: true })
          .lean();
        if (!ind) return { items: [], total: 0 };
        baseFilter.industryId = ind._id;
      }
    }

    if (query.city?.trim()) {
      const escapedCity = query.city
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      baseFilter.$and = [
        ...(baseFilter.$and ?? []),
        {
          $or: [
            { 'location.city': { $regex: escapedCity, $options: 'i' } },
            { 'location.state': { $regex: escapedCity, $options: 'i' } },
            { 'location.eligibleRegion': { $regex: escapedCity, $options: 'i' } },
          ],
        },
      ];
    }

    if (query.workMode) baseFilter.workMode = query.workMode;
    if (query.employmentType) baseFilter.employmentType = query.employmentType;

    if (query.qualification?.trim()) {
      const escapedQual = query.qualification
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      baseFilter.educationRequirement = { $regex: escapedQual, $options: 'i' };
    }

    if (query.minExperienceMonths !== undefined) {
      baseFilter.experienceMaxMonths = { $gte: query.minExperienceMonths };
    }
    if (query.maxExperienceMonths !== undefined) {
      baseFilter.experienceMinMonths = { $lte: query.maxExperienceMonths };
    }

    if (query.minSalary !== undefined || query.maxSalary !== undefined) {
      // Only match jobs with disclosed salaries (never infer hidden salary)
      baseFilter.isSalaryHidden = false;
      if (query.currency) baseFilter['salary.currency'] = query.currency;
      if (query.minSalary !== undefined) {
        baseFilter['salary.maxMinor'] = { $gte: query.minSalary };
      }
      if (query.maxSalary !== undefined) {
        baseFilter['salary.minMinor'] = { $lte: query.maxSalary };
      }
    }

    if (query.postedWindow) {
      const msMap = {
        '24h': 24 * 60 * 60 * 1000,
        '7d': 7 * 24 * 60 * 60 * 1000,
        '30d': 30 * 24 * 60 * 60 * 1000,
      };
      const since = new Date(Date.now() - msMap[query.postedWindow]);
      baseFilter.publishedAt = { $gte: since };
    }

    if (query.q?.trim()) {
      baseFilter.$text = { $search: query.q.trim() };
    }

    // Sort with deterministic tie-breaker _id
    let sortSpec: Record<string, SortOrder | { $meta: string }> = {
      publishedAt: -1,
      _id: -1,
    };
    if (query.sort === 'relevance' && query.q?.trim()) {
      sortSpec = { score: { $meta: 'textScore' }, publishedAt: -1, _id: -1 };
    } else if (query.sort === 'salary_desc') {
      baseFilter.isSalaryHidden = false;
      baseFilter['salary.maxMinor'] = { $gt: 0 };
      sortSpec = { 'salary.maxMinor': -1, publishedAt: -1, _id: -1 };
    } else if (query.sort === 'salary_asc') {
      baseFilter.isSalaryHidden = false;
      baseFilter['salary.minMinor'] = { $gt: 0 };
      sortSpec = { 'salary.minMinor': 1, publishedAt: -1, _id: -1 };
    }

    const skip = (query.page - 1) * query.limit;
    const [jobs, total] = await Promise.all([
      this.jobModel
        .find(
          baseFilter,
          query.q?.trim() ? { score: { $meta: 'textScore' } } : undefined,
        )
        .sort(sortSpec as Record<string, SortOrder>)
        .skip(skip)
        .limit(query.limit)
        .lean(),
      this.jobModel.countDocuments(baseFilter),
    ]);

    const items = await this.hydratePublicJobCards(jobs, candidateUserId);
    return { items, total };
  }

  async getPublicJobBySlug(
    slug: string,
    candidateUserId?: string,
  ): Promise<{
    job: PublicJobDetailDto;
    similarJobs: PublicJobCardDto[];
    companyOtherJobs: PublicJobCardDto[];
  }> {
    const job = await this.jobModel
      .findOne({
        slug: slug.toLowerCase().trim(),
        publicVisibility: true,
        status: {
          $in: [JobStatus.PUBLISHED, JobStatus.CLOSED, JobStatus.EXPIRED, JobStatus.PAUSED],
        },
      })
      .lean();

    if (!job) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job listing not found.');
    }

    const company = await this.companyModel.findById(job.companyId).lean();
    if (!company || company.isSuspended) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job listing not found.');
    }

    // Increment view counter safely (non-blocking)
    if (job.status === JobStatus.PUBLISHED) {
      void this.jobModel.updateOne({ _id: job._id }, { $inc: { viewsCount: 1 } }).exec();
    }

    const [questions, cardList, similarRaw, companyOtherRaw] = await Promise.all([
      this.questionModel.find({ jobId: job._id }).sort({ sortOrder: 1 }).lean(),
      this.hydratePublicJobCards([job], candidateUserId),
      this.jobModel
        .find({
          _id: { $ne: job._id },
          categoryId: job.categoryId,
          status: JobStatus.PUBLISHED,
          publicVisibility: true,
          $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
        })
        .sort({ publishedAt: -1 })
        .limit(4)
        .lean(),
      this.jobModel
        .find({
          _id: { $ne: job._id },
          companyId: job.companyId,
          status: JobStatus.PUBLISHED,
          publicVisibility: true,
          $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
        })
        .sort({ publishedAt: -1 })
        .limit(4)
        .lean(),
    ]);

    let hasApplied = false;
    let myApplicationId: string | null = null;
    let myApplicationStatus = null;
    if (candidateUserId && Types.ObjectId.isValid(candidateUserId)) {
      const app = await this.applicationModel
        .findOne({
          jobId: job._id,
          candidateId: new Types.ObjectId(candidateUserId),
        })
        .lean();
      if (app) {
        hasApplied = true;
        myApplicationId = app._id.toString();
        myApplicationStatus = app.status;
      }
    }

    const now = new Date();
    const isAcceptingApplications =
      job.status === JobStatus.PUBLISHED &&
      (!job.expiresAt || job.expiresAt > now) &&
      (!job.deadline || job.deadline > now);

    const card = cardList[0];
    const detail: PublicJobDetailDto = {
      ...card,
      department: job.department ?? null,
      description: job.descriptionHtml,
      descriptionPlain: job.descriptionPlain,
      responsibilities: job.responsibilitiesHtml ?? null,
      requirements: job.requirementsHtml ?? null,
      requiredSkills: job.requiredSkills ?? [],
      preferredSkills: job.preferredSkills ?? [],
      educationRequirement: job.educationRequirement ?? null,
      benefits: job.benefitsHtml ?? null,
      workingConditions: job.workingConditions ?? null,
      vacancies: job.vacancies,
      status: job.status,
      deadline: job.deadline ? job.deadline.toISOString() : null,
      deadlineTimezone: job.deadlineTimezone ?? 'Asia/Kolkata',
      applicationSettings: {
        requireResume: job.applicationSettings?.requireResume ?? true,
        requirePortfolio: job.applicationSettings?.requirePortfolio ?? false,
        requireCertificates:
          job.applicationSettings?.requireCertificates ?? false,
        externalApplyUrl: job.applicationSettings?.externalApplyUrl ?? null,
      },
      questions: questions.map((q) => ({
        id: q._id.toString(),
        prompt: q.prompt,
        type: q.type,
        options: q.options ?? [],
        required: q.required,
      })),
      hasApplied,
      myApplicationId,
      myApplicationStatus,
      isAcceptingApplications,
    };

    const [similarJobs, companyOtherJobs] = await Promise.all([
      this.hydratePublicJobCards(similarRaw, candidateUserId),
      this.hydratePublicJobCards(companyOtherRaw, candidateUserId),
    ]);

    return { job: detail, similarJobs, companyOtherJobs };
  }

  private async hydratePublicJobCards(
    jobs: Array<Job & { _id: Types.ObjectId }>,
    candidateUserId?: string,
  ): Promise<PublicJobCardDto[]> {
    if (jobs.length === 0) return [];

    const companyIds = [...new Set(jobs.map((j) => j.companyId))];
    const categoryIds = [...new Set(jobs.map((j) => j.categoryId))];
    const industryIds = jobs
      .map((j) => j.industryId)
      .filter((id): id is Types.ObjectId => Boolean(id));

    const [companies, categories, industries, savedDocs] = await Promise.all([
      this.companyModel.find({ _id: { $in: companyIds } }).lean(),
      this.categoryModel.find({ _id: { $in: categoryIds } }).lean(),
      industryIds.length
        ? this.industryModel.find({ _id: { $in: industryIds } }).lean()
        : Promise.resolve([]),
      candidateUserId && Types.ObjectId.isValid(candidateUserId)
        ? this.savedJobModel
            .find({
              candidateId: new Types.ObjectId(candidateUserId),
              jobId: { $in: jobs.map((j) => j._id) },
            })
            .lean()
        : Promise.resolve([]),
    ]);

    const companyMap = new Map(companies.map((c) => [c._id.toString(), c]));
    const categoryMap = new Map(categories.map((c) => [c._id.toString(), c.name]));
    const industryMap = new Map(industries.map((i) => [i._id.toString(), i.name]));
    const savedSet = new Set(savedDocs.map((s) => s.jobId.toString()));

    return Promise.all(
      jobs.map(async (j) => {
        const comp = companyMap.get(j.companyId.toString());
        const logoSignedUrl = comp?.logoObjectKey
          ? (
              await this.storageService.createPresignedDownloadUrl({
                objectKey: comp.logoObjectKey,
              })
            ).downloadUrl
          : null;

        const disclosed =
          !j.isSalaryHidden &&
          j.salary?.minMinor !== undefined &&
          j.salary?.maxMinor !== undefined;

        return {
          id: j._id.toString(),
          slug: j.slug,
          title: j.title,
          company: {
            id: j.companyId.toString(),
            name: comp?.name ?? 'Company',
            slug: comp?.slug ?? '',
            logoSignedUrl,
            isVerified:
              comp?.verificationStatus === CompanyVerificationStatus.APPROVED,
          },
          categoryId: j.categoryId.toString(),
          categoryName: categoryMap.get(j.categoryId.toString()) ?? null,
          industryId: j.industryId ? j.industryId.toString() : null,
          industryName: j.industryId
            ? industryMap.get(j.industryId.toString()) ?? null
            : null,
          location: j.location ?? {},
          workMode: j.workMode,
          employmentType: j.employmentType,
          experienceMinMonths: j.experienceMinMonths ?? 0,
          experienceMaxMonths: j.experienceMaxMonths ?? 0,
          salary: disclosed
            ? {
                minMinor: j.salary.minMinor!,
                maxMinor: j.salary.maxMinor!,
                currency: j.salary.currency ?? 'INR',
                payPeriod: j.salary.payPeriod ?? PayPeriod.YEARLY,
                negotiable: j.salary.negotiable ?? false,
              }
            : null,
          isSalaryDisclosed: disclosed,
          skills: [...(j.requiredSkills ?? []), ...(j.preferredSkills ?? [])],
          publishedAt: (j.publishedAt ?? new Date()).toISOString(),
          expiresAt: j.expiresAt ? j.expiresAt.toISOString() : null,
          isSaved: savedSet.has(j._id.toString()),
        };
      }),
    );
  }

  private async toEmployerDto(
    j: Job & { _id: Types.ObjectId; createdAt?: Date; updatedAt?: Date },
    questions: Array<JobQuestion & { _id: Types.ObjectId }>,
    applicantCount: number,
  ): Promise<EmployerJobDto> {
    const cards = await this.hydratePublicJobCards([j]);
    const card = cards[0];
    const hasConfiguredSalary =
      j.salary?.minMinor !== undefined || j.salary?.maxMinor !== undefined;
    return {
      ...card,
      salary: hasConfiguredSalary
        ? {
            minMinor: j.salary.minMinor ?? 0,
            maxMinor: j.salary.maxMinor ?? 0,
            currency: j.salary.currency ?? 'INR',
            payPeriod: j.salary.payPeriod ?? PayPeriod.YEARLY,
            negotiable: j.salary.negotiable ?? false,
          }
        : null,
      companyId: j.companyId.toString(),
      createdBy: j.createdBy.toString(),
      isSalaryHidden: j.isSalaryHidden,
      wizardStepCompleted: j.wizardStepCompleted ?? 1,
      department: j.department ?? null,
      description: j.descriptionHtml,
      descriptionPlain: j.descriptionPlain,
      responsibilities: j.responsibilitiesHtml ?? null,
      requirements: j.requirementsHtml ?? null,
      requiredSkills: j.requiredSkills ?? [],
      preferredSkills: j.preferredSkills ?? [],
      educationRequirement: j.educationRequirement ?? null,
      benefits: j.benefitsHtml ?? null,
      workingConditions: j.workingConditions ?? null,
      vacancies: j.vacancies,
      status: j.status,
      deadline: j.deadline ? j.deadline.toISOString() : null,
      deadlineTimezone: j.deadlineTimezone ?? 'Asia/Kolkata',
      applicationSettings: {
        requireResume: j.applicationSettings?.requireResume ?? true,
        requirePortfolio: j.applicationSettings?.requirePortfolio ?? false,
        requireCertificates:
          j.applicationSettings?.requireCertificates ?? false,
        externalApplyUrl: j.applicationSettings?.externalApplyUrl ?? null,
      },
      questions: questions.map((q) => ({
        id: q._id.toString(),
        prompt: q.prompt,
        type: q.type,
        options: q.options ?? [],
        required: q.required,
      })),
      applicantCount,
      viewsCount: j.viewsCount ?? 0,
      moderationReason: j.moderationReason ?? null,
      isAcceptingApplications: j.status === JobStatus.PUBLISHED,
      createdAt: (j.createdAt ?? new Date()).toISOString(),
      updatedAt: (j.updatedAt ?? new Date()).toISOString(),
    };
  }

  private assertJobAssignmentAccess(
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
        'You are not assigned to this job.',
      );
    }
  }

  private validateJobFields(input: {
    title?: string;
    salary?: {
      minMinor?: number;
      maxMinor?: number;
      currency?: string;
      payPeriod?: PayPeriod;
    };
    experienceMinMonths?: number;
    experienceMaxMonths?: number;
    workMode?: WorkMode;
    location?: { city?: string };
    deadline?: string | null;
    deadlineTimezone?: string | null;
  }): void {
    const fields: Record<string, string> = {};
    if (input.title !== undefined) {
      if (!isNonEmptyTrimmed(input.title)) {
        fields.title = 'Job title cannot be blank.';
      } else {
        const words = input.title.trim().toLowerCase().split(/\s+/);
        const freq = new Map<string, number>();
        for (const w of words) {
          if (w.length > 2) freq.set(w, (freq.get(w) ?? 0) + 1);
        }
        const stuffed = Array.from(freq.values()).some((c) => c >= 4);
        if (stuffed || words.length > 25) {
          fields.title = 'Avoid repetitive keyword stuffing in the job title.';
        }
      }
    }
    if (
      input.salary?.minMinor !== undefined &&
      input.salary?.maxMinor !== undefined &&
      input.salary.minMinor > input.salary.maxMinor
    ) {
      fields.salary = 'Minimum salary cannot exceed maximum salary.';
    }
    if (
      (input.salary?.minMinor !== undefined ||
        input.salary?.maxMinor !== undefined) &&
      (!input.salary.currency || !input.salary.payPeriod)
    ) {
      fields.salary =
        'Currency and pay period are required when salary range is supplied.';
    }
    if (
      input.experienceMinMonths !== undefined &&
      input.experienceMaxMonths !== undefined &&
      input.experienceMinMonths > input.experienceMaxMonths
    ) {
      fields.experience =
        'Minimum experience months cannot exceed maximum experience months.';
    }
    if (input.deadline) {
      const d = new Date(input.deadline);
      if (Number.isNaN(d.getTime()) || d <= new Date()) {
        fields.deadline = 'Deadline must be a valid future date.';
      }
      if (input.deadlineTimezone) {
        try {
          Intl.DateTimeFormat(undefined, { timeZone: input.deadlineTimezone });
        } catch {
          fields.deadlineTimezone = 'Provide a valid IANA time zone.';
        }
      }
    }
    if (Object.keys(fields).length > 0) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Please correct the highlighted fields.',
        fields,
      );
    }
  }

  private async checkQuotaOnSubmit(companyId: Types.ObjectId): Promise<void> {
    const enforceSetting = await this.settingModel
      .findOne({ key: 'quota.enforceOnJobSubmit' })
      .lean();
    if (!enforceSetting?.currentValue) return;

    const sub = await this.subscriptionModel
      .findOne({
        companyId,
        status: SubscriptionStatus.ACTIVE,
        endsAt: { $gt: new Date() },
      })
      .lean();

    if (!sub) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'An active subscription plan is required to submit jobs.',
      );
    }

    const activeCount = await this.jobModel.countDocuments({
      companyId,
      status: { $in: [JobStatus.PUBLISHED, JobStatus.PENDING] },
    });

    if (activeCount >= sub.entitlements.activeJobs) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        `Active job quota reached (${sub.entitlements.activeJobs}). Upgrade plan or close an existing job.`,
      );
    }
  }
}
