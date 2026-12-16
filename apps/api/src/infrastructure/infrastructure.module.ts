import { Global, Module } from '@nestjs/common';
import { StorageService } from './storage.service';
import { MessagingService } from './messaging.service';
import { PaymentGatewayService } from './payment-gateway.service';
import { CaptchaService } from './captcha.service';

@Global()
@Module({
  providers: [
    StorageService,
    MessagingService,
    PaymentGatewayService,
    CaptchaService,
  ],
  exports: [
    StorageService,
    MessagingService,
    PaymentGatewayService,
    CaptchaService,
  ],
})
export class InfrastructureModule {}
