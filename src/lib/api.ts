import type {
  AdminDashboardPayload,
  AuthUser,
  BackendMode,
  ResidentDashboardPayload,
  SyncStatusResponse,
} from '../types/smr';

// Set VITE_API_BASE_URL to the deployed Express backend origin in GitHub Actions.
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\\/$/, '');

let inMemoryToken = '';

export function setAuthToken(token: string) {
  inMemoryToken = token;
}

export function getAuthToken(): string {
  return inMemoryToken;
}

export function clearAuthToken() {
  inMemoryToken = '';
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  const response = await fetch(`${API_BASE_URL}${url}`, { ...options, headers });
  const data = await response.json().catch(() => ({ ok: false, error: 'Respons server tidak valid.' }));
  if (!response.ok || !data.ok) {
    throw new Error(data.error || `Permintaan gagal (${response.status}).`);
  }
  return data as T;
}

export function formatRp(amount: number | undefined | null): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));
}

export function formatDateTime(value: string | undefined | null): string {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDateOnly(value: string | undefined | null): string {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export const smrApi = {
  getSyncStatus: () => apiFetch<SyncStatusResponse>('/api/sync/status'),

  getGasTemplate: () => apiFetch<{ ok: boolean; code: string; spreadsheetId: string }>('/api/gas-template'),

  configureGasUrl: (gasUrl: string) =>
    apiFetch<{
      ok: boolean;
      mode: BackendMode;
      gasJsonReady: boolean;
      gasUrlMasked: string;
      gasMessage: string;
      syncVersion: number;
    }>('/api/sync/configure-gas', {
      method: 'POST',
      body: JSON.stringify({ gasUrl }),
    }),

  bootstrapSuperAdmin: (payload: { username: string; phone: string; password: string }) =>
    apiFetch<{ ok: boolean; message: string }>('/api/bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (username: string, password: string) =>
    apiFetch<{ ok: boolean; mode: BackendMode; token: string; user: AuthUser; syncVersion: number }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ username, password, source: 'WEB' }),
      },
    ),

  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  updateMyPhone: (phone: string) =>
    apiFetch<{ ok: boolean; phone: string }>('/api/profile/phone', {
      method: 'PUT',
      body: JSON.stringify({ phone }),
    }),

  changeMyPassword: (oldPassword: string, newPassword: string) =>
    apiFetch<{ ok: boolean }>('/api/profile/password', {
      method: 'PUT',
      body: JSON.stringify({ oldPassword, newPassword }),
    }),

  getResidentDashboard: () => apiFetch<{ ok: boolean } & ResidentDashboardPayload>('/api/resident/dashboard'),

  submitPayment: (payload: {
    invoice_id: string;
    nominal: number;
    metode: string;
    bukti_url: string;
    catatan: string;
  }) =>
    apiFetch<{ ok: boolean; payment_id: string }>('/api/resident/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAdminDashboard: () => apiFetch<{ ok: boolean } & AdminDashboardPayload>('/api/admin/dashboard'),

  createResident: (payload: {
    kavling: string;
    nama: string;
    phone: string;
    username: string;
    password: string;
  }) =>
    apiFetch<{ ok: boolean; resident_id: string; username: string }>('/api/admin/residents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateResident: (
    residentId: string,
    payload: { kavling: string; nama: string; phone: string; username: string },
  ) =>
    apiFetch<{ ok: boolean }>(`/api/admin/residents/${encodeURIComponent(residentId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  resetResidentPassword: (residentId: string, newPassword: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/residents/${encodeURIComponent(residentId)}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    }),

  setResidentStatus: (residentId: string, status: 'ACTIVE' | 'INACTIVE') =>
    apiFetch<{ ok: boolean }>(`/api/admin/residents/${encodeURIComponent(residentId)}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),

  saveCategory: (payload: { kategori_id?: string; nama: string; nominal_default: number; aktif?: boolean }) =>
    apiFetch<{ ok: boolean; kategori_id: string }>('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  issueInvoices: (payload: {
    kategori_id: string;
    periode: string;
    jatuh_tempo: string;
    resident_id: string;
    nominal?: number;
  }) =>
    apiFetch<{ ok: boolean; createdCount: number }>('/api/admin/invoices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyPayment: (paymentId: string, decision: 'VERIFIED' | 'REJECTED') =>
    apiFetch<{ ok: boolean }>(`/api/admin/payments/${encodeURIComponent(paymentId)}/verify`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    }),

  createExpense: (payload: { tanggal: string; kategori: string; uraian: string; nominal: number }) =>
    apiFetch<{ ok: boolean; expense_id: string }>('/api/admin/expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
