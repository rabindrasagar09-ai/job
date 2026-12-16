import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  BillingInterval,
  PaymentStatus,
  SubscriptionStatus,
} from '@job-portal/shared';

@Schema({ collection: 'plans', timestamps: true })
export class Plan {
  @Prop({ required: true, trim: true, lowercase: true })
  code: string;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true })
  description: string;

  @Prop({ required: true, min: 0 })
  priceMinor: number;

  @Prop({ required: true, default: 'INR' })
  currency: string;

  @Prop({ required: true, enum: BillingInterval })
  interval: BillingInterval;

  @Prop({
    type: {
      activeJobs: { type: Number, required: true },
      totalJobPosts: { type: Number, required: true },
      featuredCredits: { type: Number, default: 0 },
      teamMembers: { type: Number, default: 5 },
    },
    required: true,
  })
  limits: {
    activeJobs: number;
    totalJobPosts: number;
    featuredCredits: number;
    teamMembers: number;
  };

  @Prop({ type: [String], default: [] })
  features: string[];

  @Prop({ default: true })
  active: boolean;

  @Prop({ default: true })
  isIllustrativePlaceholder: boolean;
}

export type PlanDocument = HydratedDocument<Plan>;
export const PlanSchema = SchemaFactory.createForClass(Plan);
PlanSchema.index({ code: 1 }, { unique: true });
PlanSchema.index({ active: 1 });

@Schema({ collection: 'coupons', timestamps: true })
export class Coupon {
  @Prop({ required: true, trim: true, uppercase: true })
  code: string;

  @Prop({ required: true, min: 1, max: 100 })
  discountPercent: number;

  @Prop({ type: Date, default: null })
  expiresAt?: Date | null;

  @Prop({ type: Number, default: null })
  maxUses?: number | null;

  @Prop({ default: 0 })
  usedCount: number;

  @Prop({ default: true })
  active: boolean;
}

export type CouponDocument = HydratedDocument<Coupon>;
export const CouponSchema = SchemaFactory.createForClass(Coupon);
CouponSchema.index({ code: 1 }, { unique: true });

@Schema({ collection: 'subscriptions', timestamps: true })
export class Subscription {
  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Plan', required: true })
  planId: Types.ObjectId;

  @Prop({ required: true })
  planCode: string;

  @Prop({ required: true })
  planName: string;

  @Prop({ required: true, enum: SubscriptionStatus })
  status: SubscriptionStatus;

  @Prop({ required: true })
  startsAt: Date;

  @Prop({ required: true })
  endsAt: Date;

  @Prop({
    type: {
      activeJobs: { type: Number, required: true },
      totalJobPosts: { type: Number, required: true },
      featuredCredits: { type: Number, default: 0 },
      teamMembers: { type: Number, default: 5 },
    },
    required: true,
  })
  entitlements: {
    activeJobs: number;
    totalJobPosts: number;
    featuredCredits: number;
    teamMembers: number;
  };
}

export type SubscriptionDocument = HydratedDocument<Subscription>;
export const SubscriptionSchema = SchemaFactory.createForClass(Subscription);
SubscriptionSchema.index({ companyId: 1, status: 1, endsAt: 1 });

@Schema({ collection: 'payments', timestamps: true })
export class Payment {
  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Subscription', default: null })
  subscriptionId?: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'Plan', required: true })
  planId: Types.ObjectId;

  @Prop({ required: true, default: 'razorpay' })
  provider: string;

  @Prop({ type: String, default: null })
  providerOrderId?: string | null;

  @Prop({ type: String, default: null })
  providerPaymentId?: string | null;

  @Prop({ required: true })
  idempotencyKey: string;

  @Prop({ required: true, min: 0 })
  amountMinor: number;

  @Prop({ required: true, default: 'INR' })
  currency: string;

  @Prop({
    required: true,
    enum: PaymentStatus,
    default: PaymentStatus.CREATED,
  })
  status: PaymentStatus;

  @Prop({ type: String, default: null })
  couponCode?: string | null;
}

export type PaymentDocument = HydratedDocument<Payment>;
export const PaymentSchema = SchemaFactory.createForClass(Payment);
PaymentSchema.index({ companyId: 1, createdAt: -1 });
PaymentSchema.index(
  { providerOrderId: 1 },
  { unique: true, partialFilterExpression: { providerOrderId: { $type: 'string' } } },
);
PaymentSchema.index(
  { providerPaymentId: 1 },
  { unique: true, partialFilterExpression: { providerPaymentId: { $type: 'string' } } },
);
PaymentSchema.index({ companyId: 1, idempotencyKey: 1 }, { unique: true });

@Schema({ collection: 'payment_webhook_events', timestamps: true })
export class PaymentWebhookEvent {
  @Prop({ required: true })
  provider: string;

  @Prop({ required: true })
  eventId: string;

  @Prop({ required: true })
  eventType: string;

  @Prop({ required: true })
  payloadHash: string;

  @Prop({ required: true, default: 'processed' })
  status: string;

  @Prop({ required: true, default: () => new Date() })
  processedAt: Date;
}

export type PaymentWebhookEventDocument = HydratedDocument<PaymentWebhookEvent>;
export const PaymentWebhookEventSchema =
  SchemaFactory.createForClass(PaymentWebhookEvent);
PaymentWebhookEventSchema.index({ provider: 1, eventId: 1 }, { unique: true });

@Schema({ collection: 'invoices', timestamps: true })
export class Invoice {
  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Subscription', required: true })
  subscriptionId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Payment', required: true })
  paymentId: Types.ObjectId;

  @Prop({ required: true })
  number: string;

  @Prop({ required: true })
  subtotalMinor: number;

  @Prop({ required: true, default: 0 })
  taxMinor: number;

  @Prop({ required: true })
  totalMinor: number;

  @Prop({ required: true, default: 'INR' })
  currency: string;

  @Prop({ type: String, default: null })
  objectKey?: string | null;
}

export type InvoiceDocument = HydratedDocument<Invoice>;
export const InvoiceSchema = SchemaFactory.createForClass(Invoice);
InvoiceSchema.index({ companyId: 1, createdAt: -1 });
InvoiceSchema.index({ number: 1 }, { unique: true });
