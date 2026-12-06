import { ArrowDown, ArrowUpRight, Check, Database, LayoutGrid, MessageSquare, RefreshCw, ShieldCheck, Smartphone, Users } from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import type { SyncStatusResponse, UserRole } from '../types/smr';

interface LandingViewProps {
  syncStatus: SyncStatusResponse | null;
  onOpenPortal: (roleHint?: UserRole) => void;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function LandingView({ syncStatus, onOpenPortal }: LandingViewProps) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#fbfcfd] text-[#172236] flex flex-col">
        {/* Top Bar Contract: 3 zones, single-line */}
        <motion.header
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
          className="w-full border-b border-slate-200/80 bg-white/95 backdrop-blur-sm sticky top-0 z-30"
        >
          <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
            <a
              href="#home"
              className="inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-[#101b2d] whitespace-nowrap shrink-0"
            >
              <span
                aria-hidden="true"
                className="w-8 h-8 rounded-lg bg-[#101b2d] flex items-end justify-center gap-0.5 p-2 shrink-0"
              >
                <span className="w-1 h-2 rounded-sm bg-[#8ce0ba]" />
                <span className="w-1 h-3.5 rounded-sm bg-[#8ce0ba]" />
                <span className="w-1 h-2.5 rounded-sm bg-[#8ce0ba]" />
              </span>
              <span>SMR-ONE</span>
            </a>

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
              <a href="#fitur" className="hover:text-[#13865d] transition-colors whitespace-nowrap shrink-0">
                Fitur
              </a>
              <a href="#cara-kerja" className="hover:text-[#13865d] transition-colors whitespace-nowrap shrink-0">
                Cara Kerja
              </a>
              <a href="#integrasi" className="hover:text-[#13865d] transition-colors whitespace-nowrap shrink-0">
                Integrasi Mobile
              </a>
              <a href="#akses" className="hover:text-[#13865d] transition-colors whitespace-nowrap shrink-0">
                Akses Sistem
              </a>
            </nav>

            <div className="flex items-center shrink-0">
              <motion.button
                type="button"
                onClick={() => onOpenPortal()}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#101b2d] border border-slate-300 bg-white hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Masuk Sistem</span>
                <ArrowUpRight className="w-4 h-4 text-[#148c61]" />
              </motion.button>
            </div>
          </div>
        </motion.header>

        <main id="home" className="flex-1">
          {/* Unified Aerial Hero Section from iuran-SMR + Motion Preview */}
          <section className="relative overflow-hidden bg-[#101b2d]">
            <img
              src="/src/assets/images/hero_smr_residence_1795826921903.jpg"
              alt="Kawasan hunian Sempu Mulia Residence"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-75"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#081422]/90 via-[#081422]/70 to-[#081422]/35"
            />

            <div className="relative z-10 max-w-[1200px] mx-auto px-6 py-16 lg:py-24">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
                {/* Left Copy */}
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
                  className="lg:col-span-6"
                >
                  <p className="text-xs font-semibold tracking-wider text-[#8ce0ba] mb-4">
                    Sempu Mulia Residence · Digital Residential Management
                  </p>
                  <h1
                    className="text-4xl sm:text-5xl lg:text-[56px] font-extrabold tracking-tight text-white leading-[1.1] max-w-xl"
                    style={{ textWrap: 'balance' }}
                  >
                    Urus iuran lebih <span className="text-[#8ce0ba]">mudah.</span>
                    <br />
                    Lingkungan lebih <span className="text-[#8ce0ba]">tertata.</span>
                  </h1>
                  <p className="mt-5 text-base leading-relaxed text-slate-200 max-w-lg">
                    Satu tempat untuk memantau iuran, melihat riwayat pembayaran, dan menyinkronkan akun serta
                    password secara langsung antara Web, Google Sheets, dan aplikasi SMR-ONE Mobile.
                  </p>

                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    <motion.button
                      type="button"
                      onClick={() => onOpenPortal()}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                      transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                      className="inline-flex items-center gap-2.5 px-6 py-3.5 text-sm font-bold text-[#101b2d] bg-[#8ce0ba] hover:bg-[#77d4aa] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Buka Dashboard</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </motion.button>
                    <motion.a
                      href="#fitur"
                      whileHover={{ y: 1 }}
                      transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                      className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Jelajahi fitur</span>
                      <ArrowDown className="w-4 h-4" />
                    </motion.a>
                  </div>

                  <div className="mt-8 pt-6 border-t border-white/15 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-300">
                    <span>Transparan</span>
                    <span aria-hidden="true">·</span>
                    <span>Terorganisir</span>
                    <span aria-hidden="true">·</span>
                    <span>Terintegrasi Web &amp; SMR-ONE Mobile</span>
                  </div>
                </motion.div>

                {/* Right Animated Preview Card + Orbits */}
                <motion.div
                  initial={{ opacity: 0, y: 20, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.6, delay: 0.1, ease: EASE_OUT_EXPO }}
                  className="lg:col-span-6 relative flex items-center justify-center min-h-[380px] lg:min-h-[430px]"
                >
                  {/* Orbital rings */}
                  <motion.div
                    aria-hidden="true"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 48, repeat: Infinity, ease: 'linear' }}
                    className="absolute w-[340px] sm:w-[410px] h-[290px] sm:h-[330px] rounded-full border border-[#8ce0ba]/25 pointer-events-none"
                  />
                  <motion.div
                    aria-hidden="true"
                    animate={{ rotate: -360 }}
                    transition={{ duration: 60, repeat: Infinity, ease: 'linear' }}
                    className="absolute w-[280px] sm:w-[340px] h-[350px] sm:h-[400px] rounded-full border border-white/15 pointer-events-none"
                  />

                  {/* Top-left floating note */}
                  <motion.div
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0, y: [0, -5, 0] }}
                    transition={{
                      opacity: { duration: 0.5, delay: 0.25 },
                      x: { duration: 0.5, delay: 0.25, ease: EASE_OUT_EXPO },
                      y: { duration: 5, repeat: Infinity, ease: 'easeInOut' },
                    }}
                    className="hidden sm:flex items-center gap-3 absolute top-4 left-2 lg:left-0 z-20 bg-white text-[#101b2d] rounded-xl border border-slate-200 px-3.5 py-2.5 shadow-lg"
                  >
                    <Database className="w-4 h-4 text-[#159268] shrink-0" />
                    <div>
                      <div className="text-xs font-bold">Informasi terpusat</div>
                      <div className="text-[11px] text-slate-500">Tagihan &amp; riwayat warga</div>
                    </div>
                  </motion.div>

                  {/* Center Preview Card */}
                  <motion.div
                    whileHover={{ y: -4, rotate: 0 }}
                    initial={{ rotate: -1.5 }}
                    transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
                    className="relative z-10 w-full max-w-[360px] bg-white text-[#101b2d] rounded-2xl border border-slate-200 p-6 shadow-2xl"
                  >
                    <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
                      <div>
                        <div className="text-[11px] font-semibold tracking-wider text-slate-500">
                          SEMPU MULIA RESIDENCE
                        </div>
                        <h2 className="text-lg font-extrabold text-[#101b2d] mt-0.5">Ringkasan iuran</h2>
                      </div>
                      <div className="w-8 h-8 rounded-lg bg-[#101b2d] text-[#8ce0ba] font-extrabold text-sm flex items-center justify-center shrink-0">
                        S
                      </div>
                    </div>

                    <div className="my-4 p-4 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="text-[11px] font-semibold text-slate-500">
                        CONTOH KEWAJIBAN BULANAN
                      </div>
                      <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-[#101b2d]">
                        Rp 180.000
                      </div>
                      <div className="mt-1 text-xs font-medium text-amber-700">
                        Status: Menunggu pembayaran
                      </div>
                    </div>

                    <div className="space-y-2.5 text-xs border-b border-slate-100 pb-4">
                      <div className="flex items-center justify-between text-slate-600">
                        <span>Iuran keamanan</span>
                        <span className="font-mono font-semibold text-[#101b2d] tabular-nums">Rp 100.000</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-600">
                        <span>Iuran kebersihan</span>
                        <span className="font-mono font-semibold text-[#101b2d] tabular-nums">Rp 50.000</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-600">
                        <span>Kas lingkungan</span>
                        <span className="font-mono font-semibold text-[#101b2d] tabular-nums">Rp 30.000</span>
                      </div>
                    </div>

                    <div className="pt-3 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#159268]">
                        <Check className="w-3.5 h-3.5" />
                        <span>Data tagihan terpusat</span>
                      </span>
                      <span className="font-mono font-semibold text-slate-700">SMR-ONE</span>
                    </div>
                  </motion.div>

                  {/* Bottom-right floating note */}
                  <motion.div
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0, y: [0, 5, 0] }}
                    transition={{
                      opacity: { duration: 0.5, delay: 0.3 },
                      x: { duration: 0.5, delay: 0.3, ease: EASE_OUT_EXPO },
                      y: { duration: 5.5, repeat: Infinity, ease: 'easeInOut' },
                    }}
                    className="hidden sm:flex items-center gap-3 absolute bottom-4 right-2 lg:right-0 z-20 bg-white text-[#101b2d] rounded-xl border border-slate-200 px-3.5 py-2.5 shadow-lg"
                  >
                    <Smartphone className="w-4 h-4 text-[#159268] shrink-0" />
                    <div>
                      <div className="text-xs font-bold">Sinkron Mobile &amp; Web</div>
                      <div className="text-[11px] text-slate-500">Akun &amp; password terpadu</div>
                    </div>
                  </motion.div>
                </motion.div>
              </div>
            </div>
          </section>

          {/* Trust Strip */}
          <section className="border-b border-slate-200 bg-white">
            <div className="max-w-[1200px] mx-auto px-6 py-4 flex flex-wrap items-center justify-center sm:justify-between gap-4 text-xs text-slate-600">
              <span className="font-medium text-slate-400">Satu platform untuk</span>
              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 font-semibold text-[#101b2d]">
                <span>Administrasi Warga</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>Tagihan Bulanan</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>Transparansi Pembayaran</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>Sinkronisasi SMR-ONE Mobile</span>
              </div>
            </div>
          </section>

          {/* Fitur Utama */}
          <section id="fitur" className="max-w-[1200px] mx-auto px-6 py-20">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
              className="max-w-2xl mb-12"
            >
              <p className="text-xs font-semibold tracking-wider text-[#13865d] mb-2">Fitur Utama</p>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#101b2d]">
                Semua informasi penting, <span className="text-[#159268]">lebih dekat dan jelas.</span>
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
                SMR-ONE dirancang agar pengelolaan administrasi perumahan tidak lagi tersebar di banyak catatan dan percakapan.
              </p>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  num: '01. Warga',
                  title: 'Dashboard warga',
                  desc: 'Pantau tagihan aktif, kewajiban yang akan datang, tunggakan jatuh tempo, serta riwayat pembayaran langsung dari web maupun SMR-ONE Mobile.',
                  actionLabel: 'Buka akses warga',
                  icon: Users,
                  onClick: () => onOpenPortal('WARGA'),
                },
                {
                  num: '02. Admin',
                  title: 'Dashboard admin',
                  desc: 'Kelola data kavling, akun login warga, jenis iuran, penerbitan tagihan, verifikasi pembayaran, dan rekap kas perumahan.',
                  actionLabel: 'Buka akses admin',
                  icon: LayoutGrid,
                  onClick: () => onOpenPortal('SUPER_ADMIN'),
                },
                {
                  num: '03. Notifikasi & Sync',
                  title: 'Pengingat WhatsApp & Sync',
                  desc: 'Informasi nomor WhatsApp dan pembaruan password dari aplikasi mobile langsung tersinkronisasi dengan Google Sheets dan web portal.',
                  actionLabel: 'Lihat cara kerja',
                  icon: MessageSquare,
                  href: '#cara-kerja',
                },
              ].map((card, idx) => {
                const Icon = card.icon;
                return (
                  <motion.article
                    key={card.num}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.18 }}
                    whileHover={{ y: -3 }}
                    transition={{ duration: 0.45, delay: idx * 0.07, ease: EASE_OUT_EXPO }}
                    className="p-7 rounded-xl border border-slate-200 bg-white flex flex-col justify-between"
                  >
                    <div>
                      <div className="w-10 h-10 rounded-lg bg-slate-100 text-[#101b2d] flex items-center justify-center mb-5">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="text-xs font-mono text-slate-500 mb-1.5">{card.num}</div>
                      <h3 className="text-lg font-bold text-[#101b2d] mb-2">{card.title}</h3>
                      <p className="text-sm text-slate-600 leading-relaxed">{card.desc}</p>
                    </div>
                    <div className="mt-6 pt-4 border-t border-slate-100">
                      {card.onClick ? (
                        <button
                          type="button"
                          onClick={card.onClick}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#13865d] hover:text-[#0f6848] cursor-pointer"
                        >
                          <span>{card.actionLabel}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <a
                          href={card.href}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#13865d] hover:text-[#0f6848]"
                        >
                          <span>{card.actionLabel}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </section>

          {/* Alur Kerja */}
          <section id="cara-kerja" className="border-t border-slate-200 bg-white py-20">
            <div className="max-w-[1200px] mx-auto px-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                  className="lg:col-span-5 lg:sticky lg:top-24"
                >
                  <p className="text-xs font-semibold tracking-wider text-[#13865d] mb-2">
                    Alur yang Sederhana
                  </p>
                  <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#101b2d]">
                    Dari pencatatan hingga <span className="text-[#159268]">pengingat.</span>
                  </h2>
                  <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed">
                    Data dikelola secara terpusat. Warga melihat kewajibannya di web maupun mobile, admin mengelola
                    transaksi, dan sistem menjaga konsistensi setiap akun.
                  </p>
                </motion.div>

                <div className="lg:col-span-7 divide-y divide-slate-200 border-y border-slate-200">
                  {[
                    {
                      step: '01',
                      title: 'Admin menerbitkan tagihan',
                      desc: 'Jenis iuran, periode, nominal, dan tanggal jatuh tempo tercatat rapi per kavling.',
                    },
                    {
                      step: '02',
                      title: 'Warga memeriksa dashboard web & mobile',
                      desc: 'Informasi tagihan dan riwayat tersedia menggunakan akun kavling dan password yang sama.',
                    },
                    {
                      step: '03',
                      title: 'Pembayaran dicatat & diverifikasi',
                      desc: 'Status kewajiban dan saldo kas perumahan diperbarui otomatis setelah diverifikasi.',
                    },
                    {
                      step: '04',
                      title: 'Sinkron real-time & pengingat WhatsApp',
                      desc: 'Perubahan dari aplikasi mobile langsung memperbarui tampilan web melalui server sinkronisasi.',
                    },
                  ].map((item, idx) => (
                    <motion.div
                      key={item.step}
                      initial={{ opacity: 0, y: 14 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{ duration: 0.4, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
                      className="py-6 flex items-start justify-between gap-6"
                    >
                      <div className="flex items-start gap-5">
                        <span className="font-mono text-sm font-semibold text-[#159268] pt-0.5">
                          {item.step}
                        </span>
                        <div>
                          <h3 className="text-base font-bold text-[#101b2d]">{item.title}</h3>
                          <p className="mt-1 text-sm text-slate-600">{item.desc}</p>
                        </div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                    </motion.div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Integrasi Google Apps Script & SMR-ONE Mobile */}
          <section id="integrasi" className="border-t border-slate-200 bg-[#fbfcfd] py-20">
            <div className="max-w-[1200px] mx-auto px-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                  className="lg:col-span-7"
                >
                  <p className="text-xs font-semibold tracking-wider text-[#13865d] mb-2">
                    Integrasi Tanpa Firebase
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#101b2d] mb-4">
                    Terhubung langsung dengan Google Apps Script, Spreadsheet, dan SMR-ONE Mobile.
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-6">
                    Akun, password PBKDF2-HMAC-SHA256, data warga, tagihan, dan pembayaran memakai struktur yang sama dengan <span className="font-mono text-[#101b2d]">gas/Code.gs</span> pada repositori <span className="font-mono text-[#101b2d]">iuran-SMR</span>. Setiap perubahan dari aplikasi mobile otomatis tersinkron ke web.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-xl border border-slate-200 bg-white">
                      <Database className="w-4 h-4 text-[#159268] mb-2" />
                      <div className="text-xs font-bold text-[#101b2d]">Google Sheets</div>
                      <div className="text-xs text-slate-600 mt-1">USERS, RESIDENTS, TAGIHAN</div>
                    </div>
                    <div className="p-4 rounded-xl border border-slate-200 bg-white">
                      <Smartphone className="w-4 h-4 text-[#159268] mb-2" />
                      <div className="text-xs font-bold text-[#101b2d]">SMR-ONE Mobile</div>
                      <div className="text-xs text-slate-600 mt-1">REST API &amp; Apps Script JSON</div>
                    </div>
                    <div className="p-4 rounded-xl border border-slate-200 bg-white">
                      <RefreshCw className="w-4 h-4 text-[#159268] mb-2" />
                      <div className="text-xs font-bold text-[#101b2d]">Live Sync SSE</div>
                      <div className="text-xs text-slate-600 mt-1">Update mobile langsung tampil</div>
                    </div>
                  </div>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: 0.08, ease: EASE_OUT_EXPO }}
                  className="lg:col-span-5 p-7 rounded-2xl border border-slate-200 bg-white"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#13865d] mb-3">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Status Koneksi Saat Ini</span>
                  </div>
                  <div className="text-lg font-extrabold text-[#101b2d] mb-2">
                    {syncStatus?.gasJsonReady
                      ? 'Terhubung ke Google Apps Script'
                      : 'Mode Server API Lokal Aktif'}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 mb-5">
                    {syncStatus?.gasMessage || 'Memeriksa status deployment Google Apps Script...'}
                  </p>
                  <div className="space-y-2 text-xs font-mono text-slate-600 border-t border-slate-100 pt-4">
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-400">Mode</span>
                      <span className="font-semibold text-[#101b2d]">
                        {syncStatus?.mode === 'apps_script' ? 'Apps Script + Sheets' : 'Server API Lokal'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-400">Spreadsheet</span>
                      <span className="truncate max-w-[190px]">1rRt8r...1iSUI</span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-400">Versi Sync</span>
                      <span className="tabular-nums">v{syncStatus?.syncVersion ?? 1}</span>
                    </div>
                  </div>
                </motion.div>
              </div>
            </div>
          </section>

          {/* Portal Access Banner (Unified from iuran-SMR #akses) */}
          <section id="akses" className="max-w-[1200px] mx-auto px-6 py-20">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
              className="rounded-2xl bg-[#101b2d] text-white p-8 sm:p-12 lg:p-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
            >
              <div className="lg:col-span-7">
                <p className="text-xs font-semibold tracking-wider text-[#8ce0ba] mb-3">
                  SMR-ONE RESIDENTIAL PORTAL
                </p>
                <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                  Mulai dari satu <span className="text-[#8ce0ba]">akses yang mudah.</span>
                </h2>
                <p className="mt-4 text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                  Pilih portal sesuai peran Anda. Masuk menggunakan akun dan password yang sama dengan aplikasi SMR-ONE Mobile; hak akses dashboard ditentukan secara aman di server.
                </p>
              </div>

              <div className="lg:col-span-5 flex flex-col gap-3">
                <motion.button
                  type="button"
                  onClick={() => onOpenPortal('WARGA')}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                  className="w-full inline-flex items-center justify-between px-5 py-3.5 text-sm font-bold text-[#101b2d] bg-white hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  <span>Dashboard Warga</span>
                  <ArrowUpRight className="w-4 h-4 text-[#159268]" />
                </motion.button>
                <motion.button
                  type="button"
                  onClick={() => onOpenPortal('SUPER_ADMIN')}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                  className="w-full inline-flex items-center justify-between px-5 py-3.5 text-sm font-bold text-white border border-white/25 hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                >
                  <span>Dashboard Admin</span>
                  <ArrowUpRight className="w-4 h-4 text-[#8ce0ba]" />
                </motion.button>
                <p className="text-xs text-slate-400 pt-1">
                  Tersedia konfigurasi Google Apps Script &amp; endpoint mobile di dalam portal.
                </p>
              </div>
            </motion.div>
          </section>
        </main>

        <footer className="border-t border-slate-200 bg-white py-8">
          <div className="max-w-[1200px] mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <div className="inline-flex items-center gap-2.5 font-bold text-[#101b2d]">
              <span
                aria-hidden="true"
                className="w-6 h-6 rounded-md bg-[#101b2d] flex items-end justify-center gap-0.5 p-1.5"
              >
                <span className="w-0.5 h-1.5 rounded-sm bg-[#8ce0ba]" />
                <span className="w-0.5 h-2.5 rounded-sm bg-[#8ce0ba]" />
                <span className="w-0.5 h-2 rounded-sm bg-[#8ce0ba]" />
              </span>
              <span>SMR-ONE · Sempu Mulia Residence</span>
            </div>
            <span>Administrasi perumahan, lebih terorganisir.</span>
            <span>© {new Date().getFullYear()} SMR-ONE</span>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
