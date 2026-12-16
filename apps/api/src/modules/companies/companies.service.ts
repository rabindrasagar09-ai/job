import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import * as crypto from 'node:crypto';
import {
  ALLOWED_IMAGE_MIMES,
  ALLOWED_VERIFICATION_MIMES,
  ApiErrorCode,
  CompanyPermission,
  CompanyRole,
  CompanyVerificationStatus,
  EmployerCompanyDto,
  FIELD_LIMITS,
  JobStatus,
  MembershipStatus,
  OutboxStatus,
  PublicCompanyDto,
  VERIFICATION_TRANSITIONS,
  assertTransition,
} from '@job-portal/shared';
import { AppException } from '../../common/errors/app.exception';
import { runInTransaction } from '../../common/database/transaction.helper';
import { normalizeEmail, slugify } from '../../common/utils/sanitize.util';
import {
  Company,
  CompanyDocument,
  CompanyMembership,
  CompanyMembershipDocument,
} from '../../database/schemas/company.schema';
import { Job, JobDocument } from '../../database/schemas/job.schema';
import { Industry, IndustryDocument } from '../../database/schemas/taxonomy.schema';
import { User, UserDocument, UserSession, UserSessionDocument } from '../../database/schemas/user.schema';
import { OutboxEvent, OutboxEventDocument } from '../../database/schemas/platform.schema';
import { StorageService } from '../../infrastructure/storage.service';
import { AuditService } from '../audit/audit.service';
import {
  AttachMediaDto,
  AttachVerificationDocDto,
  CreateCompanyDto,
  PresignCompanyAssetDto,
  UpdateCompanyDto,
} from './companies.dto';

@Injectable()
export class CompaniesService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Company.name) private readonly companyModel: Model<CompanyDocument>,
    @InjectModel(CompanyMembership.name)
    private readonly membershipModel: Model<CompanyMembershipDocument>,
    @InjectModel(UserSession.name)
    private readonly sessionModel: Model<UserSessionDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Job.name) private readonly jobModel: Model<JobDocument>,
    @InjectModel(Industry.name)
    private readonly industryModel: Model<IndustryDocument>,
    @InjectModel(OutboxEvent.name)
    private readonly outboxModel: Model<OutboxEventDocument>,
    private readonly storageService: StorageService,
    private readonly auditService: AuditService,
  ) {}

  async createCompany(
    userId: string,
    sessionId: string,
    dto: CreateCompanyDto,
    requestId?: string,
  ): Promise<EmployerCompanyDto> {
    const user = await this.userModel.findById(userId).lean();
    if (!user || !user.emailVerified) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'An active, email-verified employer account is required.',
      );
    }

    const baseSlug = slugify(dto.name) || 'company';
    const uniqueSuffix = crypto.randomBytes(3).toString('hex');
    const slug = `${baseSlug}-${uniqueSuffix}`;
    const officialEmail = normalizeEmail(dto.officialEmail);

    const company = await runInTransaction(this.connection, async (session) => {
      const [created] = await this.companyModel.create(
        [
          {
            name: dto.name.trim(),
            slug,
            officialEmail,
            phone: dto.phone ?? null,
            website: dto.website ?? null,
            industryId: dto.industryId
              ? new Types.ObjectId(dto.industryId)
              : null,
            size: dto.size ?? null,
            address: dto.address ?? {},
            about: dto.about?.trim() ?? null,
            gstinOrCin: dto.gstinOrCin?.trim() ?? null,
            registrationNumber: dto.registrationNumber?.trim() ?? null,
            verificationStatus: CompanyVerificationStatus.PENDING,
          },
        ],
        { session },
      );

      await this.membershipModel.create(
        [
          {
            companyId: created._id,
            userId: new Types.ObjectId(userId),
            role: CompanyRole.OWNER,
            status: MembershipStatus.ACTIVE,
            permissions: Object.values(CompanyPermission),
            assignedJobIds: [],
          },
        ],
        { session },
      );

      await this.sessionModel.updateOne(
        { _id: new Types.ObjectId(sessionId) },
        { $set: { activeCompanyId: created._id } },
        { session },
      );

      await this.outboxModel.create(
        [
          {
            eventType: 'company.created_pending_verification',
            aggregateType: 'Company',
            aggregateId: created._id.toString(),
            payload: {
              companyId: created._id.toString(),
              companyName: created.name,
              ownerUserId: userId,
            },
            status: OutboxStatus.PENDING,
            idempotencyKey: `company-created:${created._id.toString()}`,
          },
        ],
        { session },
      );

      await this.auditService.record(
        {
          actorId: userId,
          actorEmail: user.email,
          companyId: created._id,
          action: 'company.created',
          resource: 'Company',
          resourceId: created._id.toString(),
          newState: {
            name: created.name,
            verificationStatus: created.verificationStatus,
          },
          requestId,
        },
        session,
      );

      return created;
    });

    return this.toEmployerDto(company);
  }

  async getMyCompanies(userId: string): Promise<EmployerCompanyDto[]> {
    const memberships = await this.membershipModel
      .find({
        userId: new Types.ObjectId(userId),
        status: MembershipStatus.ACTIVE,
      })
      .lean();
    if (memberships.length === 0) return [];
    const companyIds = memberships.map((m) => m.companyId);
    const companies = await this.companyModel
      .find({ _id: { $in: companyIds } })
      .sort({ createdAt: -1 });
    return Promise.all(companies.map((c) => this.toEmployerDto(c)));
  }

  async getCompanyForTenant(companyId: Types.ObjectId): Promise<EmployerCompanyDto> {
    const company = await this.companyModel.findOne({ _id: companyId });
    if (!company) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Company not found.');
    }
    return this.toEmployerDto(company);
  }

  async updateCompany(
    companyId: Types.ObjectId,
    actorId: string,
    dto: UpdateCompanyDto,
    requestId?: string,
  ): Promise<EmployerCompanyDto> {
    const company = await this.companyModel.findOne({ _id: companyId });
    if (!company) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Company not found.');
    }

    const oldState = {
      name: company.name,
      officialEmail: company.officialEmail,
      gstinOrCin: company.gstinOrCin,
    };

    if (dto.name !== undefined) company.name = dto.name.trim();
    if (dto.officialEmail !== undefined) {
      const normalized = normalizeEmail(dto.officialEmail);
      if (normalized !== company.officialEmail) {
        company.officialEmail = normalized;
        company.officialEmailVerified = false;
      }
    }
    if (dto.phone !== undefined) company.phone = dto.phone;
    if (dto.website !== undefined) company.website = dto.website;
    if (dto.industryId !== undefined) {
      company.industryId = dto.industryId
        ? new Types.ObjectId(dto.industryId)
        : null;
    }
    if (dto.size !== undefined) company.size = dto.size;
    if (dto.address !== undefined) company.address = dto.address;
    if (dto.about !== undefined) company.about = dto.about.trim();
    if (dto.gstinOrCin !== undefined) company.gstinOrCin = dto.gstinOrCin.trim();
    if (dto.registrationNumber !== undefined) {
      company.registrationNumber = dto.registrationNumber.trim();
    }

    await company.save();

    await this.auditService.record({
      actorId,
      companyId,
      action: 'company.updated',
      resource: 'Company',
      resourceId: company._id.toString(),
      oldState,
      newState: {
        name: company.name,
        officialEmail: company.officialEmail,
        gstinOrCin: company.gstinOrCin,
      },
      requestId,
    });

    return this.toEmployerDto(company);
  }

  async presignAssetUpload(
    companyId: Types.ObjectId,
    dto: PresignCompanyAssetDto,
  ) {
    if (dto.assetType === 'verification_doc') {
      if (
        !(ALLOWED_VERIFICATION_MIMES as readonly string[]).includes(dto.mime)
      ) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Unsupported verification document format.',
        );
      }
    } else {
      if (!(ALLOWED_IMAGE_MIMES as readonly string[]).includes(dto.mime)) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Unsupported image format. Use PNG, JPEG, or WebP.',
        );
      }
      if (dto.size > FIELD_LIMITS.LOGO_MAX_SIZE_BYTES) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Logo/banner exceeds maximum allowed size.',
        );
      }
    }

    const safeExt = dto.filename.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'bin';
    const objectKey = `companies/${companyId.toString()}/${dto.assetType}/${crypto.randomUUID()}.${safeExt}`;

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

  async attachMedia(
    companyId: Types.ObjectId,
    actorId: string,
    dto: AttachMediaDto,
  ): Promise<EmployerCompanyDto> {
    if (!dto.objectKey.startsWith(`companies/${companyId.toString()}/`)) {
      throw new AppException(ApiErrorCode.FORBIDDEN, 'Invalid object key scope.');
    }

    const company = await this.companyModel.findOne({ _id: companyId });
    if (!company) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Company not found.');
    }

    if (dto.assetType === 'logo') company.logoObjectKey = dto.objectKey;
    if (dto.assetType === 'banner') company.bannerObjectKey = dto.objectKey;
    await company.save();

    await this.auditService.record({
      actorId,
      companyId,
      action: `company.${dto.assetType}_updated`,
      resource: 'Company',
      resourceId: company._id.toString(),
    });

    return this.toEmployerDto(company);
  }

  async attachVerificationDoc(
    companyId: Types.ObjectId,
    actorId: string,
    dto: AttachVerificationDocDto,
  ): Promise<EmployerCompanyDto> {
    if (
      !dto.objectKey.startsWith(
        `companies/${companyId.toString()}/verification_doc/`,
      )
    ) {
      throw new AppException(ApiErrorCode.FORBIDDEN, 'Invalid verification object key.');
    }

    const company = await this.companyModel.findOne({ _id: companyId });
    if (!company) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Company not found.');
    }

    company.verificationDocuments.push({
      id: crypto.randomUUID(),
      label: dto.label.trim(),
      objectKey: dto.objectKey,
      filename: dto.filename,
      mime: dto.mime,
      size: dto.size,
      scanStatus: 'clean',
      uploadedAt: new Date(),
    });

    await company.save();

    await this.auditService.record({
      actorId,
      companyId,
      action: 'company.verification_doc_uploaded',
      resource: 'Company',
      resourceId: company._id.toString(),
      newState: { label: dto.label, filename: dto.filename },
    });

    return this.toEmployerDto(company);
  }

  async submitVerification(
    companyId: Types.ObjectId,
    actorId: string,
    requestId?: string,
  ): Promise<EmployerCompanyDto> {
    const company = await this.companyModel.findOne({ _id: companyId });
    if (!company) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Company not found.');
    }

    if (
      !company.gstinOrCin &&
      !company.registrationNumber &&
      company.verificationDocuments.length === 0
    ) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Please provide a registration identifier (GSTIN/CIN) or upload at least one verification document.',
      );
    }

    const oldStatus = company.verificationStatus;
    if (oldStatus !== CompanyVerificationStatus.PENDING) {
      assertTransition(
        VERIFICATION_TRANSITIONS,
        oldStatus,
        CompanyVerificationStatus.PENDING,
        'CompanyVerification',
      );
      company.verificationStatus = CompanyVerificationStatus.PENDING;
      company.verificationReason = null;
      await company.save();
    }

    await this.outboxModel.create({
      eventType: 'company.verification_submitted',
      aggregateType: 'Company',
      aggregateId: company._id.toString(),
      payload: {
        companyId: company._id.toString(),
        companyName: company.name,
      },
      status: OutboxStatus.PENDING,
      idempotencyKey: `company-verify-submit:${company._id.toString()}:${Date.now()}`,
    });

    await this.auditService.record({
      actorId,
      companyId,
      action: 'company.verification_submitted',
      resource: 'Company',
      resourceId: company._id.toString(),
      oldState: { verificationStatus: oldStatus },
      newState: { verificationStatus: company.verificationStatus },
      requestId,
    });

    return this.toEmployerDto(company);
  }

  // Public directory — strictly verified/public companies & allowlisted fields only
  async listPublicCompanies(params: {
    q?: string;
    industryId?: string;
    page: number;
    limit: number;
  }): Promise<{ items: PublicCompanyDto[]; total: number }> {
    const filter: Record<string, unknown> = {
      verificationStatus: CompanyVerificationStatus.APPROVED,
      isSuspended: false,
    };

    if (params.q && params.q.trim()) {
      const escaped = params.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.name = { $regex: escaped, $options: 'i' };
    }
    if (params.industryId && Types.ObjectId.isValid(params.industryId)) {
      filter.industryId = new Types.ObjectId(params.industryId);
    }

    const skip = (params.page - 1) * params.limit;
    const [companies, total] = await Promise.all([
      this.companyModel
        .find(filter)
        .sort({ name: 1 })
        .skip(skip)
        .limit(params.limit)
        .lean(),
      this.companyModel.countDocuments(filter),
    ]);

    const industryIds = companies
      .map((c) => c.industryId)
      .filter((id): id is Types.ObjectId => Boolean(id));
    const industries = industryIds.length
      ? await this.industryModel.find({ _id: { $in: industryIds } }).lean()
      : [];
    const indMap = new Map(industries.map((i) => [i._id.toString(), i.name]));

    const items = await Promise.all(
      companies.map(async (c) => {
        const openJobsCount = await this.jobModel.countDocuments({
          companyId: c._id,
          status: JobStatus.PUBLISHED,
          publicVisibility: true,
          $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
        });
        return this.toPublicDto(
          c,
          c.industryId ? indMap.get(c.industryId.toString()) ?? null : null,
          openJobsCount,
        );
      }),
    );

    return { items, total };
  }

  async getPublicCompanyBySlug(slug: string): Promise<PublicCompanyDto> {
    const company = await this.companyModel
      .findOne({
        slug: slug.toLowerCase().trim(),
        isSuspended: false,
        verificationStatus: CompanyVerificationStatus.APPROVED,
      })
      .lean();

    if (!company) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Company not found.');
    }

    let industryName: string | null = null;
    if (company.industryId) {
      const ind = await this.industryModel.findById(company.industryId).lean();
      industryName = ind?.name ?? null;
    }

    const openJobsCount = await this.jobModel.countDocuments({
      companyId: company._id,
      status: JobStatus.PUBLISHED,
      publicVisibility: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
    });

    return this.toPublicDto(company, industryName, openJobsCount);
  }

  private async toPublicDto(
    c: Company & { _id: Types.ObjectId },
    industryName: string | null,
    openJobsCount: number,
  ): Promise<PublicCompanyDto> {
    const logoSignedUrl = c.logoObjectKey
      ? (
          await this.storageService.createPresignedDownloadUrl({
            objectKey: c.logoObjectKey,
          })
        ).downloadUrl
      : null;

    const bannerSignedUrl = c.bannerObjectKey
      ? (
          await this.storageService.createPresignedDownloadUrl({
            objectKey: c.bannerObjectKey,
          })
        ).downloadUrl
      : null;

    return {
      id: c._id.toString(),
      name: c.name,
      slug: c.slug,
      industryId: c.industryId ? c.industryId.toString() : null,
      industryName,
      size: c.size ?? null,
      website: c.website ?? null,
      location: c.address
        ? {
            city: c.address.city,
            state: c.address.state,
            country: c.address.country,
          }
        : null,
      about: c.about ?? null,
      logoSignedUrl,
      bannerSignedUrl,
      verificationStatus: c.verificationStatus,
      isVerified: c.verificationStatus === CompanyVerificationStatus.APPROVED,
      openJobsCount,
    };
  }

  private async toEmployerDto(
    company: CompanyDocument,
  ): Promise<EmployerCompanyDto> {
    let industryName: string | null = null;
    if (company.industryId) {
      const ind = await this.industryModel.findById(company.industryId).lean();
      industryName = ind?.name ?? null;
    }
    const pub = await this.toPublicDto(company, industryName, 0);
    return {
      ...pub,
      officialEmail: company.officialEmail,
      phone: company.phone ?? null,
      registrationNumber: company.registrationNumber ?? null,
      gstinOrCin: company.gstinOrCin ?? null,
      address: company.address ?? null,
      verificationNotes: company.verificationReason ?? null,
      verificationDocuments: (company.verificationDocuments ?? []).map((d) => ({
        id: d.id,
        label: d.label,
        filename: d.filename,
        mime: d.mime,
        size: d.size,
        uploadedAt: d.uploadedAt.toISOString(),
      })),
      createdAt: (company as unknown as { createdAt: Date }).createdAt.toISOString(),
      updatedAt: (company as unknown as { updatedAt: Date }).updatedAt.toISOString(),
    };
  }
}
