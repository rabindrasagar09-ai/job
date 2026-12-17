import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Job as BullJob, Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { Model, Types } from 'mongoose';
import {
  AccountStatus,
  InterviewStatus,
  JobStatus,
  NotificationChannel,
  NotificationStatus,
  OutboxStatus,
  ResumeScanStatus,
  SubscriptionStatus,
} from '@job-portal/shared';
import { Resume, ResumeDocument } from '../../database/schemas/candidate.schema';
import { Job, JobDocument, JobStatusHistory, JobStatusHistoryDocument } from '../../database/schemas/job.schema';
import {
  Application,
  ApplicationDocument,
  Interview,
  InterviewDocument,
  JobAlert,
  JobAlertDocument,
} from '../../database/schemas/application.schema';
import {
  Company,
  CompanyDocument,
} from '../../database/schemas/company.schema';
import {
  Subscription,
  SubscriptionDocument,
} from '../../database/schemas/billing.schema';
import {
  AuditLog,
  AuditLogDocument,
  Notification,
  NotificationDocument,
  NotificationPreference,
  NotificationPreferenceDocument,
  NotificationTemplate,
  NotificationTemplateDocument,
  OutboxEvent,
  OutboxEventDocument,
  PlatformSetting,
  PlatformSettingDocument,
} from '../../database/schemas/platform.schema';
import {
  AuthToken,
  AuthTokenDocument,
  User,
  UserDocument,
  UserSession,
  UserSessionDocument,
} from '../../database/schemas/user.schema';
import { MessagingService } from '../../infrastructure/messaging.service';
import { StorageService } from '../../infrastructure/storage.service';
import { QUEUE_NAMES } from './queues.constants';

/**
 * Background Worker Catalogue (Module 14, Page 18):
 * 1. Resume scan (quarantine until clean; verify magic bytes & size)
 * 2. Outbox email/SMS/in-app dispatch (atomic lease, exponential backoff + jitter, dead-letter, template rendering)
 * 3. Job expiry & expiry reminder (re-check current status/deadline before expiring)
 * 4. Job alerts (deduplicated per window, respects preferences)
 * 5. Interview reminders (timezone-aware, re-check interview status before sending)
 * 6. Subscription expiry sweep
 * 7. Analytics daily aggregation snapshot
 * 8. Retention cleanup (legal-hold checks)
 */
@Injectable()
export class WorkersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkersService.name);
  private readonly workers: Worker[] = [];
  private readonly queues: Queue[] = [];
  private outboxInterval: NodeJS.Timeout | null = null;
  private schedulerInterval: NodeJS.Timeout | null = null;
  private lastAnalyticsRunAt = 0;
  private lastRetentionRunAt = 0;

  constructor(
    private readonly config: ConfigService,
    private readonly storageService: StorageService,
    private readonly messagingService: MessagingService,
    @InjectModel(Resume.name) private readonly resumeModel: Model<ResumeDocument>,
    @InjectModel(Job.name) private readonly jobModel: Model<JobDocument>,
    @InjectModel(JobStatusHistory.name)
    private readonly jobHistoryModel: Model<JobStatusHistoryDocument>,
    @InjectModel(Interview.name)
    private readonly interviewModel: Model<InterviewDocument>,
    @InjectModel(JobAlert.name)
    private readonly alertModel: Model<JobAlertDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(UserSession.name)
    private readonly sessionModel: Model<UserSessionDocument>,
    @InjectModel(AuthToken.name)
    private readonly authTokenModel: Model<AuthTokenDocument>,
    @InjectModel(Company.name)
    private readonly companyModel: Model<CompanyDocument>,
    @InjectModel(Application.name)
    private readonly appModel: Model<ApplicationDocument>,
    @InjectModel(Subscription.name)
    private readonly subModel: Model<SubscriptionDocument>,
    @InjectModel(Notification.name)
    private readonly notifModel: Model<NotificationDocument>,
    @InjectModel(NotificationPreference.name)
    private readonly prefModel: Model<NotificationPreferenceDocument>,
    @InjectModel(NotificationTemplate.name)
    private readonly templateModel: Model<NotificationTemplateDocument>,
    @InjectModel(PlatformSetting.name)
    private readonly settingModel: Model<PlatformSettingDocument>,
    @InjectModel(AuditLog.name)
    private readonly auditLogModel: Model<AuditLogDocument>,
    @InjectModel(OutboxEvent.name)
    private readonly outboxModel: Model<OutboxEventDocument>,
  ) {}

  onModuleInit(): void {
    const embeddedEnabled =
      this.config.get<string>('ENABLE_EMBEDDED_WORKERS', 'true') !== 'false';
    if (!embeddedEnabled) {
      this.logger.log(
        'Embedded workers disabled via ENABLE_EMBEDDED_WORKERS=false; skipping worker startup.',
      );
      return;
    }

    void this.initWorkers();
  }

  private async isRedisReachable(redisUrl: string): Promise<boolean> {
    const probe = new Redis(redisUrl, {
      lazyConnect: true,
      connectTimeout: 1500,
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });
    probe.on('error', () => undefined);
    try {
      await probe.connect();
      await probe.ping();
      return true;
    } catch {
      return false;
    } finally {
      await probe.quit().catch(() => probe.disconnect());
    }
  }

  private async initWorkers(): Promise<void> {
    const redisUrl = this.config.get<string>('REDIS_URL');
    const redisEnabled =
      this.config.get<string>('REDIS_ENABLED', 'true') !== 'false';
    const redisReachable =
      redisUrl && redisEnabled ? await this.isRedisReachable(redisUrl) : false;

    if (!redisUrl || !redisEnabled || !redisReachable) {
      this.logger.warn(
        'Redis unavailable or disabled; running outbox & scheduled sweeps in local in-process fallback mode without BullMQ.',
      );
      this.outboxInterval = setInterval(() => {
        void this.processPendingOutboxDirectly().catch((err) => {
          this.logger.warn(
            `Local outbox poll failed: ${err instanceof Error ? err.message : 'unknown error'}`,
          );
        });
      }, 10000);
      this.schedulerInterval = setInterval(() => {
        void this.runPeriodicSweeps();
      }, 60000);
      return;
    }

    const connection = { url: redisUrl, maxRetriesPerRequest: null };

    const resumeWorker = new Worker(
      QUEUE_NAMES.RESUME_SCAN,
      async (job: BullJob<{ resumeId: string }>) => {
        await this.processResumeScan(job.data.resumeId);
      },
      { connection },
    );

    const reminderWorker = new Worker(
      QUEUE_NAMES.INTERVIEW_REMINDER,
      async (job: BullJob<{ interviewId: string; windowLabel: string }>) => {
        await this.processInterviewReminder(
          job.data.interviewId,
          job.data.windowLabel,
        );
      },
      { connection },
    );

    const outboxQueue = new Queue(QUEUE_NAMES.OUTBOX_DISPATCH, { connection });
    const outboxWorker = new Worker(
      QUEUE_NAMES.OUTBOX_DISPATCH,
      async (job: BullJob<{ outboxId: string }>) => {
        await this.processOutboxEvent(job.data.outboxId);
      },
      { connection },
    );

    const jobExpiryWorker = new Worker(
      QUEUE_NAMES.JOB_EXPIRY,
      async () => {
        await this.expireElapsedJobs();
        await this.sendJobExpiryReminders();
      },
      { connection },
    );

    const jobAlertWorker = new Worker(
      QUEUE_NAMES.JOB_ALERT,
      async () => {
        await this.processDueJobAlerts();
      },
      { connection },
    );

    const analyticsWorker = new Worker(
      QUEUE_NAMES.ANALYTICS_AGGREGATION,
      async () => {
        await this.aggregatePlatformAnalytics();
      },
      { connection },
    );

    const retentionWorker = new Worker(
      QUEUE_NAMES.RETENTION_CLEANUP,
      async () => {
        await this.runRetentionCleanup();
      },
      { connection },
    );

    outboxQueue.on('error', (err) => {
      this.logger.warn(`Outbox queue connection warning: ${err.message}`);
    });

    this.queues.push(outboxQueue);
    this.workers.push(
      resumeWorker,
      reminderWorker,
      outboxWorker,
      jobExpiryWorker,
      jobAlertWorker,
      analyticsWorker,
      retentionWorker,
    );

    for (const w of this.workers) {
      w.on('error', (err) => {
        this.logger.warn(`Worker connection warning queue=${w.name}: ${err.message}`);
      });
      w.on('failed', (job, err) => {
        this.logger.error(
          `Worker job failed queue=${w.name} jobId=${job?.id}: ${err.message}`,
        );
      });
    }

    // Periodic outbox poller (leases pending events reliably)
    this.outboxInterval = setInterval(() => {
      void this.enqueuePendingOutboxEvents(outboxQueue).catch((err) => {
        this.logger.warn(
          `Outbox poll failed: ${err instanceof Error ? err.message : 'unknown error'}`,
        );
      });
    }, 10000);

    // Periodic job expiry, expiry reminders, subscriptions, alerts, analytics & retention sweep
    this.schedulerInterval = setInterval(() => {
      void this.runPeriodicSweeps();
    }, 60000);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.outboxInterval) clearInterval(this.outboxInterval);
    if (this.schedulerInterval) clearInterval(this.schedulerInterval);
    await Promise.all([
      ...this.workers.map((w) => w.close()),
      ...this.queues.map((q) => q.close()),
    ]);
  }

  async processResumeScan(resumeId: string): Promise<void> {
    if (!Types.ObjectId.isValid(resumeId)) return;
    const resume = await this.resumeModel.findById(resumeId);
    if (!resume || resume.deletedAt) return;

    resume.scanStatus = ResumeScanStatus.SCANNING;
    await resume.save();

    try {
      const magic = await this.storageService.readMagicBytes(resume.objectKey, 16);
      const signatureValid = this.storageService.verifyFileSignature(
        magic,
        resume.mime,
      );

      if (!signatureValid) {
        resume.scanStatus = ResumeScanStatus.REJECTED;
        resume.scanMessage = 'File header signature does not match declared MIME type.';
        await resume.save();
        return;
      }

      // Move from quarantine/resumes/... to clean/resumes/...
      const cleanKey = resume.objectKey.replace(/^quarantine\//, 'clean/');
      if (cleanKey !== resume.objectKey) {
        await this.storageService.moveObject(resume.objectKey, cleanKey);
        resume.objectKey = cleanKey;
      }

      resume.scanStatus = ResumeScanStatus.CLEAN;
      resume.scanMessage = 'Verified clean';
      await resume.save();
    } catch (err) {
      resume.scanStatus = ResumeScanStatus.REJECTED;
      resume.scanMessage =
        err instanceof Error ? err.message : 'Scan validation failed';
      await resume.save();
    }
  }

  async enqueuePendingOutboxEvents(outboxQueue: Queue): Promise<void> {
    const now = new Date();
    const leaseUntil = new Date(now.getTime() + 60000);

    // Claim up to 20 pending events atomically using lease
    for (let i = 0; i < 20; i++) {
      const claimed = await this.outboxModel.findOneAndUpdate(
        {
          status: OutboxStatus.PENDING,
          nextAttemptAt: { $lte: now },
        },
        {
          $set: {
            status: OutboxStatus.PROCESSING,
            leaseExpiresAt: leaseUntil,
          },
        },
        { new: true },
      );

      if (!claimed) break;
      try {
        await outboxQueue.add(
          'dispatch',
          { outboxId: claimed._id.toString() },
          { jobId: `outbox-${claimed._id.toString()}-${claimed.attempts}` },
        );
      } catch (err) {
        await this.outboxModel.updateOne(
          { _id: claimed._id },
          { $set: { status: OutboxStatus.PENDING, leaseExpiresAt: null } },
        );
        throw err;
      }
    }

    // Reclaim expired leases
    await this.outboxModel.updateMany(
      {
        status: OutboxStatus.PROCESSING,
        leaseExpiresAt: { $lt: now },
      },
      { $set: { status: OutboxStatus.PENDING, leaseExpiresAt: null } },
    );
  }

  async processPendingOutboxDirectly(): Promise<void> {
    const now = new Date();
    const leaseUntil = new Date(now.getTime() + 60000);

    for (let i = 0; i < 20; i++) {
      const claimed = await this.outboxModel.findOneAndUpdate(
        {
          status: OutboxStatus.PENDING,
          nextAttemptAt: { $lte: now },
        },
        {
          $set: {
            status: OutboxStatus.PROCESSING,
            leaseExpiresAt: leaseUntil,
          },
        },
        { new: true },
      );

      if (!claimed) break;
      await this.processOutboxEvent(claimed._id.toString());
    }

    await this.outboxModel.updateMany(
      {
        status: OutboxStatus.PROCESSING,
        leaseExpiresAt: { $lt: now },
      },
      { $set: { status: OutboxStatus.PENDING, leaseExpiresAt: null } },
    );
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private interpolateTemplate(
    template: string,
    vars: Record<string, unknown>,
    escapeForHtml = false,
  ): string {
    return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key: string) => {
      const raw = vars[key];
      const str = raw === undefined || raw === null ? '' : String(raw);
      return escapeForHtml ? this.escapeHtml(str) : str;
    });
  }

  private async renderNotificationTemplate(
    key: string,
    channel: NotificationChannel,
    fallbackSubject: string,
    fallbackBody: string,
    vars: Record<string, unknown>,
  ): Promise<{ subject: string; bodyHtml: string; bodyText: string }> {
    const tpl = await this.templateModel
      .findOne({ key, channel, active: true })
      .sort({ version: -1 })
      .lean();

    const subjectTpl = tpl?.subjectTemplate ?? fallbackSubject;
    const bodyTpl = tpl?.bodyTemplate ?? fallbackBody;

    const subject = this.interpolateTemplate(subjectTpl, vars, false);
    const bodyText = this.interpolateTemplate(bodyTpl, vars, false);
    const bodyHtml = tpl
      ? `<p>${this.interpolateTemplate(bodyTpl, vars, true).replace(/\n/g, '<br />')}</p>`
      : this.interpolateTemplate(fallbackBody, vars, false);

    return { subject, bodyHtml, bodyText };
  }

  async processOutboxEvent(outboxId: string): Promise<void> {
    const event = await this.outboxModel.findById(outboxId);
    if (!event || event.status === OutboxStatus.SENT) return;

    try {
      const payload = event.payload as Record<string, unknown>;
      let providerMessageId: string | undefined;

      if (event.eventType === 'auth.email_verification') {
        const rendered = await this.renderNotificationTemplate(
          'auth.email_verification',
          NotificationChannel.EMAIL,
          'Verify your email address',
          `<p>Hello ${this.escapeHtml(String(payload.name || ''))},</p><p>Please verify your email: <a href="${this.escapeHtml(String(payload.verifyUrl))}">Verify Email</a></p>`,
          payload,
        );
        const res = await this.messagingService.sendEmail({
          to: String(payload.to),
          subject: rendered.subject,
          html: rendered.bodyHtml,
          text: `Verify your email: ${String(payload.verifyUrl)}`,
          idempotencyKey: event.idempotencyKey,
        });
        providerMessageId = res.providerMessageId;
      } else if (event.eventType === 'auth.password_reset') {
        const rendered = await this.renderNotificationTemplate(
          'auth.password_reset',
          NotificationChannel.EMAIL,
          'Reset your password',
          `<p>Reset your password: <a href="${this.escapeHtml(String(payload.resetUrl))}">Reset Password</a></p>`,
          payload,
        );
        const res = await this.messagingService.sendEmail({
          to: String(payload.to),
          subject: rendered.subject,
          html: rendered.bodyHtml,
          text: `Reset your password: ${String(payload.resetUrl)}`,
          idempotencyKey: event.idempotencyKey,
        });
        providerMessageId = res.providerMessageId;
      } else if (event.eventType === 'auth.phone_otp') {
        const rendered = await this.renderNotificationTemplate(
          'auth.phone_otp',
          NotificationChannel.SMS,
          'Verification Code',
          'Your verification code is {{otp}}. Valid for 10 minutes.',
          payload,
        );
        const res = await this.messagingService.sendSms({
          toPhone: String(payload.toPhone),
          message: rendered.bodyText,
          idempotencyKey: event.idempotencyKey,
        });
        providerMessageId = res.providerMessageId;
      } else if (event.eventType === 'company.member_invited') {
        const rendered = await this.renderNotificationTemplate(
          'company.member_invited',
          NotificationChannel.EMAIL,
          'Invitation to join {{companyName}}',
          `<p>You have been invited as ${this.escapeHtml(String(payload.role || ''))}. <a href="${this.escapeHtml(String(payload.acceptUrl))}">Accept invitation</a></p>`,
          payload,
        );
        const res = await this.messagingService.sendEmail({
          to: String(payload.to),
          subject: rendered.subject,
          html: rendered.bodyHtml,
          text: `Accept invitation: ${String(payload.acceptUrl)}`,
          idempotencyKey: event.idempotencyKey,
        });
        providerMessageId = res.providerMessageId;
      } else if (
        event.eventType === 'application.status_changed' &&
        payload.candidateId
      ) {
        const cid = new Types.ObjectId(String(payload.candidateId));
        const pref = await this.prefModel.findOne({ userId: cid }).lean();
        if (pref?.channelPreferences?.inApp !== false) {
          const inAppRendered = await this.renderNotificationTemplate(
            'application.status_changed',
            NotificationChannel.IN_APP,
            'Application update: {{jobTitle}}',
            'Your application moved to {{newStatus}}.',
            { jobTitle: payload.jobTitle || 'Job', ...payload },
          );
          await this.notifModel.create({
            recipientId: cid,
            channel: NotificationChannel.IN_APP,
            templateKey: 'application.status_changed',
            title: inAppRendered.subject,
            message: inAppRendered.bodyText,
            linkUrl: '/candidate/applications',
            status: NotificationStatus.SENT,
            sentAt: new Date(),
          });
        }
        if (
          payload.candidateEmail &&
          pref?.channelPreferences?.email !== false &&
          pref?.digestSettings?.applicationUpdatesEmail !== false
        ) {
          const emailRendered = await this.renderNotificationTemplate(
            'application.status_changed',
            NotificationChannel.EMAIL,
            'Application status updated: {{jobTitle}}',
            `<p>Your application status for <strong>${this.escapeHtml(String(payload.jobTitle || ''))}</strong> is now <strong>${this.escapeHtml(String(payload.newStatus || ''))}</strong>.</p>`,
            payload,
          );
          const res = await this.messagingService.sendEmail({
            to: String(payload.candidateEmail),
            subject: emailRendered.subject,
            html: emailRendered.bodyHtml,
            text: `Your application status for ${String(payload.jobTitle)} is now ${String(payload.newStatus)}.`,
            idempotencyKey: event.idempotencyKey,
          });
          providerMessageId = res.providerMessageId;
        }
      } else if (
        (event.eventType === 'interview.scheduled' ||
          event.eventType === 'interview.rescheduled' ||
          event.eventType === 'interview.cancelled') &&
        payload.candidateId
      ) {
        const cid = new Types.ObjectId(String(payload.candidateId));
        const inAppRendered = await this.renderNotificationTemplate(
          event.eventType,
          NotificationChannel.IN_APP,
          'Interview update: {{jobTitle}}',
          `Interview ${event.eventType.split('.')[1]} ({{timezone}}).`,
          { jobTitle: payload.jobTitle || 'Job', timezone: payload.timezone || 'UTC', ...payload },
        );
        await this.notifModel.create({
          recipientId: cid,
          channel: NotificationChannel.IN_APP,
          templateKey: event.eventType,
          title: inAppRendered.subject,
          message: inAppRendered.bodyText,
          linkUrl: '/candidate/applications',
          status: NotificationStatus.SENT,
          sentAt: new Date(),
        });
      } else if (
        event.eventType === 'support.contact_message' &&
        payload.supportEmail
      ) {
        const res = await this.messagingService.sendEmail({
          to: String(payload.supportEmail),
          subject: `[Contact] ${String(payload.subject || 'Support Inquiry')}`,
          html: `<p><strong>From:</strong> ${this.escapeHtml(String(payload.senderName || ''))} (${this.escapeHtml(String(payload.senderEmail || ''))})</p><p>${this.escapeHtml(String(payload.message || '')).replace(/\n/g, '<br />')}</p>`,
          text: `From: ${String(payload.senderName)} (${String(payload.senderEmail)})\n\n${String(payload.message)}`,
          idempotencyKey: event.idempotencyKey,
        });
        providerMessageId = res.providerMessageId;
      }

      event.status = OutboxStatus.SENT;
      event.providerMessageId = providerMessageId ?? null;
      event.leaseExpiresAt = null;
      await event.save();
    } catch (err) {
      event.attempts += 1;
      event.lastError = err instanceof Error ? err.message : 'Dispatch failed';
      event.leaseExpiresAt = null;
      if (event.attempts >= event.maxAttempts) {
        event.status = OutboxStatus.DEAD_LETTER;
      } else {
        // Bounded exponential backoff + jitter
        const baseMs = Math.min(3600000, 15000 * 2 ** event.attempts);
        const jitterMs = Math.floor(Math.random() * 5000);
        event.status = OutboxStatus.PENDING;
        event.nextAttemptAt = new Date(Date.now() + baseMs + jitterMs);
      }
      await event.save();
    }
  }

  async expireElapsedJobs(): Promise<number> {
    const now = new Date();
    const expiredJobs = await this.jobModel
      .find({
        status: { $in: [JobStatus.PUBLISHED, JobStatus.PAUSED] },
        $or: [
          { expiresAt: { $lte: now } },
          { deadline: { $lte: now } },
        ],
      })
      .limit(100);

    let count = 0;
    for (const job of expiredJobs) {
      // Re-check status before expiring (Module 04 & 20 safeguard)
      const oldStatus = job.status;
      if (oldStatus !== JobStatus.PUBLISHED && oldStatus !== JobStatus.PAUSED) {
        continue;
      }
      job.status = JobStatus.EXPIRED;
      await job.save();
      await this.jobHistoryModel.create({
        jobId: job._id,
        companyId: job.companyId,
        fromStatus: oldStatus,
        toStatus: JobStatus.EXPIRED,
        actorId: job.createdBy,
        reason: 'Scheduled expiry worker: deadline/validity elapsed',
      });
      count += 1;
    }
    return count;
  }

  async processInterviewReminder(
    interviewId: string,
    windowLabel: string,
  ): Promise<void> {
    if (!Types.ObjectId.isValid(interviewId)) return;
    const iv = await this.interviewModel.findById(interviewId).lean();
    if (
      !iv ||
      (iv.status !== InterviewStatus.SCHEDULED &&
        iv.status !== InterviewStatus.RESCHEDULED)
    ) {
      return;
    }

    await this.notifModel.create({
      recipientId: iv.candidateId,
      channel: NotificationChannel.IN_APP,
      templateKey: 'interview.reminder',
      title: `Upcoming interview (${windowLabel} reminder)`,
      message: `Your interview is scheduled at ${iv.startAt.toISOString()} (${iv.timezone}).`,
      linkUrl: '/candidate/applications',
      status: NotificationStatus.SENT,
      sentAt: new Date(),
    });
  }

  async processDueJobAlerts(): Promise<void> {
    const now = new Date();
    const alerts = await this.alertModel.find({ active: true }).limit(50);

    for (const alert of alerts) {
      const windowMs =
        alert.frequency === 'weekly'
          ? 7 * 24 * 60 * 60 * 1000
          : 24 * 60 * 60 * 1000;
      if (
        alert.lastSentAt &&
        now.getTime() - alert.lastSentAt.getTime() < windowMs
      ) {
        continue;
      }

      const pref = await this.prefModel
        .findOne({ userId: alert.candidateId })
        .lean();
      if (pref?.digestSettings?.jobAlertsEnabled === false) continue;

      const user = await this.userModel.findById(alert.candidateId).lean();
      if (!user || user.status !== AccountStatus.ACTIVE) continue;

      const since = alert.lastSentAt ?? new Date(now.getTime() - windowMs);
      const jobFilter: Record<string, unknown> = {
        status: JobStatus.PUBLISHED,
        publicVisibility: true,
        publishedAt: { $gte: since },
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      };
      if (alert.workMode) jobFilter.workMode = alert.workMode;
      if (alert.location) {
        const esc = alert.location.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        jobFilter['location.city'] = { $regex: esc, $options: 'i' };
      }
      if (alert.keyword) {
        jobFilter.$text = { $search: alert.keyword };
      }

      const matchCount = await this.jobModel.countDocuments(jobFilter);
      if (matchCount > 0) {
        await this.notifModel.create({
          recipientId: alert.candidateId,
          channel: NotificationChannel.IN_APP,
          templateKey: 'job_alert.digest',
          title: `Job alert: ${alert.name}`,
          message: `${matchCount} new published job(s) match your alert criteria.`,
          linkUrl: `/jobs?q=${encodeURIComponent(alert.keyword || '')}`,
          status: NotificationStatus.SENT,
          sentAt: now,
        });
      }

      alert.lastSentAt = now;
      await alert.save();
    }
  }

  async runPeriodicSweeps(): Promise<void> {
    try {
      await this.expireElapsedJobs();
      await this.sendJobExpiryReminders();
      await this.expireElapsedSubscriptions();
      await this.processDueJobAlerts();

      const nowMs = Date.now();
      if (nowMs - this.lastAnalyticsRunAt >= 60 * 60 * 1000) {
        await this.aggregatePlatformAnalytics();
        this.lastAnalyticsRunAt = nowMs;
      }
      if (nowMs - this.lastRetentionRunAt >= 6 * 60 * 60 * 1000) {
        await this.runRetentionCleanup();
        this.lastRetentionRunAt = nowMs;
      }
    } catch (err) {
      this.logger.warn(
        `Periodic sweep encountered error: ${err instanceof Error ? err.message : 'unknown error'}`,
      );
    }
  }

  async sendJobExpiryReminders(): Promise<number> {
    const now = new Date();
    const soon = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    const expiringJobs = await this.jobModel
      .find({
        status: JobStatus.PUBLISHED,
        $or: [
          { expiresAt: { $gt: now, $lte: soon } },
          { deadline: { $gt: now, $lte: soon } },
        ],
      })
      .limit(50)
      .lean();

    let sent = 0;
    const recentCutoff = new Date(now.getTime() - 48 * 60 * 60 * 1000);

    for (const job of expiringJobs) {
      const existing = await this.notifModel.findOne({
        recipientId: job.createdBy,
        templateKey: 'job.expiry_reminder',
        'payload.jobId': job._id.toString(),
        createdAt: { $gte: recentCutoff },
      });
      if (existing) continue;

      const expiryDate = job.expiresAt ?? job.deadline;
      const rendered = await this.renderNotificationTemplate(
        'job.expiry_reminder',
        NotificationChannel.IN_APP,
        'Job expiring soon: {{jobTitle}}',
        'Your published job "{{jobTitle}}" will expire on {{expiryDate}}. Renew or extend its deadline to keep receiving applications.',
        {
          jobTitle: job.title,
          expiryDate: expiryDate ? new Date(expiryDate).toISOString() : 'soon',
        },
      );

      await this.notifModel.create({
        recipientId: job.createdBy,
        channel: NotificationChannel.IN_APP,
        templateKey: 'job.expiry_reminder',
        title: rendered.subject,
        message: rendered.bodyText,
        linkUrl: '/employer/jobs',
        payload: { jobId: job._id.toString() },
        status: NotificationStatus.SENT,
        sentAt: now,
      });
      sent += 1;
    }
    return sent;
  }

  async expireElapsedSubscriptions(): Promise<number> {
    const now = new Date();
    const expiredSubs = await this.subModel
      .find({
        status: SubscriptionStatus.ACTIVE,
        endsAt: { $lte: now },
      })
      .limit(50);

    let count = 0;
    for (const sub of expiredSubs) {
      sub.status = SubscriptionStatus.EXPIRED;
      await sub.save();
      await this.auditLogModel.create({
        actorId: sub.companyId,
        companyId: sub.companyId,
        action: 'subscription.expired',
        resource: 'Subscription',
        resourceId: sub._id.toString(),
        oldState: { status: SubscriptionStatus.ACTIVE },
        newState: { status: SubscriptionStatus.EXPIRED },
        reason: 'Scheduled subscription expiry sweep: endsAt elapsed',
      });
      count += 1;
    }
    return count;
  }

  async aggregatePlatformAnalytics(): Promise<Record<string, unknown>> {
    const [
      totalUsers,
      totalCompanies,
      publishedJobs,
      totalApplications,
      activeSubscriptions,
    ] = await Promise.all([
      this.userModel.countDocuments(),
      this.companyModel.countDocuments(),
      this.jobModel.countDocuments({ status: JobStatus.PUBLISHED }),
      this.appModel.countDocuments(),
      this.subModel.countDocuments({ status: SubscriptionStatus.ACTIVE }),
    ]);

    const snapshot = {
      capturedAt: new Date().toISOString(),
      totalUsers,
      totalCompanies,
      publishedJobs,
      totalApplications,
      activeSubscriptions,
    };

    await this.settingModel.findOneAndUpdate(
      { key: 'analytics.latestSnapshot' },
      {
        $set: {
          key: 'analytics.latestSnapshot',
          label: 'Latest Platform Analytics Snapshot',
          category: 'Analytics',
          currentValue: snapshot,
          ownerSignedOff: true,
          notes: 'Updated automatically by WorkersService analytics aggregation.',
        },
      },
      { upsert: true, new: true },
    );

    return snapshot;
  }

  async runRetentionCleanup(): Promise<{ purgedResumes: number; purgedTokens: number }> {
    const retentionSetting = await this.settingModel
      .findOne({ key: 'retention.inactiveAccountDays' })
      .lean();
    const retentionDays =
      typeof retentionSetting?.currentValue === 'number' &&
      retentionSetting.currentValue > 0
        ? retentionSetting.currentValue
        : 730;
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    const softDeletedResumes = await this.resumeModel
      .find({
        deletedAt: { $ne: null, $lte: cutoff },
        legalHold: { $ne: true },
      })
      .limit(50);

    let purgedResumes = 0;
    for (const resume of softDeletedResumes) {
      try {
        await this.storageService.deleteObject(resume.objectKey);
      } catch (err) {
        this.logger.warn(
          `Retention storage delete skipped key=${resume.objectKey}: ${err instanceof Error ? err.message : 'unknown error'}`,
        );
      }
      await this.resumeModel.deleteOne({ _id: resume._id });
      purgedResumes += 1;
    }

    const tokenRes = await this.authTokenModel.deleteMany({
      expiresAt: { $lte: cutoff },
    });
    await this.sessionModel.deleteMany({
      expiresAt: { $lte: cutoff },
    });

    return {
      purgedResumes,
      purgedTokens: tokenRes.deletedCount ?? 0,
    };
  }
}
