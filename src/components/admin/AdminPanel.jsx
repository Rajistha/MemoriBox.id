'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { FiMenu, FiChevronRight } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import ThemedToaster from '@/components/ui/ThemedToaster';
import { supabase } from '@/lib/supabase';
import { useModal } from '@/components/ui/ModalProvider';
import { hasUnsavedChanges } from '@/lib/useUnsavedGuard';
import AdminSidebar, { NAV_SECTIONS, PHOTOBOX_NAV_SECTIONS } from '@/components/admin/AdminSidebar';
import AdminBottomBar from '@/components/admin/AdminBottomBar';
import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/Skeleton';
import { isLocalHost } from '@/lib/domains';
import { PageHeader } from '@/components/admin/PhotoboxUi';

// Tab admin dimuat saat dibuka saja (code-splitting) agar panel awal ringan dan tidak lag.
const TabLoading = () => (
  <div className="space-y-4" aria-busy="true">
    <Skeleton className="h-24 w-full" />
    <Skeleton className="h-64 w-full" />
  </div>
);
const load = (loader) => dynamic(loader, { loading: TabLoading });
const AdminDashboard = load(() => import('@/components/admin/AdminDashboard'));
const AdminSchedule = load(() => import('@/components/admin/AdminSchedule'));
const AdminGallery = load(() => import('@/components/admin/AdminGallery'));
const AdminReviews = load(() => import('@/components/admin/AdminReviews'));
const AdminLogos = load(() => import('@/components/admin/AdminLogos'));
const AdminPricelist = load(() => import('@/components/admin/AdminPricelist'));
const AdminLinks = load(() => import('@/components/admin/AdminLinks'));
const AdminUsage = load(() => import('@/components/admin/AdminUsage'));
const AdminFinance = load(() => import('@/components/admin/AdminFinance'));
const AdminQueue = load(() => import('@/components/admin/AdminQueue'));
const AdminSesi = load(() => import('@/components/admin/AdminSesi'));
const AdminShort = load(() => import('@/components/admin/AdminShort'));
const AdminOffline = load(() => import('@/components/admin/AdminOffline'));
const AdminPopups = load(() => import('@/components/admin/AdminPopups'));
const AdminPromoPosters = load(() => import('@/components/admin/AdminPromoPosters'));
const AdminProfil = load(() => import('@/components/admin/AdminProfil'));
const AdminPhotoboxDashboard = load(() => import('@/components/admin/AdminPhotoboxDashboard'));
const AdminPhotoboxBranches = load(() => import('@/components/admin/AdminPhotoboxBranches'));
const AdminPhotoboxAnalytics = load(() => import('@/components/admin/AdminPhotoboxAnalytics'));
const AdminPhotoboxReports = load(() => import('@/components/admin/AdminPhotoboxReports'));
const AdminPhotoboxEvents = load(() => import('@/components/admin/AdminPhotoboxEvents'));
const AdminServerApps = load(() => import('@/components/admin/AdminServerApps'));
const AdminPhotoboxVouchers = load(() => import('@/components/admin/AdminPhotoboxVouchers'));
const AdminPhotoboxAssets = load(() => import('@/components/admin/AdminPhotoboxAssets'));
const AdminPhotoboxTemplates = load(() => import('@/components/admin/AdminPhotoboxTemplates'));
const AdminPhotoboxTransactions = load(() => import('@/components/admin/AdminPhotoboxTransactions'));
const AdminRevenueShare = load(() => import('@/components/admin/AdminRevenueShare'));
const AdminInvoice = load(() => import('@/components/admin/AdminInvoice').then((m) => m.AdminInvoice));


// Tab panel tersinkron ke URL (mis. app.memoribox.id/queue). Di localhost jalur diawali /admin.
const TAB_SLUG = {
  dashboard: '',
  finance: 'kas',
  finance_events: 'events',
  finance_operational: 'operational',
  finance_recap: 'recap',
  finance_target: 'target',
  finance_invoice: 'invoice',
  bagihasil: 'bagi-hasil',
};
const SLUG_TAB = {
  kas: 'finance',
  events: 'finance_events',
  operational: 'finance_operational',
  recap: 'finance_recap',
  target: 'finance_target',
  invoice: 'finance_invoice',
  'bagi-hasil': 'bagihasil',
  invoices: 'finance_invoice',
  documents: 'finance_invoice',
};
const KNOWN_TABS = ['schedule', 'gallery', 'reviews', 'logos', 'offline', 'popup', 'promo', 'profil', 'pricelist', 'links', 'short', 'queue', 'sesi', 'usage', 'serverapp', 'photobox', 'cabang', 'transaksi', 'event', 'laporan', 'analisis', 'template', 'sticker', 'splash', 'voucher', 'bagihasil'];

// Tab lama yang sudah memakai kepala halaman sendiri (PageHeader di dalam komponennya).
// Dashboard memakai sapaan sebagai kepala halamannya sendiri (satu baris), jadi tidak ada judul panel di atasnya.
const OWN_HEADER_TABS = ['dashboard', 'queue', 'sesi', 'short', 'reviews', 'logos', 'gallery', 'schedule', 'offline', 'popup', 'promo', 'links'];

const PHOTOBOX_TABS = ['serverapp', 'photobox', 'cabang', 'transaksi', 'event', 'laporan', 'analisis', 'template', 'sticker', 'splash', 'voucher'];

const SUBTITLES = {
  schedule: 'Atur jadwal acara dan ketersediaan tanggal.',
  gallery: 'Kelola foto yang tampil di situs publik.',
  reviews: 'Kelola ulasan pelanggan yang ditampilkan.',
  logos: 'Kelola logo klien dan mitra.',
  offline: 'Kelola lokasi photobox offline.',
  popup: 'Kelola popup iklan di landing page.',
  promo: 'Kelola poster di halaman promo.',
  profil: 'Data profil dan kontak bisnis.',
  pricelist: 'Atur paket dan harga yang tampil di situs.',
  links: 'Kelola halaman tautan (bio-link) publik.',
  short: 'Buat dan kelola tautan pendek.',
  queue: 'Kelola antrean tamu per acara secara langsung.',
  sesi: 'Kelola sesi foto dan album untuk tamu.',
  bagihasil: 'Hitung bagian mitra dari pemasukan booth, lalu unduh sebagai PDF.',
  usage: 'Pantau pemakaian server dan penyimpanan.',
};

const basePrefix = () => (isLocalHost() ? '/admin' : '');
const tabFromLocation = () => {
  const raw = window.location.pathname;
  const path = raw.startsWith('/admin') ? raw.slice('/admin'.length) : raw;
  const seg = path.split('/').filter(Boolean)[0];
  if (!seg) return 'dashboard';
  if (SLUG_TAB[seg]) return SLUG_TAB[seg];
  return KNOWN_TABS.includes(seg) ? seg : 'dashboard';
};
const urlForTab = (tab) => `${basePrefix()}/${TAB_SLUG[tab] ?? tab}`.replace(/\/$/, '') || '/';

export default function AdminPanel() {
  const [activeTab, setTab] = useState('dashboard');
  const activeTabRef = useRef('dashboard');
  const { confirm } = useModal();

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // Peringatan bila halaman aktif (Invoice, Bagi Hasil) punya perubahan yang belum disimpan.
  const confirmLeave = useCallback(async () => {
    if (!hasUnsavedChanges()) return true;
    return confirm({
      title: 'Perubahan belum disimpan',
      message: 'Anda masih mengedit dokumen yang belum disimpan. Jika pindah sekarang, perubahan itu akan hilang.',
      confirmText: 'Pindah Tanpa Menyimpan',
      cancelText: 'Tetap di Sini',
      tone: 'danger',
    });
  }, [confirm]);

  const setActiveTab = useCallback(
    async (tab) => {
      if (tab === activeTabRef.current) return;
      if (!(await confirmLeave())) return;
      setTab(tab);
      window.history.pushState(null, '', urlForTab(tab) || '/');
    },
    [confirmLeave],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTab(tabFromLocation());
  }, []);

  // Tombol Kembali/Maju browser: bila dibatalkan, alamat dikembalikan ke tab yang sedang dibuka.
  useEffect(() => {
    const onPop = async () => {
      const next = tabFromLocation();
      if (next === activeTabRef.current) return;
      if (!(await confirmLeave())) {
        window.history.pushState(null, '', urlForTab(activeTabRef.current) || '/');
        return;
      }
      setTab(next);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [confirmLeave]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const router = useRouter();

  const handleLogout = async () => {
    const ok = await confirm({
      title: 'Keluar dari panel?',
      message: hasUnsavedChanges()
        ? 'Ada dokumen yang belum disimpan dan akan hilang. Sesi admin Memoribox juga akan diakhiri.'
        : 'Sesi admin Memoribox akan diakhiri. Anda perlu login lagi untuk masuk kembali.',
      confirmText: 'Ya, Keluar',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await supabase.auth.signOut();
      router.replace(isLocalHost() ? '/admin/login' : '/login');
    } catch {
      toast.error('Gagal logout');
    }
  };

  const getActiveTabLabel = () => {
    if (activeTab === 'dashboard') return 'Dashboard';
    if (
      activeTab === 'finance' ||
      activeTab === 'finance_events' ||
      activeTab === 'finance_operational' ||
      activeTab === 'finance_recap' ||
      activeTab === 'finance_target'
    ) {
      return 'Kas';
    }
    if (activeTab === 'finance_invoice') return 'Invoice';
    if (activeTab === 'bagihasil') return 'Bagi Hasil';
    if (activeTab === 'schedule') return 'Jadwal';
    if (activeTab === 'queue') return 'Antrean';
    if (activeTab === 'sesi') return 'Sesi';
    if (activeTab === 'short') return 'Shortlink';
    if (activeTab === 'links') return 'Tautan';
    if (activeTab === 'gallery') return 'Galeri';
    if (activeTab === 'pricelist') return 'Pricelist';
    if (activeTab === 'logos') return 'Logo';
    if (activeTab === 'offline') return 'Lokasi Offline';
    if (activeTab === 'popup') return 'Popup';
    if (activeTab === 'promo') return 'Poster Promo';
    if (activeTab === 'profil') return 'Profil';
    if (activeTab === 'reviews') return 'Ulasan';
    if (activeTab === 'usage') return 'Server Web';
    if (activeTab === 'serverapp') return 'Server Apps';
    if (activeTab === 'photobox') return 'Photobox';
    if (activeTab === 'cabang') return 'Cabang Photobox';
    if (activeTab === 'transaksi') return 'Transaksi Photobox';
    if (activeTab === 'event') return 'Event Photobox';
    if (activeTab === 'laporan') return 'Laporan Photobox';
    if (activeTab === 'analisis') return 'Analisis Photobox';
    if (activeTab === 'template') return 'Template Photobox';
    if (activeTab === 'sticker') return 'Sticker Photobox';
    if (activeTab === 'splash') return 'Splash Screen Photobox';
    if (activeTab === 'voucher') return 'Voucher Photobox';
    for (const section of NAV_SECTIONS) {
      const found = section.items.find((item) => item.id === activeTab);
      if (found) return found.label;
    }
    return 'Dashboard';
  };

  // Jejak halaman seperti alamat direktori: Dashboard › Keuangan › Jadwal. Disusun dari menu sidebar, jadi selalu sinkron dengannya.
  const getCrumbs = () => {
    const home = { label: 'Dashboard', tab: 'dashboard' };
    if (activeTab === 'dashboard') return [{ label: 'Dashboard' }];
    // Sub-tab Kas (events, operasional, rekap, target) berada di bawah satu menu "Kas".
    const navTab = activeTab.startsWith('finance_') && activeTab !== 'finance_invoice' ? 'finance' : activeTab;
    for (const section of NAV_SECTIONS) {
      if (section.id === 'photobox_entry') continue; // pintu masuk Photobox ditangani di bawah
      const item = section.items.find((i) => i.id === navTab);
      if (item) return [home, { label: section.title }, { label: item.label }];
    }
    for (const section of PHOTOBOX_NAV_SECTIONS) {
      const item = section.items.find((i) => i.id === activeTab);
      if (item) {
        const crumbs = [home, { label: 'Mimo Apps', tab: 'photobox' }];
        if (section.id !== 'photobox') crumbs.push({ label: section.title });
        crumbs.push({ label: item.label });
        return crumbs;
      }
    }
    return [home, { label: getActiveTabLabel() }];
  };

  // Subjudul singkat di bawah judul halaman agar tab lama selaras dengan kepala halaman tab Photobox.
  const getActiveTabSubtitle = () => {
    if (activeTab === 'dashboard') return 'Ringkasan aktivitas dan pemasukan Memoribox.';
    if (activeTab.startsWith('finance_') && activeTab !== 'finance_invoice') return 'Catatan pemasukan, pengeluaran, dan target.';
    if (activeTab === 'finance') return 'Catatan pemasukan, pengeluaran, dan target.';
    if (activeTab === 'finance_invoice') return 'Buat penawaran dan invoice, lalu unduh sebagai PDF.';
    return SUBTITLES[activeTab] || '';
  };

  // Helper untuk menentukan initial subtab di AdminFinance
  const getFinanceSubTab = () => {
    if (activeTab === 'finance_operational') return 'operational';
    if (activeTab === 'finance_recap') return 'recap';
    if (activeTab === 'finance_target') return 'target';
    return 'events';
  };

  return (
    <div className="admin-shell min-h-screen bg-bg text-ink-900 flex overflow-hidden">
      <title>{`${getActiveTabLabel()} - MemoriBox.id`}</title>
      <ThemedToaster />

      {/* Sidebar Navigation */}
      <AdminSidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isDrawerOpen={isSidebarOpen}
        onCloseDrawer={() => setIsSidebarOpen(false)}
        onLogoutClick={handleLogout}
      />

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative min-w-0 bg-bg">
        {/* Bar atas hanya di layar kecil (tombol menu + judul). Di desktop judul ada di dalam halaman. */}
        <header className="lg:hidden h-14 shrink-0 bg-white border-b border-line px-4 flex items-center gap-3 z-20">
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="size-10 flex items-center justify-center text-ink-700 hover:bg-bg rounded-lg border border-line transition"
            aria-label="Buka Menu"
          >
            <FiMenu size={18} />
          </button>
          <h1 className="text-base font-bold text-ink-900 font-heading truncate">{getActiveTabLabel()}</h1>
        </header>

        {/* Scrollable Container */}
        {/* Padding atas ada di pembungkus dalam (bukan di area scroll) agar header form yang `sticky` menempel tepat di tepi atas. */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 md:px-8">
          <div className="max-w-6xl mx-auto pt-4 sm:pt-6 md:pt-8 pb-12">
            {/* Jejak halaman (breadcrumb) di semua tab */}
            {/* Di Dashboard jejaknya hanya satu kata (halaman ini sendiri), jadi disembunyikan. */}
            {activeTab !== 'dashboard' && (
            <nav aria-label="Jejak halaman" className="-mt-2 mb-3 flex items-center gap-1 text-xs overflow-x-auto scrollbar-none whitespace-nowrap">
              {getCrumbs().map((crumb, i, all) => {
                const last = i === all.length - 1;
                return (
                  <React.Fragment key={`${crumb.label}-${i}`}>
                    {i > 0 && <FiChevronRight size={13} className="text-ink-300 shrink-0" aria-hidden="true" />}
                    {last ? (
                      <span aria-current="page" className="inline-flex items-center min-h-11 px-1 font-semibold text-ink-900">
                        {crumb.label}
                      </span>
                    ) : crumb.tab ? (
                      <button
                        type="button"
                        onClick={() => setActiveTab(crumb.tab)}
                        className="inline-flex items-center min-h-11 px-1 font-medium text-ink-500 hover:text-ink-900 rounded-md transition-colors cursor-pointer"
                      >
                        {crumb.label}
                      </button>
                    ) : (
                      <span className="inline-flex items-center min-h-11 px-1 font-medium text-ink-500">{crumb.label}</span>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
            )}

            {/* Judul halaman untuk tab lama; tab Photobox punya kepala halaman sendiri. */}
            {!PHOTOBOX_TABS.includes(activeTab) && !OWN_HEADER_TABS.includes(activeTab) && (
              <div className="hidden lg:block mb-5">
                <PageHeader title={getActiveTabLabel()} subtitle={getActiveTabSubtitle()} />
              </div>
            )}
            {/* Dynamic Tab Body */}
            {activeTab === 'dashboard' && <AdminDashboard onSelectTab={setActiveTab} />}
            {activeTab === 'bagihasil' && <AdminRevenueShare />}
            {activeTab === 'schedule' && <AdminSchedule />}
            {activeTab === 'gallery' && <AdminGallery />}
            {activeTab === 'reviews' && <AdminReviews />}
            {activeTab === 'logos' && <AdminLogos />}
            {activeTab === 'offline' && <AdminOffline />}
            {activeTab === 'popup' && <AdminPopups />}
            {activeTab === 'promo' && <AdminPromoPosters />}
            {activeTab === 'profil' && <AdminProfil />}
            {activeTab === 'pricelist' && <AdminPricelist />}
            {activeTab === 'links' && <AdminLinks />}
            {activeTab === 'short' && <AdminShort />}
            {activeTab === 'queue' && <AdminQueue />}
            {activeTab === 'sesi' && <AdminSesi />}
            {activeTab === 'usage' && <AdminUsage />}
            {activeTab === 'serverapp' && <AdminServerApps />}
            {activeTab === 'photobox' && <AdminPhotoboxDashboard />}
            {activeTab === 'cabang' && <AdminPhotoboxBranches />}
            {activeTab === 'transaksi' && <AdminPhotoboxTransactions />}
            {activeTab === 'event' && <AdminPhotoboxEvents />}
            {activeTab === 'laporan' && <AdminPhotoboxReports />}
            {activeTab === 'analisis' && <AdminPhotoboxAnalytics />}
            {activeTab === 'template' && <AdminPhotoboxTemplates />}
            {activeTab === 'sticker' && <AdminPhotoboxAssets kind="sticker" />}
            {activeTab === 'splash' && <AdminPhotoboxAssets kind="splash" />}
            {activeTab === 'voucher' && <AdminPhotoboxVouchers />}
            {(activeTab === 'finance' ||
              activeTab === 'finance_events' ||
              activeTab === 'finance_operational' ||
              activeTab === 'finance_recap' ||
              activeTab === 'finance_target') && (
              <AdminFinance
                activeSubTab={getFinanceSubTab()}
                onSubTabChange={(sub) => setActiveTab(`finance_${sub}`)}
              />
            )}
            {(activeTab === 'finance_invoice' || activeTab === 'documents' || activeTab === 'invoice') && (
              <AdminInvoice />
            )}
          </div>
        </div>

        {/* Mobile Floating Bottom Bar */}
        <AdminBottomBar activeTab={activeTab} onSelectTab={setActiveTab} />
      </main>
    </div>
  );
}

