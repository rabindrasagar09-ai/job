import { HttpException } from '@nestjs/common';
import { ApiErrorCode, ERROR_HTTP_STATUS } from '@job-portal/shared';

export class AppException extends HttpException {
  public readonly code: ApiErrorCode;
  public readonly fields?: Record<string, string>;

  constructor(
    code: ApiErrorCode,
    message: string,
    fields?: Record<string, string>,
    httpStatusOverride?: number,
  ) {
    const status = httpStatusOverride ?? ERROR_HTTP_STATUS[code] ?? 500;
    super({ code, message, fields }, status);
    this.code = code;
    this.fields = fields;
  }
}
