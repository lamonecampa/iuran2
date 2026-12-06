import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  LayoutDashboard,
  Link2,
  LogOut,
  Receipt,
  RefreshCw,
  ScrollText,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { formatDateOnly, formatDateTime, formatRp, smrApi } from '../lib/api';
import type { AdminDashboardPayload, ResidentRecord, SyncStatusResponse } from '../types/smr';
import { GasIntegrationPanel } from './GasIntegrationPanel';

interface AdminDashboardProps {
  syncStatus: SyncStatusResponse | null;
  liveSyncTick: number;
  onRefreshStatus: () => Promise<void>;
  onSignOut: () => void;
}

type AdminTab = 'overview' | 'residents' | 'billing' | 'payments' | 'integration' | 'audit';

export function AdminDashboard({
  syncStatus,
  liveSyncTick,
  onRefreshStatus,
  onSignOut,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<AdminDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState('');

  // Resident filters & create form
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    kavling: '',
    nama: '',
    phone: '',
    username: '',
    password: '',
  });

  // Edit / Reset password modal
  const [editingResident, setEditingResident] = useState<ResidentRecord | null>(null);
  const [editForm, setEditForm] = useState({ kavling: '', nama: '', phone: '', username: '' });
  const [resetPwValue, setResetPwValue] = useState('');

  // Billing forms
  const [catForm, setCatForm] = useState({ nama: '', nominal_default: '' });
  const [issueForm, setIssueForm] = useState({
    kategori_id: '',
    periode: new Date().toISOString().slice(0, 7),
    jatuh_tempo: `${new Date().toISOString().slice(0, 7)}-10`,
    resident_id: 'ALL',
    nominal: '',
  });

  // Expense form
  const [expenseForm, setExpenseForm] = useState({
    tanggal: new Date().toISOString().slice(0, 10),
    kategori: 'Keamanan & Kebersihan',
    uraian: '',
    nominal: '',
  });

  // Admin own profile forms
  const [adminPhone, setAdminPhone] = useState('');
  const [adminOldPw, setAdminOldPw] = useState('');
  const [adminNewPw, setAdminNewPw] = useState('');

  const loadData = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    else setRefreshing(true);
    setError('');
    try {
      const res = await smrApi.getAdminDashboard();
      setData(res);
      setAdminPhone(res.profile.phone || '');
      if (!issueForm.kategori_id && res.categories.length > 0) {
        setIssueForm((prev) => ({ ...prev, kategori_id: res.categories[0].kategori_id }));
      }
      setLastSyncedAt(
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat dashboard admin.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [issueForm.kategori_id]);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (liveSyncTick > 0) {
      void loadData(true);
    }
  }, [liveSyncTick, loadData]);

  const filteredResidents = useMemo(() => {
    const list = data?.residents || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((r) => {
      const matchesQ =
        !q || [r.kavling, r.nama, r.username, r.phone].join(' ').toLowerCase().includes(q);
      const matchesStatus = !statusFilter || r.account_status === statusFilter;
      return matchesQ && matchesStatus;
    });
  }, [data?.residents, searchQuery, statusFilter]);

  async function handleCreateResident(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      await smrApi.createResident(createForm);
      setCreateForm({ kavling: '', nama: '', phone: '', username: '', password: '' });
      setShowCreateModal(false);
      setFeedback({ text: 'Akun warga baru berhasil dibuat dan siap dipakai di Web & Mobile.' });
      await loadData(true);
    } catch (err) {
      setFeedback({ text: err instanceof Error ? err.message : 'Gagal membuat akun warga.', error: true });
    }
  }

  function openEditModal(r: ResidentRecord) {
    setEditingResident(r);
    setEditForm({
      kavling: r.kavling,
      nama: r.nama,
      phone: r.phone,
      username: r.username,
    });
    setResetPwValue('');
  }

  async function handleUpdateResident(e: React.FormEvent) {
    e.preventDefault();
    if (!editingResident) return;
    setFeedback(null);
    try {
      await smrApi.updateResident(editingResident.resident_id, editForm);
      setEditingResident(null);
      setFeedback({ text: 'Data warga dan username diperbarui.' });
      await loadData(true);
    } catch (err) {
      setFeedback({ text: err instanceof Error ? err.message : 'Gagal memperbarui warga.', error: true });
    }
  }

  async function handleResetResidentPw(e: React.FormEvent) {
    e.preventDefault();
    if (!editingResident) return;
    setFeedback(null);
    try {
      await smrApi.resetResidentPassword(editingResident.resident_id, resetPwValue);
      setResetPwValue('');
      setEditingResident(null);
      setFeedback({ text: 'Password warga direset. Warga wajib menggantinya saat login berikutnya.' });
      await loadData(true);
    } catch (err) {
      setFeedback({ text: err instanceof Error ? err.message : 'Gagal mereset password.', error: true });
    }
  }

  async function handleToggleStatus(r: ResidentRecord) {
    const next = r.account_status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setFeedback(null);
    try {
      await smrApi.setResidentStatus(r.resident_id, next);
      setFeedback({ text: `Status akun ${r.username} diubah menjadi ${next}.` });
      await loadData(true);
    } catch (err) {
      setFeedback({ text: err instanceof Error ? err.message : 'Gagal mengubah status akun.', error: true });
    }
  }

  async function handleSaveCategory(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      await smrApi.saveCategory({
        nama: catForm.nama,
        nominal_default: Number(catForm.nominal_default),
      });
      setCatForm({ nama: '', nominal_default: '' });
      setFeedback({ text: 'Kategori iuran berhasil disimpan.' });
      await loadData(true);
    } catch (err) {
      setFeedback({ text: err instanceof Error ? err.message : 'Gagal menyimpan kategori.', error: true });
    }
  }

  async function handleIssueInvoices(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await smrApi.issueInvoices({
        kategori_id: issueForm.kategori_id,
        periode: issueForm.periode,
        jatuh_tempo: issueForm.jatuh_tempo,
        resident_id: issueForm.resident_id,
        nominal: issueForm.nominal ? Number(issueForm.nominal) : undefined,
      });
      setFeedback({ text: `Berhasil menerbitkan ${res.createdCount} tagihan baru.` });
      await loadData(true);
    } catch (err) {
      setFeedback({ text: err instanceof Error ? err.message : 'Gagal menerbitkan tagihan.', error: true });
    }
  }

  async function handleVerifyPayment(paymentId: string, decision: 'VERIFIED' | 'REJECTED') {
    setFeedback(null);
    try {
      await smrApi.verifyPayment(paymentId, decision);
      setFeedback({
        text:
          decision === 'VERIFIED'
            ? 'Pembayaran terverifikasi. Saldo kas dan tagihan warga otomatis diperbarui.'
            : 'Pembayaran ditolak.',
      });
      await loadData(true);
    } catch (err) {
      setFeedback({ text: err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran.', error: true });
    }
  }

  async function handleCreateExpense(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      await smrApi.createExpense({
        tanggal: expenseForm.tanggal,
        kategori: expenseForm.kategori,
        uraian: expenseForm.uraian,
        nominal: Number(expenseForm.nominal),
      });
      setExpenseForm({ ...expenseForm, uraian: '', nominal: '' });
      setFeedback({ text: 'Pengeluaran kas perumahan berhasil dicatat.' });
      await loadData(true);
    } catch (err) {
      setFeedback({ text: err instanceof Error ? err.message : 'Gagal mencatat pengeluaran.', error: true });
    }
  }

  async function handleAdminProfileSave(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      await smrApi.updateMyPhone(adminPhone);
      setFeedback({ text: 'Nomor WhatsApp Super Admin diperbarui.' });
      await loadData(true);
    } catch (err) {
      setFeedback({ text: err instanceof Error ? err.message : 'Gagal memperbarui nomor HP.', error: true });
    }
  }

  async function handleAdminPasswordSave(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      await smrApi.changeMyPassword(adminOldPw, adminNewPw);
      setAdminOldPw('');
      setAdminNewPw('');
      setFeedback({ text: 'Password Super Admin berhasil diganti.' });
    } catch (err) {
      setFeedback({ text: err instanceof Error ? err.message : 'Gagal mengganti password.', error: true });
    }
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Ringkasan Kas', icon: LayoutDashboard },
    { id: 'residents', label: 'Warga & Akun', icon: Users },
    { id: 'billing', label: 'Tagihan & Kategori', icon: Receipt },
    { id: 'payments', label: 'Verifikasi & Kas', icon: Wallet },
    { id: 'integration', label: 'Integrasi Mobile & GAS', icon: Link2 },
    { id: 'audit', label: 'Log Audit', icon: ScrollText },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white flex flex-col justify-between shrink-0">
        <div>
          <div className="h-16 px-6 border-b border-slate-200 flex items-center justify-between">
            <span className="text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
              SMR-ONE Admin
            </span>
            <span className="font-mono text-xs text-emerald-700 font-semibold">SUPER</span>
          </div>

          <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    tab === item.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                  {item.id === 'payments' && (data?.summary.pending_payments_count ?? 0) > 0 && (
                    <span className="ml-auto font-mono text-xs text-amber-500 font-semibold">
                      {data?.summary.pending_payments_count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 hidden lg:block space-y-3">
          <div className="text-xs text-slate-500">
            <div className="font-semibold text-slate-700">
              {syncStatus?.mode === 'apps_script' ? 'Apps Script Live' : 'Server API Lokal'}
            </div>
            <div>{lastSyncedAt ? `Sinkron ${lastSyncedAt}` : 'Terhubung'}</div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-6 border-b border-slate-200 bg-white flex items-center justify-between gap-4">
          <div className="text-sm text-slate-600 truncate">
            <span className="text-slate-400">Super Admin</span>
            <span className="mx-2 text-slate-300">/</span>
            <span className="font-semibold text-slate-900">
              {navItems.find((n) => n.id === tab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void loadData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="lg:hidden px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
            >
              Keluar
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1200px] w-full mx-auto space-y-6">
          {!syncStatus?.gasJsonReady && tab !== 'integration' && (
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
              <div className="flex items-start gap-2.5">
                <FileSpreadsheet className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Apps Script belum mengaktifkan JSON API (doPost).</span>{' '}
                  Saat ini portal berjalan di Server API Lokal. Buka tab Integrasi Mobile &amp; GAS untuk menyalin{' '}
                  <span className="font-mono">Code.gs</span> terbaru agar tersambung langsung ke Spreadsheet Anda.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTab('integration')}
                className="px-3 py-1.5 font-semibold text-amber-950 bg-amber-200/80 hover:bg-amber-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Buka Panduan GAS
              </button>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700">{error}</div>
          )}

          {feedback && (
            <div
              className={`p-4 rounded-xl border text-xs font-medium flex items-center justify-between ${
                feedback.error
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <span>{feedback.text}</span>
              <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-24 rounded-xl border border-slate-200 bg-white animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {/* OVERVIEW TAB */}
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="p-5 rounded-xl border border-slate-200 bg-white">
                      <div className="text-xs font-medium text-slate-500">Saldo Kas Perumahan</div>
                      <div className="mt-2 text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                        {formatRp(data?.summary.saldo_kas_perumahan)}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">Terverifikasi dikurangi pengeluaran</div>
                    </div>
                    <div className="p-5 rounded-xl border border-slate-200 bg-white">
                      <div className="text-xs font-medium text-slate-500">Saldo Kewajiban Warga</div>
                      <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                        {formatRp(data?.summary.saldo_kewajiban_warga)}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">Total sisa tagihan aktif</div>
                    </div>
                    <div className="p-5 rounded-xl border border-slate-200 bg-white">
                      <div className="text-xs font-medium text-slate-500">Tunggakan Jatuh Tempo</div>
                      <div className="mt-2 text-2xl font-bold text-red-700 font-mono tabular-nums">
                        {formatRp(data?.summary.total_tunggakan)}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">Melewati tanggal jatuh tempo</div>
                    </div>
                    <div className="p-5 rounded-xl border border-slate-200 bg-white">
                      <div className="text-xs font-medium text-slate-500">Kavling Terdaftar</div>
                      <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                        {data?.residents.length ?? 0}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        {data?.residents.filter((r) => r.account_status === 'ACTIVE').length ?? 0} akun aktif
                      </div>
                    </div>
                  </div>

                  {/* Admin Profile & Security Quick Box */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <form
                      onSubmit={handleAdminProfileSave}
                      className="p-6 rounded-xl border border-slate-200 bg-white space-y-4"
                    >
                      <h3 className="text-base font-bold text-slate-900">Profil Super Admin</h3>
                      <div className="text-xs text-slate-500">
                        Username: <span className="font-mono text-slate-800">{data?.profile.username}</span>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Nomor WhatsApp Admin (628xxxxxxxxxx)
                        </label>
                        <input
                          type="tel"
                          required
                          value={adminPhone}
                          onChange={(e) => setAdminPhone(e.target.value)}
                          className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                      >
                        Simpan Nomor WhatsApp
                      </button>
                    </form>

                    <form
                      onSubmit={handleAdminPasswordSave}
                      className="p-6 rounded-xl border border-slate-200 bg-white space-y-4"
                    >
                      <h3 className="text-base font-bold text-slate-900">Ganti Password Super Admin</h3>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Password Lama</label>
                        <input
                          type="password"
                          required
                          value={adminOldPw}
                          onChange={(e) => setAdminOldPw(e.target.value)}
                          className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Password Baru (min. 12 karakter)
                        </label>
                        <input
                          type="password"
                          required
                          minLength={12}
                          value={adminNewPw}
                          onChange={(e) => setAdminNewPw(e.target.value)}
                          className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                      >
                        Perbarui Password
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {/* RESIDENTS TAB */}
              {tab === 'residents' && (
                <div className="space-y-4">
                  <div className="p-5 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex flex-1 flex-col sm:flex-row gap-3">
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari kavling, nama, username, atau WhatsApp..."
                        className="flex-1 px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                      />
                      <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                      >
                        <option value="">Semua Status</option>
                        <option value="ACTIVE">Aktif</option>
                        <option value="INACTIVE">Nonaktif</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCreateModal(true)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      + Tambah Warga &amp; Akun
                    </button>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    {filteredResidents.length === 0 ? (
                      <div className="p-10 text-center text-sm text-slate-500">
                        Belum ada data warga yang sesuai filter. Klik Tambah Warga &amp; Akun untuk mendaftarkan kavling.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/70">
                              <th className="py-3 px-5 font-semibold">Kavling</th>
                              <th className="py-3 px-4 font-semibold">Nama</th>
                              <th className="py-3 px-4 font-semibold">Username</th>
                              <th className="py-3 px-4 font-semibold">WhatsApp</th>
                              <th className="py-3 px-4 font-semibold">Status</th>
                              <th className="py-3 px-5 font-semibold text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredResidents.map((r) => (
                              <tr key={r.resident_id} className="hover:bg-slate-50/70">
                                <td className="py-3 px-5 font-mono text-xs font-bold text-slate-900">
                                  {r.kavling}
                                </td>
                                <td className="py-3 px-4 font-medium text-slate-900">{r.nama}</td>
                                <td className="py-3 px-4 font-mono text-xs text-slate-700">{r.username}</td>
                                <td className="py-3 px-4 font-mono text-xs text-slate-600">{r.phone}</td>
                                <td
                                  className={`py-3 px-4 text-xs font-semibold ${
                                    r.account_status === 'ACTIVE' ? 'text-emerald-700' : 'text-slate-500'
                                  }`}
                                >
                                  {r.account_status}
                                </td>
                                <td className="py-3 px-5 text-right space-x-2 whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(r)}
                                    className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                                  >
                                    Edit / Reset
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleStatus(r)}
                                    className="px-2.5 py-1 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded cursor-pointer"
                                  >
                                    {r.account_status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* BILLING & CATEGORIES TAB */}
              {tab === 'billing' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Issue Invoices */}
                    <form
                      onSubmit={handleIssueInvoices}
                      className="p-6 rounded-xl border border-slate-200 bg-white space-y-4"
                    >
                      <h3 className="text-base font-bold text-slate-900">Terbitkan Tagihan Iuran</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori</label>
                          <select
                            required
                            value={issueForm.kategori_id}
                            onChange={(e) => setIssueForm({ ...issueForm, kategori_id: e.target.value })}
                            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                          >
                            {data?.categories.map((c) => (
                              <option key={c.kategori_id} value={c.kategori_id}>
                                {c.nama} ({formatRp(c.nominal_default)})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Target Kavling</label>
                          <select
                            value={issueForm.resident_id}
                            onChange={(e) => setIssueForm({ ...issueForm, resident_id: e.target.value })}
                            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                          >
                            <option value="ALL">Semua Warga Aktif</option>
                            {data?.residents
                              .filter((r) => r.status === 'ACTIVE')
                              .map((r) => (
                                <option key={r.resident_id} value={r.resident_id}>
                                  {r.kavling} — {r.nama}
                                </option>
                              ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Periode (YYYY-MM)
                          </label>
                          <input
                            type="month"
                            required
                            value={issueForm.periode}
                            onChange={(e) => setIssueForm({ ...issueForm, periode: e.target.value })}
                            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Jatuh Tempo
                          </label>
                          <input
                            type="date"
                            required
                            value={issueForm.jatuh_tempo}
                            onChange={(e) => setIssueForm({ ...issueForm, jatuh_tempo: e.target.value })}
                            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Nominal Khusus (opsional, kosongkan untuk pakai default kategori)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={issueForm.nominal}
                          onChange={(e) => setIssueForm({ ...issueForm, nominal: e.target.value })}
                          placeholder="Default kategori"
                          className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                      >
                        Terbitkan Tagihan
                      </button>
                    </form>

                    {/* Add Category */}
                    <div className="p-6 rounded-xl border border-slate-200 bg-white space-y-4">
                      <h3 className="text-base font-bold text-slate-900">Kategori Iuran</h3>
                      <div className="divide-y divide-slate-100 text-sm">
                        {data?.categories.map((c) => (
                          <div key={c.kategori_id} className="py-2 flex items-center justify-between">
                            <span className="font-medium text-slate-800">{c.nama}</span>
                            <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                              {formatRp(c.nominal_default)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <form onSubmit={handleSaveCategory} className="pt-4 border-t border-slate-200 space-y-3">
                        <div className="text-xs font-semibold text-slate-700">Tambah Kategori Baru</div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            required
                            value={catForm.nama}
                            onChange={(e) => setCatForm({ ...catForm, nama: e.target.value })}
                            placeholder="Nama iuran"
                            className="flex-1 px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                          />
                          <input
                            type="number"
                            required
                            min={1000}
                            value={catForm.nominal_default}
                            onChange={(e) => setCatForm({ ...catForm, nominal_default: e.target.value })}
                            placeholder="Nominal"
                            className="w-36 px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                          />
                          <button
                            type="submit"
                            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            Simpan
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>

                  {/* Invoice List */}
                  <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                      <h3 className="text-base font-bold text-slate-900">Daftar Tagihan Terbit</h3>
                      <span className="text-xs text-slate-500 tabular-nums">{data?.invoices.length ?? 0} data</span>
                    </div>
                    {!data?.invoices.length ? (
                      <div className="p-8 text-center text-sm text-slate-500">Belum ada tagihan diterbitkan.</div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/70">
                              <th className="py-3 px-5 font-semibold">Kavling</th>
                              <th className="py-3 px-4 font-semibold">Periode</th>
                              <th className="py-3 px-4 font-semibold">Kategori</th>
                              <th className="py-3 px-4 font-semibold">Jatuh Tempo</th>
                              <th className="py-3 px-4 font-semibold text-right">Nominal</th>
                              <th className="py-3 px-5 font-semibold">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {data.invoices.map((inv) => (
                              <tr key={inv.invoice_id} className="hover:bg-slate-50/70">
                                <td className="py-3 px-5 font-mono text-xs font-bold text-slate-900">
                                  {inv.kavling || inv.resident_id}
                                </td>
                                <td className="py-3 px-4 font-mono text-xs text-slate-700">{inv.periode}</td>
                                <td className="py-3 px-4 text-slate-800">{inv.kategori_nama}</td>
                                <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                                  {formatDateOnly(inv.jatuh_tempo)}
                                </td>
                                <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                                  {formatRp(inv.nominal)}
                                </td>
                                <td
                                  className={`py-3 px-5 text-xs font-semibold ${
                                    inv.status === 'PAID'
                                      ? 'text-emerald-700'
                                      : inv.is_overdue
                                        ? 'text-red-700'
                                        : 'text-amber-700'
                                  }`}
                                >
                                  {inv.status === 'PAID'
                                    ? 'Lunas'
                                    : inv.status === 'PENDING_VERIFICATION'
                                      ? 'Menunggu Verifikasi'
                                      : inv.is_overdue
                                        ? 'Tunggakan'
                                        : 'Belum Bayar'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* PAYMENTS & EXPENSES TAB */}
              {tab === 'payments' && (
                <div className="space-y-6">
                  {/* Payment verification table */}
                  <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                      <h3 className="text-base font-bold text-slate-900">Konfirmasi Pembayaran Warga</h3>
                      <span className="text-xs text-slate-500 tabular-nums">{data?.payments.length ?? 0} data</span>
                    </div>
                    {!data?.payments.length ? (
                      <div className="p-8 text-center text-sm text-slate-500">
                        Belum ada konfirmasi pembayaran masuk.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/70">
                              <th className="py-3 px-5 font-semibold">Tanggal</th>
                              <th className="py-3 px-4 font-semibold">Kavling / Warga</th>
                              <th className="py-3 px-4 font-semibold">Iuran</th>
                              <th className="py-3 px-4 font-semibold">Sumber</th>
                              <th className="py-3 px-4 font-semibold text-right">Nominal</th>
                              <th className="py-3 px-4 font-semibold">Status</th>
                              <th className="py-3 px-5 font-semibold text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {data.payments.map((p) => (
                              <tr key={p.payment_id} className="hover:bg-slate-50/70">
                                <td className="py-3 px-5 text-xs text-slate-600 tabular-nums">
                                  {formatDateTime(p.tanggal)}
                                </td>
                                <td className="py-3 px-4">
                                  <span className="font-mono text-xs font-bold text-slate-900 mr-2">
                                    {p.kavling}
                                  </span>
                                  <span className="text-slate-700">{p.resident_nama}</span>
                                </td>
                                <td className="py-3 px-4 text-xs text-slate-700">
                                  {p.kategori_nama} ({p.periode})
                                </td>
                                <td className="py-3 px-4 font-mono text-xs text-slate-500">{p.source || 'WEB'}</td>
                                <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                                  {formatRp(p.nominal)}
                                </td>
                                <td
                                  className={`py-3 px-4 text-xs font-semibold ${
                                    p.status === 'VERIFIED'
                                      ? 'text-emerald-700'
                                      : p.status === 'REJECTED'
                                        ? 'text-red-700'
                                        : 'text-amber-700'
                                  }`}
                                >
                                  {p.status}
                                </td>
                                <td className="py-3 px-5 text-right space-x-2 whitespace-nowrap">
                                  {p.status === 'PENDING' ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => void handleVerifyPayment(p.payment_id, 'VERIFIED')}
                                        className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
                                      >
                                        Verifikasi
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleVerifyPayment(p.payment_id, 'REJECTED')}
                                        className="px-2.5 py-1 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded cursor-pointer"
                                      >
                                        Tolak
                                      </button>
                                    </>
                                  ) : (
                                    <span className="text-xs text-slate-400">{p.verifikator || '-'}</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Expenses */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <form
                      onSubmit={handleCreateExpense}
                      className="lg:col-span-5 p-6 rounded-xl border border-slate-200 bg-white space-y-4"
                    >
                      <h3 className="text-base font-bold text-slate-900">Catat Pengeluaran Kas</h3>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal</label>
                        <input
                          type="date"
                          required
                          value={expenseForm.tanggal}
                          onChange={(e) => setExpenseForm({ ...expenseForm, tanggal: e.target.value })}
                          className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori</label>
                        <input
                          type="text"
                          required
                          value={expenseForm.kategori}
                          onChange={(e) => setExpenseForm({ ...expenseForm, kategori: e.target.value })}
                          className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Uraian</label>
                        <input
                          type="text"
                          required
                          value={expenseForm.uraian}
                          onChange={(e) => setExpenseForm({ ...expenseForm, uraian: e.target.value })}
                          placeholder="Misal: Gaji petugas keamanan"
                          className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Nominal (Rp)</label>
                        <input
                          type="number"
                          required
                          min={1000}
                          value={expenseForm.nominal}
                          onChange={(e) => setExpenseForm({ ...expenseForm, nominal: e.target.value })}
                          className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg cursor-pointer"
                      >
                        Simpan Pengeluaran
                      </button>
                    </form>

                    <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
                      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                        <h3 className="text-base font-bold text-slate-900">Riwayat Pengeluaran Kas</h3>
                        <span className="text-xs font-mono text-slate-600 tabular-nums">
                          Total: {formatRp(data?.summary.total_pengeluaran)}
                        </span>
                      </div>
                      {!data?.expenses.length ? (
                        <div className="p-8 text-center text-sm text-slate-500">
                          Belum ada pengeluaran kas tercatat.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-sm border-collapse">
                            <thead>
                              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/70">
                                <th className="py-3 px-5 font-semibold">Tanggal</th>
                                <th className="py-3 px-4 font-semibold">Kategori</th>
                                <th className="py-3 px-4 font-semibold">Uraian</th>
                                <th className="py-3 px-5 font-semibold text-right">Nominal</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {data.expenses.map((ex) => (
                                <tr key={ex.expense_id} className="hover:bg-slate-50/70">
                                  <td className="py-3 px-5 text-xs text-slate-600 tabular-nums">
                                    {formatDateOnly(ex.tanggal)}
                                  </td>
                                  <td className="py-3 px-4 text-xs text-slate-700">{ex.kategori}</td>
                                  <td className="py-3 px-4 text-slate-900">{ex.uraian}</td>
                                  <td className="py-3 px-5 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                                    {formatRp(ex.nominal)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* INTEGRATION TAB */}
              {tab === 'integration' && (
                <GasIntegrationPanel
                  syncStatus={syncStatus}
                  onRefreshStatus={onRefreshStatus}
                  canEditGasUrl
                />
              )}

              {/* AUDIT TAB */}
              {tab === 'audit' && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-base font-bold text-slate-900">Log Audit Aktivitas</h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {data?.auditLogs.length ?? 0} catatan terbaru
                    </span>
                  </div>
                  {!data?.auditLogs.length ? (
                    <div className="p-8 text-center text-sm text-slate-500">Belum ada log aktivitas.</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/70">
                            <th className="py-3 px-5 font-semibold">Waktu</th>
                            <th className="py-3 px-4 font-semibold">Aksi</th>
                            <th className="py-3 px-4 font-semibold">Target</th>
                            <th className="py-3 px-5 font-semibold">Detail</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {data.auditLogs.map((log) => (
                            <tr key={log.event_id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-5 text-xs text-slate-600 tabular-nums">
                                {formatDateTime(log.created_at)}
                              </td>
                              <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900">
                                {log.action}
                              </td>
                              <td className="py-3 px-4 font-mono text-xs text-slate-600">{log.target_id}</td>
                              <td className="py-3 px-5 text-xs text-slate-700">{log.details}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Create Resident Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Tambah Warga &amp; Akun Login</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateResident} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Kavling</label>
                  <input
                    type="text"
                    required
                    value={createForm.kavling}
                    onChange={(e) => setCreateForm({ ...createForm, kavling: e.target.value })}
                    placeholder="KAV-01"
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Pemilik / Penghuni</label>
                  <input
                    type="text"
                    required
                    value={createForm.nama}
                    onChange={(e) => setCreateForm({ ...createForm, nama: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor WhatsApp</label>
                  <input
                    type="tel"
                    required
                    value={createForm.phone}
                    onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                    placeholder="628xxxxxxxxxx"
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
                  <input
                    type="text"
                    required
                    value={createForm.username}
                    onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                    placeholder="kav01"
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password Sementara (minimal 12 karakter)
                </label>
                <input
                  type="password"
                  required
                  minLength={12}
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  Buat Akun Warga
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit & Reset Password Modal */}
      {editingResident && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Edit Data &amp; Akun Warga</h3>
              <button
                type="button"
                onClick={() => setEditingResident(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateResident} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kavling</label>
                  <input
                    type="text"
                    required
                    value={editForm.kavling}
                    onChange={(e) => setEditForm({ ...editForm, kavling: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama</label>
                  <input
                    type="text"
                    required
                    value={editForm.nama}
                    onChange={(e) => setEditForm({ ...editForm, nama: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp</label>
                  <input
                    type="tel"
                    required
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
                  <input
                    type="text"
                    required
                    value={editForm.username}
                    onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg cursor-pointer"
              >
                Simpan Perubahan
              </button>
            </form>

            <form onSubmit={handleResetResidentPw} className="pt-4 border-t border-slate-200 space-y-3">
              <div className="text-xs font-bold text-slate-900">Reset Password Warga</div>
              <input
                type="password"
                required
                minLength={12}
                value={resetPwValue}
                onChange={(e) => setResetPwValue(e.target.value)}
                placeholder="Password sementara baru (min. 12 karakter)"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                Reset Password
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
