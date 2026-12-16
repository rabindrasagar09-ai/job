import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  AllowPendingVerification,
  AuthContextPayload,
  CurrentUser,
} from '../auth/decorators/auth.decorators';
import {
  ChangePasswordDto,
  DeletionRequestDto,
  RecordConsentDto,
} from './users.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @AllowPendingVerification()
  @Get('sessions')
  listSessions(@CurrentUser() user: AuthContextPayload) {
    return this.usersService.listSessions(user.userId, user.sessionId);
  }

  @AllowPendingVerification()
  @Delete('sessions/:id')
  revokeSession(
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
  ) {
    return this.usersService.revokeSession(user.userId, id);
  }

  @Patch('password')
  changePassword(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.usersService.changePassword(
      user.userId,
      user.sessionId,
      dto.currentPassword,
      dto.newPassword,
      req.requestId,
    );
  }

  @AllowPendingVerification()
  @Get('consents')
  getConsents(@CurrentUser() user: AuthContextPayload) {
    return this.usersService.getConsents(user.userId);
  }

  @AllowPendingVerification()
  @Post('consents')
  updateConsent(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: RecordConsentDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.usersService.updateConsent(
      user.userId,
      dto.consentType,
      dto.granted,
      req.requestId,
    );
  }

  @AllowPendingVerification()
  @Post('deletion-request')
  requestDeletion(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: DeletionRequestDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.usersService.requestAccountDeletion(
      user.userId,
      dto.reason,
      req.requestId,
    );
  }
}
