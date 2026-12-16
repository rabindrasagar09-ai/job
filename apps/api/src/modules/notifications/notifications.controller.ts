import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { FIELD_LIMITS } from '@job-portal/shared';
import { paginated } from '../../common/interceptors/response-envelope.interceptor';
import {
  AllowPendingVerification,
  AuthContextPayload,
  CurrentUser,
} from '../auth/decorators/auth.decorators';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @AllowPendingVerification()
  @Get()
  async list(
    @CurrentUser() user: AuthContextPayload,
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const page = Math.max(1, Number(pageStr) || 1);
    const limit = Math.min(
      FIELD_LIMITS.PAGINATION_MAX_LIMIT,
      Math.max(1, Number(limitStr) || FIELD_LIMITS.PAGINATION_DEFAULT_LIMIT),
    );
    const res = await this.notificationsService.listForUser(
      user.userId,
      page,
      limit,
    );
    return paginated(res.items, {
      page,
      limit,
      total: res.total,
      totalPages: Math.ceil(res.total / limit),
    });
  }

  @AllowPendingVerification()
  @Post(':id/read')
  markRead(
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
  ) {
    return this.notificationsService.markAsRead(user.userId, id);
  }

  @AllowPendingVerification()
  @Post('read-all')
  markAllRead(@CurrentUser() user: AuthContextPayload) {
    return this.notificationsService.markAllAsRead(user.userId);
  }

  @AllowPendingVerification()
  @Get('preferences')
  getPreferences(@CurrentUser() user: AuthContextPayload) {
    return this.notificationsService.getPreferences(user.userId);
  }

  @AllowPendingVerification()
  @Patch('preferences')
  updatePreferences(
    @CurrentUser() user: AuthContextPayload,
    @Body()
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
    return this.notificationsService.updatePreferences(user.userId, body);
  }
}
