import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import {
  AllowPendingVerification,
  AuthContextPayload,
  CurrentUser,
  Public,
} from './decorators/auth.decorators';
import {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  SendOtpDto,
  SwitchCompanyDto,
  VerifyEmailDto,
  VerifyOtpDto,
} from './auth.dto';
import { AuthService, SessionTokensResult } from './auth.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  private readonly isProd: boolean;

  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {
    this.isProd = this.config.get<string>('NODE_ENV') === 'production';
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.authService.register(dto, req.ip, req.requestId);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request & { requestId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto, {
      userAgent: req.header('user-agent'),
      ipAddress: req.ip,
      requestId: req.requestId,
    });
    this.setSessionCookies(res, result);
    return result.context;
  }

  @AllowPendingVerification()
  @Post('logout')
  async logout(
    @CurrentUser() user: AuthContextPayload,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.authService.logout(user.sessionId, user.userId);
    this.clearSessionCookies(res);
    return out;
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawRefresh = req.cookies?.['jp_refresh'] as string | undefined;
    const result = await this.authService.refreshSession(rawRefresh, {
      userAgent: req.header('user-agent'),
      ipAddress: req.ip,
    });
    this.setSessionCookies(res, result);
    return result.context;
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('verify-email')
  async verifyEmail(
    @Body() dto: VerifyEmailDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.authService.verifyEmail(dto, req.requestId);
  }

  @AllowPendingVerification()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('send-otp')
  async sendOtp(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: SendOtpDto,
    @Req() req: Request,
  ) {
    return this.authService.sendPhoneOtp(user.userId, dto, req.ip);
  }

  @AllowPendingVerification()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('verify-otp')
  async verifyOtp(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: VerifyOtpDto,
  ) {
    return this.authService.verifyPhoneOtp(user.userId, dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('forgot-password')
  async forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: Request) {
    return this.authService.forgotPassword(dto, req.ip);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('reset-password')
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.authService.resetPassword(dto, req.requestId);
  }

  @AllowPendingVerification()
  @Get('me')
  async me(@CurrentUser() user: AuthContextPayload) {
    return this.authService.getAuthContext(user.userId, user.activeCompanyId);
  }

  @Post('switch-company')
  async switchCompany(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: SwitchCompanyDto,
  ) {
    return this.authService.switchActiveCompany(
      user.userId,
      user.sessionId,
      dto.companyId,
    );
  }

  private setSessionCookies(res: Response, tokens: SessionTokensResult): void {
    res.cookie('jp_access', tokens.accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.isProd,
      maxAge: tokens.accessTtlSeconds * 1000,
      path: '/',
    });
    res.cookie('jp_refresh', tokens.refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.isProd,
      maxAge: tokens.refreshTtlDays * 24 * 60 * 60 * 1000,
      path: '/api/v1/auth',
    });
    res.cookie('jp_csrf', tokens.csrfToken, {
      httpOnly: false,
      sameSite: 'lax',
      secure: this.isProd,
      maxAge: tokens.refreshTtlDays * 24 * 60 * 60 * 1000,
      path: '/',
    });
  }

  private clearSessionCookies(res: Response): void {
    res.clearCookie('jp_access', { path: '/' });
    res.clearCookie('jp_refresh', { path: '/api/v1/auth' });
    res.clearCookie('jp_csrf', { path: '/' });
  }
}
