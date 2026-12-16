import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  RawBodyRequest,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CompanyPermission } from '@job-portal/shared';
import {
  AuthContextPayload,
  CurrentTenant,
  CurrentUser,
  Public,
  RequireCompanyPermission,
  TenantContextPayload,
} from '../auth/decorators/auth.decorators';
import { CompanyTenantGuard } from '../auth/guards/company-tenant.guard';
import { CreateCheckoutDto } from './billing.dto';
import { BillingService } from './billing.service';

@ApiTags('Billing & Subscriptions')
@Controller()
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Public()
  @Get('plans')
  listPlans() {
    return this.billingService.listActivePlans();
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.BILLING_MANAGE)
  @Post('subscriptions/checkout')
  createCheckout(
    @CurrentTenant() tenant: TenantContextPayload,
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: CreateCheckoutDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.billingService.createCheckout(
      tenant,
      user.userId,
      dto,
      req.requestId,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.BILLING_READ)
  @Get('subscriptions/current')
  getCurrentSubscription(@CurrentTenant() tenant: TenantContextPayload) {
    return this.billingService.getCurrentSubscription(tenant);
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.BILLING_READ)
  @Get('billing/payments')
  listPayments(@CurrentTenant() tenant: TenantContextPayload) {
    return this.billingService.listPayments(tenant);
  }

  @Public()
  @Post('payments/webhook')
  handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-razorpay-signature') signature: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    const rawBody = req.rawBody
      ? req.rawBody.toString('utf8')
      : JSON.stringify(body);
    return this.billingService.handleWebhook(
      rawBody,
      signature,
      body as Parameters<BillingService['handleWebhook']>[2],
    );
  }
}
