import { ApiErrorCode, ApiErrorResponse, ApiMeta, ApiSuccessResponse } from '@job-portal/shared';

export class ApiClientError extends Error {
  public readonly code: ApiErrorCode;
  public readonly fields?: Record<string, string>;
  public readonly requestId: string;
  public readonly status: number;

  constructor(
    status: number,
    err: ApiErrorResponse['error'],
  ) {
    super(err.message);
    this.status = status;
    this.code = err.code;
    this.fields = err.fields;
    this.requestId = err.requestId;
  }
}

export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') {
    return (
      process.env.INTERNAL_API_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      'http://localhost:4000/api/v1'
    );
  }
  return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=')[1]) : null;
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  companyId?: string | null;
  skipAuthRefresh?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<{ data: T; meta: ApiMeta }> {
  const baseUrl = getApiBaseUrl().replace(/\/$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${baseUrl}${cleanPath}`;

  const headers = new Headers(options.headers || {});
  if (options.body !== undefined && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const csrfToken = readCookie('jp_csrf');
  if (csrfToken) {
    headers.set('X-CSRF-Token', csrfToken);
  }

  if (options.companyId) {
    headers.set('X-Company-Id', options.companyId);
  } else if (typeof window !== 'undefined') {
    const storedCompanyId = window.localStorage.getItem('jp_active_company_id');
    if (storedCompanyId && !headers.has('X-Company-Id')) {
      headers.set('X-Company-Id', storedCompanyId);
    }
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
    body:
      options.body === undefined
        ? undefined
        : options.body instanceof FormData
          ? options.body
          : JSON.stringify(options.body),
  });

  if (
    res.status === 401 &&
    !options.skipAuthRefresh &&
    !cleanPath.startsWith('/auth/login') &&
    !cleanPath.startsWith('/auth/refresh') &&
    typeof window !== 'undefined'
  ) {
    const refreshed = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    if (refreshed.ok) {
      return apiRequest<T>(path, { ...options, skipAuthRefresh: true });
    }
  }

  const json = (await res.json().catch(() => null)) as
    | ApiSuccessResponse<T>
    | ApiErrorResponse
    | null;

  if (!res.ok) {
    const errPayload = (json as ApiErrorResponse | null)?.error ?? {
      code: ApiErrorCode.INTERNAL_ERROR,
      message: `Request failed with status ${res.status}`,
      requestId: 'client',
    };
    throw new ApiClientError(res.status, errPayload);
  }

  return json as ApiSuccessResponse<T>;
}

export async function apiGet<T>(
  path: string,
  options?: ApiRequestOptions,
): Promise<T> {
  const res = await apiRequest<T>(path, { ...options, method: 'GET' });
  return res.data;
}

export async function apiGetWithMeta<T>(
  path: string,
  options?: ApiRequestOptions,
): Promise<{ data: T; meta: ApiMeta }> {
  return apiRequest<T>(path, { ...options, method: 'GET' });
}
