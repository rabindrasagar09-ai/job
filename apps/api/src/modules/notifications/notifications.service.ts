import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  ApiErrorCode,
  NotificationDto,
  NotificationStatus,
} from '@job-portal/shared';
import { AppException } from '../../common/errors/app.exception';
import {
  Notification,
  NotificationDocument,
  NotificationPreference,
  NotificationPreferenceDocument,
} from '../../database/schemas/platform.schema';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name)
    private readonly notifModel: Model<NotificationDocument>,
    @InjectModel(NotificationPreference.name)
    private readonly prefModel: Model<NotificationPreferenceDocument>,
  ) {}

  async listForUser(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: NotificationDto[]; total: number; unreadCount: number }> {
    const uid = new Types.ObjectId(userId);
    const skip = (page - 1) * limit;

    const [rows, total, unreadCount] = await Promise.all([
      this.notifModel
        .find({ recipientId: uid })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.notifModel.countDocuments({ recipientId: uid }),
      this.notifModel.countDocuments({ recipientId: uid, readAt: null }),
    ]);

    return {
      items: rows.map((r) => ({
        id: r._id.toString(),
        channel: r.channel,
        templateKey: r.templateKey,
        title: r.title,
        message: r.message,
        linkUrl: r.linkUrl ?? null,
        status: r.status,
        readAt: r.readAt ? r.readAt.toISOString() : null,
        createdAt: (r as unknown as { createdAt: Date }).createdAt.toISOString(),
      })),
      total,
      unreadCount,
    };
  }

  async markAsRead(userId: string, notificationId: string) {
    if (!Types.ObjectId.isValid(notificationId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Notification not found.');
    }
    const res = await this.notifModel.updateOne(
      {
        _id: new Types.ObjectId(notificationId),
        recipientId: new Types.ObjectId(userId),
      },
      {
        $set: {
          readAt: new Date(),
          status: NotificationStatus.READ,
        },
      },
    );
    if (res.matchedCount === 0) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Notification not found.');
    }
    return { read: true };
  }

  async markAllAsRead(userId: string) {
    await this.notifModel.updateMany(
      { recipientId: new Types.ObjectId(userId), readAt: null },
      { $set: { readAt: new Date(), status: NotificationStatus.READ } },
    );
    return { allRead: true };
  }

  async getPreferences(userId: string) {
    const uid = new Types.ObjectId(userId);
    const pref = await this.prefModel.findOne({ userId: uid }).lean();
    if (pref) {
      return {
        channelPreferences: pref.channelPreferences,
        digestSettings: pref.digestSettings,
      };
    }
    const created = await this.prefModel.create({ userId: uid });
    return {
      channelPreferences: created.channelPreferences,
      digestSettings: created.digestSettings,
    };
  }

  async updatePreferences(
    userId: string,
    body: {
      channelPreferences?: Partial<{ inApp: boolean; email: boolean; sms: boolean }>;
      digestSettings?: Partial<{
        jobAlertsEnabled: boolean;
        marketingOptIn: boolean;
        applicationUpdatesEmail: boolean;
        interviewRemindersSms: boolean;
      }>;
    },
  ) {
    const uid = new Types.ObjectId(userId);
    const current = await this.getPreferences(userId);
    const updated = await this.prefModel.findOneAndUpdate(
      { userId: uid },
      {
        $set: {
          channelPreferences: {
            ...current.channelPreferences,
            ...(body.channelPreferences ?? {}),
          },
          digestSettings: {
            ...current.digestSettings,
            ...(body.digestSettings ?? {}),
          },
        },
      },
      { upsert: true, new: true },
    );
    return {
      channelPreferences: updated.channelPreferences,
      digestSettings: updated.digestSettings,
    };
  }
}
