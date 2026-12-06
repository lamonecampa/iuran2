/**
 * SMR-ONE Unified Backend (Web + Mobile + Google Sheets)
 * Bind this project to the private Google Sheet (SMR-ONE_DATABASE).
 * Deploy as Web App: Execute as "Me", Who has access "Anyone".
 * Never publish Script Properties or share the spreadsheet publicly.
 */
const CFG = {
  USERS: 'USERS',
  RESIDENTS: 'RESIDENTS',
  CATEGORIES: 'CATEGORIES',
  INVOICES: 'INVOICES',
  PAYMENTS: 'PAYMENTS',
  EXPENSES: 'EXPENSES',
  WHATSAPP_LOG: 'LOG_WHATSAPP',
  AUDIT: 'AUDIT_LOG',
  SETTINGS: 'SETTINGS',
  SESSION_TTL: 21600,
  PASSWORD_ITERATIONS: 120000,
  MIN_PASSWORD_LENGTH: 12
};

function doGet(e) {
  const params = (e && e.parameter) ? e.parameter : {};
  if (params.action === 'ping') {
    return jsonOut_({
      ok: true,
      service: 'SMR-ONE',
      version: '2.0.0',
      syncVersion: getSyncVersion_(),
      timestamp: new Date().toISOString()
    });
  }
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('SMR-ONE | Portal Warga')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * JSON API endpoint for SMR-ONE Web & SMR-ONE Mobile.
 * Both Web and Mobile call this endpoint with the exact same username & password.
 */
function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '').trim();
    const token = String(body.token || '').trim();
    const payload = body.payload || {};
    const source = String(body.source || 'API').toUpperCase().slice(0, 16);

    const optionalSecret = PropertiesService.getScriptProperties().getProperty('SMR_API_SECRET');
    if (optionalSecret && String(body.apiSecret || '') !== optionalSecret) {
      throw new Error('Kredensial integrasi API tidak valid.');
    }

    let result;
    switch (action) {
      case 'ping':
        result = {
          ok: true,
          service: 'SMR-ONE',
          version: '2.0.0',
          syncVersion: getSyncVersion_(),
          timestamp: new Date().toISOString()
        };
        break;
      case 'login':
        result = login(payload.username, payload.password, source);
        break;
      case 'logout':
        result = logout(token);
        break;
      case 'getMyProfile':
        result = getMyProfile(token);
        break;
      case 'updateMyPhone':
        result = updateMyPhone(token, payload.phone, source);
        break;
      case 'changeMyPassword':
        result = changeMyPassword(token, payload.oldPassword, payload.newPassword, source);
        break;
      case 'getResidentDashboard':
        result = getResidentDashboard(token);
        break;
      case 'submitPayment':
        result = submitPayment(token, payload, source);
        break;
      case 'adminGetDashboard':
        result = adminGetDashboard(token);
        break;
      case 'adminListResidents':
        result = adminListResidents(token);
        break;
      case 'adminCreateResident':
        result = adminCreateResident(token, payload);
        break;
      case 'adminUpdateResident':
        result = adminUpdateResident(token, payload.resident_id, payload);
        break;
      case 'adminResetResidentPassword':
        result = adminResetResidentPassword(token, payload.resident_id, payload.newPassword);
        break;
      case 'setResidentStatus':
        result = setResidentStatus(token, payload.resident_id, payload.status);
        break;
      case 'adminSaveCategory':
        result = adminSaveCategory(token, payload);
        break;
      case 'adminIssueInvoices':
        result = adminIssueInvoices(token, payload);
        break;
      case 'adminVerifyPayment':
        result = adminVerifyPayment(token, payload.payment_id, payload.decision);
        break;
      case 'adminCreateExpense':
        result = adminCreateExpense(token, payload);
        break;
      default:
        throw new Error('Aksi API tidak dikenal: ' + action);
    }
    return jsonOut_({ ok: true, data: result, syncVersion: getSyncVersion_() });
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the Apps Script editor after binding this project to the private spreadsheet. */
function initializeSmrDatabase() {
  const spreadsheetId = '1rRt8rFDolA4V3q-1OB0aq0MkqKVjWDrVsZs3VS1iSUI';
  const ss = SpreadsheetApp.openById(spreadsheetId);
  const props = PropertiesService.getScriptProperties();
  props.setProperty('SMR_SPREADSHEET_ID', spreadsheetId);

  ensureSheet_(ss, CFG.USERS, ['user_id','username','role','resident_id','password_salt','password_hash','phone','status','created_at','updated_at','must_change_password']);
  ensureSheet_(ss, CFG.RESIDENTS, ['resident_id','kavling','nama','phone','status','created_at','updated_at']);
  ensureSheet_(ss, CFG.CATEGORIES, ['kategori_id','nama','nominal_default','aktif']);
  ensureSheet_(ss, CFG.INVOICES, ['invoice_id','resident_id','kategori_id','periode','nominal','jatuh_tempo','status','created_at','updated_at']);
  ensureSheet_(ss, CFG.PAYMENTS, ['payment_id','invoice_id','resident_id','tanggal','nominal','metode','bukti_url','catatan','status','verifikator','verified_at','source']);
  ensureSheet_(ss, CFG.EXPENSES, ['expense_id','tanggal','kategori','uraian','nominal','created_by','created_at']);
  ensureSheet_(ss, CFG.WHATSAPP_LOG, ['log_id','resident_id','nomor_tujuan','pesan','status','provider_id','waktu']);
  ensureSheet_(ss, CFG.AUDIT, ['event_id','actor_user_id','action','target_id','details','created_at']);
  ensureSheet_(ss, CFG.SETTINGS, ['key','value']);

  const catSheet = ss.getSheetByName(CFG.CATEGORIES);
  if (catSheet.getLastRow() < 2) {
    catSheet.appendRow(['KAT-KEAMANAN', 'Iuran Keamanan', 100000, true]);
    catSheet.appendRow(['KAT-KEBERSIHAN', 'Iuran Kebersihan', 50000, true]);
    catSheet.appendRow(['KAT-KAS', 'Kas Lingkungan', 30000, true]);
  }
  bumpSyncVersion_(ss);
  return { ok: true, spreadsheetId: ss.getId() };
}

function bootstrapSuperAdmin() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = db_();
    const sh = ss.getSheetByName(CFG.USERS);
    const rows = rows_(sh);
    if (rows.some(r => r.role === 'SUPER_ADMIN')) throw new Error('Super Admin sudah ada. Bootstrap hanya dapat dilakukan sekali.');
    const p = PropertiesService.getScriptProperties();
    const username = String(p.getProperty('BOOTSTRAP_USERNAME') || '').trim().toLowerCase();
    const password = String(p.getProperty('BOOTSTRAP_PASSWORD') || '');
    const phone = normalizePhone_(p.getProperty('BOOTSTRAP_PHONE') || '');
    if (!/^[a-z0-9._-]{4,32}$/.test(username)) throw new Error('BOOTSTRAP_USERNAME harus 4-32 karakter.');
    validatePassword_(password);
    if (!phone) throw new Error('BOOTSTRAP_PHONE wajib format 628xxxxxxxxxx.');
    const salt = Utilities.getUuid().replace(/-/g, '');
    const hash = passwordHash_(password, salt);
    const now = new Date();
    sh.appendRow([id_('USR'), username, 'SUPER_ADMIN', '', salt, hash, phone, 'ACTIVE', now, now, false]);
    audit_('', 'BOOTSTRAP_SUPER_ADMIN', username, 'Super Admin dibuat');
    ['BOOTSTRAP_USERNAME','BOOTSTRAP_PASSWORD','BOOTSTRAP_NAME','BOOTSTRAP_PHONE'].forEach(k => p.deleteProperty(k));
    bumpSyncVersion_(ss);
    return { ok: true, message: 'Super Admin berhasil dibuat.' };
  } finally {
    lock.releaseLock();
  }
}

function login(username, password, source) {
  username = String(username || '').trim().toLowerCase();
  password = String(password || '');
  if (!username || !password) throw new Error('Username dan password wajib diisi.');
  const cache = CacheService.getScriptCache();
  const throttleKey = 'login_' + sha256_(username).slice(0, 32);
  const attempts = Number(cache.get(throttleKey) || 0);
  if (attempts >= 8) throw new Error('Terlalu banyak percobaan login. Coba lagi setelah 15 menit.');
  const user = rows_(db_().getSheetByName(CFG.USERS)).find(r => String(r.username).toLowerCase() === username);
  if (!user || user.status !== 'ACTIVE' || !safeEqual_(passwordHash_(password, user.password_salt || ''), user.password_hash || '')) {
    cache.put(throttleKey, String(attempts + 1), 900);
    throw new Error('Username atau password tidak valid.');
  }
  cache.remove(throttleKey);
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const session = { user_id: user.user_id, username: user.username, role: user.role, resident_id: user.resident_id || '', issued_at: Date.now() };
  cache.put('session_' + sha256_(token), JSON.stringify(session), CFG.SESSION_TTL);
  audit_(user.user_id, 'LOGIN', user.user_id, 'Login berhasil via ' + (source || 'WEB'));
  return {
    ok: true,
    token: token,
    user: {
      user_id: user.user_id,
      username: user.username,
      role: user.role,
      resident_id: user.resident_id || '',
      must_change_password: user.must_change_password === true || String(user.must_change_password) === 'TRUE'
    }
  };
}

function logout(token) {
  const session = session_(token);
  if (token) CacheService.getScriptCache().remove('session_' + sha256_(token));
  if (session) audit_(session.user_id, 'LOGOUT', session.user_id, 'Logout');
  return { ok: true };
}

function getMyProfile(token) {
  const s = requireRole_(token, ['SUPER_ADMIN', 'WARGA'], true);
  const u = rows_(db_().getSheetByName(CFG.USERS)).find(r => r.user_id === s.user_id);
  if (!u) throw new Error('Akun tidak ditemukan.');
  const mustChange = u.must_change_password === true || String(u.must_change_password) === 'TRUE';
  if (s.role === 'SUPER_ADMIN') {
    return { username: u.username, role: u.role, phone: u.phone || '', nama: 'Administrator SMR-ONE', must_change_password: mustChange };
  }
  const r = rows_(db_().getSheetByName(CFG.RESIDENTS)).find(x => x.resident_id === s.resident_id);
  if (!r) throw new Error('Data kavling tidak ditemukan.');
  return { username: u.username, role: u.role, phone: r.phone || u.phone || '', nama: r.nama, kavling: r.kavling, resident_id: r.resident_id, must_change_password: mustChange };
}

function updateMyPhone(token, newPhone, source) {
  const s = requireRole_(token, ['SUPER_ADMIN', 'WARGA'], true);
  const phone = normalizePhone_(newPhone);
  if (!phone) throw new Error('Gunakan format nomor Indonesia 628xxxxxxxxxx.');
  const ss = db_(), users = ss.getSheetByName(CFG.USERS), u = findRow_(users, 'user_id', s.user_id);
  if (!u) throw new Error('Akun tidak ditemukan.');
  users.getRange(u.row, 7).setValue(phone);
  users.getRange(u.row, 10).setValue(new Date());
  if (s.role === 'WARGA') {
    const residents = ss.getSheetByName(CFG.RESIDENTS), r = findRow_(residents, 'resident_id', s.resident_id);
    if (r) {
      residents.getRange(r.row, 4).setValue(phone);
      residents.getRange(r.row, 7).setValue(new Date());
    }
  }
  audit_(s.user_id, 'UPDATE_OWN_PHONE', s.user_id, 'Nomor HP diperbarui via ' + (source || 'WEB'));
  bumpSyncVersion_(ss);
  return { ok: true, phone: phone };
}

function changeMyPassword(token, oldPassword, newPassword, source) {
  const s = requireRole_(token, ['SUPER_ADMIN', 'WARGA'], true);
  validatePassword_(newPassword);
  const ss = db_(), sh = ss.getSheetByName(CFG.USERS), found = findRow_(sh, 'user_id', s.user_id);
  if (!found) throw new Error('Akun tidak ditemukan.');
  const r = found.data;
  if (!safeEqual_(passwordHash_(String(oldPassword || ''), r.password_salt || ''), r.password_hash || '')) {
    throw new Error('Password lama tidak sesuai.');
  }
  const salt = Utilities.getUuid().replace(/-/g, '');
  sh.getRange(found.row, 5).setValue(salt);
  sh.getRange(found.row, 6).setValue(passwordHash_(newPassword, salt));
  sh.getRange(found.row, 10).setValue(new Date());
  sh.getRange(found.row, 11).setValue(false);
  audit_(s.user_id, 'CHANGE_PASSWORD', s.user_id, 'Password diganti via ' + (source || 'WEB'));
  bumpSyncVersion_(ss);
  return { ok: true };
}

function getResidentDashboard(token) {
  const s = requireRole_(token, ['WARGA'], true);
  const ss = db_();
  const profile = getMyProfile(token);
  const categories = rows_(ensureSheet_(ss, CFG.CATEGORIES, ['kategori_id','nama','nominal_default','aktif']));
  const invoicesRaw = rows_(ensureSheet_(ss, CFG.INVOICES, ['invoice_id','resident_id','kategori_id','periode','nominal','jatuh_tempo','status','created_at','updated_at']))
    .filter(inv => inv.resident_id === s.resident_id);
  const paymentsRaw = rows_(ensureSheet_(ss, CFG.PAYMENTS, ['payment_id','invoice_id','resident_id','tanggal','nominal','metode','bukti_url','catatan','status','verifikator','verified_at','source']))
    .filter(p => p.resident_id === s.resident_id);

  const enriched = enrichFinancials_(invoicesRaw, paymentsRaw, [], categories, [profile]);
  const myInvoices = enriched.invoices;
  let totalKewajiban = 0, totalTunggakan = 0, tagihanMendatang = 0, totalTerbayar = 0;
  myInvoices.forEach(inv => {
    totalKewajiban += inv.remaining;
    if (inv.is_overdue) totalTunggakan += inv.remaining;
    if (inv.is_upcoming) tagihanMendatang += inv.remaining;
    totalTerbayar += inv.paid_verified;
  });

  return {
    profile: profile,
    summary: {
      total_kewajiban: totalKewajiban,
      total_tunggakan: totalTunggakan,
      tagihan_mendatang: tagihanMendatang,
      total_terbayar: totalTerbayar
    },
    invoices: myInvoices,
    payments: enriched.payments,
    categories: categories.map(c => ({ kategori_id: c.kategori_id, nama: c.nama, nominal_default: Number(c.nominal_default || 0), aktif: c.aktif === true || String(c.aktif) === 'TRUE' })),
    syncVersion: getSyncVersion_()
  };
}

function submitPayment(token, input, source) {
  const s = requireRole_(token, ['WARGA']);
  input = input || {};
  const invoiceId = String(input.invoice_id || '').trim();
  const nominal = Number(input.nominal || 0);
  const metode = String(input.metode || 'TRANSFER_BCA').trim().slice(0, 40);
  const buktiUrl = String(input.bukti_url || '').trim().slice(0, 300);
  const catatan = String(input.catatan || '').trim().slice(0, 200);
  if (!invoiceId || !nominal || nominal <= 0) throw new Error('Pilih tagihan dan isi nominal pembayaran yang valid.');
  if (buktiUrl && !/^https?:\/\//i.test(buktiUrl)) throw new Error('URL bukti harus diawali http:// atau https://.');

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = db_();
    const invSheet = ensureSheet_(ss, CFG.INVOICES, ['invoice_id','resident_id','kategori_id','periode','nominal','jatuh_tempo','status','created_at','updated_at']);
    const invRow = findRow_(invSheet, 'invoice_id', invoiceId);
    if (!invRow || invRow.data.resident_id !== s.resident_id) throw new Error('Tagihan tidak ditemukan untuk akun Anda.');
    const paySheet = ensureSheet_(ss, CFG.PAYMENTS, ['payment_id','invoice_id','resident_id','tanggal','nominal','metode','bukti_url','catatan','status','verifikator','verified_at','source']);
    const paymentId = id_('PAY');
    const now = new Date();
    paySheet.appendRow([paymentId, invoiceId, s.resident_id, now, nominal, metode, buktiUrl, catatan, 'PENDING', '', '', source || 'WEB']);
    invSheet.getRange(invRow.row, 7).setValue('PENDING_VERIFICATION');
    invSheet.getRange(invRow.row, 9).setValue(now);
    audit_(s.user_id, 'SUBMIT_PAYMENT', paymentId, 'Invoice ' + invoiceId + ' Rp ' + nominal);
    bumpSyncVersion_(ss);
    return { ok: true, payment_id: paymentId };
  } finally {
    lock.releaseLock();
  }
}

function adminGetDashboard(token) {
  requireRole_(token, ['SUPER_ADMIN'], true);
  const ss = db_();
  const profile = getMyProfile(token);
  const residents = adminListResidents(token);
  const categories = rows_(ensureSheet_(ss, CFG.CATEGORIES, ['kategori_id','nama','nominal_default','aktif']))
    .map(c => ({ kategori_id: c.kategori_id, nama: c.nama, nominal_default: Number(c.nominal_default || 0), aktif: c.aktif === true || String(c.aktif) === 'TRUE' }));
  const invoicesRaw = rows_(ensureSheet_(ss, CFG.INVOICES, ['invoice_id','resident_id','kategori_id','periode','nominal','jatuh_tempo','status','created_at','updated_at']));
  const paymentsRaw = rows_(ensureSheet_(ss, CFG.PAYMENTS, ['payment_id','invoice_id','resident_id','tanggal','nominal','metode','bukti_url','catatan','status','verifikator','verified_at','source']));
  const expensesRaw = rows_(ensureSheet_(ss, CFG.EXPENSES, ['expense_id','tanggal','kategori','uraian','nominal','created_by','created_at']));
  const auditLogs = rows_(ensureSheet_(ss, CFG.AUDIT, ['event_id','actor_user_id','action','target_id','details','created_at'])).slice(-50).reverse();

  const enriched = enrichFinancials_(invoicesRaw, paymentsRaw, expensesRaw, categories, residents);
  return {
    profile: profile,
    summary: enriched.summary,
    residents: residents,
    categories: categories,
    invoices: enriched.invoices,
    payments: enriched.payments,
    expenses: enriched.expenses,
    auditLogs: auditLogs,
    syncVersion: getSyncVersion_()
  };
}

function adminListResidents(token) {
  requireRole_(token, ['SUPER_ADMIN']);
  const ss = db_(), rr = rows_(ss.getSheetByName(CFG.RESIDENTS)), ur = rows_(ss.getSheetByName(CFG.USERS));
  return rr.map(r => {
    const u = ur.find(x => x.resident_id === r.resident_id);
    return {
      resident_id: r.resident_id,
      kavling: r.kavling,
      nama: r.nama,
      phone: r.phone,
      status: r.status,
      account_status: u ? u.status : 'NO_ACCOUNT',
      username: u ? u.username : '(belum ada akun)'
    };
  }).sort((a, b) => String(a.kavling).localeCompare(String(b.kavling), undefined, { numeric: true }));
}

function adminCreateResident(token, input) {
  const actor = requireRole_(token, ['SUPER_ADMIN']);
  input = input || {};
  const kavling = normalizeKavling_(input.kavling);
  const nama = String(input.nama || '').trim();
  const phone = normalizePhone_(input.phone);
  const username = String(input.username || '').trim().toLowerCase();
  const password = String(input.password || '');
  if (!kavling || !nama || !phone) throw new Error('Kavling (contoh KAV-01), nama, dan nomor WhatsApp wajib diisi.');
  if (!/^[a-z0-9._-]{4,32}$/.test(username)) throw new Error('Username harus 4-32 karakter huruf kecil, angka, titik, _ atau -.');
  validatePassword_(password);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = db_(), residents = ss.getSheetByName(CFG.RESIDENTS), users = ss.getSheetByName(CFG.USERS);
    const rr = rows_(residents), ur = rows_(users);
    if (rr.some(r => String(r.kavling).toUpperCase() === kavling)) throw new Error('Nomor kavling sudah terdaftar.');
    if (ur.some(r => String(r.username).toLowerCase() === username)) throw new Error('Username sudah digunakan.');
    const residentId = id_('RES'), userId = id_('USR'), now = new Date(), salt = Utilities.getUuid().replace(/-/g, '');
    residents.appendRow([residentId, kavling, nama, phone, 'ACTIVE', now, now]);
    users.appendRow([userId, username, 'WARGA', residentId, salt, passwordHash_(password, salt), phone, 'ACTIVE', now, now, true]);
    audit_(actor.user_id, 'CREATE_RESIDENT_ACCOUNT', residentId, 'Kavling ' + kavling + '; username ' + username);
    bumpSyncVersion_(ss);
    return { ok: true, resident_id: residentId, username: username };
  } finally {
    lock.releaseLock();
  }
}

function adminUpdateResident(token, residentId, input) {
  const actor = requireRole_(token, ['SUPER_ADMIN']);
  input = input || {};
  const kavling = normalizeKavling_(input.kavling);
  const nama = String(input.nama || '').trim();
  const phone = normalizePhone_(input.phone);
  const username = String(input.username || '').trim().toLowerCase();
  if (!kavling || !nama || !phone) throw new Error('Kavling, nama, dan nomor WhatsApp wajib diisi.');
  if (!/^[a-z0-9._-]{4,32}$/.test(username)) throw new Error('Username tidak valid.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = db_(), residents = ss.getSheetByName(CFG.RESIDENTS), users = ss.getSheetByName(CFG.USERS);
    const r = findRow_(residents, 'resident_id', residentId);
    const u = findRow_(users, 'resident_id', residentId);
    if (!r || !u || u.data.role !== 'WARGA') throw new Error('Data akun warga tidak ditemukan.');
    const rr = rows_(residents), ur = rows_(users);
    if (rr.some(x => x.resident_id !== residentId && String(x.kavling).toUpperCase() === kavling)) throw new Error('Nomor kavling sudah digunakan warga lain.');
    if (ur.some(x => x.user_id !== u.data.user_id && String(x.username).toLowerCase() === username)) throw new Error('Username sudah digunakan akun lain.');
    const now = new Date();
    residents.getRange(r.row, 2, 1, 3).setValues([[kavling, nama, phone]]);
    residents.getRange(r.row, 7).setValue(now);
    users.getRange(u.row, 2).setValue(username);
    users.getRange(u.row, 7).setValue(phone);
    users.getRange(u.row, 10).setValue(now);
    audit_(actor.user_id, 'UPDATE_RESIDENT_ACCOUNT', residentId, 'Kavling ' + kavling + '; username ' + username);
    bumpSyncVersion_(ss);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function adminResetResidentPassword(token, residentId, newPassword) {
  const actor = requireRole_(token, ['SUPER_ADMIN']);
  validatePassword_(newPassword);
  const ss = db_(), sh = ss.getSheetByName(CFG.USERS);
  const u = findRow_(sh, 'resident_id', residentId);
  if (!u || u.data.role !== 'WARGA') throw new Error('Akun warga tidak ditemukan.');
  const salt = Utilities.getUuid().replace(/-/g, '');
  sh.getRange(u.row, 5).setValue(salt);
  sh.getRange(u.row, 6).setValue(passwordHash_(newPassword, salt));
  sh.getRange(u.row, 10).setValue(new Date());
  sh.getRange(u.row, 11).setValue(true);
  audit_(actor.user_id, 'RESET_RESIDENT_PASSWORD', residentId, 'Password direset oleh Super Admin');
  bumpSyncVersion_(ss);
  return { ok: true };
}

function setResidentStatus(token, residentId, status) {
  const actor = requireRole_(token, ['SUPER_ADMIN']);
  if (!['ACTIVE', 'INACTIVE'].includes(status)) throw new Error('Status tidak valid.');
  const ss = db_(), r = findRow_(ss.getSheetByName(CFG.RESIDENTS), 'resident_id', residentId);
  if (!r) throw new Error('Warga tidak ditemukan.');
  const u = findRow_(ss.getSheetByName(CFG.USERS), 'resident_id', residentId);
  r.sheet.getRange(r.row, 5).setValue(status);
  r.sheet.getRange(r.row, 7).setValue(new Date());
  if (u) {
    u.sheet.getRange(u.row, 8).setValue(status);
    u.sheet.getRange(u.row, 10).setValue(new Date());
  }
  audit_(actor.user_id, 'SET_RESIDENT_STATUS', residentId, status);
  bumpSyncVersion_(ss);
  return { ok: true };
}

function adminSaveCategory(token, input) {
  const actor = requireRole_(token, ['SUPER_ADMIN']);
  input = input || {};
  const nama = String(input.nama || '').trim();
  const nominal = Number(input.nominal_default || 0);
  if (!nama || nominal <= 0) throw new Error('Nama kategori dan nominal wajib diisi.');
  const ss = db_(), sh = ensureSheet_(ss, CFG.CATEGORIES, ['kategori_id','nama','nominal_default','aktif']);
  const katId = input.kategori_id ? String(input.kategori_id) : id_('KAT');
  const existing = findRow_(sh, 'kategori_id', katId);
  if (existing) {
    sh.getRange(existing.row, 2, 1, 3).setValues([[nama, nominal, input.aktif !== false]]);
  } else {
    sh.appendRow([katId, nama, nominal, true]);
  }
  audit_(actor.user_id, 'SAVE_CATEGORY', katId, nama + ' Rp ' + nominal);
  bumpSyncVersion_(ss);
  return { ok: true, kategori_id: katId };
}

function adminIssueInvoices(token, input) {
  const actor = requireRole_(token, ['SUPER_ADMIN']);
  input = input || {};
  const kategoriId = String(input.kategori_id || '').trim();
  const periode = String(input.periode || '').trim();
  const jatuhTempo = String(input.jatuh_tempo || '').trim();
  const residentId = String(input.resident_id || 'ALL').trim();
  const nominalOverride = Number(input.nominal || 0);
  if (!kategoriId || !/^\d{4}-\d{2}$/.test(periode) || !jatuhTempo) {
    throw new Error('Kategori, periode (YYYY-MM), dan tanggal jatuh tempo wajib diisi.');
  }
  const ss = db_();
  const cat = rows_(ensureSheet_(ss, CFG.CATEGORIES, ['kategori_id','nama','nominal_default','aktif'])).find(c => c.kategori_id === kategoriId);
  if (!cat) throw new Error('Kategori iuran tidak ditemukan.');
  const nominal = nominalOverride > 0 ? nominalOverride : Number(cat.nominal_default || 0);
  const residents = rows_(ss.getSheetByName(CFG.RESIDENTS)).filter(r => r.status === 'ACTIVE');
  const targets = residentId === 'ALL' ? residents : residents.filter(r => r.resident_id === residentId);
  const invSheet = ensureSheet_(ss, CFG.INVOICES, ['invoice_id','resident_id','kategori_id','periode','nominal','jatuh_tempo','status','created_at','updated_at']);
  const existingInv = rows_(invSheet);
  const now = new Date();
  let createdCount = 0;
  targets.forEach(res => {
    const dup = existingInv.some(x => x.resident_id === res.resident_id && x.kategori_id === kategoriId && x.periode === periode);
    if (!dup) {
      invSheet.appendRow([id_('INV'), res.resident_id, kategoriId, periode, nominal, jatuhTempo, 'UNPAID', now, now]);
      createdCount++;
    }
  });
  audit_(actor.user_id, 'ISSUE_INVOICES', kategoriId, 'Periode ' + periode + '; diterbitkan ' + createdCount + ' tagihan');
  bumpSyncVersion_(ss);
  return { ok: true, createdCount: createdCount };
}

function adminVerifyPayment(token, paymentId, decision) {
  const actor = requireRole_(token, ['SUPER_ADMIN']);
  if (!['VERIFIED', 'REJECTED'].includes(decision)) throw new Error('Keputusan verifikasi tidak valid.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = db_();
    const paySheet = ensureSheet_(ss, CFG.PAYMENTS, ['payment_id','invoice_id','resident_id','tanggal','nominal','metode','bukti_url','catatan','status','verifikator','verified_at','source']);
    const pRow = findRow_(paySheet, 'payment_id', paymentId);
    if (!pRow) throw new Error('Data pembayaran tidak ditemukan.');
    const now = new Date();
    paySheet.getRange(pRow.row, 9, 1, 3).setValues([[decision, actor.username, now]]);

    const invSheet = ensureSheet_(ss, CFG.INVOICES, ['invoice_id','resident_id','kategori_id','periode','nominal','jatuh_tempo','status','created_at','updated_at']);
    const invRow = findRow_(invSheet, 'invoice_id', pRow.data.invoice_id);
    if (invRow) {
      const allPayments = rows_(paySheet).filter(x => x.invoice_id === pRow.data.invoice_id && x.status === 'VERIFIED');
      const totalPaid = allPayments.reduce((sum, x) => sum + Number(x.nominal || 0), 0);
      const nextStatus = totalPaid >= Number(invRow.data.nominal || 0) ? 'PAID' : 'UNPAID';
      invSheet.getRange(invRow.row, 7).setValue(nextStatus);
      invSheet.getRange(invRow.row, 9).setValue(now);
    }
    audit_(actor.user_id, 'VERIFY_PAYMENT', paymentId, decision);
    bumpSyncVersion_(ss);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function adminCreateExpense(token, input) {
  const actor = requireRole_(token, ['SUPER_ADMIN']);
  input = input || {};
  const tanggal = String(input.tanggal || new Date().toISOString().slice(0, 10));
  const kategori = String(input.kategori || '').trim();
  const uraian = String(input.uraian || '').trim();
  const nominal = Number(input.nominal || 0);
  if (!kategori || !uraian || nominal <= 0) throw new Error('Kategori, uraian, dan nominal pengeluaran wajib diisi.');
  const ss = db_();
  const sh = ensureSheet_(ss, CFG.EXPENSES, ['expense_id','tanggal','kategori','uraian','nominal','created_by','created_at']);
  const expId = id_('EXP');
  sh.appendRow([expId, tanggal, kategori, uraian, nominal, actor.username, new Date()]);
  audit_(actor.user_id, 'CREATE_EXPENSE', expId, kategori + ' - ' + uraian + ' Rp ' + nominal);
  bumpSyncVersion_(ss);
  return { ok: true, expense_id: expId };
}

function enrichFinancials_(invoicesRaw, paymentsRaw, expensesRaw, categories, residents) {
  const catMap = {};
  categories.forEach(c => { catMap[c.kategori_id] = c.nama; });
  const resMap = {};
  residents.forEach(r => { resMap[r.resident_id] = r; });

  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);

  const payments = paymentsRaw.map(p => {
    const r = resMap[p.resident_id] || {};
    const inv = invoicesRaw.find(i => i.invoice_id === p.invoice_id) || {};
    return {
      payment_id: p.payment_id,
      invoice_id: p.invoice_id,
      resident_id: p.resident_id,
      kavling: r.kavling || '',
      resident_nama: r.nama || '',
      periode: inv.periode || '',
      kategori_nama: catMap[inv.kategori_id] || inv.kategori_id || '',
      tanggal: p.tanggal,
      nominal: Number(p.nominal || 0),
      metode: p.metode,
      bukti_url: p.bukti_url || '',
      catatan: p.catatan || '',
      status: p.status,
      verifikator: p.verifikator || '',
      verified_at: p.verified_at || '',
      source: p.source || 'WEB'
    };
  }).reverse();

  let totalTagihanBerjalan = 0, totalTunggakan = 0, totalTagihanMendatang = 0, saldoKewajibanWarga = 0;

  const invoices = invoicesRaw.map(inv => {
    const nominal = Number(inv.nominal || 0);
    const verifiedSum = paymentsRaw
      .filter(p => p.invoice_id === inv.invoice_id && p.status === 'VERIFIED')
      .reduce((s, p) => s + Number(p.nominal || 0), 0);
    const remaining = Math.max(0, nominal - verifiedSum);
    const dueStr = String(inv.jatuh_tempo || '').slice(0, 10);
    const isOverdue = remaining > 0 && dueStr < today;
    const isUpcoming = remaining > 0 && String(inv.periode || '') > currentMonth;
    const r = resMap[inv.resident_id] || {};

    saldoKewajibanWarga += remaining;
    if (String(inv.periode || '') === currentMonth) totalTagihanBerjalan += nominal;
    if (isOverdue) totalTunggakan += remaining;
    if (isUpcoming) totalTagihanMendatang += remaining;

    return {
      invoice_id: inv.invoice_id,
      resident_id: inv.resident_id,
      kavling: r.kavling || '',
      resident_nama: r.nama || '',
      kategori_id: inv.kategori_id,
      kategori_nama: catMap[inv.kategori_id] || inv.kategori_id,
      periode: inv.periode,
      nominal: nominal,
      jatuh_tempo: dueStr,
      status: remaining === 0 ? 'PAID' : inv.status,
      paid_verified: verifiedSum,
      remaining: remaining,
      is_overdue: isOverdue,
      is_upcoming: isUpcoming,
      created_at: inv.created_at
    };
  }).reverse();

  const totalPemasukanTerverifikasi = paymentsRaw
    .filter(p => p.status === 'VERIFIED')
    .reduce((s, p) => s + Number(p.nominal || 0), 0);
  const totalPengeluaran = expensesRaw.reduce((s, e) => s + Number(e.nominal || 0), 0);
  const expenses = expensesRaw.map(e => ({
    expense_id: e.expense_id,
    tanggal: String(e.tanggal || '').slice(0, 10),
    kategori: e.kategori,
    uraian: e.uraian,
    nominal: Number(e.nominal || 0),
    created_by: e.created_by || ''
  })).reverse();

  return {
    invoices: invoices,
    payments: payments,
    expenses: expenses,
    summary: {
      total_tagihan_berjalan: totalTagihanBerjalan,
      total_tunggakan: totalTunggakan,
      total_tagihan_mendatang: totalTagihanMendatang,
      saldo_kewajiban_warga: saldoKewajibanWarga,
      total_pemasukan_terverifikasi: totalPemasukanTerverifikasi,
      total_pengeluaran: totalPengeluaran,
      saldo_kas_perumahan: totalPemasukanTerverifikasi - totalPengeluaran,
      pending_payments_count: paymentsRaw.filter(p => p.status === 'PENDING').length
    }
  };
}

function getSyncVersion_() {
  const val = CacheService.getScriptCache().get('smr_sync_version');
  if (val) return Number(val);
  try {
    const sh = ensureSheet_(db_(), CFG.SETTINGS, ['key', 'value']);
    const found = findRow_(sh, 'key', 'SYNC_VERSION');
    const v = found ? Number(found.data.value || 1) : 1;
    CacheService.getScriptCache().put('smr_sync_version', String(v), 21600);
    return v;
  } catch (e) {
    return 1;
  }
}

function bumpSyncVersion_(ss) {
  const next = getSyncVersion_() + 1;
  CacheService.getScriptCache().put('smr_sync_version', String(next), 21600);
  try {
    const sh = ensureSheet_(ss, CFG.SETTINGS, ['key', 'value']);
    const found = findRow_(sh, 'key', 'SYNC_VERSION');
    if (found) sh.getRange(found.row, 2).setValue(next);
    else sh.appendRow(['SYNC_VERSION', next]);
  } catch (e) {}
  return next;
}

function session_(token) {
  if (!token || typeof token !== 'string' || token.length < 40) return null;
  const raw = CacheService.getScriptCache().get('session_' + sha256_(token));
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function requireRole_(token, roles, allowPasswordChange) {
  const s = session_(token);
  if (!s) throw new Error('Sesi berakhir. Silakan login kembali.');
  if (!roles.includes(s.role)) throw new Error('Anda tidak memiliki hak akses untuk tindakan ini.');
  const u = rows_(db_().getSheetByName(CFG.USERS)).find(r => r.user_id === s.user_id);
  if (!u || u.status !== 'ACTIVE') throw new Error('Akun tidak aktif. Hubungi Super Admin.');
  const mustChange = u.must_change_password === true || String(u.must_change_password) === 'TRUE';
  if (mustChange && !allowPasswordChange) throw new Error('Demi keamanan, ganti password sementara terlebih dahulu sebelum menggunakan fitur lain.');
  return s;
}

function db_() {
  const id = PropertiesService.getScriptProperties().getProperty('SMR_SPREADSHEET_ID') || '1rRt8rFDolA4V3q-1OB0aq0MkqKVjWDrVsZs3VS1iSUI';
  return SpreadsheetApp.openById(id);
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  return sh;
}

function rows_(sh) {
  if (!sh || sh.getLastRow() < 2) return [];
  const values = sh.getDataRange().getValues(), headers = values.shift();
  return values.filter(r => r.some(v => v !== '' && v !== null)).map(r => headers.reduce((o, h, i) => (o[h] = r[i] instanceof Date ? r[i].toISOString() : r[i], o), {}));
}

function findRow_(sh, key, value) {
  const values = sh.getDataRange().getValues();
  if (values.length < 2) return null;
  const headers = values[0], ix = headers.indexOf(key);
  if (ix < 0) return null;
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][ix]) === String(value)) {
      return { sheet: sh, row: i + 1, data: headers.reduce((o, h, j) => (o[h] = values[i][j], o), {}) };
    }
  }
  return null;
}

function audit_(actor, action, target, details) {
  const sh = db_().getSheetByName(CFG.AUDIT);
  sh.appendRow([id_('LOG'), actor, action, target, String(details || ''), new Date()]);
}

function id_(prefix) { return prefix + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 12).toUpperCase(); }
function normalizeKavling_(v) { const s = String(v || '').trim().toUpperCase().replace(/\s+/g, ''); return /^KAV-\d{1,4}$/.test(s) ? s : ''; }
function normalizePhone_(v) { let s = String(v || '').replace(/[\s()+.-]/g, ''); if (s.startsWith('0')) s = '62' + s.slice(1); if (s.startsWith('8')) s = '62' + s; return /^628\d{7,12}$/.test(s) ? s : ''; }
function validatePassword_(p) { if (String(p || '').length < CFG.MIN_PASSWORD_LENGTH) throw new Error('Password minimal ' + CFG.MIN_PASSWORD_LENGTH + ' karakter.'); }
function sha256_(s) { return toHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8)); }
function toHex_(bytes) { return bytes.map(b => (b < 0 ? b + 256 : b).toString(16).padStart(2, '0')).join(''); }
function safeEqual_(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }
function passwordHash_(password, saltHex) {
  if (!saltHex) return '';
  const passwordBytes = Utilities.newBlob(String(password)).getBytes();
  const saltBytes = hexBytes_(saltHex).concat([0, 0, 0, 1]);
  let u = Utilities.computeHmacSha256Signature(saltBytes, passwordBytes), t = u.slice();
  for (let i = 1; i < CFG.PASSWORD_ITERATIONS; i++) {
    u = Utilities.computeHmacSha256Signature(u, passwordBytes);
    for (let j = 0; j < t.length; j++) t[j] = (t[j] ^ u[j]);
  }
  return toHex_(t);
}
function hexBytes_(hex) { const a = []; for (let i = 0; i < hex.length; i += 2) { let n = parseInt(hex.substr(i, 2), 16); a.push(n > 127 ? n - 256 : n); } return a; }
