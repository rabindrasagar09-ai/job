import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

export interface SendEmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
}

export interface SendSmsPayload {
  toPhone: string;
  message: string;
  idempotencyKey: string;
}

export interface DeliveryResult {
  delivered: boolean;
  providerMessageId?: string;
  providerStatus: string;
}

@Injectable()
export class MessagingService {
  private readonly logger = new Logger(MessagingService.name);
  private readonly transporter: nodemailer.Transporter | null;
  private readonly mailFrom: string;
  private readonly smsProvider: string;

  constructor(private readonly config: ConfigService) {
    const smtpHost = this.config.get<string>('SMTP_HOST');
    const smtpPort = Number(this.config.get<string>('SMTP_PORT', '1025'));
    this.mailFrom = this.config.get<string>(
      'MAIL_FROM',
      'noreply@portal.example.com',
    );
    this.smsProvider = this.config.get<string>('SMS_PROVIDER', 'stub');

    if (smtpHost) {
      const user = this.config.get<string>('SMTP_USER');
      const pass = this.config.get<string>('SMTP_PASS');
      this.transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: this.config.get<string>('SMTP_SECURE', 'false') === 'true',
        ...(user && pass ? { auth: { user, pass } } : {}),
      });
    } else {
      this.transporter = null;
    }
  }

  async sendEmail(payload: SendEmailPayload): Promise<DeliveryResult> {
    if (!this.transporter) {
      throw new Error(
        'SMTP_NOT_CONFIGURED: Configure SMTP_HOST/SMTP_PORT for transactional email delivery.',
      );
    }

    const info = await this.transporter.sendMail({
      from: this.mailFrom,
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
      headers: {
        'X-Idempotency-Key': payload.idempotencyKey,
      },
    });

    this.logger.log(
      `Email dispatched messageId=${info.messageId} idempotencyKey=${payload.idempotencyKey}`,
    );

    return {
      delivered: true,
      providerMessageId: info.messageId,
      providerStatus: 'sent',
    };
  }

  async sendSms(payload: SendSmsPayload): Promise<DeliveryResult> {
    if (this.smsProvider === 'stub' || !this.config.get<string>('SMS_API_KEY')) {
      // Explicit integration contract: never fake production SMS delivery
      if (this.config.get<string>('NODE_ENV') === 'production') {
        throw new Error(
          'SMS_PROVIDER_NOT_CONFIGURED: Configure SMS_PROVIDER and SMS_API_KEY in production.',
        );
      }
      this.logger.warn(
        `[DEV SMS CONTRACT] SMS_PROVIDER is stub; SMS not sent externally for idempotencyKey=${payload.idempotencyKey}`,
      );
      return {
        delivered: false,
        providerStatus: 'stub_unconfigured',
      };
    }

    // Production SMS provider adapter hook (e.g., MSG91 / Twilio / AWS SNS)
    throw new Error(
      `SMS provider "${this.smsProvider}" adapter requires provider SDK credentials integration.`,
    );
  }
}
