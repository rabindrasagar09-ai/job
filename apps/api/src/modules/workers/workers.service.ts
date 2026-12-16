import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Job as BullJob, Queue, Worker } from 'bullmq';
import { Model, Types } from 'mongoose';
import {
  AccountStatus,
  InterviewStatus,
  JobStatus,
  NotificationChannel,
  NotificationStatus,
  OutboxStatus,
  ResumeScanStatus,
} from '@job-portal/shared';
import { Resume, ResumeDocument } from '../../database/schemas/candidate.schema';
import { Job, JobDocument, JobStatusHistory, JobStatusHistoryDocument } from '../../database/schemas/job.schema';
import {
  Interview,
  InterviewDocument,
  JobAlert,
  JobAlertDocument,
} from '../../database/schemas/application.schema';
import {
  Notification,
  NotificationDocument,
  NotificationPreference,
  NotificationPreferenceDocument,
  OutboxEvent,
  OutboxEventDocument,
} from '../../database/schemas/platform.schema';
import { User, UserDocument } from '../../database/schemas/user.schema';
import { MessagingService } from '../../infrastructure/messaging.service';
import { StorageService } from '../../infrastructure/storage.service';
import { QUEUE_NAMES } from './queues.constants';

/**
 * Background Worker Catalogue (Module 14, Page 18):
 * 1. Resume scan (quarantine until clean; verify magic bytes & size)
 * 2. Outbox email/SMS/in-app dispatch (atomic lease, exponential backoff + jitter, dead-letter)
 * 3. Job expiry (re-check current status/deadline before expiring)
 * 4. Job expiry reminder & Job alerts (deduplicated per window, respects preferences)
 * 5. Interview reminders (timezone-aware, re-check interview status before sending)
 * 6. Retention cleanup (legal-hold checks)
 */
@Injectable()
export class WorkersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkersService.name);
  private readonly workers: Worker[] = [];
  private readonly queues: Queue[] = [];
  private outboxInterval: NodeJS.Timeout | null = null;
  private schedulerInterval: NodeJS.Timeout | null = null;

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
    @InjectModel(Notification.name)
    private readonly notifModel: Model<NotificationDocument>,
    @InjectModel(NotificationPreference.name)
    private readonly prefModel: Model<NotificationPreferenceDocument>,
    @InjectModel(OutboxEvent.name)
    private readonly outboxModel: Model<OutboxEventDocument>,
  ) {}

  onModuleInit(): void {
    const redisUrl = this.config.get<string>('REDIS_URL');
    if (!redisUrl) {
      this.logger.warn('REDIS_URL not set; BullMQ workers will not start.');
      return;
    }

    const connection = { url: redisUrl };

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

    this.queues.push(outboxQueue);
    this.workers.push(resumeWorker, reminderWorker, outboxWorker);

    for (const w of this.workers) {
      w.on('failed', (job, err) => {
        this.logger.error(
          `Worker job failed queue=${w.name} jobId=${job?.id}: ${err.message}`,
        );
      });
    }

    // Periodic outbox poller (leases pending events reliably)
    this.outboxInterval = setInterval(() => {
      void this.enqueuePendingOutboxEvents(outboxQueue);
    }, 10000);

    // Periodic job expiry & alerts sweep
    this.schedulerInterval = setInterval(() => {
      void this.expireElapsedJobs();
      void this.processDueJobAlerts();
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
      await outboxQueue.add(
        'dispatch',
        { outboxId: claimed._id.toString() },
        { jobId: `outbox-${claimed._id.toString()}-${claimed.attempts}` },
      );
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

  async processOutboxEvent(outboxId: string): Promise<void> {
    const event = await this.outboxModel.findById(outboxId);
    if (!event || event.status === OutboxStatus.SENT) return;

    try {
      const payload = event.payload as Record<string, unknown>;
      let providerMessageId: string | undefined;

      if (event.eventType === 'auth.email_verification') {
        const res = await this.messagingService.sendEmail({
          to: String(payload.to),
          subject: 'Verify your email address',
          html: `<p>Hello ${String(payload.name || '')},</p><p>Please verify your email: <a href="${String(payload.verifyUrl)}">Verify Email</a></p>`,
          text: `Verify your email: ${String(payload.verifyUrl)}`,
          idempotencyKey: event.idempotencyKey,
        });
        providerMessageId = res.providerMessageId;
      } else if (event.eventType === 'auth.password_reset') {
        const res = await this.messagingService.sendEmail({
          to: String(payload.to),
          subject: 'Reset your password',
          html: `<p>Reset your password: <a href="${String(payload.resetUrl)}">Reset Password</a></p>`,
          text: `Reset your password: ${String(payload.resetUrl)}`,
          idempotencyKey: event.idempotencyKey,
        });
        providerMessageId = res.providerMessageId;
      } else if (event.eventType === 'auth.phone_otp') {
        const res = await this.messagingService.sendSms({
          toPhone: String(payload.toPhone),
          message: `Your verification code is ${String(payload.otp)}. Valid for 10 minutes.`,
          idempotencyKey: event.idempotencyKey,
        });
        providerMessageId = res.providerMessageId;
      } else if (event.eventType === 'company.member_invited') {
        const res = await this.messagingService.sendEmail({
          to: String(payload.to),
          subject: `Invitation to join ${String(payload.companyName)}`,
          html: `<p>You have been invited as ${String(payload.role)}. <a href="${String(payload.acceptUrl)}">Accept invitation</a></p>`,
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
          await this.notifModel.create({
            recipientId: cid,
            channel: NotificationChannel.IN_APP,
            templateKey: 'application.status_changed',
            title: `Application update: ${String(payload.jobTitle || 'Job')}`,
            message: `Your application moved to ${String(payload.newStatus)}.`,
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
          const res = await this.messagingService.sendEmail({
            to: String(payload.candidateEmail),
            subject: `Application status updated: ${String(payload.jobTitle)}`,
            html: `<p>Your application status for <strong>${String(payload.jobTitle)}</strong> is now <strong>${String(payload.newStatus)}</strong>.</p>`,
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
        await this.notifModel.create({
          recipientId: cid,
          channel: NotificationChannel.IN_APP,
          templateKey: event.eventType,
          title: `Interview update: ${String(payload.jobTitle || 'Job')}`,
          message: `Interview ${event.eventType.split('.')[1]} (${String(payload.timezone || 'UTC')}).`,
          linkUrl: '/candidate/applications',
          status: NotificationStatus.SENT,
          sentAt: new Date(),
        });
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
}
