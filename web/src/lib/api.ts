export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// VITE_API_BASE diisi saat build untuk hosting statis (GitHub Pages + Supabase Edge Function),
// mis. https://<ref>.supabase.co/functions/v1/sikpsn-api. Kosong = server Express lokal (cookie sesi).
const env = (import.meta as unknown as { env: Record<string, string | undefined> }).env;
const API_BASE = (env.VITE_API_BASE || '').replace(/\/+$/, '');
const TOKEN_KEY = 'sikpsn_session';

function readToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}
function writeToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* penyimpanan tidak tersedia: sesi hanya bertahan selama tab terbuka */ }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = API_BASE ? readToken() : '';
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      credentials: API_BASE ? 'omit' : 'same-origin',
      ...options,
      headers: {
        ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { 'X-Sikpsn-Session': token } : {}),
        ...(options.headers || {}),
      },
    });
  } catch {
    throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi internet.', 0);
  }
  const text = await res.text();
  let payload: any = null;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = null; }
  if (path.endsWith('/auth/logout')) writeToken(null);
  if (!res.ok) {
    if (res.status === 401 && !path.includes('/login')) {
      writeToken(null);
      window.dispatchEvent(new CustomEvent('sikpsn:unauthorized'));
    }
    throw new ApiError(payload?.error || `Permintaan gagal (${res.status}).`, res.status);
  }
  if (API_BASE && payload?.session_token) writeToken(payload.session_token);
  return payload as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) => request<T>(path, {
    method: 'POST',
    body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
  }),
  put: <T>(path: string, body?: unknown) => request<T>(path, {
    method: 'PUT',
    body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
  }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
