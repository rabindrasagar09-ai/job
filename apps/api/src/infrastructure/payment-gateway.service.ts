import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import { ApiErrorCode } from '@job-portal/shared';
import { AppException } from '../common/errors/app.exception';

export interface CreateOrderInput {
  amountMinor: number;
  currency: string;
  receipt: string;
  notes: Record<string, string>;
}

export interface ProviderOrderResult {
  provider: string;
  providerOrderId: string;
  amountMinor: number;
  currency: string;
  checkoutMode: 'razorpay_sdk' | 'unconfigured_contract';
  keyId?: string;
}

@Injectable()
export class PaymentGatewayService {
  private readonly logger = new Logger(PaymentGatewayService.name);
  private readonly provider: string;
  private readonly keyId: string;
  private readonly keySecret: string;
  private readonly webhookSecret: string;

  constructor(private readonly config: ConfigService) {
    this.provider = this.config.get<string>('PAYMENT_PROVIDER', 'razorpay');
    this.keyId = this.config.get<string>('RAZORPAY_KEY_ID', '');
    this.keySecret = this.config.get<string>('RAZORPAY_KEY_SECRET', '');
    this.webhookSecret = this.config.get<string>('RAZORPAY_WEBHOOK_SECRET', '');
  }

  async createOrder(input: CreateOrderInput): Promise<ProviderOrderResult> {
    if (!this.keyId || !this.keySecret) {
      throw new AppException(
        ApiErrorCode.PAYMENT_ERROR,
        'Payment gateway credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured. Checkout requires live or sandbox provider keys.',
        undefined,
        422,
      );
    }

    const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString(
      'base64',
    );
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: input.amountMinor,
        currency: input.currency,
        receipt: input.receipt,
        notes: input.notes,
      }),
    });

    if (!res.ok) {
      this.logger.error(`Razorpay order creation failed status=${res.status}`);
      throw new AppException(
        ApiErrorCode.PAYMENT_ERROR,
        'Unable to initialize payment checkout with provider.',
        undefined,
        502,
      );
    }

    const json = (await res.json()) as { id: string; amount: number; currency: string };
    return {
      provider: this.provider,
      providerOrderId: json.id,
      amountMinor: json.amount,
      currency: json.currency,
      checkoutMode: 'razorpay_sdk',
      keyId: this.keyId,
    };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined): boolean {
    if (!this.webhookSecret || !signatureHeader) {
      return false;
    }
    const expected = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex');

    const bufExpected = Buffer.from(expected, 'utf8');
    const bufActual = Buffer.from(signatureHeader, 'utf8');
    if (bufExpected.length !== bufActual.length) return false;
    return crypto.timingSafeEqual(bufExpected, bufActual);
  }
}
