import { Type } from 'class-transformer';
import { IsBoolean, IsOptional, ValidateNested } from 'class-validator';

export class ChannelPreferencesDto {
  @IsOptional()
  @IsBoolean()
  inApp?: boolean;

  @IsOptional()
  @IsBoolean()
  email?: boolean;

  @IsOptional()
  @IsBoolean()
  sms?: boolean;
}

export class DigestSettingsDto {
  @IsOptional()
  @IsBoolean()
  jobAlertsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  marketingOptIn?: boolean;

  @IsOptional()
  @IsBoolean()
  applicationUpdatesEmail?: boolean;

  @IsOptional()
  @IsBoolean()
  interviewRemindersSms?: boolean;
}

export class UpdateNotificationPreferencesDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => ChannelPreferencesDto)
  channelPreferences?: ChannelPreferencesDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => DigestSettingsDto)
  digestSettings?: DigestSettingsDto;
}
