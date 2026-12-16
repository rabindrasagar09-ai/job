import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthGuard } from './guards/auth.guard';
import { PlatformRoleGuard } from './guards/platform-role.guard';
import { CompanyTenantGuard } from './guards/company-tenant.guard';

@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthGuard, PlatformRoleGuard, CompanyTenantGuard],
  exports: [AuthService, AuthGuard, PlatformRoleGuard, CompanyTenantGuard],
})
export class AuthModule {}
