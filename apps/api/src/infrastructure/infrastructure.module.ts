import { Global, Module } from '@nestjs/common';
import { StorageService } from './storage.service';
import { MessagingService } from './messaging.service';
import { PaymentGatewayService } from './payment-gateway.service';
import { CaptchaService } from './captcha.service';
import { CacheService } from './cache.service';

@Global()
@Module({
  providers: [
    StorageService,
    MessagingService,
    PaymentGatewayService,
    CaptchaService,
    CacheService,
  ],
  exports: [
    StorageService,
    MessagingService,
    PaymentGatewayService,
    CaptchaService,
    CacheService,
  ],
})
export class InfrastructureModule {}
