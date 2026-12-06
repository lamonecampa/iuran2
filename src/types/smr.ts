export type UserRole = 'SUPER_ADMIN' | 'WARGA';

export type AccountStatus = 'ACTIVE' | 'INACTIVE' | 'NO_ACCOUNT';

export type InvoiceStatus = 'UNPAID' | 'PENDING_VERIFICATION' | 'PAID';

export type PaymentStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export type BackendMode = 'apps_script' | 'local_api';

export interface AuthUser {
  user_id?: string;
  username: string;
  role: UserRole;
  resident_id: string;
  must_change_password: boolean;
}

export interface UserProfile {
  username: string;
  role: UserRole;
  phone: string;
  nama: string;
  kavling?: string;
  resident_id?: string;
  must_change_password?: boolean;
}

export interface ResidentRecord {
  resident_id: string;
  kavling: string;
  nama: string;
  phone: string;
  status: string;
  account_status: AccountStatus;
  username: string;
}

export interface CategoryRecord {
  kategori_id: string;
  nama: string;
  nominal_default: number;
  aktif: boolean;
}

export interface InvoiceRecord {
  invoice_id: string;
  resident_id: string;
  kavling?: string;
  resident_nama?: string;
  kategori_id: string;
  kategori_nama?: string;
  periode: string;
  nominal: number;
  jatuh_tempo: string;
  status: InvoiceStatus;
  paid_verified?: number;
  remaining?: number;
  is_overdue?: boolean;
  is_upcoming?: boolean;
  created_at?: string;
}

export interface PaymentRecord {
  payment_id: string;
  invoice_id: string;
  resident_id: string;
  kavling?: string;
  resident_nama?: string;
  periode?: string;
  kategori_nama?: string;
  tanggal: string;
  nominal: number;
  metode: string;
  bukti_url: string;
  catatan?: string;
  status: PaymentStatus;
  verifikator: string;
  verified_at?: string;
  source?: 'WEB' | 'MOBILE' | 'ADMIN';
}

export interface ExpenseRecord {
  expense_id: string;
  tanggal: string;
  kategori: string;
  uraian: string;
  nominal: number;
  created_by?: string;
}

export interface AuditLogRecord {
  event_id: string;
  actor_user_id: string;
  action: string;
  target_id: string;
  details: string;
  created_at: string;
  source?: string;
}

export interface FinancialSummary {
  total_tagihan_berjalan: number;
  total_tunggakan: number;
  total_tagihan_mendatang: number;
  saldo_kewajiban_warga: number;
  total_pemasukan_terverifikasi: number;
  total_pengeluaran: number;
  saldo_kas_perumahan: number;
  pending_payments_count: number;
}

export interface SyncStatusResponse {
  ok: boolean;
  mode: BackendMode;
  gasConfigured: boolean;
  gasJsonReady: boolean;
  gasUrlMasked: string;
  gasMessage: string;
  needsBootstrap: boolean;
  syncVersion: number;
  lastCheckedAt: string;
  spreadsheetId: string;
}

export interface ResidentDashboardPayload {
  profile: UserProfile;
  summary: {
    total_kewajiban: number;
    total_tunggakan: number;
    tagihan_mendatang: number;
    total_terbayar: number;
  };
  invoices: InvoiceRecord[];
  payments: PaymentRecord[];
  categories: CategoryRecord[];
  syncVersion: number;
}

export interface AdminDashboardPayload {
  profile: UserProfile;
  summary: FinancialSummary;
  residents: ResidentRecord[];
  categories: CategoryRecord[];
  invoices: InvoiceRecord[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  auditLogs: AuditLogRecord[];
  syncVersion: number;
}
