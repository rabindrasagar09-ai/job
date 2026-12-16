import * as crypto from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { PaymentGatewayService } from '../src/infrastructure/payment-gateway.service';
import { StorageService } from '../src/infrastructure/storage.service';

describe('Payment webhook signature & storage file signature checks (Module 13 & 20)', () => {
  it('verifies valid Razorpay HMAC-SHA256 webhook signature and rejects tampered payloads', () => {
    const secret = 'test-webhook-secret';
    const config = new ConfigService({
      PAYMENT_PROVIDER: 'razorpay',
      RAZORPAY_WEBHOOK_SECRET: secret,
    });
    const gateway = new PaymentGatewayService(config);

    const rawBody = JSON.stringify({
      event: 'payment.captured',
      id: 'evt_123',
      payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1', amount: 199900, currency: 'INR' } } },
    });

    const validSig = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

    expect(gateway.verifyWebhookSignature(rawBody, validSig)).toBe(true);
    expect(gateway.verifyWebhookSignature(rawBody, 'tampered_sig')).toBe(false);
    expect(gateway.verifyWebhookSignature(rawBody + ' ', validSig)).toBe(false);
  });

  it('verifies magic bytes for PDF and rejects mismatched executable/text headers', () => {
    const config = new ConfigService({});
    const storage = new StorageService(config);

    const pdfHeader = Buffer.from('%PDF-1.7\n', 'ascii');
    const exeHeader = Buffer.from('MZ\x90\x00', 'ascii');

    expect(storage.verifyFileSignature(pdfHeader, 'application/pdf')).toBe(true);
    expect(storage.verifyFileSignature(exeHeader, 'application/pdf')).toBe(false);
  });
});
