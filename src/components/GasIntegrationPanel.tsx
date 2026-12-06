import { useEffect, useState } from 'react';
import { Check, Copy, Download, RefreshCw, Terminal } from 'lucide-react';
import { smrApi } from '../lib/api';
import type { SyncStatusResponse } from '../types/smr';

interface GasIntegrationPanelProps {
  syncStatus: SyncStatusResponse | null;
  onRefreshStatus: () => Promise<void>;
  canEditGasUrl?: boolean;
}

export function GasIntegrationPanel({
  syncStatus,
  onRefreshStatus,
  canEditGasUrl = false,
}: GasIntegrationPanelProps) {
  const [gasUrlInput, setGasUrlInput] = useState('');
  const [gasCode, setGasCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    smrApi
      .getGasTemplate()
      .then((res) => setGasCode(res.code))
      .catch(() => {});
  }, []);

  async function handleCopyCode() {
    if (!gasCode) return;
    await navigator.clipboard.writeText(gasCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownloadCode() {
    if (!gasCode) return;
    const blob = new Blob([gasCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleTestConnection() {
    setTesting(true);
    setFeedback(null);
    try {
      await onRefreshStatus();
      setFeedback({ text: 'Pemeriksaan koneksi Apps Script selesai.' });
    } catch (err) {
      setFeedback({ text: err instanceof Error ? err.message : 'Gagal memeriksa koneksi.', error: true });
    } finally {
      setTesting(false);
    }
  }

  async function handleSaveGasUrl(e: React.FormEvent) {
    e.preventDefault();
    setTesting(true);
    setFeedback(null);
    try {
      const res = await smrApi.configureGasUrl(gasUrlInput);
      await onRefreshStatus();
      setFeedback({
        text: res.gasJsonReady
          ? 'Berhasil tersambung ke Google Apps Script JSON API.'
          : res.gasMessage,
        error: !res.gasJsonReady,
      });
    } catch (err) {
      setFeedback({ text: err instanceof Error ? err.message : 'Gagal menyimpan URL.', error: true });
    } finally {
      setTesting(false);
    }
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <div className="space-y-6">
      {/* Status Box */}
      <div className="p-6 rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Status Koneksi Google Apps Script &amp; Spreadsheet
            </h3>
            <p className="text-sm text-slate-600 mt-1">
              {syncStatus?.gasMessage || 'Memeriksa status...'}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-500">
              <span>Mode: {syncStatus?.mode === 'apps_script' ? 'Apps Script Live' : 'Server API Lokal'}</span>
              <span aria-hidden="true">·</span>
              <span>Spreadsheet: {syncStatus?.spreadsheetId || '1rRt8rFDolA4V3q-1OB0aq0MkqKVjWDrVsZs3VS1iSUI'}</span>
              <span aria-hidden="true">·</span>
              <span>Sync v{syncStatus?.syncVersion ?? 1}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
            <span>Uji Koneksi</span>
          </button>
        </div>

        {canEditGasUrl && (
          <form onSubmit={handleSaveGasUrl} className="mt-5 pt-5 border-t border-slate-200">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              URL Web App Google Apps Script (/exec)
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                value={gasUrlInput}
                onChange={(e) => setGasUrlInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="flex-1 px-3.5 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="submit"
                disabled={testing}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Simpan &amp; Uji URL
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-1.5">
              Saat ini: <span className="font-mono">{syncStatus?.gasUrlMasked}</span>. Kosongkan jika ingin memakai Mode Server API Lokal.
            </p>
          </form>
        )}

        {feedback && (
          <p className={`mt-3 text-xs font-medium ${feedback.error ? 'text-amber-700' : 'text-emerald-700'}`}>
            {feedback.text}
          </p>
        )}
      </div>

      {/* Step-by-step upgrade for Code.gs */}
      <div className="p-6 rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Update <span className="font-mono">gas/Code.gs</span> agar Apps Script Mendukung Mobile &amp; Web API
            </h3>
            <p className="text-sm text-slate-600 mt-1">
              Tempelkan kode berikut ke editor Apps Script pada Spreadsheet Anda, lalu pilih Deploy → Manage deployments → Edit → New version.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyCode}
              disabled={!gasCode}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Tersalin' : 'Salin Code.gs'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCode}
              disabled={!gasCode}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh</span>
            </button>
          </div>
        </div>

        <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700 mb-4">
          <li>Buka Google Spreadsheet SMR-ONE → menu <span className="font-semibold">Extensions &gt; Apps Script</span>.</li>
          <li>Ganti isi <span className="font-mono">Code.gs</span> dengan kode terbaru di bawah, lalu jalankan fungsi <span className="font-mono">initializeSmrDatabase()</span> sekali untuk menyiapkan sheet tagihan &amp; pembayaran.</li>
          <li>Klik <span className="font-semibold">Deploy &gt; Manage deployments &gt; Edit (ikon pensil) &gt; Version: New version &gt; Deploy</span>, lalu klik tombol <span className="font-semibold">Uji Koneksi</span> di atas.</li>
        </ol>

        <pre className="p-4 rounded-lg bg-slate-950 text-slate-200 text-xs font-mono overflow-x-auto max-h-64 leading-relaxed">
          {gasCode || '// Memuat template gas/Code.gs...'}
        </pre>
      </div>

      {/* Mobile REST API Endpoint Reference */}
      <div className="p-6 rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 text-slate-900 mb-2">
          <Terminal className="w-4 h-4 text-emerald-700" />
          <h3 className="text-base font-bold">Endpoint Sinkronisasi untuk Aplikasi SMR-ONE Mobile</h3>
        </div>
        <p className="text-sm text-slate-600 mb-4">
          Aplikasi SMR-ONE Mobile dapat memanggil langsung endpoint REST berikut (otomatis terhubung ke Apps Script saat aktif, atau ke database server lokal):
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-semibold">Metode</th>
                <th className="py-2 pr-4 font-semibold">Endpoint</th>
                <th className="py-2 font-semibold">Kegunaan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              <tr>
                <td className="py-2.5 pr-4 text-emerald-700 font-semibold">POST</td>
                <td className="py-2.5 pr-4 text-slate-800">{origin}/api/mobile/login</td>
                <td className="py-2.5 font-sans text-slate-600">Login akun warga/admin dengan username &amp; password</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-sky-700 font-semibold">GET</td>
                <td className="py-2.5 pr-4 text-slate-800">{origin}/api/mobile/dashboard</td>
                <td className="py-2.5 font-sans text-slate-600">Ambil profil, tagihan, tunggakan, dan riwayat pembayaran (Bearer token)</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-emerald-700 font-semibold">POST</td>
                <td className="py-2.5 pr-4 text-slate-800">{origin}/api/mobile/payments</td>
                <td className="py-2.5 font-sans text-slate-600">Kirim konfirmasi pembayaran dari mobile (otomatis muncul di web)</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-amber-700 font-semibold">PUT</td>
                <td className="py-2.5 pr-4 text-slate-800">{origin}/api/mobile/me/password</td>
                <td className="py-2.5 font-sans text-slate-600">Ganti password di mobile (langsung berlaku untuk login di web)</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-amber-700 font-semibold">PUT</td>
                <td className="py-2.5 pr-4 text-slate-800">{origin}/api/mobile/me/phone</td>
                <td className="py-2.5 font-sans text-slate-600">Perbarui nomor WhatsApp warga secara sinkron</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-sky-700 font-semibold">GET</td>
                <td className="py-2.5 pr-4 text-slate-800">{origin}/api/events</td>
                <td className="py-2.5 font-sans text-slate-600">Stream SSE real-time saat ada pembaruan dari mobile maupun web</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
