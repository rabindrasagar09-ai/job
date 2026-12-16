import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiErrorCode } from '@job-portal/shared';
import { AppException } from '../common/errors/app.exception';

@Injectable()
export class CaptchaService {
  private readonly logger = new Logger(CaptchaService.name);
  private readonly provider: string;
  private readonly secretKey: string;

  constructor(private readonly config: ConfigService) {
    this.provider = this.config.get<string>('CAPTCHA_PROVIDER', 'disabled');
    this.secretKey = this.config.get<string>('CAPTCHA_SECRET_KEY', '');
  }

  async verifyToken(token: string | undefined, remoteIp?: string): Promise<void> {
    if (this.provider === 'disabled') {
      return;
    }
    if (!token) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Verification challenge is required.',
        { captchaToken: 'Please complete the security verification.' },
      );
    }
    if (!this.secretKey) {
      this.logger.error('CAPTCHA_SECRET_KEY missing while CAPTCHA_PROVIDER enabled');
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'Security verification service is misconfigured.',
      );
    }

    const endpoint =
      this.provider === 'turnstile'
        ? 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
        : 'https://www.google.com/recaptcha/api/siteverify';

    const params = new URLSearchParams({
      secret: this.secretKey,
      response: token,
      ...(remoteIp ? { remoteip: remoteIp } : {}),
    });

    const res = await fetch(endpoint, { method: 'POST', body: params });
    const data = (await res.json()) as { success?: boolean };
    if (!data.success) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Security verification failed. Please retry.',
      );
    }
  }
}
