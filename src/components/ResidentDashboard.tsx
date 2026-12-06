import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CreditCard,
  History,
  LogOut,
  RefreshCw,
  UserCheck,
  X,
} from 'lucide-react';
import { formatDateOnly, formatDateTime, formatRp, smrApi } from '../lib/api';
import type { InvoiceRecord, ResidentDashboardPayload, SyncStatusResponse } from '../types/smr';

interface ResidentDashboardProps {
  syncStatus: SyncStatusResponse | null;
  liveSyncTick: number;
  onSignOut: () => void;
}

type ResidentTab = 'tagihan' | 'riwayat' | 'profil';

export function ResidentDashboard({ syncStatus, liveSyncTick, onSignOut }: ResidentDashboardProps) {
  const [tab, setTab] = useState<ResidentTab>('tagihan');
  const [data, setData] = useState<ResidentDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState('');

  // Payment modal state
  const [payingInvoice, setPayingInvoice] = useState<InvoiceRecord | null>(null);
  const [payNominal, setPayNominal] = useState('');
  const [payMethod, setPayMethod] = useState('TRANSFER_BCA');
  const [payProofUrl, setPayProofUrl] = useState('');
  const [payNote, setPayNote] = useState('');
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [payFeedback, setPayFeedback] = useState('');

  // Profile forms
  const [phoneInput, setPhoneInput] = useState('');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [profileFeedback, setProfileFeedback] = useState<{ text: string; error?: boolean } | null>(null);

  const loadData = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    else setRefreshing(true);
    setError('');
    try {
      const res = await smrApi.getResidentDashboard();
      setData(res);
      setPhoneInput(res.profile.phone || '');
      setLastSyncedAt(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      if (res.profile.must_change_password) {
        setTab('profil');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data dashboard warga.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (liveSyncTick > 0) {
      void loadData(true);
    }
  }, [liveSyncTick, loadData]);

  function openPayDialog(inv: InvoiceRecord) {
    setPayingInvoice(inv);
    setPayNominal(String(inv.remaining ?? inv.nominal));
    setPayMethod('TRANSFER_BCA');
    setPayProofUrl('');
    setPayNote('');
    setPayFeedback('');
  }

  async function handlePaymentSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!payingInvoice) return;
    setPaySubmitting(true);
    setPayFeedback('');
    try {
      await smrApi.submitPayment({
        invoice_id: payingInvoice.invoice_id,
        nominal: Number(payNominal),
        metode: payMethod,
        bukti_url: payProofUrl.trim(),
        catatan: payNote.trim(),
      });
      setPayingInvoice(null);
      await loadData(true);
    } catch (err) {
      setPayFeedback(err instanceof Error ? err.message : 'Gagal mengirim konfirmasi pembayaran.');
    } finally {
      setPaySubmitting(false);
    }
  }

  async function handlePhoneSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProfileFeedback(null);
    try {
      await smrApi.updateMyPhone(phoneInput);
      await loadData(true);
      setProfileFeedback({ text: 'Nomor WhatsApp diperbarui dan tersinkron dengan SMR-ONE Mobile.' });
    } catch (err) {
      setProfileFeedback({
        text: err instanceof Error ? err.message : 'Gagal memperbarui nomor WhatsApp.',
        error: true,
      });
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProfileFeedback(null);
    try {
      await smrApi.changeMyPassword(oldPassword, newPassword);
      setOldPassword('');
      setNewPassword('');
      await loadData(true);
      setProfileFeedback({ text: 'Password berhasil diganti dan langsung berlaku di Web maupun SMR-ONE Mobile.' });
    } catch (err) {
      setProfileFeedback({
        text: err instanceof Error ? err.message : 'Gagal mengganti password.',
        error: true,
      });
    }
  }

  const mustChangePassword = Boolean(data?.profile.must_change_password);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white flex flex-col justify-between shrink-0">
        <div>
          <div className="h-16 px-6 border-b border-slate-200 flex items-center justify-between">
            <span className="text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
              SMR-ONE Warga
            </span>
            <span className="font-mono text-xs font-semibold text-emerald-700">
              {data?.profile.kavling || '-'}
            </span>
          </div>

          <div className="p-4 border-b border-slate-100">
            <div className="text-sm font-bold text-slate-900 truncate">{data?.profile.nama || 'Memuat...'}</div>
            <div className="text-xs font-mono text-slate-500 mt-0.5 truncate">
              @{data?.profile.username || '-'}
            </div>
          </div>

          <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => setTab('tagihan')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'tagihan'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              <span>Tagihan &amp; Kewajiban</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('riwayat')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'riwayat'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <History className="w-4 h-4 shrink-0" />
              <span>Riwayat Pembayaran</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('profil')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'profil'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>Profil &amp; Password</span>
            </button>
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 hidden lg:block">
          <div className="text-xs text-slate-500 mb-3">
            Mode: {syncStatus?.mode === 'apps_script' ? 'Apps Script Live' : 'Server API Lokal'}
            {lastSyncedAt ? ` · Sinkron ${lastSyncedAt}` : ''}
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
            <span className="text-slate-400">Portal Warga</span>
            <span className="mx-2 text-slate-300">/</span>
            <span className="font-semibold text-slate-900">
              {tab === 'tagihan' ? 'Tagihan & Kewajiban' : tab === 'riwayat' ? 'Riwayat Pembayaran' : 'Profil & Keamanan'}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void loadData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
            >
              <span>Keluar</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1160px] w-full mx-auto space-y-6">
          {mustChangePassword && (
            <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 flex items-start gap-3 text-sm text-amber-900">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Wajib Ganti Password Awal</div>
                <p className="text-xs mt-1 leading-relaxed">
                  Demi keamanan, ganti password sementara Anda sekarang (minimal 12 karakter). Password baru otomatis berlaku di Web maupun SMR-ONE Mobile.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700">{error}</div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-24 rounded-xl border border-slate-200 bg-white animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {/* Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-xl border border-slate-200 bg-white">
                  <div className="text-xs font-medium text-slate-500">Saldo Kewajiban Aktif</div>
                  <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                    {formatRp(data?.summary.total_kewajiban)}
                  </div>
                </div>
                <div className="p-5 rounded-xl border border-slate-200 bg-white">
                  <div className="text-xs font-medium text-slate-500">Tunggakan Jatuh Tempo</div>
                  <div className="mt-2 text-2xl font-bold text-red-700 font-mono tabular-nums">
                    {formatRp(data?.summary.total_tunggakan)}
                  </div>
                </div>
                <div className="p-5 rounded-xl border border-slate-200 bg-white">
                  <div className="text-xs font-medium text-slate-500">Tagihan Mendatang</div>
                  <div className="mt-2 text-2xl font-bold text-slate-700 font-mono tabular-nums">
                    {formatRp(data?.summary.tagihan_mendatang)}
                  </div>
                </div>
                <div className="p-5 rounded-xl border border-slate-200 bg-white">
                  <div className="text-xs font-medium text-slate-500">Total Terverifikasi</div>
                  <div className="mt-2 text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                    {formatRp(data?.summary.total_terbayar)}
                  </div>
                </div>
              </div>

              {tab === 'tagihan' && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900">Daftar Tagihan Iuran Kavling</h2>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {data?.invoices.length ?? 0} tagihan tercatat
                    </span>
                  </div>

                  {!data?.invoices.length ? (
                    <div className="p-10 text-center text-sm text-slate-500">
                      Belum ada tagihan yang diterbitkan untuk kavling ini.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/70">
                            <th className="py-3 px-5 font-semibold">Periode</th>
                            <th className="py-3 px-4 font-semibold">Jenis Iuran</th>
                            <th className="py-3 px-4 font-semibold">Jatuh Tempo</th>
                            <th className="py-3 px-4 font-semibold text-right">Nominal</th>
                            <th className="py-3 px-4 font-semibold text-right">Sisa</th>
                            <th className="py-3 px-4 font-semibold">Status</th>
                            <th className="py-3 px-5 font-semibold text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {data.invoices.map((inv) => {
                            const statusLabel =
                              inv.status === 'PAID'
                                ? 'Lunas'
                                : inv.status === 'PENDING_VERIFICATION'
                                  ? 'Menunggu Verifikasi'
                                  : inv.is_overdue
                                    ? 'Tunggakan Jatuh Tempo'
                                    : inv.is_upcoming
                                      ? 'Tagihan Mendatang'
                                      : 'Belum Dibayar';
                            const statusClass =
                              inv.status === 'PAID'
                                ? 'text-emerald-700'
                                : inv.status === 'PENDING_VERIFICATION'
                                  ? 'text-amber-700'
                                  : inv.is_overdue
                                    ? 'text-red-700 font-semibold'
                                    : 'text-slate-700';

                            return (
                              <tr key={inv.invoice_id} className="hover:bg-slate-50/70">
                                <td className="py-3 px-5 font-mono text-xs text-slate-900">{inv.periode}</td>
                                <td className="py-3 px-4 font-medium text-slate-900">{inv.kategori_nama}</td>
                                <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                                  {formatDateOnly(inv.jatuh_tempo)}
                                </td>
                                <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-800">
                                  {formatRp(inv.nominal)}
                                </td>
                                <td className="py-3 px-4 text-right font-mono text-xs tabular-nums font-semibold text-slate-900">
                                  {formatRp(inv.remaining)}
                                </td>
                                <td className={`py-3 px-4 text-xs ${statusClass}`}>{statusLabel}</td>
                                <td className="py-3 px-5 text-right">
                                  {(inv.remaining ?? 0) > 0 && inv.status !== 'PENDING_VERIFICATION' ? (
                                    <button
                                      type="button"
                                      disabled={mustChangePassword}
                                      onClick={() => openPayDialog(inv)}
                                      className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40"
                                    >
                                      Konfirmasi Bayar
                                    </button>
                                  ) : (
                                    <span className="text-xs text-slate-400">-</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {tab === 'riwayat' && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900">Riwayat Pembayaran</h2>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {data?.payments.length ?? 0} transaksi
                    </span>
                  </div>

                  {!data?.payments.length ? (
                    <div className="p-10 text-center text-sm text-slate-500">
                      Belum ada riwayat konfirmasi pembayaran.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/70">
                            <th className="py-3 px-5 font-semibold">Tanggal</th>
                            <th className="py-3 px-4 font-semibold">Iuran / Periode</th>
                            <th className="py-3 px-4 font-semibold">Metode</th>
                            <th className="py-3 px-4 font-semibold">Sumber</th>
                            <th className="py-3 px-4 font-semibold text-right">Nominal</th>
                            <th className="py-3 px-5 font-semibold">Status Verifikasi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {data.payments.map((p) => (
                            <tr key={p.payment_id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-5 text-xs text-slate-600 tabular-nums">
                                {formatDateTime(p.tanggal)}
                              </td>
                              <td className="py-3 px-4 text-slate-900">
                                <span className="font-medium">{p.kategori_nama || p.invoice_id}</span>
                                {p.periode ? (
                                  <span className="text-xs font-mono text-slate-500 ml-2">{p.periode}</span>
                                ) : null}
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-600">{p.metode}</td>
                              <td className="py-3 px-4 font-mono text-xs text-slate-500">{p.source || 'WEB'}</td>
                              <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                                {formatRp(p.nominal)}
                              </td>
                              <td
                                className={`py-3 px-5 text-xs font-medium ${
                                  p.status === 'VERIFIED'
                                    ? 'text-emerald-700'
                                    : p.status === 'REJECTED'
                                      ? 'text-red-700'
                                      : 'text-amber-700'
                                }`}
                              >
                                {p.status === 'VERIFIED'
                                  ? 'Terverifikasi'
                                  : p.status === 'REJECTED'
                                    ? 'Ditolak'
                                    : 'Menunggu Verifikasi'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {tab === 'profil' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="p-6 rounded-xl border border-slate-200 bg-white">
                    <h2 className="text-base font-bold text-slate-900 mb-1">Informasi Akun &amp; WhatsApp</h2>
                    <p className="text-xs text-slate-500 mb-5">
                      Pembaruan nomor WhatsApp langsung tersinkronisasi dengan SMR-ONE Mobile.
                    </p>

                    <div className="mb-5 pb-4 border-b border-slate-100 space-y-1.5 text-xs text-slate-600">
                      <div>
                        Kavling: <span className="font-mono font-semibold text-slate-900">{data?.profile.kavling}</span>
                      </div>
                      <div>
                        Username: <span className="font-mono font-semibold text-slate-900">{data?.profile.username}</span>
                      </div>
                    </div>

                    <form onSubmit={handlePhoneSubmit} className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Nomor WhatsApp (628xxxxxxxxxx)
                        </label>
                        <input
                          type="tel"
                          required
                          value={phoneInput}
                          onChange={(e) => setPhoneInput(e.target.value)}
                          placeholder="6281234567890"
                          className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={mustChangePassword}
                        className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
                      >
                        Simpan Nomor WhatsApp
                      </button>
                    </form>
                  </div>

                  <div className="p-6 rounded-xl border border-slate-200 bg-white">
                    <h2 className="text-base font-bold text-slate-900 mb-1">Ganti Password Akun</h2>
                    <p className="text-xs text-slate-500 mb-5">
                      Password baru minimal 12 karakter dan langsung berlaku untuk masuk dari Web maupun Mobile.
                    </p>

                    <form onSubmit={handlePasswordSubmit} className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Password Lama</label>
                        <input
                          type="password"
                          required
                          value={oldPassword}
                          onChange={(e) => setOldPassword(e.target.value)}
                          className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Password Baru (minimal 12 karakter)
                        </label>
                        <input
                          type="password"
                          required
                          minLength={12}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
                      >
                        Perbarui Password
                      </button>
                    </form>
                  </div>

                  {profileFeedback && (
                    <div
                      className={`lg:col-span-2 p-4 rounded-xl border text-xs font-medium ${
                        profileFeedback.error
                          ? 'border-red-200 bg-red-50 text-red-700'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {profileFeedback.text}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Payment Confirmation Modal */}
      {payingInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Konfirmasi Pembayaran Iuran</h3>
              <button
                type="button"
                onClick={() => setPayingInvoice(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              {payingInvoice.kategori_nama} · Periode <span className="font-mono">{payingInvoice.periode}</span>
            </p>
            <form onSubmit={handlePaymentSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nominal (Rp)</label>
                <input
                  type="number"
                  required
                  min={1000}
                  value={payNominal}
                  onChange={(e) => setPayNominal(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Metode Pembayaran</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                >
                  <option value="TRANSFER_BCA">Transfer Bank</option>
                  <option value="QRIS">QRIS</option>
                  <option value="TUNAI">Tunai ke Pengurus</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Link Bukti Transfer (opsional, https://...)
                </label>
                <input
                  type="url"
                  value={payProofUrl}
                  onChange={(e) => setPayProofUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan</label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="Misal: Transfer a.n. Budi"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              {payFeedback && <p className="text-xs text-red-600 font-medium">{payFeedback}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingInvoice(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={paySubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {paySubmitting ? 'Mengirim...' : 'Kirim Konfirmasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
