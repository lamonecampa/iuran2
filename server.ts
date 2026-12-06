import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = 3000;
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const DB_FILE = path.resolve(DATA_DIR, 'smr-database.json');
const CONFIG_FILE = path.resolve(DATA_DIR, 'gas-config.json');
const GAS_CODE_FILE = path.resolve(ROOT_DIR, 'gas', 'Code.gs');

const DEFAULT_PUBLIC_GAS_URL =
  'https://script.google.com/macros/s/AKfycbxfcRFUG4WSgt0ZNI6o5nx92WbJdYeG1RRl6zIQ6ynzgEYpn2sJwKhv9l2A-e2VY3H1/exec';
const SPREADSHEET_ID = '1rRt8rFDolA4V3q-1OB0aq0MkqKVjWDrVsZs3VS1iSUI';
const PASSWORD_ITERATIONS = 120000;
const MIN_PASSWORD_LENGTH = 12;
const SESSION_TTL_MS = 6 * 60 * 60 * 1000;

interface StoredUser {
  user_id: string;
  username: string;
  role: 'SUPER_ADMIN' | 'WARGA';
  resident_id: string;
  password_salt: string;
  password_hash: string;
  phone: string;
  status: 'ACTIVE' | 'INACTIVE';
  created_at: string;
  updated_at: string;
  must_change_password: boolean;
}

interface StoredResident {
  resident_id: string;
  kavling: string;
  nama: string;
  phone: string;
  status: 'ACTIVE' | 'INACTIVE';
  created_at: string;
  updated_at: string;
}

interface StoredCategory {
  kategori_id: string;
  nama: string;
  nominal_default: number;
  aktif: boolean;
}

interface StoredInvoice {
  invoice_id: string;
  resident_id: string;
  kategori_id: string;
  periode: string;
  nominal: number;
  jatuh_tempo: string;
  status: 'UNPAID' | 'PENDING_VERIFICATION' | 'PAID';
  created_at: string;
  updated_at: string;
}

interface StoredPayment {
  payment_id: string;
  invoice_id: string;
  resident_id: string;
  tanggal: string;
  nominal: number;
  metode: string;
  bukti_url: string;
  catatan: string;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED';
  verifikator: string;
  verified_at: string;
  source: string;
}

interface StoredExpense {
  expense_id: string;
  tanggal: string;
  kategori: string;
  uraian: string;
  nominal: number;
  created_by: string;
  created_at: string;
}

interface StoredAudit {
  event_id: string;
  actor_user_id: string;
  action: string;
  target_id: string;
  details: string;
  created_at: string;
  source?: string;
}

interface LocalDatabase {
  syncVersion: number;
  users: StoredUser[];
  residents: StoredResident[];
  categories: StoredCategory[];
  invoices: StoredInvoice[];
  payments: StoredPayment[];
  expenses: StoredExpense[];
  auditLogs: StoredAudit[];
}

interface LocalSession {
  user_id: string;
  username: string;
  role: 'SUPER_ADMIN' | 'WARGA';
  resident_id: string;
  expires_at: number;
}

const sessions = new Map<string, LocalSession>();
const loginThrottle = new Map<string, { count: number; resetAt: number }>();
const sseClients = new Set<Response>();

let gasStatusCache = {
  gasJsonReady: false,
  gasMessage: 'Memeriksa koneksi Google Apps Script...',
  syncVersion: 1,
  lastCheckedAt: new Date().toISOString(),
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function validateGasUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Format URL Apps Script tidak valid.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('URL Apps Script wajib menggunakan HTTPS.');
  }
  const allowedHosts = new Set(['script.google.com', 'script.googleusercontent.com']);
  if (!allowedHosts.has(parsed.hostname.toLowerCase())) {
    throw new Error('Host URL harus script.google.com.');
  }
  if (!parsed.pathname.startsWith('/macros/')) {
    throw new Error('Path URL harus deployment Web App (/macros/...).');
  }
  return parsed.toString();
}

function getConfiguredGasUrl(): string {
  const envUrl = String(process.env.GAS_WEBAPP_URL || '').trim();
  if (envUrl) {
    try {
      return validateGasUrl(envUrl);
    } catch {
      return '';
    }
  }
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      if (cfg.gasUrl === '') return '';
      if (typeof cfg.gasUrl === 'string') {
        return validateGasUrl(cfg.gasUrl);
      }
    }
  } catch {
    // ignore invalid config file
  }
  return DEFAULT_PUBLIC_GAS_URL;
}

function saveConfiguredGasUrl(nextUrl: string) {
  ensureDataDir();
  const validated = nextUrl ? validateGasUrl(nextUrl) : '';
  fs.writeFileSync(CONFIG_FILE, JSON.stringify({ gasUrl: validated }, null, 2), 'utf8');
}

function maskGasUrl(url: string): string {
  if (!url) return 'Tidak dikonfigurasi';
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split('/');
    const id = parts[3] || '';
    const masked = id.length > 14 ? `${id.slice(0, 8)}...${id.slice(-6)}` : id;
    return `${parsed.origin}/macros/s/${masked}/exec`;
  } catch {
    return url;
  }
}

function readLocalDb(): LocalDatabase {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    const initial: LocalDatabase = {
      syncVersion: 1,
      users: [],
      residents: [],
      categories: [
        { kategori_id: 'KAT-KEAMANAN', nama: 'Iuran Keamanan', nominal_default: 100000, aktif: true },
        { kategori_id: 'KAT-KEBERSIHAN', nama: 'Iuran Kebersihan', nominal_default: 50000, aktif: true },
        { kategori_id: 'KAT-KAS', nama: 'Kas Lingkungan', nominal_default: 30000, aktif: true },
      ],
      invoices: [],
      payments: [],
      expenses: [],
      auditLogs: [],
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as LocalDatabase;
}

function writeLocalDb(db: LocalDatabase) {
  ensureDataDir();
  db.syncVersion = (db.syncVersion || 1) + 1;
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
  broadcastSync('local_api', db.syncVersion);
}

function broadcastSync(mode: 'apps_script' | 'local_api', syncVersion: number) {
  const payload = JSON.stringify({
    type: 'sync',
    mode,
    syncVersion,
    gasJsonReady: gasStatusCache.gasJsonReady,
    timestamp: new Date().toISOString(),
  });
  for (const res of sseClients) {
    try {
      res.write(`data: ${payload}\n\n`);
    } catch {
      sseClients.delete(res);
    }
  }
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

/**
 * PBKDF2-HMAC-SHA256, 120,000 iterations, matching gas/Code.gs passwordHash_()
 */
function hashPasswordCompat(password: string, saltHex: string): string {
  if (!saltHex) return '';
  const saltBytes = Buffer.from(saltHex, 'hex');
  const saltBlock = Buffer.concat([saltBytes, Buffer.from([0, 0, 0, 1])]);
  const passwordBytes = Buffer.from(String(password), 'utf8');
  let u = crypto.createHmac('sha256', passwordBytes).update(saltBlock).digest();
  const t = Buffer.from(u);
  for (let i = 1; i < PASSWORD_ITERATIONS; i++) {
    u = crypto.createHmac('sha256', passwordBytes).update(u).digest();
    for (let j = 0; j < t.length; j++) {
      t[j] = t[j] ^ u[j];
    }
  }
  return t.toString('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

function normalizeKavling(v: unknown): string {
  const s = String(v || '').trim().toUpperCase().replace(/\s+/g, '');
  return /^KAV-\d{1,4}$/.test(s) ? s : '';
}

function normalizePhone(v: unknown): string {
  let s = String(v || '').replace(/[\s()+.-]/g, '');
  if (s.startsWith('0')) s = `62${s.slice(1)}`;
  if (s.startsWith('8')) s = `62${s}`;
  return /^628\d{7,12}$/.test(s) ? s : '';
}

function validatePassword(p: unknown) {
  if (String(p || '').length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password minimal ${MIN_PASSWORD_LENGTH} karakter.`);
  }
}

function validateUsername(u: unknown): string {
  const clean = String(u || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{4,32}$/.test(clean)) {
    throw new Error('Username harus 4-32 karakter huruf kecil, angka, titik, _ atau -.');
  }
  return clean;
}

function enrichLocalFinancials(db: LocalDatabase, residentFilterId?: string) {
  const catMap = new Map(db.categories.map((c) => [c.kategori_id, c.nama]));
  const resMap = new Map(db.residents.map((r) => [r.resident_id, r]));
  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);

  const filteredInvoices = residentFilterId
    ? db.invoices.filter((i) => i.resident_id === residentFilterId)
    : db.invoices;
  const filteredPayments = residentFilterId
    ? db.payments.filter((p) => p.resident_id === residentFilterId)
    : db.payments;

  const payments = [...filteredPayments].reverse().map((p) => {
    const res = resMap.get(p.resident_id);
    const inv = db.invoices.find((i) => i.invoice_id === p.invoice_id);
    return {
      ...p,
      kavling: res?.kavling || '',
      resident_nama: res?.nama || '',
      periode: inv?.periode || '',
      kategori_nama: inv ? catMap.get(inv.kategori_id) || inv.kategori_id : '',
    };
  });

  let totalTagihanBerjalan = 0;
  let totalTunggakan = 0;
  let totalTagihanMendatang = 0;
  let saldoKewajibanWarga = 0;

  const invoices = [...filteredInvoices].reverse().map((inv) => {
    const verifiedSum = db.payments
      .filter((p) => p.invoice_id === inv.invoice_id && p.status === 'VERIFIED')
      .reduce((sum, p) => sum + Number(p.nominal || 0), 0);
    const remaining = Math.max(0, Number(inv.nominal) - verifiedSum);
    const dueStr = String(inv.jatuh_tempo || '').slice(0, 10);
    const isOverdue = remaining > 0 && dueStr < today;
    const isUpcoming = remaining > 0 && inv.periode > currentMonth;
    const res = resMap.get(inv.resident_id);

    saldoKewajibanWarga += remaining;
    if (inv.periode === currentMonth) totalTagihanBerjalan += Number(inv.nominal);
    if (isOverdue) totalTunggakan += remaining;
    if (isUpcoming) totalTagihanMendatang += remaining;

    return {
      ...inv,
      kavling: res?.kavling || '',
      resident_nama: res?.nama || '',
      kategori_nama: catMap.get(inv.kategori_id) || inv.kategori_id,
      paid_verified: verifiedSum,
      remaining,
      is_overdue: isOverdue,
      is_upcoming: isUpcoming,
      status: (remaining === 0 ? 'PAID' : inv.status) as StoredInvoice['status'],
    };
  });

  const totalPemasukanTerverifikasi = db.payments
    .filter((p) => p.status === 'VERIFIED')
    .reduce((sum, p) => sum + Number(p.nominal || 0), 0);
  const totalPengeluaran = db.expenses.reduce((sum, e) => sum + Number(e.nominal || 0), 0);

  return {
    invoices,
    payments,
    expenses: [...db.expenses].reverse(),
    summary: {
      total_tagihan_berjalan: totalTagihanBerjalan,
      total_tunggakan: totalTunggakan,
      total_tagihan_mendatang: totalTagihanMendatang,
      saldo_kewajiban_warga: saldoKewajibanWarga,
      total_pemasukan_terverifikasi: totalPemasukanTerverifikasi,
      total_pengeluaran: totalPengeluaran,
      saldo_kas_perumahan: totalPemasukanTerverifikasi - totalPengeluaran,
      pending_payments_count: db.payments.filter((p) => p.status === 'PENDING').length,
    },
  };
}

async function callGasAction(action: string, token: string, payload: Record<string, unknown> = {}, source = 'WEB') {
  const gasUrl = getConfiguredGasUrl();
  if (!gasUrl) {
    throw new Error('URL Google Apps Script belum dikonfigurasi.');
  }
  const validated = validateGasUrl(gasUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(validated, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action,
        token,
        payload,
        source,
        apiSecret: process.env.GAS_API_SECRET || undefined,
      }),
      redirect: 'follow',
      signal: controller.signal,
    });
    const text = await response.text();
    const trimmed = text.trim();
    if (!trimmed.startsWith('{')) {
      throw new Error('GAS_HTML_ONLY');
    }
    const parsed = JSON.parse(trimmed);
    if (!parsed.ok) {
      throw new Error(parsed.error || 'Terjadi kesalahan pada Google Apps Script.');
    }
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

async function probeGasStatus(): Promise<typeof gasStatusCache> {
  const gasUrl = getConfiguredGasUrl();
  if (!gasUrl) {
    gasStatusCache = {
      gasJsonReady: false,
      gasMessage: 'URL Apps Script dikosongkan. Menggunakan API Server Lokal.',
      syncVersion: readLocalDb().syncVersion,
      lastCheckedAt: new Date().toISOString(),
    };
    return gasStatusCache;
  }

  try {
    const res = await callGasAction('ping', '', {}, 'SYNC_CHECK');
    const prevVersion = gasStatusCache.syncVersion;
    const nextVersion = Number(res.data?.syncVersion || res.syncVersion || 1);
    gasStatusCache = {
      gasJsonReady: true,
      gasMessage: 'Terhubung langsung ke Google Apps Script & Spreadsheet SMR-ONE.',
      syncVersion: nextVersion,
      lastCheckedAt: new Date().toISOString(),
    };
    if (nextVersion !== prevVersion) {
      broadcastSync('apps_script', nextVersion);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isHtmlOnly = msg === 'GAS_HTML_ONLY';
    gasStatusCache = {
      gasJsonReady: false,
      gasMessage: isHtmlOnly
        ? 'Deployment Apps Script aktif, namun Code.gs belum memiliki endpoint JSON API (doPost). Deploy Code.gs terbaru agar Web, Spreadsheet & Mobile sinkron otomatis.'
        : `Tidak dapat menjangkau Apps Script (${msg}).`,
      syncVersion: readLocalDb().syncVersion,
      lastCheckedAt: new Date().toISOString(),
    };
  }
  return gasStatusCache;
}

function getBearerToken(req: Request): string {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

function requireLocalAuth(req: Request, roles: Array<'SUPER_ADMIN' | 'WARGA'>, allowPasswordChange = false) {
  const token = getBearerToken(req);
  if (!token) {
    throw Object.assign(new Error('Sesi berakhir. Silakan login kembali.'), { status: 401 });
  }
  const session = sessions.get(sha256Hex(token));
  if (!session || session.expires_at < Date.now()) {
    sessions.delete(sha256Hex(token));
    throw Object.assign(new Error('Sesi berakhir. Silakan login kembali.'), { status: 401 });
  }
  if (!roles.includes(session.role)) {
    throw Object.assign(new Error('Anda tidak memiliki hak akses untuk tindakan ini.'), { status: 403 });
  }
  const db = readLocalDb();
  const user = db.users.find((u) => u.user_id === session.user_id);
  if (!user || user.status !== 'ACTIVE') {
    throw Object.assign(new Error('Akun tidak aktif. Hubungi Super Admin.'), { status: 403 });
  }
  if (user.must_change_password && !allowPasswordChange) {
    throw Object.assign(
      new Error('Demi keamanan, ganti password sementara terlebih dahulu sebelum menggunakan fitur lain.'),
      { status: 403 },
    );
  }
  return { session, user, db, token };
}

function appendLocalAudit(db: LocalDatabase, actorUserId: string, action: string, targetId: string, details: string, source = 'WEB') {
  db.auditLogs.push({
    event_id: makeId('LOG'),
    actor_user_id: actorUserId,
    action,
    target_id: targetId,
    details,
    created_at: new Date().toISOString(),
    source,
  });
}

async function startServer() {
  await probeGasStatus();
  setInterval(() => {
    if (sseClients.size > 0 && getConfiguredGasUrl()) {
      void probeGasStatus();
    }
  }, 6000);

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/sync/status', async (_req: Request, res: Response) => {
    const status = await probeGasStatus();
    const gasUrl = getConfiguredGasUrl();
    const db = readLocalDb();
    res.json({
      ok: true,
      mode: status.gasJsonReady ? 'apps_script' : 'local_api',
      gasConfigured: Boolean(gasUrl),
      gasJsonReady: status.gasJsonReady,
      gasUrlMasked: maskGasUrl(gasUrl),
      gasMessage: status.gasMessage,
      needsBootstrap: !status.gasJsonReady && !db.users.some((u) => u.role === 'SUPER_ADMIN'),
      syncVersion: status.syncVersion,
      lastCheckedAt: status.lastCheckedAt,
      spreadsheetId: SPREADSHEET_ID,
    });
  });

  app.get('/api/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    sseClients.add(res);
    res.write(
      `data: ${JSON.stringify({
        type: 'connected',
        mode: gasStatusCache.gasJsonReady ? 'apps_script' : 'local_api',
        syncVersion: gasStatusCache.syncVersion,
        gasJsonReady: gasStatusCache.gasJsonReady,
      })}\n\n`,
    );
    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  app.get('/api/gas-template', (_req: Request, res: Response) => {
    if (!fs.existsSync(GAS_CODE_FILE)) {
      res.status(404).json({ ok: false, error: 'Template gas/Code.gs tidak ditemukan.' });
      return;
    }
    const content = fs.readFileSync(GAS_CODE_FILE, 'utf8');
    res.json({ ok: true, code: content, spreadsheetId: SPREADSHEET_ID });
  });

  app.post('/api/sync/configure-gas', async (req: Request, res: Response) => {
    try {
      const db = readLocalDb();
      const hasAdmin = db.users.some((u) => u.role === 'SUPER_ADMIN');
      if (hasAdmin && !gasStatusCache.gasJsonReady) {
        requireLocalAuth(req, ['SUPER_ADMIN'], true);
      } else if (gasStatusCache.gasJsonReady) {
        const token = getBearerToken(req);
        if (!token) {
          res.status(401).json({ ok: false, error: 'Login sebagai Super Admin untuk mengubah URL Apps Script.' });
          return;
        }
        const profile = await callGasAction('getMyProfile', token, {}, 'WEB');
        if (profile.data?.role !== 'SUPER_ADMIN') {
          res.status(403).json({ ok: false, error: 'Hanya Super Admin yang dapat mengubah konfigurasi Apps Script.' });
          return;
        }
      }
      const nextUrl = String(req.body?.gasUrl || '').trim();
      saveConfiguredGasUrl(nextUrl);
      const status = await probeGasStatus();
      res.json({
        ok: true,
        mode: status.gasJsonReady ? 'apps_script' : 'local_api',
        gasJsonReady: status.gasJsonReady,
        gasUrlMasked: maskGasUrl(getConfiguredGasUrl()),
        gasMessage: status.gasMessage,
        syncVersion: status.syncVersion,
      });
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 400).json({ ok: false, error: e.message });
    }
  });

  // First-run Super Admin claim route (active only in local_api mode when no SUPER_ADMIN exists yet)
  app.post('/api/bootstrap', (req: Request, res: Response) => {
    try {
      if (gasStatusCache.gasJsonReady) {
        res.status(400).json({ ok: false, error: 'Database menggunakan Google Apps Script. Jalankan bootstrapSuperAdmin() di Apps Script.' });
        return;
      }
      const db = readLocalDb();
      if (db.users.some((u) => u.role === 'SUPER_ADMIN')) {
        res.status(403).json({ ok: false, error: 'Super Admin sudah dibuat. Silakan login.' });
        return;
      }
      const username = validateUsername(req.body?.username);
      const password = String(req.body?.password || '');
      validatePassword(password);
      const phone = normalizePhone(req.body?.phone);
      if (!phone) {
        throw new Error('Format nomor WhatsApp wajib 628xxxxxxxxxx.');
      }
      const salt = crypto.randomBytes(16).toString('hex');
      const now = new Date().toISOString();
      const userId = makeId('USR');
      db.users.push({
        user_id: userId,
        username,
        role: 'SUPER_ADMIN',
        resident_id: '',
        password_salt: salt,
        password_hash: hashPasswordCompat(password, salt),
        phone,
        status: 'ACTIVE',
        created_at: now,
        updated_at: now,
        must_change_password: false,
      });
      appendLocalAudit(db, userId, 'BOOTSTRAP_SUPER_ADMIN', username, 'Super Admin awal dibuat');
      writeLocalDb(db);
      res.json({ ok: true, message: 'Akun Super Admin berhasil dibuat.' });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  // Unified Auth & Mobile API handlers
  const handleLogin = async (req: Request, res: Response) => {
    try {
      const source = String(req.body?.source || (req.path.includes('/mobile/') ? 'MOBILE' : 'WEB')).toUpperCase();
      if (gasStatusCache.gasJsonReady) {
        const result = await callGasAction(
          'login',
          '',
          { username: req.body?.username, password: req.body?.password },
          source,
        );
        res.json({ ok: true, mode: 'apps_script', ...result.data, syncVersion: result.syncVersion });
        return;
      }

      const username = String(req.body?.username || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      if (!username || !password) {
        res.status(400).json({ ok: false, error: 'Username dan password wajib diisi.' });
        return;
      }

      const throttleKey = sha256Hex(username);
      const current = loginThrottle.get(throttleKey);
      if (current && current.resetAt > Date.now() && current.count >= 8) {
        res.status(429).json({ ok: false, error: 'Terlalu banyak percobaan login. Coba lagi setelah 15 menit.' });
        return;
      }

      const db = readLocalDb();
      const user = db.users.find((u) => u.username === username);
      const valid =
        user &&
        user.status === 'ACTIVE' &&
        safeEqualHex(hashPasswordCompat(password, user.password_salt), user.password_hash);

      if (!valid) {
        const nextCount = current && current.resetAt > Date.now() ? current.count + 1 : 1;
        loginThrottle.set(throttleKey, { count: nextCount, resetAt: Date.now() + 15 * 60 * 1000 });
        res.status(401).json({ ok: false, error: 'Username atau password tidak valid.' });
        return;
      }

      loginThrottle.delete(throttleKey);
      const token = crypto.randomBytes(32).toString('hex');
      sessions.set(sha256Hex(token), {
        user_id: user.user_id,
        username: user.username,
        role: user.role,
        resident_id: user.resident_id,
        expires_at: Date.now() + SESSION_TTL_MS,
      });
      appendLocalAudit(db, user.user_id, 'LOGIN', user.user_id, `Login berhasil via ${source}`, source);
      writeLocalDb(db);

      res.json({
        ok: true,
        mode: 'local_api',
        token,
        user: {
          user_id: user.user_id,
          username: user.username,
          role: user.role,
          resident_id: user.resident_id,
          must_change_password: user.must_change_password,
        },
        syncVersion: db.syncVersion,
      });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  };

  const handleLogout = async (req: Request, res: Response) => {
    try {
      const token = getBearerToken(req);
      if (gasStatusCache.gasJsonReady && token) {
        await callGasAction('logout', token, {}, 'WEB');
      } else if (token) {
        sessions.delete(sha256Hex(token));
      }
      res.json({ ok: true });
    } catch {
      res.json({ ok: true });
    }
  };

  const handleGetProfile = async (req: Request, res: Response) => {
    try {
      const token = getBearerToken(req);
      if (gasStatusCache.gasJsonReady) {
        const result = await callGasAction('getMyProfile', token, {}, 'WEB');
        res.json({ ok: true, profile: result.data, syncVersion: result.syncVersion });
        return;
      }
      const { user, db } = requireLocalAuth(req, ['SUPER_ADMIN', 'WARGA'], true);
      if (user.role === 'SUPER_ADMIN') {
        res.json({
          ok: true,
          profile: {
            username: user.username,
            role: user.role,
            phone: user.phone,
            nama: 'Administrator SMR-ONE',
            must_change_password: user.must_change_password,
          },
          syncVersion: db.syncVersion,
        });
        return;
      }
      const resData = db.residents.find((r) => r.resident_id === user.resident_id);
      if (!resData) {
        res.status(404).json({ ok: false, error: 'Data kavling tidak ditemukan.' });
        return;
      }
      res.json({
        ok: true,
        profile: {
          username: user.username,
          role: user.role,
          phone: resData.phone || user.phone,
          nama: resData.nama,
          kavling: resData.kavling,
          resident_id: resData.resident_id,
          must_change_password: user.must_change_password,
        },
        syncVersion: db.syncVersion,
      });
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 400).json({ ok: false, error: e.message });
    }
  };

  const handleUpdatePhone = async (req: Request, res: Response) => {
    try {
      const source = req.path.includes('/mobile/') ? 'MOBILE' : 'WEB';
      const token = getBearerToken(req);
      if (gasStatusCache.gasJsonReady) {
        const result = await callGasAction('updateMyPhone', token, { phone: req.body?.phone }, source);
        broadcastSync('apps_script', result.syncVersion || gasStatusCache.syncVersion + 1);
        res.json({ ok: true, ...result.data, syncVersion: result.syncVersion });
        return;
      }
      const { user, db } = requireLocalAuth(req, ['SUPER_ADMIN', 'WARGA'], true);
      const phone = normalizePhone(req.body?.phone);
      if (!phone) throw new Error('Gunakan format nomor Indonesia 628xxxxxxxxxx.');
      const now = new Date().toISOString();
      user.phone = phone;
      user.updated_at = now;
      if (user.role === 'WARGA') {
        const resident = db.residents.find((r) => r.resident_id === user.resident_id);
        if (resident) {
          resident.phone = phone;
          resident.updated_at = now;
        }
      }
      appendLocalAudit(db, user.user_id, 'UPDATE_OWN_PHONE', user.user_id, `Nomor HP diperbarui via ${source}`, source);
      writeLocalDb(db);
      res.json({ ok: true, phone, syncVersion: db.syncVersion });
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 400).json({ ok: false, error: e.message });
    }
  };

  const handleChangePassword = async (req: Request, res: Response) => {
    try {
      const source = req.path.includes('/mobile/') ? 'MOBILE' : 'WEB';
      const token = getBearerToken(req);
      if (gasStatusCache.gasJsonReady) {
        const result = await callGasAction(
          'changeMyPassword',
          token,
          { oldPassword: req.body?.oldPassword, newPassword: req.body?.newPassword },
          source,
        );
        broadcastSync('apps_script', result.syncVersion || gasStatusCache.syncVersion + 1);
        res.json({ ok: true, syncVersion: result.syncVersion });
        return;
      }
      const { user, db } = requireLocalAuth(req, ['SUPER_ADMIN', 'WARGA'], true);
      validatePassword(req.body?.newPassword);
      const oldPw = String(req.body?.oldPassword || '');
      if (!safeEqualHex(hashPasswordCompat(oldPw, user.password_salt), user.password_hash)) {
        throw new Error('Password lama tidak sesuai.');
      }
      const salt = crypto.randomBytes(16).toString('hex');
      user.password_salt = salt;
      user.password_hash = hashPasswordCompat(String(req.body?.newPassword), salt);
      user.updated_at = new Date().toISOString();
      user.must_change_password = false;
      appendLocalAudit(db, user.user_id, 'CHANGE_PASSWORD', user.user_id, `Password diganti via ${source}`, source);
      writeLocalDb(db);
      res.json({ ok: true, syncVersion: db.syncVersion });
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 400).json({ ok: false, error: e.message });
    }
  };

  const handleResidentDashboard = async (req: Request, res: Response) => {
    try {
      const token = getBearerToken(req);
      if (gasStatusCache.gasJsonReady) {
        const result = await callGasAction('getResidentDashboard', token, {}, 'WEB');
        res.json({ ok: true, ...result.data });
        return;
      }
      const { user, db } = requireLocalAuth(req, ['WARGA'], true);
      const resData = db.residents.find((r) => r.resident_id === user.resident_id);
      if (!resData) throw Object.assign(new Error('Data kavling tidak ditemukan.'), { status: 404 });
      const enriched = enrichLocalFinancials(db, user.resident_id);
      let totalKewajiban = 0;
      let totalTunggakan = 0;
      let tagihanMendatang = 0;
      let totalTerbayar = 0;
      for (const inv of enriched.invoices) {
        totalKewajiban += inv.remaining;
        if (inv.is_overdue) totalTunggakan += inv.remaining;
        if (inv.is_upcoming) tagihanMendatang += inv.remaining;
        totalTerbayar += inv.paid_verified;
      }
      res.json({
        ok: true,
        profile: {
          username: user.username,
          role: user.role,
          phone: resData.phone || user.phone,
          nama: resData.nama,
          kavling: resData.kavling,
          resident_id: resData.resident_id,
          must_change_password: user.must_change_password,
        },
        summary: {
          total_kewajiban: totalKewajiban,
          total_tunggakan: totalTunggakan,
          tagihan_mendatang: tagihanMendatang,
          total_terbayar: totalTerbayar,
        },
        invoices: enriched.invoices,
        payments: enriched.payments,
        categories: db.categories,
        syncVersion: db.syncVersion,
      });
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 400).json({ ok: false, error: e.message });
    }
  };

  const handleSubmitPayment = async (req: Request, res: Response) => {
    try {
      const source = req.path.includes('/mobile/') ? 'MOBILE' : 'WEB';
      const token = getBearerToken(req);
      if (gasStatusCache.gasJsonReady) {
        const result = await callGasAction('submitPayment', token, req.body || {}, source);
        broadcastSync('apps_script', result.syncVersion || gasStatusCache.syncVersion + 1);
        res.json({ ok: true, ...result.data, syncVersion: result.syncVersion });
        return;
      }
      const { user, db } = requireLocalAuth(req, ['WARGA']);
      const invoiceId = String(req.body?.invoice_id || '').trim();
      const nominal = Number(req.body?.nominal || 0);
      const metode = String(req.body?.metode || 'TRANSFER_BCA').trim().slice(0, 40);
      const buktiUrl = String(req.body?.bukti_url || '').trim().slice(0, 300);
      const catatan = String(req.body?.catatan || '').trim().slice(0, 200);
      if (!invoiceId || !Number.isFinite(nominal) || nominal <= 0) {
        throw new Error('Pilih tagihan dan isi nominal pembayaran yang valid.');
      }
      if (buktiUrl && !/^https?:\/\//i.test(buktiUrl)) {
        throw new Error('URL bukti harus diawali http:// atau https://.');
      }
      const inv = db.invoices.find((i) => i.invoice_id === invoiceId && i.resident_id === user.resident_id);
      if (!inv) throw new Error('Tagihan tidak ditemukan untuk akun Anda.');
      const paymentId = makeId('PAY');
      const now = new Date().toISOString();
      db.payments.push({
        payment_id: paymentId,
        invoice_id: invoiceId,
        resident_id: user.resident_id,
        tanggal: now,
        nominal,
        metode,
        bukti_url: buktiUrl,
        catatan,
        status: 'PENDING',
        verifikator: '',
        verified_at: '',
        source,
      });
      inv.status = 'PENDING_VERIFICATION';
      inv.updated_at = now;
      appendLocalAudit(db, user.user_id, 'SUBMIT_PAYMENT', paymentId, `Invoice ${invoiceId} Rp ${nominal}`, source);
      writeLocalDb(db);
      res.json({ ok: true, payment_id: paymentId, syncVersion: db.syncVersion });
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 400).json({ ok: false, error: e.message });
    }
  };

  // Auth & Resident endpoints (Web + Mobile share the exact same routes!)
  app.post('/api/auth/login', handleLogin);
  app.post('/api/mobile/login', handleLogin);
  app.post('/api/auth/logout', handleLogout);
  app.post('/api/mobile/logout', handleLogout);
  app.get('/api/profile', handleGetProfile);
  app.get('/api/mobile/me', handleGetProfile);
  app.put('/api/profile/phone', handleUpdatePhone);
  app.put('/api/mobile/me/phone', handleUpdatePhone);
  app.put('/api/profile/password', handleChangePassword);
  app.put('/api/mobile/me/password', handleChangePassword);
  app.get('/api/resident/dashboard', handleResidentDashboard);
  app.get('/api/mobile/dashboard', handleResidentDashboard);
  app.post('/api/resident/payments', handleSubmitPayment);
  app.post('/api/mobile/payments', handleSubmitPayment);
  app.get('/api/mobile/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'SMR-ONE',
      mode: gasStatusCache.gasJsonReady ? 'apps_script' : 'local_api',
      syncVersion: gasStatusCache.syncVersion,
    });
  });

  // Super Admin endpoints
  app.get('/api/admin/dashboard', async (req: Request, res: Response) => {
    try {
      const token = getBearerToken(req);
      if (gasStatusCache.gasJsonReady) {
        const result = await callGasAction('adminGetDashboard', token, {}, 'WEB');
        res.json({ ok: true, ...result.data });
        return;
      }
      const { user, db } = requireLocalAuth(req, ['SUPER_ADMIN'], true);
      const residents = db.residents
        .map((r) => {
          const u = db.users.find((x) => x.resident_id === r.resident_id);
          return {
            resident_id: r.resident_id,
            kavling: r.kavling,
            nama: r.nama,
            phone: r.phone,
            status: r.status,
            account_status: (u ? u.status : 'NO_ACCOUNT') as 'ACTIVE' | 'INACTIVE' | 'NO_ACCOUNT',
            username: u ? u.username : '(belum ada akun)',
          };
        })
        .sort((a, b) => a.kavling.localeCompare(b.kavling, undefined, { numeric: true }));

      const enriched = enrichLocalFinancials(db);
      res.json({
        ok: true,
        profile: {
          username: user.username,
          role: user.role,
          phone: user.phone,
          nama: 'Administrator SMR-ONE',
          must_change_password: user.must_change_password,
        },
        summary: enriched.summary,
        residents,
        categories: db.categories,
        invoices: enriched.invoices,
        payments: enriched.payments,
        expenses: enriched.expenses,
        auditLogs: [...db.auditLogs].reverse().slice(0, 60),
        syncVersion: db.syncVersion,
      });
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 400).json({ ok: false, error: e.message });
    }
  });

  app.post('/api/admin/residents', async (req: Request, res: Response) => {
    try {
      const token = getBearerToken(req);
      if (gasStatusCache.gasJsonReady) {
        const result = await callGasAction('adminCreateResident', token, req.body || {}, 'WEB');
        broadcastSync('apps_script', result.syncVersion || gasStatusCache.syncVersion + 1);
        res.json({ ok: true, ...result.data, syncVersion: result.syncVersion });
        return;
      }
      const { user, db } = requireLocalAuth(req, ['SUPER_ADMIN']);
      const kavling = normalizeKavling(req.body?.kavling);
      const nama = String(req.body?.nama || '').trim();
      const phone = normalizePhone(req.body?.phone);
      const username = validateUsername(req.body?.username);
      const password = String(req.body?.password || '');
      if (!kavling || !nama || !phone) {
        throw new Error('Kavling (contoh KAV-01), nama, dan nomor WhatsApp wajib diisi.');
      }
      validatePassword(password);
      if (db.residents.some((r) => r.kavling.toUpperCase() === kavling)) {
        throw new Error('Nomor kavling sudah terdaftar.');
      }
      if (db.users.some((u) => u.username === username)) {
        throw new Error('Username sudah digunakan.');
      }
      const residentId = makeId('RES');
      const userId = makeId('USR');
      const salt = crypto.randomBytes(16).toString('hex');
      const now = new Date().toISOString();
      db.residents.push({ resident_id: residentId, kavling, nama, phone, status: 'ACTIVE', created_at: now, updated_at: now });
      db.users.push({
        user_id: userId,
        username,
        role: 'WARGA',
        resident_id: residentId,
        password_salt: salt,
        password_hash: hashPasswordCompat(password, salt),
        phone,
        status: 'ACTIVE',
        created_at: now,
        updated_at: now,
        must_change_password: true,
      });
      appendLocalAudit(db, user.user_id, 'CREATE_RESIDENT_ACCOUNT', residentId, `Kavling ${kavling}; username ${username}`);
      writeLocalDb(db);
      res.json({ ok: true, resident_id: residentId, username, syncVersion: db.syncVersion });
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 400).json({ ok: false, error: e.message });
    }
  });

  app.put('/api/admin/residents/:id', async (req: Request, res: Response) => {
    try {
      const residentId = String(req.params.id || '');
      const token = getBearerToken(req);
      if (gasStatusCache.gasJsonReady) {
        const result = await callGasAction(
          'adminUpdateResident',
          token,
          { ...(req.body || {}), resident_id: residentId },
          'WEB',
        );
        broadcastSync('apps_script', result.syncVersion || gasStatusCache.syncVersion + 1);
        res.json({ ok: true, syncVersion: result.syncVersion });
        return;
      }
      const { user, db } = requireLocalAuth(req, ['SUPER_ADMIN']);
      const kavling = normalizeKavling(req.body?.kavling);
      const nama = String(req.body?.nama || '').trim();
      const phone = normalizePhone(req.body?.phone);
      const username = validateUsername(req.body?.username);
      if (!kavling || !nama || !phone) throw new Error('Kavling, nama, dan nomor WhatsApp wajib diisi.');
      const resRow = db.residents.find((r) => r.resident_id === residentId);
      const usrRow = db.users.find((u) => u.resident_id === residentId);
      if (!resRow || !usrRow || usrRow.role !== 'WARGA') throw new Error('Data akun warga tidak ditemukan.');
      if (db.residents.some((r) => r.resident_id !== residentId && r.kavling.toUpperCase() === kavling)) {
        throw new Error('Nomor kavling sudah digunakan warga lain.');
      }
      if (db.users.some((u) => u.user_id !== usrRow.user_id && u.username === username)) {
        throw new Error('Username sudah digunakan akun lain.');
      }
      const now = new Date().toISOString();
      resRow.kavling = kavling;
      resRow.nama = nama;
      resRow.phone = phone;
      resRow.updated_at = now;
      usrRow.username = username;
      usrRow.phone = phone;
      usrRow.updated_at = now;
      appendLocalAudit(db, user.user_id, 'UPDATE_RESIDENT_ACCOUNT', residentId, `Kavling ${kavling}; username ${username}`);
      writeLocalDb(db);
      res.json({ ok: true, syncVersion: db.syncVersion });
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 400).json({ ok: false, error: e.message });
    }
  });

  app.post('/api/admin/residents/:id/reset-password', async (req: Request, res: Response) => {
    try {
      const residentId = String(req.params.id || '');
      const token = getBearerToken(req);
      if (gasStatusCache.gasJsonReady) {
        const result = await callGasAction(
          'adminResetResidentPassword',
          token,
          { resident_id: residentId, newPassword: req.body?.newPassword },
          'WEB',
        );
        broadcastSync('apps_script', result.syncVersion || gasStatusCache.syncVersion + 1);
        res.json({ ok: true, syncVersion: result.syncVersion });
        return;
      }
      const { user, db } = requireLocalAuth(req, ['SUPER_ADMIN']);
      validatePassword(req.body?.newPassword);
      const targetUser = db.users.find((u) => u.resident_id === residentId && u.role === 'WARGA');
      if (!targetUser) throw new Error('Akun warga tidak ditemukan.');
      const salt = crypto.randomBytes(16).toString('hex');
      targetUser.password_salt = salt;
      targetUser.password_hash = hashPasswordCompat(String(req.body?.newPassword), salt);
      targetUser.updated_at = new Date().toISOString();
      targetUser.must_change_password = true;
      appendLocalAudit(db, user.user_id, 'RESET_RESIDENT_PASSWORD', residentId, 'Password direset oleh Super Admin');
      writeLocalDb(db);
      res.json({ ok: true, syncVersion: db.syncVersion });
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 400).json({ ok: false, error: e.message });
    }
  });

  app.post('/api/admin/residents/:id/status', async (req: Request, res: Response) => {
    try {
      const residentId = String(req.params.id || '');
      const status = String(req.body?.status || '') as 'ACTIVE' | 'INACTIVE';
      const token = getBearerToken(req);
      if (gasStatusCache.gasJsonReady) {
        const result = await callGasAction('setResidentStatus', token, { resident_id: residentId, status }, 'WEB');
        broadcastSync('apps_script', result.syncVersion || gasStatusCache.syncVersion + 1);
        res.json({ ok: true, syncVersion: result.syncVersion });
        return;
      }
      const { user, db } = requireLocalAuth(req, ['SUPER_ADMIN']);
      if (!['ACTIVE', 'INACTIVE'].includes(status)) throw new Error('Status tidak valid.');
      const resRow = db.residents.find((r) => r.resident_id === residentId);
      if (!resRow) throw new Error('Warga tidak ditemukan.');
      const now = new Date().toISOString();
      resRow.status = status;
      resRow.updated_at = now;
      const usrRow = db.users.find((u) => u.resident_id === residentId);
      if (usrRow) {
        usrRow.status = status;
        usrRow.updated_at = now;
      }
      appendLocalAudit(db, user.user_id, 'SET_RESIDENT_STATUS', residentId, status);
      writeLocalDb(db);
      res.json({ ok: true, syncVersion: db.syncVersion });
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 400).json({ ok: false, error: e.message });
    }
  });

  app.post('/api/admin/categories', async (req: Request, res: Response) => {
    try {
      const token = getBearerToken(req);
      if (gasStatusCache.gasJsonReady) {
        const result = await callGasAction('adminSaveCategory', token, req.body || {}, 'WEB');
        broadcastSync('apps_script', result.syncVersion || gasStatusCache.syncVersion + 1);
        res.json({ ok: true, ...result.data, syncVersion: result.syncVersion });
        return;
      }
      const { user, db } = requireLocalAuth(req, ['SUPER_ADMIN']);
      const nama = String(req.body?.nama || '').trim();
      const nominal = Number(req.body?.nominal_default || 0);
      if (!nama || !Number.isFinite(nominal) || nominal <= 0) {
        throw new Error('Nama kategori dan nominal wajib diisi.');
      }
      const katId = req.body?.kategori_id ? String(req.body.kategori_id) : makeId('KAT');
      const existing = db.categories.find((c) => c.kategori_id === katId);
      if (existing) {
        existing.nama = nama;
        existing.nominal_default = nominal;
        existing.aktif = req.body?.aktif !== false;
      } else {
        db.categories.push({ kategori_id: katId, nama, nominal_default: nominal, aktif: true });
      }
      appendLocalAudit(db, user.user_id, 'SAVE_CATEGORY', katId, `${nama} Rp ${nominal}`);
      writeLocalDb(db);
      res.json({ ok: true, kategori_id: katId, syncVersion: db.syncVersion });
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 400).json({ ok: false, error: e.message });
    }
  });

  app.post('/api/admin/invoices', async (req: Request, res: Response) => {
    try {
      const token = getBearerToken(req);
      if (gasStatusCache.gasJsonReady) {
        const result = await callGasAction('adminIssueInvoices', token, req.body || {}, 'WEB');
        broadcastSync('apps_script', result.syncVersion || gasStatusCache.syncVersion + 1);
        res.json({ ok: true, ...result.data, syncVersion: result.syncVersion });
        return;
      }
      const { user, db } = requireLocalAuth(req, ['SUPER_ADMIN']);
      const kategoriId = String(req.body?.kategori_id || '').trim();
      const periode = String(req.body?.periode || '').trim();
      const jatuhTempo = String(req.body?.jatuh_tempo || '').trim();
      const residentId = String(req.body?.resident_id || 'ALL').trim();
      const nominalOverride = Number(req.body?.nominal || 0);
      if (!kategoriId || !/^\d{4}-\d{2}$/.test(periode) || !jatuhTempo) {
        throw new Error('Kategori, periode (YYYY-MM), dan jatuh tempo wajib diisi.');
      }
      const cat = db.categories.find((c) => c.kategori_id === kategoriId);
      if (!cat) throw new Error('Kategori iuran tidak ditemukan.');
      const nominal = nominalOverride > 0 ? nominalOverride : cat.nominal_default;
      const targets = db.residents.filter((r) => r.status === 'ACTIVE' && (residentId === 'ALL' || r.resident_id === residentId));
      const now = new Date().toISOString();
      let createdCount = 0;
      for (const resItem of targets) {
        const dup = db.invoices.some(
          (i) => i.resident_id === resItem.resident_id && i.kategori_id === kategoriId && i.periode === periode,
        );
        if (!dup) {
          db.invoices.push({
            invoice_id: makeId('INV'),
            resident_id: resItem.resident_id,
            kategori_id: kategoriId,
            periode,
            nominal,
            jatuh_tempo: jatuhTempo,
            status: 'UNPAID',
            created_at: now,
            updated_at: now,
          });
          createdCount++;
        }
      }
      appendLocalAudit(db, user.user_id, 'ISSUE_INVOICES', kategoriId, `Periode ${periode}; diterbitkan ${createdCount} tagihan`);
      writeLocalDb(db);
      res.json({ ok: true, createdCount, syncVersion: db.syncVersion });
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 400).json({ ok: false, error: e.message });
    }
  });

  app.post('/api/admin/payments/:id/verify', async (req: Request, res: Response) => {
    try {
      const paymentId = String(req.params.id || '');
      const decision = String(req.body?.decision || '') as 'VERIFIED' | 'REJECTED';
      const token = getBearerToken(req);
      if (gasStatusCache.gasJsonReady) {
        const result = await callGasAction('adminVerifyPayment', token, { payment_id: paymentId, decision }, 'WEB');
        broadcastSync('apps_script', result.syncVersion || gasStatusCache.syncVersion + 1);
        res.json({ ok: true, syncVersion: result.syncVersion });
        return;
      }
      const { user, db } = requireLocalAuth(req, ['SUPER_ADMIN']);
      if (!['VERIFIED', 'REJECTED'].includes(decision)) throw new Error('Keputusan verifikasi tidak valid.');
      const pay = db.payments.find((p) => p.payment_id === paymentId);
      if (!pay) throw new Error('Data pembayaran tidak ditemukan.');
      const now = new Date().toISOString();
      pay.status = decision;
      pay.verifikator = user.username;
      pay.verified_at = now;
      const inv = db.invoices.find((i) => i.invoice_id === pay.invoice_id);
      if (inv) {
        const totalPaid = db.payments
          .filter((p) => p.invoice_id === inv.invoice_id && p.status === 'VERIFIED')
          .reduce((s, p) => s + Number(p.nominal || 0), 0);
        inv.status = totalPaid >= inv.nominal ? 'PAID' : 'UNPAID';
        inv.updated_at = now;
      }
      appendLocalAudit(db, user.user_id, 'VERIFY_PAYMENT', paymentId, decision);
      writeLocalDb(db);
      res.json({ ok: true, syncVersion: db.syncVersion });
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 400).json({ ok: false, error: e.message });
    }
  });

  app.post('/api/admin/expenses', async (req: Request, res: Response) => {
    try {
      const token = getBearerToken(req);
      if (gasStatusCache.gasJsonReady) {
        const result = await callGasAction('adminCreateExpense', token, req.body || {}, 'WEB');
        broadcastSync('apps_script', result.syncVersion || gasStatusCache.syncVersion + 1);
        res.json({ ok: true, ...result.data, syncVersion: result.syncVersion });
        return;
      }
      const { user, db } = requireLocalAuth(req, ['SUPER_ADMIN']);
      const tanggal = String(req.body?.tanggal || new Date().toISOString().slice(0, 10)).slice(0, 10);
      const kategori = String(req.body?.kategori || '').trim();
      const uraian = String(req.body?.uraian || '').trim();
      const nominal = Number(req.body?.nominal || 0);
      if (!kategori || !uraian || !Number.isFinite(nominal) || nominal <= 0) {
        throw new Error('Kategori, uraian, dan nominal pengeluaran wajib diisi.');
      }
      const expenseId = makeId('EXP');
      db.expenses.push({
        expense_id: expenseId,
        tanggal,
        kategori,
        uraian,
        nominal,
        created_by: user.username,
        created_at: new Date().toISOString(),
      });
      appendLocalAudit(db, user.user_id, 'CREATE_EXPENSE', expenseId, `${kategori} - ${uraian} Rp ${nominal}`);
      writeLocalDb(db);
      res.json({ ok: true, expense_id: expenseId, syncVersion: db.syncVersion });
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 400).json({ ok: false, error: e.message });
    }
  });

  // Error handler for JSON API
  app.use('/api', (err: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ ok: false, error: err.message || 'Internal Server Error' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SMR-ONE server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SMR-ONE server:', err);
  process.exit(1);
});
