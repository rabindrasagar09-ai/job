import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import {
  ApiErrorCode,
  CompanyVerificationStatus,
  JOB_TRANSITIONS,
  JobReportDecision,
  JobReportDto,
  JobReportStatus,
  JobStatus,
  OutboxStatus,
  REPORT_TRANSITIONS,
  VERIFICATION_TRANSITIONS,
  assertTransition,
} from '@job-portal/shared';
import { AppException } from '../../common/errors/app.exception';
import { runInTransaction } from '../../common/database/transaction.helper';
import { Company, CompanyDocument } from '../../database/schemas/company.schema';
import {
  Job,
  JobDocument,
  JobStatusHistory,
  JobStatusHistoryDocument,
} from '../../database/schemas/job.schema';
import {
  JobReport,
  JobReportDocument,
  OutboxEvent,
  OutboxEventDocument,
} from '../../database/schemas/platform.schema';
import { StorageService } from '../../infrastructure/storage.service';
import { AuditService } from '../audit/audit.service';
import {
  CreateJobReportDto,
  ResolveJobReportDto,
  ReviewCompanyVerificationDto,
} from './moderation.dto';

@Injectable()
export class ModerationService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Company.name) private readonly companyModel: Model<CompanyDocument>,
    @InjectModel(Job.name) private readonly jobModel: Model<JobDocument>,
    @InjectModel(JobStatusHistory.name)
    private readonly historyModel: Model<JobStatusHistoryDocument>,
    @InjectModel(JobReport.name)
    private readonly reportModel: Model<JobReportDocument>,
    @InjectModel(OutboxEvent.name)
    private readonly outboxModel: Model<OutboxEventDocument>,
    private readonly storageService: StorageService,
    private readonly auditService: AuditService,
  ) {}

  // Company verification queue
  async listCompaniesForAdmin(
    status?: CompanyVerificationStatus,
    page = 1,
    limit = 20,
  ) {
    const filter: Record<string, unknown> = {};
    if (status) filter.verificationStatus = status;

    const skip = (page - 1) * limit;
    const [companies, total] = await Promise.all([
      this.companyModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.companyModel.countDocuments(filter),
    ]);

    return {
      items: companies.map((c) => ({
        id: c._id.toString(),
        name: c.name,
        slug: c.slug,
        officialEmail: c.officialEmail,
        phone: c.phone ?? null,
        website: c.website ?? null,
        gstinOrCin: c.gstinOrCin ?? null,
        registrationNumber: c.registrationNumber ?? null,
        verificationStatus: c.verificationStatus,
        verificationReason: c.verificationReason ?? null,
        trustedAutoApproveJobs: c.trustedAutoApproveJobs,
        verificationDocuments: (c.verificationDocuments ?? []).map((d) => ({
          id: d.id,
          label: d.label,
          filename: d.filename,
          mime: d.mime,
          size: d.size,
          uploadedAt: d.uploadedAt.toISOString(),
        })),
        createdAt: (c as unknown as { createdAt: Date }).createdAt.toISOString(),
      })),
      total,
    };
  }

  async getVerificationDocSignedUrl(companyId: string, docId: string) {
    if (!Types.ObjectId.isValid(companyId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Company not found.');
    }
    const company = await this.companyModel.findById(companyId).lean();
    if (!company) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Company not found.');
    }
    const doc = (company.verificationDocuments ?? []).find((d) => d.id === docId);
    if (!doc) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Document not found.');
    }
    return this.storageService.createPresignedDownloadUrl({
      objectKey: doc.objectKey,
      downloadFilename: doc.filename,
    });
  }

  async reviewCompanyVerification(
    companyId: string,
    adminUserId: string,
    dto: ReviewCompanyVerificationDto,
    requestId?: string,
  ) {
    if (!Types.ObjectId.isValid(companyId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Company not found.');
    }
    if (
      (dto.decision === CompanyVerificationStatus.REJECTED ||
        dto.decision === CompanyVerificationStatus.INFO_REQUESTED) &&
      !dto.reason?.trim()
    ) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Reason is required when rejecting or requesting additional information.',
        { reason: 'Provide a clear reason.' },
      );
    }

    const company = await this.companyModel.findById(companyId);
    if (!company) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Company not found.');
    }

    const oldStatus = company.verificationStatus;
    assertTransition(
      VERIFICATION_TRANSITIONS,
      oldStatus,
      dto.decision,
      'CompanyVerification',
    );

    await runInTransaction(this.connection, async (session) => {
      company.verificationStatus = dto.decision;
      company.verificationReason = dto.reason?.trim() ?? null;
      await company.save({ session });

      await this.outboxModel.create(
        [
          {
            eventType: 'company.verification_reviewed',
            aggregateType: 'Company',
            aggregateId: company._id.toString(),
            payload: {
              companyId: company._id.toString(),
              companyName: company.name,
              officialEmail: company.officialEmail,
              decision: dto.decision,
              reason: dto.reason ?? null,
            },
            status: OutboxStatus.PENDING,
            idempotencyKey: `company-verify:${company._id.toString()}:${dto.decision}:${Date.now()}`,
          },
        ],
        { session },
      );

      await this.auditService.record(
        {
          actorId: adminUserId,
          companyId: company._id,
          action: `admin.company_verification_${dto.decision}`,
          resource: 'Company',
          resourceId: company._id.toString(),
          oldState: { verificationStatus: oldStatus },
          newState: { verificationStatus: dto.decision },
          reason: dto.reason ?? null,
          requestId,
        },
        session,
      );
    });

    return {
      id: company._id.toString(),
      verificationStatus: company.verificationStatus,
      verificationReason: company.verificationReason,
    };
  }

  // Job Moderation Queue
  async listJobsForModeration(status?: JobStatus, page = 1, limit = 20) {
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;

    const skip = (page - 1) * limit;
    const [jobs, total] = await Promise.all([
      this.jobModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.jobModel.countDocuments(filter),
    ]);

    const companyIds = [...new Set(jobs.map((j) => j.companyId))];
    const companies = companyIds.length
      ? await this.companyModel.find({ _id: { $in: companyIds } }).lean()
      : [];
    const compMap = new Map(companies.map((c) => [c._id.toString(), c]));

    return {
      items: jobs.map((j) => {
        const c = compMap.get(j.companyId.toString());
        return {
          id: j._id.toString(),
          title: j.title,
          slug: j.slug,
          companyId: j.companyId.toString(),
          companyName: c?.name ?? 'Unknown',
          companyVerificationStatus: c?.verificationStatus ?? CompanyVerificationStatus.PENDING,
          status: j.status,
          workMode: j.workMode,
          employmentType: j.employmentType,
          location: j.location,
          isSalaryHidden: j.isSalaryHidden,
          salary: j.salary,
          descriptionPlain: j.descriptionPlain.slice(0, 400),
          moderationReason: j.moderationReason ?? null,
          createdAt: (j as unknown as { createdAt: Date }).createdAt.toISOString(),
        };
      }),
      total,
    };
  }

  async moderateJob(
    jobId: string,
    adminUserId: string,
    decision: 'approve' | 'reject' | 'request_changes',
    reason?: string,
    requestId?: string,
  ) {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }
    if (decision !== 'approve' && !reason?.trim()) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Reason is required when rejecting or requesting changes.',
        { reason: 'Provide a clear moderation reason.' },
      );
    }

    const job = await this.jobModel.findById(jobId);
    if (!job) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }

    const targetStatus =
      decision === 'approve'
        ? JobStatus.PUBLISHED
        : decision === 'reject'
          ? JobStatus.REJECTED
          : JobStatus.DRAFT;

    const oldStatus = job.status;
    assertTransition(JOB_TRANSITIONS, oldStatus, targetStatus, 'Job');

    await runInTransaction(this.connection, async (session) => {
      job.status = targetStatus;
      job.moderationReason = reason?.trim() ?? null;
      if (targetStatus === JobStatus.PUBLISHED && !job.publishedAt) {
        job.publishedAt = new Date();
      }
      await job.save({ session });

      await this.historyModel.create(
        [
          {
            jobId: job._id,
            companyId: job.companyId,
            fromStatus: oldStatus,
            toStatus: targetStatus,
            actorId: new Types.ObjectId(adminUserId),
            reason: reason?.trim() ?? `Moderator ${decision}`,
          },
        ],
        { session },
      );

      await this.outboxModel.create(
        [
          {
            eventType: `job.moderation_${decision}`,
            aggregateType: 'Job',
            aggregateId: job._id.toString(),
            payload: {
              jobId: job._id.toString(),
              companyId: job.companyId.toString(),
              title: job.title,
              decision,
              reason: reason ?? null,
            },
            status: OutboxStatus.PENDING,
            idempotencyKey: `job-mod:${job._id.toString()}:${decision}:${Date.now()}`,
          },
        ],
        { session },
      );

      await this.auditService.record(
        {
          actorId: adminUserId,
          companyId: job.companyId,
          action: `admin.job_${decision}`,
          resource: 'Job',
          resourceId: job._id.toString(),
          oldState: { status: oldStatus },
          newState: { status: targetStatus },
          reason: reason ?? null,
          requestId,
        },
        session,
      );
    });

    return {
      id: job._id.toString(),
      status: job.status,
      moderationReason: job.moderationReason,
    };
  }

  async getJobStatusHistoryForAdmin(jobId: string) {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }
    const rows = await this.historyModel
      .find({ jobId: new Types.ObjectId(jobId) })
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

  // Job Reports & Trust/Safety (Module 10)
  async reportJob(
    jobId: string,
    reporterUserId: string | undefined,
    dto: CreateJobReportDto,
  ) {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }
    const job = await this.jobModel.findById(jobId).lean();
    if (!job) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Job not found.');
    }

    const report = await this.reportModel.create({
      jobId: job._id,
      companyId: job.companyId,
      reporterId: reporterUserId ? new Types.ObjectId(reporterUserId) : null,
      reason: dto.reason,
      details: dto.details.trim(),
      evidenceUrls: dto.evidenceUrls ?? [],
      status: JobReportStatus.OPEN,
    });

    return {
      id: report._id.toString(),
      status: report.status,
    };
  }

  async listJobReports(
    status?: JobReportStatus,
    page = 1,
    limit = 20,
  ): Promise<{ items: JobReportDto[]; total: number }> {
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    const skip = (page - 1) * limit;

    const [reports, total] = await Promise.all([
      this.reportModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.reportModel.countDocuments(filter),
    ]);

    const jobIds = [...new Set(reports.map((r) => r.jobId))];
    const companyIds = [...new Set(reports.map((r) => r.companyId))];
    const [jobs, companies] = await Promise.all([
      jobIds.length ? this.jobModel.find({ _id: { $in: jobIds } }).lean() : [],
      companyIds.length
        ? this.companyModel.find({ _id: { $in: companyIds } }).lean()
        : [],
    ]);
    const jobMap = new Map(jobs.map((j) => [j._id.toString(), j.title]));
    const compMap = new Map(companies.map((c) => [c._id.toString(), c.name]));

    return {
      items: reports.map((r) => ({
        id: r._id.toString(),
        jobId: r.jobId.toString(),
        jobTitle: jobMap.get(r.jobId.toString()),
        companyName: compMap.get(r.companyId.toString()),
        reason: r.reason,
        details: r.details,
        evidenceUrls: r.evidenceUrls ?? [],
        status: r.status,
        decision: r.decision ?? null,
        decisionReason: r.decisionReason ?? null,
        createdAt: (r as unknown as { createdAt: Date }).createdAt.toISOString(),
      })),
      total,
    };
  }

  async resolveJobReport(
    reportId: string,
    adminUserId: string,
    dto: ResolveJobReportDto,
    requestId?: string,
  ) {
    if (!Types.ObjectId.isValid(reportId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Report not found.');
    }

    const report = await this.reportModel.findById(reportId);
    if (!report) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Report not found.');
    }

    const targetReportStatus =
      dto.decision === JobReportDecision.ESCALATE
        ? JobReportStatus.ESCALATED
        : JobReportStatus.RESOLVED;

    assertTransition(
      REPORT_TRANSITIONS,
      report.status,
      targetReportStatus,
      'JobReport',
    );

    await runInTransaction(this.connection, async (session) => {
      report.status = targetReportStatus;
      report.decision = dto.decision;
      report.decisionReason = dto.reason.trim();
      report.reviewedBy = new Types.ObjectId(adminUserId);
      report.reviewedAt = new Date();
      await report.save({ session });

      if (dto.decision === JobReportDecision.HIDE) {
        await this.jobModel.updateOne(
          { _id: report.jobId },
          {
            $set: {
              status: JobStatus.PAUSED,
              publicVisibility: false,
              moderationReason: `Hidden following trust & safety review: ${dto.reason}`,
            },
          },
          { session },
        );
      } else if (dto.decision === JobReportDecision.REQUEST_CHANGES) {
        await this.jobModel.updateOne(
          { _id: report.jobId },
          {
            $set: {
              status: JobStatus.DRAFT,
              moderationReason: dto.reason,
            },
          },
          { session },
        );
      }

      await this.auditService.record(
        {
          actorId: adminUserId,
          companyId: report.companyId,
          action: `admin.job_report_${dto.decision}`,
          resource: 'JobReport',
          resourceId: report._id.toString(),
          newState: { status: report.status, decision: dto.decision },
          reason: dto.reason,
          requestId,
        },
        session,
      );
    });

    return {
      id: report._id.toString(),
      status: report.status,
      decision: report.decision,
    };
  }
}
