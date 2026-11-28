'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import toast from 'react-hot-toast';
import {
  FiArrowUpRight,
  FiCalendar,
  FiDollarSign,
  FiFileText,
  FiImage,
  FiUsers,
  FiCamera,
  FiRefreshCw,
  FiCheckCircle,
  FiChevronRight,
} from 'react-icons/fi';
import { format, parseISO, differenceInCalendarDays } from 'date-fns';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { formatRupiah } from '@/lib/utils';
import { eventTotal, eventSharing, SHARING_SOURCE } from '@/lib/photoSession';
import ErrorState from '@/components/ui/ErrorState';
import { unwrap, fetchAllRows } from '@/lib/db';
import { Skeleton } from '@/components/ui/Skeleton';
import { SITE_PROFILE_KEY, normalizeProfile } from '@/lib/siteProfile';
import { fetchAllBranches, photoboxApi, mapLimit } from '@/lib/photobox';
import { loadReports, computeShare } from '@/lib/revenueShare';

// Dashboard memakai palet ink + kuning dari token desain: kartu putih bergaris halus, satu kartu gelap sebagai sorotan.
const Eyebrow = ({ children, className = '' }) => (
  <p className={`text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-500 ${className}`}>{children}</p>
);

/** Panel putih berjudul dengan tautan aksi opsional di kanan atas. */
function Panel({ title, action, onAction, children, className = '' }) {
  return (
    <section className={`bg-white border border-line rounded-xl ${className}`}>
      <header className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-5">
        <h3 className="font-heading font-semibold text-[15px] text-ink-900 tracking-tight">{title}</h3>
        {action && (
          <button
            type="button"
            onClick={onAction}
            className="inline-flex items-center gap-1 text-xs font-semibold text-ink-700 hover:text-ink-900 min-h-11 -my-3 cursor-pointer"
          >
            {action}
            <FiArrowUpRight size={13} aria-hidden="true" />
          </button>
        )}
      </header>
      <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-4">{children}</div>
    </section>
  );
}

/** Sel ikhtisar dalam grid garis halus: label kecil, angka, keterangan. Bisa diklik bila `onClick` diberikan. */
function Metric({ label, value, hint, tone, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`bg-white text-left px-5 py-5 min-w-0 ${onClick ? 'hover:bg-bg transition-colors cursor-pointer' : ''}`}
    >
      <Eyebrow>{label}</Eyebrow>
      <p className={`mt-2 font-heading font-semibold text-xl sm:text-[22px] tracking-tight tabular-nums truncate ${tone || 'text-ink-900'}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-500 truncate">{hint}</p>}
    </Tag>
  );
}

/** Batang kemajuan tipis. */
function Progress({ label, value, percent, hint }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-ink-700">{label}</span>
        <span className="text-sm font-semibold text-ink-900 tabular-nums">{value}</span>
      </div>
      <div className="mt-2.5 h-1.5 rounded-full bg-bg overflow-hidden">
        <div className="h-full rounded-full bg-yellow-500 transition-all duration-700" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-ink-500 tabular-nums">{hint}</p>
    </div>
  );
}

export default function AdminDashboard({ onSelectTab }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [missingContacts, setMissingContacts] = useState([]);

  // Pengingat bila kontak di menu Profil belum lengkap (tombol WhatsApp dan bagian Kontak bergantung padanya).
  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        const { data } = await supabase.from('settings').select('value').eq('key', SITE_PROFILE_KEY).maybeSingle();
        if (ignore) return;
        const p = normalizeProfile(data?.value);
        const missing = [];
        if (!p.whatsapp) missing.push('WhatsApp');
        if (!p.email) missing.push('email');
        if (!p.instagram) missing.push('Instagram');
        setMissingContacts(missing);
      } catch {
        // pengingat bersifat opsional
      }
    })();
    return () => {
      ignore = true;
    };
  }, []);
  const [stats, setStats] = useState({
    totalEventIncome: 0,
    totalEventExpense: 0,
    totalOperationalExpense: 0,
    netProfit: 0,
  });
  const [insightStats, setInsightStats] = useState({
    totalEvents: 0,
    avgProfit: 0,
    profitMargin: 0,
    topEventName: '-',
    topEventProfit: 0,
    thisMonthNetProfit: 0,
  });
  const [chartData, setChartData] = useState([]);
  const [pieData, setPieData] = useState([]);
  const [targets, setTargets] = useState({
    allTime: 0,
    monthly: 0,
    custom: [],
  });
  const [upcomingSchedules, setUpcomingSchedules] = useState([]);
  const [pastSchedules, setPastSchedules] = useState([]);

  // Ringkasan tambahan: dimuat terpisah dan bersifat opsional, jadi kegagalan di sini tidak merusak dashboard utama.
  const [extras, setExtras] = useState({
    invoices: { count: 0, amount: 0, overdue: 0 },
    bioClicks: 0,
    shortClicks: 0,
    reviews: { count: 0, avg: 0 },
    shareUnpaid: { count: 0, amount: 0 },
  });
  const [pbox, setPbox] = useState({ state: 'loading', income: 0, trx: 0 }); // state: loading | ready | error

  const fetchExtras = async () => {
    const [docs, shorts, revs, linktree, reports] = await Promise.allSettled([
      supabase.from('documents').select('doc_type,status,due_date,total_amount,down_payment,balance_due'),
      supabase.from('short_links').select('clicks'),
      supabase.from('reviews').select('rating'),
      supabase.from('settings').select('value').eq('key', 'linktree').maybeSingle(),
      loadReports(),
    ]);
    const rows = (r) => (r.status === 'fulfilled' && !r.value?.error ? r.value?.data || [] : []);

    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const open = rows(docs).filter(
      (d) => String(d.doc_type || '').toLowerCase() === 'invoice' && ['unpaid', 'partial'].includes(d.status),
    );
    const invoices = {
      count: open.length,
      amount: open.reduce((s, d) => s + (Number(d.balance_due) || Math.max(0, Number(d.total_amount || 0) - Number(d.down_payment || 0))), 0),
      overdue: open.filter((d) => d.due_date && d.due_date < todayStr).length,
    };

    const bioLinks = linktree.status === 'fulfilled' ? linktree.value?.data?.value?.links : null;
    const bioClicks = Array.isArray(bioLinks) ? bioLinks.reduce((s, l) => s + (Number(l.clicks) || 0), 0) : 0;
    const shortClicks = rows(shorts).reduce((s, l) => s + (Number(l.clicks) || 0), 0);

    const ratings = rows(revs).map((r) => Number(r.rating) || 0).filter(Boolean);
    const reviews = { count: ratings.length, avg: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0 };

    const unpaidReports = reports.status === 'fulfilled' ? (reports.value?.items || []).filter((r) => !r.paidAt) : [];
    const shareUnpaid = { count: unpaidReports.length, amount: unpaidReports.reduce((s, r) => s + computeShare(r).partnerTotal, 0) };

    setExtras({ invoices, bioClicks, shortClicks, reviews, shareUnpaid });
  };

  // Pemasukan Photobox bulan ini: jumlah dashboard bulanan seluruh booth dari API photobox.
  const fetchPhotobox = async (signal, isRefresh = false) => {
    if (isRefresh) setPbox((p) => ({ ...p, state: 'loading' }));
    try {
      const branches = await fetchAllBranches(signal);
      const now = new Date();
      const rowsPb = await mapLimit(branches, 4, async (b) => {
        const o = await photoboxApi('dashboards', { query: { month: now.getMonth() + 1, year: now.getFullYear(), branchInformationId: b.id }, signal });
        return { income: Number(o?.totalIncome) || 0, trx: Number(o?.totalTransaction) || 0 };
      });
      setPbox({ state: 'ready', income: rowsPb.reduce((s, r) => s + r.income, 0), trx: rowsPb.reduce((s, r) => s + r.trx, 0) });
    } catch (err) {
      if (err?.name !== 'AbortError') setPbox({ state: 'error', income: 0, trx: 0 });
    }
  };

  const fetchDashboardData = async (isRefresh = false) => {
    if (isRefresh) setLoading(true);
    setLoadError(false);
    try {
      // Acara dimuat ringkas (sesi hanya voucher/print): dashboard hanya butuh total, bukan riwayat sesi.
      const [eRes, tRes, sRes, schRes] = await Promise.all([
        supabase.rpc('admin_events_compact'),
        fetchAllRows(() => supabase.from('transactions').select('*').order('id', { ascending: true })),
        supabase.from('settings').select('*'),
        supabase.from('booked_dates').select('*').order('date', { ascending: true }),
      ]);

      const events = [...(unwrap(eRes) || [])].sort((a, b) => String(a.date).localeCompare(String(b.date)));
      // Baris sharing otomatis dibuat database; sharing sudah dihitung dari sesi (calcEventFin), jadi jangan dihitung dua kali.
      const transactions = (tRes || []).filter((t) => t.auto_source !== SHARING_SOURCE);
      const settingsData = unwrap(sRes) || [];
      const schedules = unwrap(schRes) || [];

      const currentMonthStr = format(new Date(), 'yyyy-MM');
      let targetAllTime = 0;
      let targetMonthly = 0;
      let customTargets = [];
      let operationalExpenses = [];

      if (settingsData && settingsData.length > 0) {
        const t = {};
        settingsData.forEach((item) => (t[item.key] = item.value));

        if (t['target_all_time']) targetAllTime = Number(t['target_all_time']);
        if (t[`target_keuntungan_${currentMonthStr}`]) {
          targetMonthly = Number(t[`target_keuntungan_${currentMonthStr}`]);
        } else if (t['target_keuntungan']) {
          targetMonthly = Number(t['target_keuntungan']);
        }

        if (t['custom_targets']) {
          try {
            customTargets = JSON.parse(t['custom_targets']);
          } catch (e) {
            console.error('Gagal parsing custom_targets:', e);
          }
        }

        if (t['operational_expenses']) {
          try {
            operationalExpenses = JSON.parse(t['operational_expenses']);
          } catch (e) {
            console.error('Gagal parsing operational_expenses:', e);
          }
        }
      }

      setTargets({ allTime: targetAllTime, monthly: targetMonthly, custom: customTargets });

      // Schedules
      let unifiedSchedules = [...(schedules || [])];
      events.forEach((ev) => {
        if (ev.date) {
          const exists = unifiedSchedules.some(
            (s) => s.date === ev.date && (s.event_name === ev.name || s.name === ev.name)
          );
          if (!exists) {
            unifiedSchedules.push({ id: `fin_${ev.id}`, date: ev.date, event_name: ev.name });
          }
        }
      });

      if (unifiedSchedules.length > 0) {
        const today = new Date(new Date().setHours(0, 0, 0, 0));
        const upcoming = unifiedSchedules
          .filter((d) => parseISO(d.date) >= today)
          .sort((a, b) => parseISO(a.date) - parseISO(b.date));
        const past = unifiedSchedules
          .filter((d) => parseISO(d.date) < today)
          .sort((a, b) => parseISO(b.date) - parseISO(a.date));
        setUpcomingSchedules(upcoming);
        setPastSchedules(past);
      }

      let eventExpense = 0;
      let eventIncome = 0;
      let thisMonthNetProfit = 0;

      const calcEventFin = (ev) => {
        const hasSessions = Array.isArray(ev?.sessions) && ev.sessions.length > 0;
        const gross = hasSessions ? eventTotal(ev) : Number(ev?.income || 0);
        const share = hasSessions ? eventSharing(ev) : 0;
        return { gross, share, hasSessions };
      };

      if (events) {
        eventIncome = events.reduce((acc, curr) => acc + calcEventFin(curr).gross, 0);
      }

      if (transactions) {
        transactions.forEach((t) => {
          if (t.type === 'event_expense') eventExpense += Number(t.amount || 0);
        });
      }
      if (events) {
        events.forEach((ev) => {
          eventExpense += calcEventFin(ev).share;
        });
      }

      const totalOperationalExpense = operationalExpenses.reduce((sum, t) => sum + Number(t.amount || 0), 0);

      events.forEach((ev) => {
        if (ev.date && ev.date.startsWith(currentMonthStr)) {
          const fin = calcEventFin(ev);
          const evExpenses = transactions
            .filter((t) => t.event_id === ev.id && t.type === 'event_expense')
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);
          thisMonthNetProfit += fin.gross - (evExpenses + fin.share);
        }
      });

      const thisMonthOperational = operationalExpenses
        .filter((t) => t.date && t.date.startsWith(currentMonthStr))
        .reduce((sum, t) => sum + Number(t.amount || 0), 0);
      thisMonthNetProfit -= thisMonthOperational;

      const netProfit = eventIncome - eventExpense - totalOperationalExpense;
      const totalEvents = events.length;
      let topEventName = '-';
      let topEventProfit = 0;

      events.forEach((ev) => {
        const fin = calcEventFin(ev);
        const evExpenses = transactions
          .filter((t) => t.event_id === ev.id)
          .reduce((sum, t) => sum + Number(t.amount || 0), 0);
        const evProfit = fin.gross - (evExpenses + fin.share);
        if (evProfit >= topEventProfit && evProfit > 0) {
          topEventProfit = evProfit;
          topEventName = ev.name;
        }
      });

      const avgProfit = totalEvents > 0 ? netProfit / totalEvents : 0;
      const profitMargin = eventIncome > 0 ? (netProfit / eventIncome) * 100 : 0;

      setInsightStats({
        totalEvents,
        avgProfit,
        profitMargin,
        topEventName,
        topEventProfit,
        thisMonthNetProfit,
      });

      setStats({
        totalEventIncome: eventIncome,
        totalEventExpense: eventExpense,
        totalOperationalExpense,
        netProfit,
      });

      // Prepare Chart Data (Last 7 events)
      const dataForChart = events
        .map((ev) => {
          const fin = calcEventFin(ev);
          const evExpenses = transactions
            .filter((t) => t.event_id === ev.id && t.type === 'event_expense')
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);
          return {
            name: (ev.name || 'Event').substring(0, 12),
            Pemasukan: fin.gross,
            Pengeluaran: evExpenses + fin.share,
          };
        })
        .slice(-7);
      setChartData(dataForChart);

      // Prepare Pie Chart Data
      const expenseMap = {};
      transactions
        .filter((t) => t.type === 'event_expense')
        .forEach((t) => {
          const desc = (t.description || 'Lainnya').toLowerCase().trim();
          const displayDesc = desc.charAt(0).toUpperCase() + desc.slice(1);
          expenseMap[displayDesc] = (expenseMap[displayDesc] || 0) + Number(t.amount || 0);
        });

      let pieArr = Object.keys(expenseMap).map((key) => ({ name: key, value: expenseMap[key] }));
      pieArr.sort((a, b) => b.value - a.value);

      if (pieArr.length > 4) {
        const top4 = pieArr.slice(0, 4);
        const othersValue = pieArr.slice(4).reduce((sum, curr) => sum + curr.value, 0);
        pieArr = [...top4, { name: 'Lainnya', value: othersValue }];
      }
      // Tanpa pengeluaran, grafik dibiarkan kosong (tidak ada data contoh).
      setPieData(pieArr);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    async function init() {
      await Promise.all([fetchDashboardData(false), fetchExtras(), fetchPhotobox(controller.signal)]);
    }
    init();
    return () => controller.abort();
  }, []);

  const refreshAll = () => {
    fetchDashboardData(true);
    fetchExtras();
    fetchPhotobox(undefined, true);
  };

  const formatIDR = (num) => {
    return formatRupiah(num);
  };

  // Warna grafik memakai token desain (globals.css), bukan hex baru.
  const PIE_COLORS = [
    'var(--color-ink-900)',
    'var(--color-yellow-500)',
    'var(--color-yellow-700)',
    'var(--color-ink-500)',
    'var(--color-ink-300)',
  ];

  const allTimeTarget = targets.allTime || 1;
  const allTimeTercapaiRaw = Math.max(0, ((stats.netProfit || 0) / allTimeTarget) * 100);
  const allTimeTercapaiWidth = Math.min(allTimeTercapaiRaw, 100);

  const monthlyTarget = targets.monthly || 1;
  const monthlyTercapaiRaw = Math.max(0, ((insightStats.thisMonthNetProfit || 0) / monthlyTarget) * 100);
  const monthlyTercapaiWidth = Math.min(monthlyTercapaiRaw, 100);

  if (loadError) {
    return <ErrorState title="Gagal memuat dashboard" onRetry={() => fetchDashboardData(true)} className="max-w-6xl" />;
  }

  if (loading) {
    return (
      <div className="space-y-6 max-w-6xl" aria-busy="true">
        <Skeleton className="h-56 w-full" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const today = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const netPositive = (stats.netProfit || 0) >= 0;

  const totalOutflow = (stats.totalEventExpense || 0) + (stats.totalOperationalExpense || 0);
  const pctText = `${insightStats.profitMargin.toFixed(1).replace('.', ',')}%`;

  const shortcuts = [
    { id: 'finance_invoice', label: 'Invoice', icon: FiFileText },
    { id: 'schedule', label: 'Jadwal', icon: FiCalendar },
    { id: 'queue', label: 'Antrean', icon: FiUsers },
    { id: 'sesi', label: 'Sesi Foto', icon: FiCamera },
    { id: 'finance', label: 'Kas', icon: FiDollarSign },
    { id: 'gallery', label: 'Galeri', icon: FiImage },
  ];

  const pboxValue = pbox.state === 'loading' ? '…' : pbox.state === 'error' ? '—' : formatIDR(pbox.income);
  const pboxSub = pbox.state === 'ready' ? `${pbox.trx} transaksi` : pbox.state === 'error' ? 'Gagal memuat dari server' : 'Memuat dari server';

  // Ikhtisar 2 baris x 4 sel: kinerja keuangan, lalu operasional. Semua dari data nyata.
  const overview = [
    { label: 'Margin keuntungan', value: pctText, hint: 'Laba bersih dari pemasukan', tone: netPositive ? '' : 'text-danger' },
    { label: 'Rata-rata laba / acara', value: formatIDR(insightStats.avgProfit), hint: `${insightStats.totalEvents || 0} acara terdata` },
    { label: 'Pengeluaran operasional', value: formatIDR(stats.totalOperationalExpense), hint: 'Di luar biaya acara' },
    { label: 'Acara terbaik', value: insightStats.topEventName, hint: `Laba ${formatIDR(insightStats.topEventProfit)}` },
    { label: 'Photobox bulan ini', value: pboxValue, hint: pboxSub, tab: 'photobox' },
    {
      label: 'Invoice belum lunas',
      value: formatIDR(extras.invoices.amount),
      hint: extras.invoices.count ? `${extras.invoices.count} invoice${extras.invoices.overdue ? ` · ${extras.invoices.overdue} lewat jatuh tempo` : ''}` : 'Semua lunas',
      tab: 'finance_invoice',
      tone: extras.invoices.overdue ? 'text-danger' : '',
    },
    { label: 'Klik tautan', value: `${extras.bioClicks + extras.shortClicks}`, hint: `Bio ${extras.bioClicks} · Shortlink ${extras.shortClicks}`, tab: 'links' },
    {
      label: 'Ulasan klien',
      value: extras.reviews.count ? `${extras.reviews.avg.toFixed(1).replace('.', ',')} / 5` : '-',
      hint: `${extras.reviews.count} ulasan`,
      tab: 'reviews',
    },
  ];

  // Hal yang perlu ditindaklanjuti, dihitung dari data nyata.
  const attention = [];
  upcomingSchedules
    .filter((sc) => differenceInCalendarDays(parseISO(sc.date), new Date()) <= 7)
    .slice(0, 3)
    .forEach((sc) => {
      const d = differenceInCalendarDays(parseISO(sc.date), new Date());
      attention.push({ key: `ev-${sc.id}`, title: sc.event_name || 'Event Booked', meta: d <= 0 ? 'Hari ini' : `H-${d}`, tab: 'schedule' });
    });
  if (extras.invoices.overdue > 0) {
    attention.push({ key: 'inv-overdue', title: `${extras.invoices.overdue} invoice lewat jatuh tempo`, meta: 'Tagih klien', tab: 'finance_invoice', danger: true });
  }
  if (extras.shareUnpaid.count > 0) {
    attention.push({ key: 'share', title: `${extras.shareUnpaid.count} laporan bagi hasil belum dibayar`, meta: formatIDR(extras.shareUnpaid.amount), tab: 'bagihasil' });
  }
  if (!targets.monthly) {
    attention.push({ key: 'target', title: 'Target bulan ini belum diatur', meta: 'Atur target', tab: 'finance_target' });
  }

  const hour = new Date().getHours();
  const greeting = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 19 ? 'Selamat sore' : 'Selamat malam';
  const go = (tab) => onSelectTab && onSelectTab(tab);

  return (
    <div className="space-y-8 font-sans max-w-6xl">
      {/* Kepala halaman */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          {/* Kepala halaman Dashboard satu-satunya: tanggal kecil di atas, sapaan sebagai judul. */}
          <Eyebrow>{today}</Eyebrow>
          <h2 className="font-heading font-semibold text-3xl tracking-tight text-ink-900 mt-1.5">{greeting}</h2>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={refreshAll}
            className="h-11 px-4 text-sm font-semibold text-ink-700 bg-white hover:bg-bg border border-line rounded-lg transition-colors flex items-center gap-2 shrink-0 cursor-pointer"
            aria-label="Segarkan data"
          >
            <FiRefreshCw size={15} />
            <span>Segarkan</span>
          </button>
          <button
            type="button"
            onClick={() => go('finance_invoice')}
            className="h-11 px-5 bg-yellow-500 hover:bg-yellow-600 text-ink-900 font-bold text-sm rounded-lg transition-colors flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <FiFileText size={15} />
            <span>Buat Invoice</span>
          </button>
        </div>
      </div>

      {missingContacts.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-line bg-white p-4 pl-5 relative overflow-hidden" role="status">
          <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-yellow-500" />
          <p className="text-sm text-ink-700">
            <span className="font-semibold text-ink-900">Kontak belum lengkap:</span> {missingContacts.join(', ')}. Tombol WhatsApp dan bagian Kontak di website bergantung pada data ini.
          </p>
          <button
            type="button"
            onClick={() => go('profil')}
            className="h-11 px-5 rounded-lg bg-yellow-500 hover:bg-yellow-600 text-ink-900 font-bold text-sm shrink-0 cursor-pointer"
          >
            Lengkapi di Profil
          </button>
        </div>
      )}

      {/* Sorotan: laba bersih */}
      <section className="relative overflow-hidden rounded-xl bg-linear-to-br from-ink-900 via-ink-900 to-ink-700 text-white">
        <span aria-hidden="true" className="pointer-events-none absolute -right-24 -top-28 size-96 rounded-full bg-yellow-500/15 blur-3xl" />
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-yellow-500 to-transparent" />
        <div className="relative grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-8 lg:gap-12 p-6 sm:p-8">
          <div className="min-w-0">
            <Eyebrow className="text-yellow-500">Laba bersih</Eyebrow>
            <p className={`mt-3 font-heading font-semibold text-4xl sm:text-5xl tracking-tight tabular-nums wrap-break-word ${netPositive ? 'text-white' : 'text-danger'}`}>
              {formatIDR(stats.netProfit)}
            </p>
            <p className="mt-2 text-sm text-ink-300">
              Margin {pctText} dari {insightStats.totalEvents || 0} acara terdata
            </p>

            <div className="mt-7 max-w-md">
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="text-ink-300">Target bulan ini</span>
                <span className="tabular-nums text-white font-semibold">
                  {targets.monthly ? `${monthlyTercapaiRaw.toFixed(0)}%` : 'Belum diatur'}
                </span>
              </div>
              <div className="mt-2.5 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full rounded-full bg-yellow-500 transition-all duration-700" style={{ width: `${targets.monthly ? monthlyTercapaiWidth : 0}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-ink-300 tabular-nums">
                {formatIDR(insightStats.thisMonthNetProfit)}
                {targets.monthly ? ` dari ${formatIDR(targets.monthly)}` : ' laba bulan ini'}
              </p>
            </div>
          </div>

          <dl className="divide-y divide-white/10 self-center border-y border-white/10">
            {[
              ['Laba bulan ini', formatIDR(insightStats.thisMonthNetProfit)],
              ['Pemasukan event', formatIDR(stats.totalEventIncome)],
              ['Total pengeluaran', formatIDR(totalOutflow)],
            ].map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 py-3.5">
                <dt className="text-sm text-ink-300">{k}</dt>
                <dd className="font-heading font-semibold text-base sm:text-lg tabular-nums text-white truncate">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Pintasan */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {shortcuts.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => go(id)}
            className="shrink-0 h-11 px-4 bg-white border border-line rounded-lg flex items-center gap-2.5 text-sm font-semibold text-ink-700 hover:text-ink-900 hover:border-ink-300 transition-colors cursor-pointer"
          >
            <Icon size={15} className="text-ink-500" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Ikhtisar */}
      <section>
        <Eyebrow className="mb-3">Ikhtisar</Eyebrow>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-line border border-line rounded-xl overflow-hidden">
          {overview.map(({ tab, ...m }) => (
            <Metric key={m.label} {...m} onClick={tab ? () => go(tab) : undefined} />
          ))}
        </div>
      </section>

      {/* Target dan grafik */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6 min-w-0">
          <Panel title="Target Pendapatan" action="Atur target" onAction={() => go('finance_target')}>
            <div className="space-y-6">
              <Progress
                label="Target keseluruhan bisnis"
                value={formatIDR(targets.allTime)}
                percent={allTimeTercapaiWidth}
                hint={`Terkumpul ${formatIDR(stats.netProfit)} · ${allTimeTercapaiRaw.toFixed(1)}% tercapai`}
              />
              <Progress
                label={`Target bulan ini (${format(new Date(), 'MMMM yyyy')})`}
                value={formatIDR(targets.monthly)}
                percent={monthlyTercapaiWidth}
                hint={`Bulan ini ${formatIDR(insightStats.thisMonthNetProfit)} · ${monthlyTercapaiRaw.toFixed(1)}% tercapai`}
              />
            </div>
          </Panel>

          <Panel title="Perkembangan Keuangan Event" action="Lihat rekap" onAction={() => go('finance_recap')}>
            <div className="h-[280px] w-full">
              {chartData.length === 0 ? (
                <p className="h-full flex items-center justify-center rounded-lg border border-dashed border-line text-sm text-ink-500 text-center px-4">
                  Belum ada data keuangan. Grafik tampil setelah ada acara dan transaksi.
                </p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
                    <XAxis dataKey="name" stroke="var(--color-ink-500)" fontSize={11} fontWeight={500} tickLine={false} axisLine={false} dy={10} />
                    <YAxis
                      stroke="var(--color-ink-500)"
                      fontSize={11}
                      fontWeight={500}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(val) => `${(val / 1000000).toFixed(1)}jt`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--color-surface)',
                        border: '1px solid var(--color-line)',
                        borderRadius: '8px',
                        color: 'var(--color-ink-900)',
                        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
                        fontWeight: '600',
                      }}
                      itemStyle={{ fontSize: '12px' }}
                      labelStyle={{ color: 'var(--color-ink-900)', fontSize: '11px', marginBottom: '4px', fontWeight: 'bold' }}
                      formatter={(value) => formatIDR(value)}
                    />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '15px', fontWeight: '600' }} />
                    <Line
                      type="monotone"
                      dataKey="Pemasukan"
                      stroke="var(--color-yellow-600)"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: 'var(--color-yellow-600)', stroke: 'var(--color-surface)', strokeWidth: 2 }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="Pengeluaran"
                      stroke="var(--color-ink-900)"
                      strokeWidth={2}
                      dot={{ r: 3, fill: 'var(--color-ink-900)', stroke: 'var(--color-surface)', strokeWidth: 2 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </Panel>
        </div>

        {/* Pos beban */}
        <Panel title="Pos Beban" className="min-w-0">
          {pieData.length === 0 ? (
            <p className="min-h-[220px] flex items-center justify-center rounded-lg border border-dashed border-line text-sm text-ink-500 text-center px-4">
              Belum ada pengeluaran tercatat.
            </p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={190}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={58} outerRadius={82} stroke="var(--color-surface)" strokeWidth={2} paddingAngle={2} dataKey="value">
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => formatIDR(value)}
                    contentStyle={{
                      backgroundColor: 'var(--color-surface)',
                      border: '1px solid var(--color-line)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: 'var(--color-ink-900)',
                      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
                      fontWeight: '600',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <ul className="mt-4 divide-y divide-line border-t border-line">
                {pieData.map((entry, idx) => (
                  <li key={entry.name} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="flex items-center gap-2.5 min-w-0 text-ink-700">
                      <span className="size-2.5 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                      <span className="truncate">{entry.name}</span>
                    </span>
                    <span className="font-semibold text-ink-900 tabular-nums shrink-0">{formatIDR(entry.value)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
      </div>

      {/* Jadwal dan perhatian */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel title="Jadwal Terdekat" action="Semua jadwal" onAction={() => go('schedule')} className="min-w-0">
          {upcomingSchedules.length > 0 ? (
            <ul className="divide-y divide-line -my-1 max-h-[320px] overflow-y-auto pr-1">
              {upcomingSchedules.slice(0, 5).map((sched) => (
                <li key={sched.id} className="py-3.5 flex items-center gap-4">
                  <div className="w-12 shrink-0 text-center border border-line rounded-lg py-1.5">
                    <p className="font-heading font-semibold text-lg leading-none text-ink-900 tabular-nums">{format(parseISO(sched.date), 'dd')}</p>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-500 mt-1">{format(parseISO(sched.date), 'MMM')}</p>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-ink-900 truncate">{sched.event_name || 'Event Booked'}</p>
                    <p className="text-xs text-ink-500 mt-0.5">{format(parseISO(sched.date), 'EEEE, dd MMMM yyyy')}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-700 shrink-0">
                    <span className="size-1.5 rounded-full bg-success" />
                    Booked
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-8 text-center text-sm text-ink-500">Belum ada jadwal mendatang. Buka &quot;Semua jadwal&quot; untuk menambahkan.</p>
          )}
        </Panel>

        <Panel title="Perlu Perhatian" className="min-w-0">
          {attention.length === 0 ? (
            <div className="py-8 flex flex-col items-center text-center gap-2">
              <span className="size-11 rounded-full border border-line text-success flex items-center justify-center">
                <FiCheckCircle size={20} />
              </span>
              <p className="text-sm font-semibold text-ink-900">Semua beres</p>
              <p className="text-xs text-ink-500">Tidak ada acara dekat, tagihan telat, atau laporan yang menunggu.</p>
            </div>
          ) : (
            <ul className="divide-y divide-line -my-1 max-h-[320px] overflow-y-auto pr-1">
              {attention.map(({ key, title, meta, tab, danger }) => (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => go(tab)}
                    className="w-full py-3.5 flex items-center gap-3.5 text-left hover:bg-bg/60 transition-colors cursor-pointer min-h-14"
                  >
                    <span className={`size-2 rounded-full shrink-0 ${danger ? 'bg-danger' : 'bg-yellow-500'}`} aria-hidden="true" />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold text-ink-900 truncate">{title}</span>
                      <span className={`block text-xs mt-0.5 tabular-nums ${danger ? 'text-danger font-semibold' : 'text-ink-500'}`}>{meta}</span>
                    </span>
                    <FiChevronRight className="text-ink-300 shrink-0" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
