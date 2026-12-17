import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import {
  ACCOUNT_TRANSITIONS,
  AccountStatus,
  ApiErrorCode,
  ApplicationStatus,
  CompanyVerificationStatus,
  JobReportStatus,
  JobStatus,
  LegalDocType,
  OWNER_DECISION_DEFAULTS,
  OutboxStatus,
  PaymentStatus,
  assertTransition,
} from '@job-portal/shared';
import { AppException } from '../../common/errors/app.exception';
import { runInTransaction, tenantFilter } from '../../common/database/transaction.helper';
import { slugify } from '../../common/utils/sanitize.util';
import {
  User,
  UserDocument,
  UserSession,
  UserSessionDocument,
} from '../../database/schemas/user.schema';
import { Company, CompanyDocument } from '../../database/schemas/company.schema';
import { Job, JobDocument } from '../../database/schemas/job.schema';
import {
  Application,
  ApplicationDocument,
  Interview,
  InterviewDocument,
} from '../../database/schemas/application.schema';
import {
  Category,
  CategoryDocument,
  Industry,
  IndustryDocument,
  Skill,
  SkillDocument,
} from '../../database/schemas/taxonomy.schema';
import {
  Coupon,
  CouponDocument,
  Payment,
  PaymentDocument,
  Plan,
  PlanDocument,
} from '../../database/schemas/billing.schema';
import {
  JobReport,
  JobReportDocument,
  LegalDocument,
  LegalDocumentModel,
  NotificationTemplate,
  NotificationTemplateDocument,
  OutboxEvent,
  OutboxEventDocument,
  PlatformSetting,
  PlatformSettingDocument,
} from '../../database/schemas/platform.schema';
import { CacheService } from '../../infrastructure/cache.service';
import { CaptchaService } from '../../infrastructure/captcha.service';
import { AuditService } from '../audit/audit.service';
import { TenantContextPayload } from '../auth/decorators/auth.decorators';
import {
  ContactSubmissionDto,
  UpdatePlatformSettingDto,
  UpdateUserStatusDto,
  UpsertCouponDto,
  UpsertLegalDocDto,
  UpsertNotificationTemplateDto,
  UpsertPlanDto,
  UpsertTaxonomyDto,
} from './admin.dto';

@Injectable()
export class AdminService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(UserSession.name)
    private readonly sessionModel: Model<UserSessionDocument>,
    @InjectModel(Company.name) private readonly companyModel: Model<CompanyDocument>,
    @InjectModel(Job.name) private readonly jobModel: Model<JobDocument>,
    @InjectModel(Application.name)
    private readonly appModel: Model<ApplicationDocument>,
    @InjectModel(Interview.name)
    private readonly interviewModel: Model<InterviewDocument>,
    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,
    @InjectModel(Industry.name)
    private readonly industryModel: Model<IndustryDocument>,
    @InjectModel(Skill.name) private readonly skillModel: Model<SkillDocument>,
    @InjectModel(Plan.name) private readonly planModel: Model<PlanDocument>,
    @InjectModel(Coupon.name) private readonly couponModel: Model<CouponDocument>,
    @InjectModel(Payment.name) private readonly paymentModel: Model<PaymentDocument>,
    @InjectModel(JobReport.name)
    private readonly reportModel: Model<JobReportDocument>,
    @InjectModel(PlatformSetting.name)
    private readonly settingModel: Model<PlatformSettingDocument>,
    @InjectModel(LegalDocument.name)
    private readonly legalModel: Model<LegalDocumentModel>,
    @InjectModel(NotificationTemplate.name)
    private readonly templateModel: Model<NotificationTemplateDocument>,
    @InjectModel(OutboxEvent.name)
    private readonly outboxModel: Model<OutboxEventDocument>,
    private readonly captchaService: CaptchaService,
    private readonly auditService: AuditService,
    private readonly cacheService: CacheService,
  ) {}

  // Platform KPIs (Module 12 & 15)
  async getAdminDashboard() {
    const [
      totalUsers,
      totalCompanies,
      pendingVerifications,
      pendingJobs,
      publishedJobs,
      openReports,
      totalApplications,
      succeededPaymentsCount,
    ] = await Promise.all([
      this.userModel.countDocuments(),
      this.companyModel.countDocuments(),
      this.companyModel.countDocuments({
        verificationStatus: CompanyVerificationStatus.PENDING,
      }),
      this.jobModel.countDocuments({ status: JobStatus.PENDING }),
      this.jobModel.countDocuments({ status: JobStatus.PUBLISHED }),
      this.reportModel.countDocuments({
        status: { $in: [JobReportStatus.OPEN, JobReportStatus.UNDER_REVIEW] },
      }),
      this.appModel.countDocuments(),
      this.paymentModel.countDocuments({ status: PaymentStatus.SUCCEEDED }),
    ]);

    return {
      totalUsers,
      totalCompanies,
      pendingVerifications,
      pendingJobs,
      publishedJobs,
      openReports,
      totalApplications,
      succeededPaymentsCount,
    };
  }

  // Employer real authorized analytics (Module 15)
  async getEmployerDashboardMetrics(tenant: TenantContextPayload) {
    const [jobs, totalApps, shortlistedCount, hiredCount, upcomingInterviews, firstApps] =
      await Promise.all([
        this.jobModel
          .find(tenantFilter(tenant.companyId))
          .select('status viewsCount publishedAt createdAt')
          .lean(),
        this.appModel.countDocuments(tenantFilter(tenant.companyId)),
        this.appModel.countDocuments(
          tenantFilter(tenant.companyId, {
            status: ApplicationStatus.SHORTLISTED,
          }),
        ),
        this.appModel.countDocuments(
          tenantFilter(tenant.companyId, { status: ApplicationStatus.HIRED }),
        ),
        this.interviewModel.countDocuments(
          tenantFilter(tenant.companyId, {
            startAt: { $gte: new Date() },
            status: { $in: ['scheduled', 'rescheduled'] },
          }),
        ),
        this.appModel.aggregate<{ _id: Types.ObjectId; firstAppAt: Date }>([
          { $match: { companyId: new Types.ObjectId(tenant.companyId) } },
          { $group: { _id: '$jobId', firstAppAt: { $min: '$createdAt' } } },
        ]),
      ]);

    const byState: Record<string, number> = {};
    const jobStartMap = new Map<string, Date>();
    let totalViews = 0;
    for (const j of jobs) {
      byState[j.status] = (byState[j.status] ?? 0) + 1;
      totalViews += j.viewsCount ?? 0;
      const jobRecord = j as typeof j & { createdAt?: Date };
      const baseline = j.publishedAt ?? jobRecord.createdAt;
      if (baseline) {
        jobStartMap.set(j._id.toString(), new Date(baseline));
      }
    }

    const deltasHours: number[] = [];
    for (const row of firstApps) {
      const start = jobStartMap.get(row._id.toString());
      if (start && row.firstAppAt) {
        const diffHours = Math.max(
          0,
          (new Date(row.firstAppAt).getTime() - start.getTime()) / (1000 * 60 * 60),
        );
        deltasHours.push(diffHours);
      }
    }

    const timeToFirstApplicationHours =
      deltasHours.length > 0
        ? Math.round(
            (deltasHours.reduce((sum, h) => sum + h, 0) / deltasHours.length) * 10,
          ) / 10
        : null;

    return {
      jobsByState: byState,
      totalJobs: jobs.length,
      totalJobViews: totalViews,
      totalApplications: totalApps,
      shortlistedCount,
      hiredCount,
      upcomingInterviews,
      timeToFirstApplicationHours,
    };
  }

  // User search & suspend/reactivate (Module 12)
  async listUsers(q?: string, status?: AccountStatus, page = 1, limit = 20) {
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    if (q?.trim()) {
      const esc = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: esc, $options: 'i' } },
        { emailNormalized: { $regex: esc, $options: 'i' } },
      ];
    }

    const skip = (page - 1) * limit;
    const [users, total] = await Promise.all([
      this.userModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.userModel.countDocuments(filter),
    ]);

    return {
      items: users.map((u) => ({
        id: u._id.toString(),
        name: u.name,
        email: u.email,
        platformRole: u.platformRole,
        status: u.status,
        emailVerified: u.emailVerified,
        phoneVerified: u.phoneVerified,
        statusReason: u.statusReason ?? null,
        createdAt: (u as unknown as { createdAt: Date }).createdAt.toISOString(),
      })),
      total,
    };
  }

  async updateUserStatus(
    targetUserId: string,
    adminUserId: string,
    dto: UpdateUserStatusDto,
    requestId?: string,
  ) {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.');
    }
    if (targetUserId === adminUserId && dto.status !== AccountStatus.ACTIVE) {
      throw new AppException(
        ApiErrorCode.CONFLICT,
        'Administrators cannot suspend their own active account.',
      );
    }

    const user = await this.userModel.findById(targetUserId);
    if (!user) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.');
    }

    const oldStatus = user.status;
    assertTransition(ACCOUNT_TRANSITIONS, oldStatus, dto.status, 'Account');

    await runInTransaction(this.connection, async (session) => {
      user.status = dto.status;
      user.statusReason = dto.reason.trim();
      await user.save({ session });

      if (dto.status !== AccountStatus.ACTIVE) {
        await this.sessionModel.updateMany(
          { userId: user._id, revokedAt: null },
          {
            $set: {
              revokedAt: new Date(),
              revokeReason: `admin_status_${dto.status}`,
            },
          },
          { session },
        );
      }

      await this.auditService.record(
        {
          actorId: adminUserId,
          action: `admin.user_status_${dto.status}`,
          resource: 'User',
          resourceId: user._id.toString(),
          oldState: { status: oldStatus },
          newState: { status: dto.status },
          reason: dto.reason,
          requestId,
        },
        session,
      );
    });

    return {
      id: user._id.toString(),
      status: user.status,
      statusReason: user.statusReason,
    };
  }

  // Taxonomy CRUD (Categories, Industries, Skills)
  async listPublicTaxonomy() {
    const cacheKey = 'public:taxonomy';
    const cached = await this.cacheService.getJson<{
      categories: Array<{
        id: string;
        name: string;
        slug: string;
        description: string | null;
        parentId: string | null;
        active: boolean;
      }>;
      industries: Array<{
        id: string;
        name: string;
        slug: string;
        description: string | null;
        active: boolean;
      }>;
      skills: Array<{
        id: string;
        name: string;
        slug: string;
        category: string | null;
        active: boolean;
      }>;
    }>(cacheKey);
    if (cached) return cached;

    const [categories, industries, skills] = await Promise.all([
      this.categoryModel.find({ active: true }).sort({ name: 1 }).lean(),
      this.industryModel.find({ active: true }).sort({ name: 1 }).lean(),
      this.skillModel.find({ active: true }).sort({ name: 1 }).limit(200).lean(),
    ]);

    const result = {
      categories: categories.map((c) => ({
        id: c._id.toString(),
        name: c.name,
        slug: c.slug,
        description: c.description ?? null,
        parentId: c.parentId ? c.parentId.toString() : null,
        active: c.active,
      })),
      industries: industries.map((i) => ({
        id: i._id.toString(),
        name: i.name,
        slug: i.slug,
        description: i.description ?? null,
        active: i.active,
      })),
      skills: skills.map((s) => ({
        id: s._id.toString(),
        name: s.name,
        slug: s.slug,
        category: s.category ?? null,
        active: s.active,
      })),
    };
    await this.cacheService.setJson(cacheKey, result, 300);
    return result;
  }

  async getPublicCategoryBySlug(slug: string) {
    const cat = await this.categoryModel
      .findOne({ slug: slug.toLowerCase().trim(), active: true })
      .lean();
    if (!cat) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Category not found.');
    }
    return {
      id: cat._id.toString(),
      name: cat.name,
      slug: cat.slug,
      description: cat.description ?? null,
      parentId: cat.parentId ? cat.parentId.toString() : null,
      active: cat.active,
    };
  }

  async listAllTaxonomy(kind: 'categories' | 'industries' | 'skills') {
    if (kind === 'categories') {
      const rows = await this.categoryModel.find().sort({ name: 1 }).lean();
      return rows.map((r) => ({
        id: r._id.toString(),
        name: r.name,
        slug: r.slug,
        description: r.description ?? null,
        parentId: r.parentId ? r.parentId.toString() : null,
        active: r.active,
      }));
    }
    if (kind === 'industries') {
      const rows = await this.industryModel.find().sort({ name: 1 }).lean();
      return rows.map((r) => ({
        id: r._id.toString(),
        name: r.name,
        slug: r.slug,
        description: r.description ?? null,
        active: r.active,
      }));
    }
    const rows = await this.skillModel.find().sort({ name: 1 }).lean();
    return rows.map((r) => ({
      id: r._id.toString(),
      name: r.name,
      slug: r.slug,
      category: r.category ?? null,
      active: r.active,
    }));
  }

  async upsertTaxonomy(
    kind: 'categories' | 'industries' | 'skills',
    id: string | null,
    dto: UpsertTaxonomyDto,
    adminUserId: string,
  ) {
    const slug = slugify(dto.name);
    if (!slug) {
      throw new AppException(ApiErrorCode.VALIDATION_ERROR, 'Invalid name.');
    }

    let docId: string;
    if (kind === 'categories') {
      const payload = {
        name: dto.name.trim(),
        slug,
        description: dto.description?.trim() ?? null,
        parentId: dto.parentId ? new Types.ObjectId(dto.parentId) : null,
        active: dto.active ?? true,
      };
      const doc = id
        ? await this.categoryModel.findByIdAndUpdate(id, payload, { new: true })
        : await this.categoryModel.create(payload);
      if (!doc) throw new AppException(ApiErrorCode.NOT_FOUND, 'Category not found.');
      docId = doc._id.toString();
    } else if (kind === 'industries') {
      const payload = {
        name: dto.name.trim(),
        slug,
        description: dto.description?.trim() ?? null,
        active: dto.active ?? true,
      };
      const doc = id
        ? await this.industryModel.findByIdAndUpdate(id, payload, { new: true })
        : await this.industryModel.create(payload);
      if (!doc) throw new AppException(ApiErrorCode.NOT_FOUND, 'Industry not found.');
      docId = doc._id.toString();
    } else {
      const payload = {
        name: dto.name.trim(),
        nameNormalized: dto.name.trim().toLowerCase(),
        slug,
        category: dto.category?.trim() ?? null,
        active: dto.active ?? true,
      };
      const doc = id
        ? await this.skillModel.findByIdAndUpdate(id, payload, { new: true })
        : await this.skillModel.create(payload);
      if (!doc) throw new AppException(ApiErrorCode.NOT_FOUND, 'Skill not found.');
      docId = doc._id.toString();
    }

    await this.cacheService.del('public:taxonomy');

    await this.auditService.record({
      actorId: adminUserId,
      action: `admin.taxonomy_${id ? 'updated' : 'created'}`,
      resource: kind,
      resourceId: docId,
      newState: dto,
    });

    return { id: docId, slug, name: dto.name.trim(), active: dto.active ?? true };
  }

  // Plans, Coupons & Payments Reconciliation (Admin)
  async listAllPlans() {
    const rows = await this.planModel.find().sort({ priceMinor: 1 }).lean();
    return rows.map((p) => ({
      id: p._id.toString(),
      code: p.code,
      name: p.name,
      description: p.description,
      priceMinor: p.priceMinor,
      currency: p.currency,
      interval: p.interval,
      limits: p.limits,
      features: p.features,
      active: p.active,
      isIllustrativePlaceholder: p.isIllustrativePlaceholder,
    }));
  }

  async upsertPlan(id: string | null, dto: UpsertPlanDto, adminUserId: string) {
    const payload = {
      code: dto.code.toLowerCase().trim(),
      name: dto.name.trim(),
      description: dto.description.trim(),
      priceMinor: dto.priceMinor,
      currency: dto.currency.toUpperCase().trim(),
      interval: dto.interval,
      limits: {
        activeJobs: dto.activeJobs,
        totalJobPosts: dto.totalJobPosts,
        featuredCredits: dto.featuredCredits,
        teamMembers: dto.teamMembers,
      },
      features: dto.features,
      active: dto.active,
      isIllustrativePlaceholder: false,
    };

    const doc = id
      ? await this.planModel.findByIdAndUpdate(id, payload, { new: true })
      : await this.planModel.create(payload);
    if (!doc) throw new AppException(ApiErrorCode.NOT_FOUND, 'Plan not found.');

    await this.auditService.record({
      actorId: adminUserId,
      action: `admin.plan_${id ? 'updated' : 'created'}`,
      resource: 'Plan',
      resourceId: doc._id.toString(),
      newState: payload,
    });

    return { id: doc._id.toString(), code: doc.code, name: doc.name };
  }

  async listCoupons() {
    const rows = await this.couponModel.find().sort({ createdAt: -1 }).lean();
    return rows.map((c) => ({
      id: c._id.toString(),
      code: c.code,
      discountPercent: c.discountPercent,
      expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
      maxUses: c.maxUses ?? null,
      usedCount: c.usedCount,
      active: c.active,
    }));
  }

  async createCoupon(dto: UpsertCouponDto, adminUserId: string) {
    const doc = await this.couponModel.create({
      code: dto.code.toUpperCase().trim(),
      discountPercent: dto.discountPercent,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      maxUses: dto.maxUses ?? null,
      active: dto.active,
    });

    await this.auditService.record({
      actorId: adminUserId,
      action: 'admin.coupon_created',
      resource: 'Coupon',
      resourceId: doc._id.toString(),
      newState: { code: doc.code, discountPercent: doc.discountPercent },
    });

    return { id: doc._id.toString(), code: doc.code };
  }

  async listPaymentsForAdmin(page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [payments, total] = await Promise.all([
      this.paymentModel
        .find()
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.paymentModel.countDocuments(),
    ]);
    const companyIds = [...new Set(payments.map((p) => p.companyId))];
    const companies = companyIds.length
      ? await this.companyModel.find({ _id: { $in: companyIds } }).lean()
      : [];
    const compMap = new Map(companies.map((c) => [c._id.toString(), c.name]));

    return {
      items: payments.map((p) => ({
        id: p._id.toString(),
        companyId: p.companyId.toString(),
        companyName: compMap.get(p.companyId.toString()) ?? 'Company',
        provider: p.provider,
        providerOrderId: p.providerOrderId ?? null,
        providerPaymentId: p.providerPaymentId ?? null,
        amountMinor: p.amountMinor,
        currency: p.currency,
        status: p.status,
        createdAt: (p as unknown as { createdAt: Date }).createdAt.toISOString(),
      })),
      total,
    };
  }

  // Platform Settings & Owner Decisions Checklist (Page 32)
  async listPlatformSettings() {
    const existing = await this.settingModel.find().sort({ category: 1, key: 1 }).lean();
    const map = new Map(existing.map((s) => [s.key, s]));

    return OWNER_DECISION_DEFAULTS.map((def) => {
      const saved = map.get(def.key);
      return {
        key: def.key,
        label: saved?.label ?? def.label,
        category: saved?.category ?? def.category,
        currentValue: saved ? saved.currentValue : def.currentValue,
        ownerSignedOff: saved ? saved.ownerSignedOff : def.ownerSignedOff,
        notes: saved?.notes ?? def.notes,
      };
    });
  }

  async updatePlatformSetting(
    key: string,
    dto: UpdatePlatformSettingDto,
    adminUserId: string,
  ) {
    const def = OWNER_DECISION_DEFAULTS.find((d) => d.key === key);
    if (!def) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Setting key not found.');
    }

    const updated = await this.settingModel.findOneAndUpdate(
      { key },
      {
        $set: {
          label: def.label,
          category: def.category,
          currentValue: dto.currentValue,
          ...(dto.ownerSignedOff !== undefined
            ? { ownerSignedOff: dto.ownerSignedOff }
            : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : { notes: def.notes }),
          updatedBy: new Types.ObjectId(adminUserId),
        },
      },
      { upsert: true, new: true },
    );

    await this.cacheService.del('public:config');

    await this.auditService.record({
      actorId: adminUserId,
      action: 'admin.setting_updated',
      resource: 'PlatformSetting',
      resourceId: key,
      newState: {
        currentValue: updated.currentValue,
        ownerSignedOff: updated.ownerSignedOff,
      },
    });

    return updated;
  }

  // Editable Legal Content with Version History (Page 7 & 14)
  async getPublicLegalDocument(type: LegalDocType) {
    const latest = await this.legalModel
      .findOne({ type })
      .sort({ version: -1 })
      .lean();
    const history = await this.legalModel
      .find({ type })
      .sort({ version: -1 })
      .select('version updatedAt title')
      .limit(10)
      .lean();

    if (!latest) {
      return {
        id: 'placeholder',
        type,
        title: `${type.replace(/_/g, ' ').toUpperCase()} (Editable Placeholder)`,
        contentMarkdown:
          'This legal document has not been published by platform administrators yet. Content must be reviewed by qualified counsel before launch.',
        version: 0,
        disclaimerNote:
          'Placeholder legal text. Content must be reviewed by qualified counsel before launch.',
        updatedAt: new Date().toISOString(),
        versions: [],
      };
    }

    return {
      id: latest._id.toString(),
      type: latest.type,
      title: latest.title,
      contentMarkdown: latest.contentMarkdown,
      version: latest.version,
      disclaimerNote: latest.disclaimerNote,
      updatedAt: (latest as unknown as { updatedAt: Date }).updatedAt.toISOString(),
      versions: history.map((h) => ({
        version: h.version,
        title: h.title,
        updatedAt: (h as unknown as { updatedAt: Date }).updatedAt.toISOString(),
      })),
    };
  }

  async publishLegalDocumentVersion(
    type: LegalDocType,
    dto: UpsertLegalDocDto,
    adminUserId: string,
  ) {
    const latest = await this.legalModel
      .findOne({ type })
      .sort({ version: -1 })
      .lean();
    const nextVersion = (latest?.version ?? 0) + 1;

    const doc = await this.legalModel.create({
      type,
      title: dto.title.trim(),
      contentMarkdown: dto.contentMarkdown.trim(),
      version: nextVersion,
      disclaimerNote:
        dto.disclaimerNote?.trim() ||
        'Content must be reviewed by qualified counsel before launch.',
      editedBy: new Types.ObjectId(adminUserId),
    });

    await this.auditService.record({
      actorId: adminUserId,
      action: 'admin.legal_doc_published',
      resource: 'LegalDocument',
      resourceId: doc._id.toString(),
      newState: { type, version: nextVersion },
    });

    return {
      id: doc._id.toString(),
      type: doc.type,
      version: doc.version,
      title: doc.title,
    };
  }

  // Versioned Notification Templates (Module 11 & 12)
  async listNotificationTemplates() {
    return this.templateModel.find().sort({ key: 1, version: -1 }).lean();
  }

  async publishNotificationTemplate(
    dto: UpsertNotificationTemplateDto,
    adminUserId: string,
  ) {
    const latest = await this.templateModel
      .findOne({ key: dto.key.trim(), channel: dto.channel })
      .sort({ version: -1 })
      .lean();
    const nextVersion = (latest?.version ?? 0) + 1;

    await this.templateModel.updateMany(
      { key: dto.key.trim(), channel: dto.channel, active: true },
      { $set: { active: false } },
    );

    const created = await this.templateModel.create({
      key: dto.key.trim(),
      channel: dto.channel,
      subjectTemplate: dto.subjectTemplate.trim(),
      bodyTemplate: dto.bodyTemplate.trim(),
      version: nextVersion,
      updatedBy: new Types.ObjectId(adminUserId),
      active: true,
    });

    await this.auditService.record({
      actorId: adminUserId,
      action: 'admin.notification_template_published',
      resource: 'NotificationTemplate',
      resourceId: created._id.toString(),
      newState: { key: created.key, channel: created.channel, version: nextVersion },
    });

    return created;
  }

  // Public Contact / Grievance submission & configuration
  async getPublicConfig() {
    const cacheKey = 'public:config';
    const cached = await this.cacheService.getJson<{
      brandName: string;
      domain: string;
      supportEmail: string;
      grievanceOfficerName: string;
    }>(cacheKey);
    if (cached) return cached;

    const settings = await this.settingModel
      .find({
        key: {
          $in: [
            'brand.name',
            'brand.domain',
            'support.contactEmail',
            'support.grievanceOfficerName',
          ],
        },
      })
      .lean();
    const map = new Map(settings.map((s) => [s.key, s.currentValue]));
    const result = {
      brandName: String(map.get('brand.name') || '[Brand Name Placeholder]'),
      domain: String(map.get('brand.domain') || 'portal.example.com'),
      supportEmail: String(map.get('support.contactEmail') || ''),
      grievanceOfficerName: String(
        map.get('support.grievanceOfficerName') || '',
      ),
    };
    await this.cacheService.setJson(cacheKey, result, 300);
    return result;
  }

  async submitContactForm(dto: ContactSubmissionDto, remoteIp?: string) {
    await this.captchaService.verifyToken(dto.captchaToken, remoteIp);
    const config = await this.getPublicConfig();

    await this.outboxModel.create({
      eventType: 'support.contact_message',
      aggregateType: 'Contact',
      aggregateId: `contact-${Date.now()}`,
      payload: {
        supportEmail: config.supportEmail || null,
        senderName: dto.name.trim(),
        senderEmail: dto.email.trim().toLowerCase(),
        subject: dto.subject.trim(),
        message: dto.message.trim(),
      },
      status: OutboxStatus.PENDING,
      idempotencyKey: `contact:${dto.email}:${Date.now()}`,
    });

    return {
      received: true,
      configuredSupportEmail: config.supportEmail || null,
    };
  }
}
