import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import * as crypto from 'node:crypto';
import { Connection, Model, Types } from 'mongoose';
import {
  ApiErrorCode,
  BillingInterval,
  JobStatus,
  MembershipStatus,
  OutboxStatus,
  PAYMENT_TRANSITIONS,
  PaymentDto,
  PaymentStatus,
  PlanDto,
  SubscriptionDto,
  SubscriptionStatus,
  assertTransition,
} from '@job-portal/shared';
import { AppException } from '../../common/errors/app.exception';
import { runInTransaction, tenantFilter } from '../../common/database/transaction.helper';
import { sha256Hex } from '../../common/utils/crypto.util';
import {
  Coupon,
  CouponDocument,
  Invoice,
  InvoiceDocument,
  Payment,
  PaymentDocument,
  PaymentWebhookEvent,
  PaymentWebhookEventDocument,
  Plan,
  PlanDocument,
  Subscription,
  SubscriptionDocument,
} from '../../database/schemas/billing.schema';
import { Job, JobDocument } from '../../database/schemas/job.schema';
import { CompanyMembership, CompanyMembershipDocument } from '../../database/schemas/company.schema';
import { OutboxEvent, OutboxEventDocument } from '../../database/schemas/platform.schema';
import { PaymentGatewayService } from '../../infrastructure/payment-gateway.service';
import { AuditService } from '../audit/audit.service';
import { TenantContextPayload } from '../auth/decorators/auth.decorators';
import { CreateCheckoutDto } from './billing.dto';

@Injectable()
export class BillingService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Plan.name) private readonly planModel: Model<PlanDocument>,
    @InjectModel(Coupon.name) private readonly couponModel: Model<CouponDocument>,
    @InjectModel(Subscription.name)
    private readonly subscriptionModel: Model<SubscriptionDocument>,
    @InjectModel(Payment.name)
    private readonly paymentModel: Model<PaymentDocument>,
    @InjectModel(PaymentWebhookEvent.name)
    private readonly webhookEventModel: Model<PaymentWebhookEventDocument>,
    @InjectModel(Invoice.name)
    private readonly invoiceModel: Model<InvoiceDocument>,
    @InjectModel(Job.name) private readonly jobModel: Model<JobDocument>,
    @InjectModel(CompanyMembership.name)
    private readonly membershipModel: Model<CompanyMembershipDocument>,
    @InjectModel(OutboxEvent.name)
    private readonly outboxModel: Model<OutboxEventDocument>,
    private readonly gatewayService: PaymentGatewayService,
    private readonly auditService: AuditService,
  ) {}

  async listActivePlans(): Promise<PlanDto[]> {
    const plans = await this.planModel
      .find({ active: true })
      .sort({ priceMinor: 1 })
      .lean();
    return plans.map((p) => ({
      id: p._id.toString(),
      code: p.code,
      name: p.name,
      description: p.description,
      priceMinor: p.priceMinor,
      currency: p.currency,
      interval: p.interval,
      limits: p.limits,
      features: p.features ?? [],
      active: p.active,
      isIllustrativePlaceholder: p.isIllustrativePlaceholder,
    }));
  }

  async getCurrentSubscription(
    tenant: TenantContextPayload,
  ): Promise<SubscriptionDto | null> {
    const sub = await this.subscriptionModel
      .findOne(
        tenantFilter(tenant.companyId, {
          status: SubscriptionStatus.ACTIVE,
        }),
      )
      .sort({ endsAt: -1 })
      .lean();
    if (!sub) return null;

    const [activeJobsCount, totalJobPostsCount, membersCount] = await Promise.all([
      this.jobModel.countDocuments(
        tenantFilter(tenant.companyId, {
          status: { $in: [JobStatus.PUBLISHED, JobStatus.PENDING] },
        }),
      ),
      this.jobModel.countDocuments(tenantFilter(tenant.companyId)),
      this.membershipModel.countDocuments(
        tenantFilter(tenant.companyId, { status: MembershipStatus.ACTIVE }),
      ),
    ]);

    return {
      id: sub._id.toString(),
      companyId: sub.companyId.toString(),
      planId: sub.planId.toString(),
      planCode: sub.planCode,
      planName: sub.planName,
      status: sub.status,
      startsAt: sub.startsAt.toISOString(),
      endsAt: sub.endsAt.toISOString(),
      entitlements: sub.entitlements,
      usage: {
        activeJobsCount,
        totalJobPostsCount,
        membersCount,
      },
    };
  }

  async listPayments(tenant: TenantContextPayload): Promise<PaymentDto[]> {
    const [payments, invoices] = await Promise.all([
      this.paymentModel
        .find(tenantFilter(tenant.companyId))
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      this.invoiceModel.find(tenantFilter(tenant.companyId)).lean(),
    ]);
    const invoiceMap = new Map(
      invoices.map((inv) => [inv.paymentId.toString(), inv.number]),
    );

    return payments.map((p) => ({
      id: p._id.toString(),
      companyId: p.companyId.toString(),
      subscriptionId: p.subscriptionId ? p.subscriptionId.toString() : null,
      provider: p.provider,
      providerOrderId: p.providerOrderId ?? null,
      providerPaymentId: p.providerPaymentId ?? null,
      amountMinor: p.amountMinor,
      currency: p.currency,
      status: p.status,
      invoiceNumber: invoiceMap.get(p._id.toString()) ?? null,
      createdAt: (p as unknown as { createdAt: Date }).createdAt.toISOString(),
    }));
  }

  async createCheckout(
    tenant: TenantContextPayload,
    actorId: string,
    dto: CreateCheckoutDto,
    requestId?: string,
  ) {
    // Idempotency check
    const existing = await this.paymentModel
      .findOne(
        tenantFilter(tenant.companyId, { idempotencyKey: dto.idempotencyKey }),
      )
      .lean();
    if (existing) {
      return {
        paymentId: existing._id.toString(),
        providerOrderId: existing.providerOrderId,
        amountMinor: existing.amountMinor,
        currency: existing.currency,
        status: existing.status,
      };
    }

    const plan = await this.planModel
      .findOne({ _id: new Types.ObjectId(dto.planId), active: true })
      .lean();
    if (!plan) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Selected plan not found.');
    }

    let amountMinor = plan.priceMinor;
    let appliedCoupon: string | null = null;

    if (dto.couponCode?.trim()) {
      const code = dto.couponCode.trim().toUpperCase();
      const coupon = await this.couponModel.findOne({ code, active: true }).lean();
      if (
        !coupon ||
        (coupon.expiresAt && coupon.expiresAt <= new Date()) ||
        (coupon.maxUses !== null &&
          coupon.maxUses !== undefined &&
          coupon.usedCount >= coupon.maxUses)
      ) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Coupon code is invalid or expired.',
          { couponCode: 'Invalid or expired coupon.' },
        );
      }
      amountMinor = Math.max(
        0,
        Math.round(amountMinor * (1 - coupon.discountPercent / 100)),
      );
      appliedCoupon = code;
    }

    // Free plan or 100% discounted plan activates server-side without external gateway
    if (amountMinor === 0) {
      return this.activateZeroCostSubscription(
        tenant.companyId,
        actorId,
        plan,
        dto.idempotencyKey,
        appliedCoupon,
        requestId,
      );
    }

    const order = await this.gatewayService.createOrder({
      amountMinor,
      currency: plan.currency,
      receipt: `rcpt_${tenant.companyIdStr.slice(-8)}_${Date.now()}`,
      notes: {
        companyId: tenant.companyIdStr,
        planId: plan._id.toString(),
      },
    });

    const payment = await this.paymentModel.create({
      companyId: tenant.companyId,
      planId: plan._id,
      provider: order.provider,
      providerOrderId: order.providerOrderId,
      idempotencyKey: dto.idempotencyKey,
      amountMinor: order.amountMinor,
      currency: order.currency,
      status: PaymentStatus.CREATED,
      couponCode: appliedCoupon,
    });

    await this.auditService.record({
      actorId,
      companyId: tenant.companyId,
      action: 'billing.checkout_created',
      resource: 'Payment',
      resourceId: payment._id.toString(),
      newState: {
        planCode: plan.code,
        amountMinor: payment.amountMinor,
        currency: payment.currency,
      },
      requestId,
    });

    return {
      paymentId: payment._id.toString(),
      provider: order.provider,
      providerOrderId: order.providerOrderId,
      amountMinor: order.amountMinor,
      currency: order.currency,
      keyId: order.keyId,
      checkoutMode: order.checkoutMode,
      status: payment.status,
    };
  }

  /**
   * Idempotent signed payment webhook handler (Module 13, Page 17).
   * Never trusts frontend success callbacks.
   */
  async handleWebhook(
    rawBody: string,
    signatureHeader: string | undefined,
    payload: {
      event?: string;
      id?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            amount?: number;
            currency?: string;
            status?: string;
          };
        };
      };
    },
  ) {
    const validSig = this.gatewayService.verifyWebhookSignature(
      rawBody,
      signatureHeader,
    );
    if (!validSig) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Invalid payment webhook signature.',
      );
    }

    const eventType = payload.event || 'unknown';
    const paymentEntity = payload.payload?.payment?.entity;
    const eventId =
      payload.id ||
      `${eventType}:${paymentEntity?.id || 'none'}:${paymentEntity?.order_id || 'none'}`;
    const payloadHash = sha256Hex(rawBody);

    // Idempotency check on payment_webhook_events
    const existingEvent = await this.webhookEventModel
      .findOne({ provider: 'razorpay', eventId })
      .lean();
    if (existingEvent) {
      return { processed: true, deduplicated: true };
    }

    const providerOrderId = paymentEntity?.order_id;
    const providerPaymentId = paymentEntity?.id;
    if (!providerOrderId) {
      await this.webhookEventModel.create({
        provider: 'razorpay',
        eventId,
        eventType,
        payloadHash,
        status: 'ignored_no_order',
        processedAt: new Date(),
      });
      return { processed: true, ignored: true };
    }

    const payment = await this.paymentModel.findOne({ providerOrderId });
    if (!payment) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Order mapping not found for webhook.',
      );
    }

    // Verify amount and currency match stored order
    if (
      paymentEntity?.amount !== undefined &&
      paymentEntity.amount !== payment.amountMinor
    ) {
      throw new AppException(
        ApiErrorCode.PAYMENT_ERROR,
        'Webhook amount mismatch.',
        undefined,
        422,
      );
    }
    if (
      paymentEntity?.currency &&
      paymentEntity.currency.toUpperCase() !== payment.currency.toUpperCase()
    ) {
      throw new AppException(
        ApiErrorCode.PAYMENT_ERROR,
        'Webhook currency mismatch.',
        undefined,
        422,
      );
    }

    await runInTransaction(this.connection, async (session) => {
      await this.webhookEventModel.create(
        [
          {
            provider: 'razorpay',
            eventId,
            eventType,
            payloadHash,
            status: 'processed',
            processedAt: new Date(),
          },
        ],
        { session },
      );

      if (eventType === 'payment.captured' || eventType === 'order.paid') {
        if (payment.status !== PaymentStatus.SUCCEEDED) {
          assertTransition(
            PAYMENT_TRANSITIONS,
            payment.status,
            PaymentStatus.SUCCEEDED,
            'Payment',
          );
          payment.status = PaymentStatus.SUCCEEDED;
          payment.providerPaymentId = providerPaymentId ?? null;

          const plan = await this.planModel.findById(payment.planId).lean();
          if (!plan) {
            throw new AppException(ApiErrorCode.INTERNAL_ERROR, 'Plan missing.');
          }

          const startsAt = new Date();
          const endsAt = this.computePeriodEnd(startsAt, plan.interval);

          // Expire previous active subscriptions for company
          await this.subscriptionModel.updateMany(
            tenantFilter(payment.companyId, {
              status: SubscriptionStatus.ACTIVE,
            }),
            { $set: { status: SubscriptionStatus.EXPIRED } },
            { session },
          );

          const [sub] = await this.subscriptionModel.create(
            [
              {
                companyId: payment.companyId,
                planId: plan._id,
                planCode: plan.code,
                planName: plan.name,
                status: SubscriptionStatus.ACTIVE,
                startsAt,
                endsAt,
                entitlements: plan.limits,
              },
            ],
            { session },
          );

          payment.subscriptionId = sub._id;
          await payment.save({ session });

          if (payment.couponCode) {
            await this.couponModel.updateOne(
              { code: payment.couponCode },
              { $inc: { usedCount: 1 } },
              { session },
            );
          }

          const invoiceNumber = `INV-${startsAt.getUTCFullYear()}-${crypto
            .randomBytes(4)
            .toString('hex')
            .toUpperCase()}`;
          await this.invoiceModel.create(
            [
              {
                companyId: payment.companyId,
                subscriptionId: sub._id,
                paymentId: payment._id,
                number: invoiceNumber,
                subtotalMinor: payment.amountMinor,
                taxMinor: 0,
                totalMinor: payment.amountMinor,
                currency: payment.currency,
              },
            ],
            { session },
          );

          await this.outboxModel.create(
            [
              {
                eventType: 'billing.payment_succeeded',
                aggregateType: 'Payment',
                aggregateId: payment._id.toString(),
                payload: {
                  companyId: payment.companyId.toString(),
                  planName: plan.name,
                  amountMinor: payment.amountMinor,
                  currency: payment.currency,
                  invoiceNumber,
                },
                status: OutboxStatus.PENDING,
                idempotencyKey: `pay-ok:${payment._id.toString()}`,
              },
            ],
            { session },
          );
        }
      } else if (eventType === 'payment.failed') {
        if (payment.status !== PaymentStatus.FAILED) {
          assertTransition(
            PAYMENT_TRANSITIONS,
            payment.status,
            PaymentStatus.FAILED,
            'Payment',
          );
          payment.status = PaymentStatus.FAILED;
          payment.providerPaymentId = providerPaymentId ?? null;
          await payment.save({ session });
        }
      }
    });

    return { processed: true, deduplicated: false };
  }

  private async activateZeroCostSubscription(
    companyId: Types.ObjectId,
    actorId: string,
    plan: Plan & { _id: Types.ObjectId },
    idempotencyKey: string,
    couponCode: string | null,
    requestId?: string,
  ) {
    const startsAt = new Date();
    const endsAt = this.computePeriodEnd(startsAt, plan.interval);

    const res = await runInTransaction(this.connection, async (session) => {
      await this.subscriptionModel.updateMany(
        tenantFilter(companyId, { status: SubscriptionStatus.ACTIVE }),
        { $set: { status: SubscriptionStatus.EXPIRED } },
        { session },
      );

      const [sub] = await this.subscriptionModel.create(
        [
          {
            companyId,
            planId: plan._id,
            planCode: plan.code,
            planName: plan.name,
            status: SubscriptionStatus.ACTIVE,
            startsAt,
            endsAt,
            entitlements: plan.limits,
          },
        ],
        { session },
      );

      const [payment] = await this.paymentModel.create(
        [
          {
            companyId,
            subscriptionId: sub._id,
            planId: plan._id,
            provider: 'internal',
            idempotencyKey,
            amountMinor: 0,
            currency: plan.currency,
            status: PaymentStatus.SUCCEEDED,
            couponCode,
          },
        ],
        { session },
      );

      await this.auditService.record(
        {
          actorId,
          companyId,
          action: 'billing.subscription_activated',
          resource: 'Subscription',
          resourceId: sub._id.toString(),
          newState: { planCode: plan.code, amountMinor: 0 },
          requestId,
        },
        session,
      );

      return { paymentId: payment._id.toString(), subscriptionId: sub._id.toString() };
    });

    return {
      ...res,
      amountMinor: 0,
      currency: plan.currency,
      status: PaymentStatus.SUCCEEDED,
    };
  }

  private computePeriodEnd(start: Date, interval: BillingInterval): Date {
    const d = new Date(start.getTime());
    if (interval === BillingInterval.DAYS_15) d.setUTCDate(d.getUTCDate() + 15);
    else if (interval === BillingInterval.MONTHLY) d.setUTCMonth(d.getUTCMonth() + 1);
    else if (interval === BillingInterval.QUARTERLY) d.setUTCMonth(d.getUTCMonth() + 3);
    else d.setUTCFullYear(d.getUTCFullYear() + 1);
    return d;
  }
}
