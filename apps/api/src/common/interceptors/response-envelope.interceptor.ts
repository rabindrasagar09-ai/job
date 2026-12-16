import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiMeta, ApiSuccessResponse } from '@job-portal/shared';

export interface PaginatedPayload<T> {
  __paginated: true;
  items: T[];
  meta: Omit<ApiMeta, 'requestId'>;
}

export function paginated<T>(
  items: T[],
  meta: Omit<ApiMeta, 'requestId'>,
): PaginatedPayload<T> {
  return { __paginated: true, items, meta };
}

@Injectable()
export class ResponseEnvelopeInterceptor<T>
  implements NestInterceptor<T, ApiSuccessResponse<T>>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<ApiSuccessResponse<T>> {
    const req = context.switchToHttp().getRequest<{ requestId?: string }>();
    const requestId = req?.requestId || 'unknown';

    return next.handle().pipe(
      map((payload: unknown) => {
        if (
          payload &&
          typeof payload === 'object' &&
          '__paginated' in payload &&
          (payload as PaginatedPayload<unknown>).__paginated === true
        ) {
          const p = payload as PaginatedPayload<T>;
          return {
            data: p.items as unknown as T,
            meta: {
              ...p.meta,
              requestId,
            },
          };
        }

        return {
          data: payload as T,
          meta: { requestId },
        };
      }),
    );
  }
}
