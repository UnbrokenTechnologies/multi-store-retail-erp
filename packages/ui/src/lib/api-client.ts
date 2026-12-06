import { getApiBaseUrl } from '@retail-erp/config';

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  token?: string | null;
}

export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const baseUrl = getApiBaseUrl().replace(/\/$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const storedToken =
    typeof window !== 'undefined' ? window.sessionStorage.getItem('erp_access_token') : null;
  const selectedTenantId =
    typeof window !== 'undefined' ? window.sessionStorage.getItem('erp_selected_tenant_id') : null;
  const authToken = options.token ?? storedToken;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  if (selectedTenantId && !headers['x-tenant-id']) {
    headers['x-tenant-id'] = selectedTenantId;
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl}${cleanPath}`, {
      ...options,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (err) {
    const base = baseUrl.replace(/\/api\/v1$/, '');
    throw new ApiClientError(
      `Cannot reach the API at ${base}. Start the API on port 4000 and confirm NEXT_PUBLIC_API_URL.`,
      0,
      err,
    );
  }

  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = { message: text };
    }
  }

  if (!res.ok) {
    const msg =
      (typeof json.message === 'string' && json.message) ||
      (typeof json.error === 'string' && json.error) ||
      `Request failed with status ${res.status}`;
    throw new ApiClientError(msg, res.status, json);
  }

  return json as T;
}
