import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiErrorCode, ApiErrorResponse } from '@job-portal/shared';
import { AppException } from '../errors/app.exception';
import { scrubSensitiveFields } from '../utils/sanitize.util';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { requestId?: string }>();
    const requestId = req?.requestId || 'unknown';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = ApiErrorCode.INTERNAL_ERROR;
    let message = 'An unexpected error occurred.';
    let fields: Record<string, string> | undefined;

    if (exception instanceof AppException) {
      status = exception.getStatus();
      code = exception.code;
      message = exception.message;
      fields = exception.fields;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();

      if (status === HttpStatus.BAD_REQUEST) {
        code = ApiErrorCode.VALIDATION_ERROR;
        if (typeof body === 'object' && body !== null && 'message' in body) {
          const msg = (body as { message: unknown }).message;
          if (Array.isArray(msg)) {
            message = 'Please correct the highlighted fields.';
            fields = {};
            msg.forEach((m, idx) => {
              const text = String(m);
              const firstWord = text.split(' ')[0] || `field_${idx}`;
              fields![firstWord] = text;
            });
          } else {
            message = String(msg);
          }
        } else {
          message = exception.message;
        }
      } else if (status === HttpStatus.UNAUTHORIZED) {
        code = ApiErrorCode.UNAUTHENTICATED;
        message = 'Authentication required.';
      } else if (status === HttpStatus.FORBIDDEN) {
        code = ApiErrorCode.FORBIDDEN;
        message = 'You do not have permission to perform this action.';
      } else if (status === HttpStatus.NOT_FOUND) {
        code = ApiErrorCode.NOT_FOUND;
        message = 'Resource not found.';
      } else if (status === HttpStatus.TOO_MANY_REQUESTS) {
        code = ApiErrorCode.RATE_LIMITED;
        message = 'Too many requests. Please try again later.';
      } else {
        message = exception.message;
      }
    } else if (this.isMongoDuplicateKeyError(exception)) {
      status = HttpStatus.CONFLICT;
      code = ApiErrorCode.CONFLICT;
      message = 'A conflicting record already exists.';
    } else if (exception instanceof Error) {
      // Log scrubbed stack trace without leaking internals to client
      this.logger.error(
        `Unhandled error [${requestId}] ${req?.method} ${req?.url}: ${exception.message}`,
        scrubSensitiveFields({ stack: exception.stack }),
      );
    }

    const payload: ApiErrorResponse = {
      error: {
        code,
        message,
        ...(fields ? { fields } : {}),
        requestId,
      },
    };

    res.status(status).json(payload);
  }

  private isMongoDuplicateKeyError(err: unknown): boolean {
    return (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code: unknown }).code === 11000
    );
  }
}
