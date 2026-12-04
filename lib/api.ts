export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let memoryToken: string | null = null;
let activeStoreHeader: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setApiAuth(token: string | null, storeId: string | null) {
  memoryToken = token;
  activeStoreHeader = storeId;
}

export function setOnUnauthorized(cb: () => void) {
  onUnauthorizedCallback = cb;
}

export async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  if (activeStoreHeader) {
    headers.set('X-Store-Id', activeStoreHeader);
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (res.status === 401 && memoryToken) {
    memoryToken = null;
    onUnauthorizedCallback?.();
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}
