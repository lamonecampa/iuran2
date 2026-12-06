import { useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, KeyRound, ShieldCheck } from 'lucide-react';
import { setAuthToken, smrApi } from '../lib/api';
import type { AuthUser, SyncStatusResponse, UserRole } from '../types/smr';
import { GasIntegrationPanel } from './GasIntegrationPanel';

interface PortalAuthViewProps {
  syncStatus: SyncStatusResponse | null;
  roleHint?: UserRole | null;
  onBackHome: () => void;
  onRefreshStatus: () => Promise<void>;
  onAuthenticated: (user: AuthUser) => void;
}

export function PortalAuthView({
  syncStatus,
  roleHint = null,
  onBackHome,
  onRefreshStatus,
  onAuthenticated,
}: PortalAuthViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [bootUsername, setBootUsername] = useState('superadmin');
  const [bootPhone, setBootPhone] = useState('');
  const [bootPassword, setBootPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showIntegration, setShowIntegration] = useState(false);

  const needsBootstrap = Boolean(syncStatus && !syncStatus.gasJsonReady && syncStatus.needsBootstrap);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await smrApi.login(username, password);
      setAuthToken(res.token);
      setPassword('');
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk.');
    } finally {
      setLoading(false);
    }
  }

  async function handleBootstrapSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccessMsg('');
    try {
      await smrApi.bootstrapSuperAdmin({
        username: bootUsername,
        phone: bootPhone,
        password: bootPassword,
      });
      setBootPassword('');
      await onRefreshStatus();
      setSuccessMsg('Akun Super Admin berhasil dibuat. Silakan login menggunakan username dan password tersebut.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat akun Super Admin.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-[1120px] mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Beranda</span>
          </button>

          <span className="text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
            SMR-ONE Portal
          </span>

          <span className="text-xs font-mono text-slate-500 hidden sm:inline whitespace-nowrap">
            {syncStatus?.gasJsonReady ? 'Apps Script Live' : 'Server API Lokal'}
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-[1120px] w-full mx-auto px-6 py-12">
        <div className="max-w-lg mx-auto">
          {/* Status Banner */}
          <div className="mb-6 p-4 rounded-xl border border-slate-200 bg-white text-xs text-slate-700">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold text-slate-900">
                  {syncStatus?.gasJsonReady
                    ? 'Terhubung langsung ke Google Apps Script & Spreadsheet'
                    : 'Mode Server API Lokal (Apps Script belum mengaktifkan JSON API)'}
                </div>
                <p className="text-slate-600 leading-relaxed">
                  {syncStatus?.gasMessage || 'Gunakan akun dan password yang sama dengan aplikasi SMR-ONE Mobile.'}
                </p>
              </div>
            </div>
          </div>

          {needsBootstrap ? (
            <div className="p-7 rounded-xl border border-slate-200 bg-white">
              <div className="text-xs font-semibold text-emerald-700 mb-1">Aktivasi Awal Sistem</div>
              <h1 className="text-2xl font-bold text-slate-900 mb-2">Buat Akun Super Admin</h1>
              <p className="text-sm text-slate-600 mb-6">
                Belum ada akun Super Admin di server lokal. Buat akun pengelola pertama untuk mulai mengelola data warga, iuran, atau menyambungkan deployment Google Apps Script.
              </p>

              <form onSubmit={handleBootstrapSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Username Super Admin
                  </label>
                  <input
                    type="text"
                    required
                    value={bootUsername}
                    onChange={(e) => setBootUsername(e.target.value)}
                    placeholder="superadmin"
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nomor WhatsApp (format 628xxxxxxxxxx)
                  </label>
                  <input
                    type="tel"
                    required
                    value={bootPhone}
                    onChange={(e) => setBootPhone(e.target.value)}
                    placeholder="6281234567890"
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password (minimal 12 karakter)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={12}
                    value={bootPassword}
                    onChange={(e) => setBootPassword(e.target.value)}
                    placeholder="Minimal 12 karakter"
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                {error && <p className="text-xs font-medium text-red-600">{error}</p>}
                {successMsg && <p className="text-xs font-medium text-emerald-700">{successMsg}</p>}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  {loading ? 'Menyimpan...' : 'Aktifkan Super Admin'}
                </button>
              </form>
            </div>
          ) : (
            <div className="p-7 rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 mb-1">
                <KeyRound className="w-3.5 h-3.5" />
                <span>
                  {roleHint === 'SUPER_ADMIN'
                    ? 'Akses Portal Admin · Terpadu Web & Mobile'
                    : roleHint === 'WARGA'
                      ? 'Akses Portal Warga · Terpadu Web & Mobile'
                      : 'Autentikasi Terpadu Web & Mobile'}
                </span>
              </div>
              <h1 className="text-2xl font-bold text-slate-900 mb-2">
                {roleHint === 'SUPER_ADMIN'
                  ? 'Masuk Dashboard Admin'
                  : roleHint === 'WARGA'
                    ? 'Masuk Dashboard Warga'
                    : 'Masuk ke Portal SMR-ONE'}
              </h1>
              <p className="text-sm text-slate-600 mb-6">
                Gunakan username dan password yang sama dengan akun Anda di aplikasi SMR-ONE Mobile. Hak akses dashboard ditentukan langsung oleh peran akun di server.
              </p>

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="contoh: kav01 atau superadmin"
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password akun"
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                {error && <p className="text-xs font-medium text-red-600">{error}</p>}
                {successMsg && <p className="text-xs font-medium text-emerald-700">{successMsg}</p>}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  {loading ? 'Memverifikasi...' : 'Masuk Dashboard'}
                </button>
              </form>
            </div>
          )}

          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => setShowIntegration((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <span>Panduan &amp; Kode Integrasi Google Apps Script + Mobile</span>
              {showIntegration ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {showIntegration && (
          <div className="mt-8">
            <GasIntegrationPanel
              syncStatus={syncStatus}
              onRefreshStatus={onRefreshStatus}
              canEditGasUrl={!syncStatus?.gasJsonReady && !syncStatus?.needsBootstrap ? false : true}
            />
          </div>
        )}
      </main>
    </div>
  );
}
