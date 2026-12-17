import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Queue } from 'bullmq';
import * as crypto from 'node:crypto';
import { Connection, Model, Types } from 'mongoose';
import {
  ALLOWED_RESUME_EXTENSIONS,
  ALLOWED_RESUME_MIMES,
  ApiErrorCode,
  CompanyRole,
  FIELD_LIMITS,
  ResumeDto,
  ResumeScanStatus,
} from '@job-portal/shared';
import { AppException } from '../../common/errors/app.exception';
import { runInTransaction, tenantFilter } from '../../common/database/transaction.helper';
import { Resume, ResumeDocument } from '../../database/schemas/candidate.schema';
import { Application, ApplicationDocument } from '../../database/schemas/application.schema';
import { StorageService } from '../../infrastructure/storage.service';
import { AuditService } from '../audit/audit.service';
import { TenantContextPayload } from '../auth/decorators/auth.decorators';
import { QUEUE_NAMES } from '../workers/queues.constants';
import { CompleteResumeUploadDto, PresignResumeDto } from './resumes.dto';

@Injectable()
export class ResumesService implements OnModuleDestroy {
  private readonly scanQueue: Queue | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly storageService: StorageService,
    private readonly auditService: AuditService,
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Resume.name) private readonly resumeModel: Model<ResumeDocument>,
    @InjectModel(Application.name)
    private readonly applicationModel: Model<ApplicationDocument>,
  ) {
    const redisUrl = this.config.get<string>('REDIS_URL');
    if (redisUrl && this.config.get<string>('REDIS_ENABLED', 'true') !== 'false') {
      this.scanQueue = new Queue(QUEUE_NAMES.RESUME_SCAN, {
        connection: { url: redisUrl, enableOfflineQueue: false, lazyConnect: true },
      });
      this.scanQueue.on('error', () => undefined);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.scanQueue) {
      await this.scanQueue.close().catch(() => undefined);
    }
  }

  async presignUpload(candidateId: string, dto: PresignResumeDto) {
    const lowerName = dto.filename.toLowerCase();
    const hasAllowedExt = ALLOWED_RESUME_EXTENSIONS.some((ext) =>
      lowerName.endsWith(ext),
    );
    if (!hasAllowedExt) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        `Allowed resume extensions: ${ALLOWED_RESUME_EXTENSIONS.join(', ')}`,
      );
    }
    if (!(ALLOWED_RESUME_MIMES as readonly string[]).includes(dto.mime)) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Unsupported resume MIME type.',
      );
    }
    if (dto.size > FIELD_LIMITS.RESUME_MAX_SIZE_BYTES) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Resume exceeds maximum file size.',
      );
    }

    const ext = lowerName.slice(lowerName.lastIndexOf('.'));
    const objectKey = `quarantine/resumes/${candidateId}/${crypto.randomUUID()}${ext}`;
    const presigned = await this.storageService.createPresignedUploadUrl({
      objectKey,
      contentType: dto.mime,
      maxSizeBytes: dto.size,
    });

    return {
      objectKey,
      ...presigned,
    };
  }

  async completeUpload(
    candidateId: string,
    dto: CompleteResumeUploadDto,
    requestId?: string,
  ): Promise<ResumeDto> {
    const expectedPrefix = `quarantine/resumes/${candidateId}/`;
    if (!dto.objectKey.startsWith(expectedPrefix)) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Invalid resume object key for this candidate.',
      );
    }

    // Validate object exists and matches size bounds in private storage
    const head = await this.storageService.headObject(dto.objectKey);
    if (
      head.contentLength <= 0 ||
      head.contentLength > FIELD_LIMITS.RESUME_MAX_SIZE_BYTES
    ) {
      await this.storageService.deleteObject(dto.objectKey).catch(() => undefined);
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Uploaded file is empty or exceeds maximum allowed size.',
      );
    }

    const cid = new Types.ObjectId(candidateId);
    const existingCount = await this.resumeModel.countDocuments({
      candidateId: cid,
      deletedAt: null,
    });
    const makeDefault = dto.setAsDefault ?? existingCount === 0;

    const resume = await runInTransaction(this.connection, async (session) => {
      if (makeDefault) {
        await this.resumeModel.updateMany(
          { candidateId: cid, deletedAt: null },
          { $set: { isDefault: false } },
          { session },
        );
      }

      const [created] = await this.resumeModel.create(
        [
          {
            candidateId: cid,
            objectKey: dto.objectKey,
            filename: dto.filename.trim(),
            mime: dto.mime,
            size: head.contentLength,
            scanStatus: ResumeScanStatus.QUARANTINED,
            isDefault: makeDefault,
          },
        ],
        { session },
      );

      await this.auditService.record(
        {
          actorId: candidateId,
          action: 'resume.uploaded_quarantined',
          resource: 'Resume',
          resourceId: created._id.toString(),
          newState: { filename: created.filename, scanStatus: created.scanStatus },
          requestId,
        },
        session,
      );

      return created;
    });

    // Enqueue background malware & signature scan
    if (this.scanQueue) {
      await this.scanQueue
        .add(
          'scan-resume',
          { resumeId: resume._id.toString(), candidateId },
          { attempts: 3, backoff: { type: 'exponential', delay: 2000 } },
        )
        .catch(() => undefined);
    }

    return this.toDto(resume);
  }

  async listOwnResumes(candidateId: string): Promise<ResumeDto[]> {
    const docs = await this.resumeModel
      .find({ candidateId: new Types.ObjectId(candidateId), deletedAt: null })
      .sort({ isDefault: -1, createdAt: -1 })
      .lean();
    return docs.map((d) => this.toDto(d));
  }

  async setDefaultResume(candidateId: string, resumeId: string): Promise<ResumeDto> {
    if (!Types.ObjectId.isValid(resumeId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Resume not found.');
    }
    const cid = new Types.ObjectId(candidateId);
    const resume = await this.resumeModel.findOne({
      _id: new Types.ObjectId(resumeId),
      candidateId: cid,
      deletedAt: null,
    });
    if (!resume) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Resume not found.');
    }

    await runInTransaction(this.connection, async (session) => {
      await this.resumeModel.updateMany(
        { candidateId: cid, deletedAt: null },
        { $set: { isDefault: false } },
        { session },
      );
      resume.isDefault = true;
      await resume.save({ session });
    });

    return this.toDto(resume);
  }

  async deleteOwnResume(
    candidateId: string,
    resumeId: string,
    requestId?: string,
  ) {
    if (!Types.ObjectId.isValid(resumeId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Resume not found.');
    }
    const cid = new Types.ObjectId(candidateId);
    const resume = await this.resumeModel.findOne({
      _id: new Types.ObjectId(resumeId),
      candidateId: cid,
      deletedAt: null,
    });
    if (!resume) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Resume not found.');
    }

    // Preserve if referenced by an application or legal hold; otherwise delete object
    const referencedCount = await this.applicationModel.countDocuments({
      resumeId: resume._id,
    });

    resume.deletedAt = new Date();
    resume.isDefault = false;
    await resume.save();

    if (referencedCount === 0 && !resume.legalHold) {
      await this.storageService.deleteObject(resume.objectKey).catch(() => undefined);
    }

    await this.auditService.record({
      actorId: candidateId,
      action: 'resume.deleted',
      resource: 'Resume',
      resourceId: resume._id.toString(),
      newState: { softDeleted: true, retainedForApplication: referencedCount > 0 },
      requestId,
    });

    return { deleted: true };
  }

  async getSignedDownloadForCandidate(candidateId: string, resumeId: string) {
    if (!Types.ObjectId.isValid(resumeId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Resume not found.');
    }
    const resume = await this.resumeModel
      .findOne({
        _id: new Types.ObjectId(resumeId),
        candidateId: new Types.ObjectId(candidateId),
        deletedAt: null,
      })
      .lean();
    if (!resume) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Resume not found.');
    }
    if (resume.scanStatus !== ResumeScanStatus.CLEAN) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        `Resume cannot be downloaded while scan status is "${resume.scanStatus}".`,
      );
    }
    return this.storageService.createPresignedDownloadUrl({
      objectKey: resume.objectKey,
      downloadFilename: resume.filename,
    });
  }

  async getSignedDownloadForEmployerApplication(
    tenant: TenantContextPayload,
    applicationId: string,
  ) {
    if (!Types.ObjectId.isValid(applicationId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Application not found.');
    }
    const app = await this.applicationModel
      .findOne(
        tenantFilter(tenant.companyId, {
          _id: new Types.ObjectId(applicationId),
        }),
      )
      .lean();
    if (!app) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Application not found.');
    }

    if (
      (tenant.role === CompanyRole.RECRUITER ||
        tenant.role === CompanyRole.VIEWER) &&
      tenant.assignedJobIds.length > 0 &&
      !tenant.assignedJobIds.some((id) => id.equals(app.jobId))
    ) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'You do not have access to this job application.',
      );
    }

    const resume = await this.resumeModel.findById(app.resumeId).lean();
    if (!resume || resume.scanStatus !== ResumeScanStatus.CLEAN) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Resume is unavailable or did not pass security scan.',
      );
    }

    return this.storageService.createPresignedDownloadUrl({
      objectKey: resume.objectKey,
      downloadFilename: resume.filename,
    });
  }

  private toDto(r: Resume & { _id: Types.ObjectId; createdAt?: Date }): ResumeDto {
    return {
      id: r._id.toString(),
      filename: r.filename,
      mime: r.mime,
      size: r.size,
      scanStatus: r.scanStatus,
      isDefault: r.isDefault,
      createdAt: (r.createdAt ?? new Date()).toISOString(),
    };
  }
}
