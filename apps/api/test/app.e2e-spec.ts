import {
  Body,
  Controller,
  Get,
  INestApplication,
  Post,
  ValidationPipe,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { IsString, MinLength } from 'class-validator';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { ApiErrorCode } from '@job-portal/shared';
import { AppException } from '../src/common/errors/app.exception';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { ResponseEnvelopeInterceptor } from '../src/common/interceptors/response-envelope.interceptor';
import { Public } from '../src/modules/auth/decorators/auth.decorators';
import { CsrfGuard } from '../src/modules/auth/guards/csrf.guard';

class SampleMutationDto {
  @IsString()
  @MinLength(2)
  title: string;
}

@Controller('e2e-probe')
class E2eProbeController {
  @Public()
  @Get('public')
  getPublic() {
    return { status: 'ok' };
  }

  @Public()
  @Post('public-webhook')
  postWebhook(@Body() body: { signatureValid?: boolean }) {
    if (!body?.signatureValid) {
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Invalid payment webhook signature.',
      );
    }
    return { accepted: true };
  }

  @Post('protected-action')
  postProtected(@Body() dto: SampleMutationDto) {
    return { title: dto.title };
  }
}

describe('HTTP Contract, CSRF & Envelope (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [E2eProbeController],
      providers: [
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_FILTER, useClass: GlobalExceptionFilter },
        { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser('test-cookie-secret'));
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('wraps public GET responses in standard success envelope', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/e2e-probe/public')
      .expect(200);

    expect(res.body.data).toEqual({ status: 'ok' });
    expect(res.body.meta).toBeDefined();
    expect(res.body.meta.requestId).toBeDefined();
  });

  it('blocks cookie-authenticated state-changing request without matching X-CSRF-Token', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/e2e-probe/protected-action')
      .set('Cookie', ['jp_access=dummy-jwt; jp_csrf=csrf-secret-123'])
      .send({ title: 'Senior Backend Engineer' })
      .expect(403);

    expect(res.body.error).toBeDefined();
    expect(res.body.error.code).toBe(ApiErrorCode.FORBIDDEN);
  });

  it('allows cookie-authenticated POST when X-CSRF-Token matches jp_csrf', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/e2e-probe/protected-action')
      .set('Cookie', ['jp_access=dummy-jwt; jp_csrf=csrf-secret-123'])
      .set('X-CSRF-Token', 'csrf-secret-123')
      .send({ title: 'Senior Backend Engineer' })
      .expect(201);

    expect(res.body.data).toEqual({ title: 'Senior Backend Engineer' });
    expect(res.body.meta).toBeDefined();
  });

  it('rejects non-whitelisted DTO properties with validation error envelope', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/e2e-probe/protected-action')
      .set('Cookie', ['jp_access=dummy-jwt; jp_csrf=csrf-secret-123'])
      .set('X-CSRF-Token', 'csrf-secret-123')
      .send({ title: 'Valid Title', unexpectedAdminFlag: true })
      .expect(400);

    expect(res.body.error).toBeDefined();
    expect(res.body.error.code).toBe(ApiErrorCode.VALIDATION_ERROR);
  });

  it('returns standard unauthorized error envelope when webhook signature fails', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/e2e-probe/public-webhook')
      .send({ signatureValid: false })
      .expect(401);

    expect(res.body.error).toBeDefined();
    expect(res.body.error.code).toBe(ApiErrorCode.UNAUTHENTICATED);
  });
});
