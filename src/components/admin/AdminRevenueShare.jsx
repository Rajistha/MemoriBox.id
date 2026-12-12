'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  FiPlus, FiX, FiTrash2, FiDownload, FiSave, FiRefreshCw, FiMaximize2, FiEye, FiEdit2, FiZoomIn, FiZoomOut, FiFileText, FiChevronDown, FiChevronUp, FiCheckCircle, FiSearch, FiFilePlus, FiLayers, FiColumns,
} from 'react-icons/fi';
import { formatRupiah } from '@/lib/utils';
import { fetchAllBranches, photoboxApi, mapLimit } from '@/lib/photobox';
import { listEvents } from '@/lib/photoboxEventData';
import { todayString, formatThousand, parseRawNumber } from '@/lib/invoiceUtils';
import {
  periodOptions, currentPeriod, generateReportNumber, computeShare, emptyPartner, emptyCost, newId,
  loadReports, saveReports, eventDates, reportPeriodText, MAX_EVENT_DAYS,
} from '@/lib/revenueShare';
import { exportSheetToPdf, A4_WIDTH } from '@/lib/pdfExport';
import usePanZoom from '@/lib/usePanZoom';
import { useUnsavedGuard } from '@/lib/useUnsavedGuard';
import PanScrollbars from '@/components/ui/PanScrollbars';
import { supabase } from '@/lib/supabase';
import { SITE_PROFILE_KEY, normalizeProfile } from '@/lib/siteProfile';
import { useModal } from '@/components/ui/ModalProvider';
import CustomListbox from '@/components/ui/CustomListbox';
import Badge from '@/components/ui/Badge';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Section, Btn, Field, FormError, DateInput, DataTable, IconButton, EmptyBlock } from '@/components/admin/PhotoboxUi';
import RevenueShareSheet from '@/components/admin/RevenueShareSheet';

const A4_HEIGHT = 1123;

/** Tombol segmen pada bilah mode tampilan; `badge` menampilkan jumlah (mis. jumlah laporan tersimpan). */
function SegButton({ active, onClick, icon: Icon, children, badge }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center gap-1.5 px-3.5 h-10 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
        active ? 'bg-yellow-500 text-ink-900' : 'text-ink-700 hover:bg-yellow-100'
      }`}
    >
      {Icon && <Icon size={13} />}
      {children}
      {badge !== undefined && (
        <span className={`px-1.5 rounded-xs text-xs tabular-nums ${active ? 'bg-ink-900/10 text-ink-900' : 'bg-yellow-100 text-yellow-800'}`}>{badge}</span>
      )}
    </button>
  );
}
const PERIODS = periodOptions(24);
const NEW_VALUE = '__new__';

const emptyForm = (reports = []) => {
  const period = currentPeriod();
  return {
    id: null,
    number: generateReportNumber(period, reports),
    issueDate: todayString(),
    mode: 'month',
    period,
    eventId: null,
    eventName: '',
    dateFrom: '',
    dateTo: '',
    branches: [],
    partners: [emptyPartner()],
    basis: 'profit',
    feePct: '',
    income: '',
    trx: 0,
    costs: [],
    notes: '',
    showStamp: true,
    stampShape: 'oval',
    paidAt: '',
  };
};

// Laporan tersimpan <-> state form (angka disimpan apa adanya, input memakai teks berformat).
const reportToForm = (r) => ({
  id: r.id,
  number: r.number,
  issueDate: r.issueDate || todayString(),
  mode: r.mode === 'event' ? 'event' : 'month',
  period: r.period || currentPeriod(),
  eventId: r.eventId || null,
  eventName: r.eventName || '',
  dateFrom: r.dateFrom || '',
  dateTo: r.dateTo || '',
  branches: r.branches || [],
  partners: r.partners?.length ? r.partners : [emptyPartner()],
  basis: r.basis === 'gross' ? 'gross' : 'profit',
  feePct: r.feePct ? String(r.feePct).replace('.', ',') : '',
  income: r.income ? formatThousand(r.income) : '',
  trx: r.trx || 0,
  costs: r.costs || [],
  notes: r.notes || '',
  showStamp: r.showStamp !== false,
  stampShape: r.stampShape === 'round' ? 'round' : 'oval',
  paidAt: r.paidAt || '',
});

const parsePct = (v) => Number(String(v || '').replace(',', '.')) || 0;

/** Dokumen untuk lembar A4 dan penyimpanan: angka sudah berupa number. */
const formToReport = (form) => ({
  id: form.id,
  number: form.number,
  issueDate: form.issueDate,
  mode: form.mode,
  period: form.period,
  eventId: form.eventId,
  eventName: form.eventName,
  dateFrom: form.dateFrom,
  dateTo: form.dateTo,
  branches: form.branches,
  partners: form.partners,
  basis: form.basis,
  feePct: parsePct(form.feePct),
  income: parseRawNumber(form.income),
  trx: form.trx,
  costs: form.costs,
  notes: form.notes,
  showStamp: form.showStamp,
  stampShape: form.stampShape,
  paidAt: form.paidAt || '',
});

function SkeletonPage() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] gap-5" aria-busy="true">
      <Skeleton className="h-96 w-full" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}

const Label = ({ children }) => <p className="text-xs font-bold text-ink-700 tracking-wide mb-1.5">{children}</p>;

/**
 * Pratinjau lembar A4 seperti di Invoice: toolbar zoom (-, Fit Layar, 100%, +), geser dengan seret,
 * cubit 2 jari atau Ctrl + roda untuk zoom. Lebar kanvas menentukan skala "Fit Layar".
 */
function PreviewCanvas({ report, calc, company, sheetRef, sheetId, onExpand, heightCap = '78dvh' }) {
  const boxRef = useRef(null);
  const innerRef = useRef(null);
  const [boxWidth, setBoxWidth] = useState(360);
  const [height, setHeight] = useState(A4_HEIGHT);
  const [zoomMode, setZoomMode] = useState('fit');
  const [zoomLevel, setZoomLevel] = useState(1);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const update = () => setBoxWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = innerRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight || A4_HEIGHT));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const setRefs = useCallback(
    (node) => {
      innerRef.current = node;
      if (sheetRef) sheetRef.current = node;
    },
    [sheetRef],
  );

  const fitScale = useMemo(
    () => Math.min(1.05, Math.max(0.2, Number(((boxWidth - 24) / A4_WIDTH).toFixed(3)))),
    [boxWidth],
  );
  const scale = zoomMode === 'custom' ? zoomLevel : fitScale;

  const handleScale = useCallback((s) => {
    setZoomMode('custom');
    setZoomLevel(s);
  }, []);

  const panZoom = usePanZoom({
    viewportRef: boxRef,
    scale,
    onScale: handleScale,
    fit: zoomMode === 'fit',
    viewportWidth: boxWidth,
    docWidth: A4_WIDTH,
    docHeight: height,
    min: 0.2,
    max: 2,
  });

  const iconBtn = 'size-11 flex items-center justify-center rounded-xl bg-surface border border-line text-ink-700 hover:bg-yellow-50 transition-colors cursor-pointer shrink-0';
  const textBtn = (active) =>
    `px-3 h-11 rounded-xl text-xs font-bold border transition-all cursor-pointer shrink-0 ${
      active ? 'bg-yellow-500 text-ink-900 border-yellow-500' : 'bg-surface border-line text-ink-700 hover:bg-yellow-50'
    }`;

  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2 pb-3 overflow-x-auto scrollbar-none">
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-surface border border-line text-xs font-bold text-ink-900 shrink-0">
            <FiFileText size={13} className="text-yellow-700" /> A4
          </span>
          <span className="text-xs tabular-nums text-ink-500 font-bold px-2.5 h-9 inline-flex items-center rounded-xl bg-yellow-50 border border-line shrink-0">
            {Math.round(scale * 100)}%
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button type="button" onClick={() => panZoom.zoomTo(scale - 0.1)} className={iconBtn} aria-label="Perkecil 10%">
            <FiZoomOut size={14} />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoomMode('fit');
              panZoom.resetPan();
            }}
            className={textBtn(zoomMode === 'fit')}
          >
            Fit Layar
          </button>
          <button type="button" onClick={() => panZoom.zoomTo(1)} className={textBtn(zoomMode === 'custom' && zoomLevel === 1)}>
            100%
          </button>
          <button type="button" onClick={() => panZoom.zoomTo(scale + 0.1)} className={iconBtn} aria-label="Perbesar 10%">
            <FiZoomIn size={14} />
          </button>
          {onExpand && (
            <button type="button" onClick={onExpand} className={iconBtn} aria-label="Lihat penuh" title="Lihat penuh">
              <FiMaximize2 size={14} />
            </button>
          )}
        </div>
      </div>

      <div
        ref={boxRef}
        {...panZoom.bind}
        role="region"
        aria-label="Pratinjau dokumen. Seret untuk menggeser, cubit atau Ctrl + roda untuk zoom."
        className="w-full rounded-xl bg-yellow-50 border border-line overflow-hidden relative select-none cursor-grab active:cursor-grabbing"
        style={{
          ...panZoom.bind.style,
          // Tinggi kanvas tetap (seukuran lembar pada Fit Layar), tidak berubah saat zoom.
          height: `min(${heightCap}, ${Math.round(height * fitScale + 32)}px)`,
          minHeight: '280px',
        }}
      >
        <div
          style={{
            width: `${A4_WIDTH * scale}px`,
            height: `${height * scale}px`,
            position: 'absolute',
            left: 0,
            top: 0,
            transform: `translate(${panZoom.pan.x}px, ${panZoom.pan.y}px)`,
          }}
        >
          <RevenueShareSheet report={report} calc={calc} company={company} scale={scale} sheetRef={setRefs} sheetId={sheetId} />
        </div>
        <PanScrollbars viewportRef={boxRef} pan={panZoom.pan} scale={scale} docWidth={A4_WIDTH} docHeight={height} onPanTo={panZoom.panTo} />
      </div>
    </div>
  );
}

/** Blok isian di dalam satu kartu formulir: judul kecil lalu isinya, tanpa kartu terpisah. */
const Block = ({ title, children }) => (
  <div className="space-y-2.5">
    {title && <h3 className="text-sm font-bold text-ink-900">{title}</h3>}
    {children}
  </div>
);

export default function AdminRevenueShare() {
  const { confirm, open } = useModal();

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [offline, setOffline] = useState(false);
  const [form, setForm] = useState(() => emptyForm([]));
  const [profile, setProfile] = useState(null);
  const [branches, setBranches] = useState([]);
  const [branchError, setBranchError] = useState('');
  const [incomeState, setIncomeState] = useState('idle'); // 'idle' | 'loading' | 'error'
  const [refreshKey, setRefreshKey] = useState(0);
  const [showContact, setShowContact] = useState({});
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [formError, setFormError] = useState('');
  const [viewMode, setViewMode] = useState('split'); // 'split' (formulir + pratinjau) | 'editor' (formulir saja) | 'preview' (pratinjau A4 penuh) | 'history' (daftar laporan tersimpan)
  const previewOnly = viewMode === 'preview';
  const historyOnly = viewMode === 'history';
  const editorOnly = viewMode === 'editor';
  const [searchHistory, setSearchHistory] = useState('');

  const [baseline, setBaseline] = useState('');
  const lockedRef = useRef(''); // kunci cabang|periode yang angkanya dimuat dari laporan tersimpan
  const sheetRef = useRef(null);

  const [savedEvents, setSavedEvents] = useState([]);
  const [eventError, setEventError] = useState('');

  const branchKey = form.branches.map((b) => b.id).join(',');
  const isEvent = form.mode === 'event';
  const eventDays = useMemo(() => (isEvent ? eventDates(form.dateFrom, form.dateTo) : []), [isEvent, form.dateFrom, form.dateTo]);
  const dayKey = eventDays.join(',');
  const legacyEvent = isEvent && !form.eventId && Boolean(form.eventName); // laporan event lama yang diketik manual
  // Kunci sumber pemasukan: bulan (mode bulanan) atau rentang tanggal (mode event).
  const sourceKey = isEvent ? `event:${dayKey}` : form.period;

  // Muat laporan tersimpan, profil bisnis, dan daftar booth.
  useEffect(() => {
    let ignore = false;
    (async () => {
      const { items, offline: off } = await loadReports();
      if (ignore) return;
      setReports(items);
      setOffline(off);
      const fresh = emptyForm(items);
      setForm(fresh);
      setBaseline(JSON.stringify(fresh));
      setLoading(false);
    })().catch((err) => {
      if (!ignore) {
        setLoadError(err?.message || 'Gagal memuat laporan.');
        setLoading(false);
      }
    });

    (async () => {
      try {
        const { data } = await supabase.from('settings').select('value').eq('key', SITE_PROFILE_KEY).maybeSingle();
        if (!ignore) setProfile(normalizeProfile(data?.value));
      } catch {
        // profil opsional; lembar memakai nama bawaan
      }
    })();

    listEvents()
      .then((list) => !ignore && setSavedEvents(list))
      .catch((err) => !ignore && setEventError(err?.message || 'Daftar event tidak dapat dimuat.'));

    const controller = new AbortController();
    fetchAllBranches(controller.signal)
      .then((list) => !ignore && setBranches(list))
      .catch((err) => {
        if (err?.name !== 'AbortError' && !ignore) setBranchError(err?.message || 'Daftar booth tidak dapat dimuat.');
      });
    return () => {
      ignore = true;
      controller.abort();
    };
  }, []);

  // Pemasukan otomatis dari API photobox: jumlahkan dashboard bulanan tiap booth terpilih.
  useEffect(() => {
    const key = `${branchKey}|${sourceKey}`;
    if (loading) return undefined;
    if (lockedRef.current === key) return undefined;
    if (!branchKey || (isEvent && !dayKey)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setForm((f) => (f.income || f.trx ? { ...f, income: '', trx: 0 } : f));
      setIncomeState('idle');
      return undefined;
    }
    let cancelled = false;
    setIncomeState('loading');
    const [year, month] = form.period.split('-').map(Number);
    // Mode event: jumlahkan ringkasan harian (cabang x tanggal). Mode bulanan: satu dashboard per cabang.
    const jobs = isEvent
      ? branchKey.split(',').flatMap((id) => dayKey.split(',').map((date) => ({ id, date })))
      : branchKey.split(',').map((id) => ({ id }));
    mapLimit(jobs, 4, async ({ id, date }) => {
      const o = date
        ? await photoboxApi('transactions/overview', { query: { date, branchInformationId: id } })
        : await photoboxApi('dashboards', { query: { month, year, branchInformationId: id } });
      return { income: Number(o?.totalIncome) || 0, trx: Number(o?.totalTransaction) || 0 };
    })
      .then((rows) => {
        if (cancelled) return;
        const income = rows.reduce((s, r) => s + r.income, 0);
        const trx = rows.reduce((s, r) => s + r.trx, 0);
        setForm((f) => ({ ...f, income: income ? formatThousand(income) : '', trx }));
        setIncomeState('idle');
      })
      .catch(() => {
        if (!cancelled) setIncomeState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [branchKey, form.period, sourceKey, isEvent, dayKey, refreshKey, loading]);

  const patch = (changes) => setForm((f) => ({ ...f, ...changes }));
  // Ganti mode bulanan/event; laporan baru mendapat nomor baru sesuai mode. Pemasukan dimuat ulang otomatis.
  const switchMode = (mode) =>
    setForm((f) => {
      if (f.mode === mode) return f;
      const number = f.id ? f.number : generateReportNumber(mode === 'event' ? todayString().replace(/-/g, '') : f.period, reports, mode);
      // Dasar perhitungan hanya booth ATAU event: pilihan milik mode sebelumnya dilepas.
      return { ...f, mode, number, income: '', trx: 0, branches: [], eventId: null, eventName: '', dateFrom: '', dateTo: '' };
    });

  // Mode event: booth, nama, dan tanggal diambil dari event tersimpan (menu Photobox > Event).
  const selectEvent = (id) => {
    const ev = savedEvents.find((x) => x.id === id);
    if (!ev) return;
    setForm((f) => ({
      ...f,
      eventId: ev.id,
      eventName: ev.name,
      dateFrom: ev.startDate,
      dateTo: ev.endDate,
      branches: ev.branchIds.map((bid) => ({ id: bid, name: branches.find((b) => b.id === bid)?.account?.name || `Cabang #${bid}` })),
      number: f.id ? f.number : generateReportNumber(ev.startDate, reports, 'event'),
      income: '',
      trx: 0,
    }));
  };
  const updatePartner = (id, changes) =>
    setForm((f) => ({ ...f, partners: f.partners.map((p) => (p.id === id ? { ...p, ...changes } : p)) }));
  const updateCost = (id, changes) =>
    setForm((f) => ({ ...f, costs: f.costs.map((c) => (c.id === id ? { ...c, ...changes } : c)) }));

  const report = useMemo(() => formToReport(form), [form]);
  const calc = useMemo(() => computeShare(report), [report]);
  const company = profile || {};
  const dirty = !loading && baseline !== '' && JSON.stringify(form) !== baseline;
  useUnsavedGuard(dirty);

  const eventOptions = useMemo(
    () => savedEvents.map((e) => ({ value: e.id, label: `${e.name} · ${e.startDate === e.endDate ? e.startDate : `${e.startDate} s/d ${e.endDate}`}` })),
    [savedEvents]
  );

  const branchOptions = useMemo(
    () =>
      branches
        .filter((b) => !form.branches.some((s) => s.id === b.id))
        .map((b) => ({ value: b.id, label: b.account?.name || `Cabang #${b.id}` })),
    [branches, form.branches],
  );

  // Baris riwayat: tiap laporan tersimpan beserta total yang dibayar ke mitra, disaring oleh kolom cari.
  const historyRows = useMemo(() => {
    const q = searchHistory.trim().toLowerCase();
    return reports
      .map((r) => {
        let partnerTotal = 0;
        try {
          partnerTotal = computeShare(r).partnerTotal;
        } catch {
          partnerTotal = 0;
        }
        return {
          ...r,
          partnerTotal,
          partnerNames: (r.partners || []).map((x) => x.name).filter(Boolean).join(', '),
          periodText: r.mode === 'event' && r.eventName ? `${r.eventName} · ${reportPeriodText(r)}` : reportPeriodText(r),
        };
      })
      .filter((r) => !q || `${r.number} ${r.partnerNames} ${r.periodText}`.toLowerCase().includes(q));
  }, [reports, searchHistory]);

  const switchReport = async (value) => {
    if (value === (form.id || NEW_VALUE)) return true;
    if (dirty) {
      const ok = await confirm({
        title: 'Buang perubahan?',
        message: 'Perubahan pada laporan ini belum disimpan dan akan hilang bila Anda berpindah.',
        confirmText: 'Ya, Pindah',
        tone: 'danger',
      });
      if (!ok) return false;
    }
    setFormError('');
    setShowContact({});
    let next;
    if (value === NEW_VALUE) {
      lockedRef.current = '';
      next = emptyForm(reports);
    } else {
      const r = reports.find((x) => x.id === value);
      if (!r) return false;
      next = reportToForm(r);
      lockedRef.current = `${next.branches.map((b) => b.id).join(',')}|${
        next.mode === 'event' ? `event:${eventDates(next.dateFrom, next.dateTo).join(',')}` : next.period
      }`;
    }
    setBaseline(JSON.stringify(next));
    setIncomeState('idle');
    setForm(next);
    return true;
  };

  const openReport = async (r) => {
    if (await switchReport(r.id)) setViewMode('split');
  };

  const newReport = async () => {
    if (await switchReport(NEW_VALUE)) setViewMode('split');
  };

  const validate = () => {
    if (isEvent) {
      if (!form.eventId && !legacyEvent) return 'Pilih event terlebih dahulu.';
      if (!eventDays.length) return `Rentang tanggal event tidak valid (maksimal ${MAX_EVENT_DAYS} hari).`;
    }
    if (!form.partners.some((p) => p.name.trim())) return 'Isi nama mitra terlebih dahulu.';
    if (calc.overAllocated) return 'Total persen mitra melebihi 100%.';
    if (!calc.income) return `Pemasukan masih kosong. Pilih ${isEvent ? 'event' : 'booth'} atau isi pemasukan secara manual.`;
    return '';
  };

  const handleSave = async () => {
    const err = validate();
    setFormError(err);
    if (err) return;
    setSaving(true);
    try {
      const id = form.id || newId('bh');
      const saved = { ...formToReport(form), id, updatedAt: new Date().toISOString() };
      const next = form.id ? reports.map((r) => (r.id === id ? saved : r)) : [saved, ...reports];
      await saveReports(next);
      setReports(next);
      const nextForm = { ...form, id };
      lockedRef.current = `${branchKey}|${sourceKey}`;
      setBaseline(JSON.stringify(nextForm));
      setForm(nextForm);
      toast.success('Laporan tersimpan');
    } catch {
      toast.error('Gagal menyimpan ke server. Salinan lokal tetap tersimpan.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async () => {
    const err = validate();
    setFormError(err);
    if (err) return;
    setDownloading(true);
    try {
      await exportSheetToPdf(`Bagi-Hasil-${form.number}.pdf`);
    } catch {
      toast.error('Gagal membuat PDF');
    } finally {
      setDownloading(false);
    }
  };

  // Menghapus satu laporan (dari riwayat maupun dari formulir). Formulir dikosongkan bila yang dihapus sedang dibuka.
  const deleteReport = async (target) => {
    const ok = await confirm({
      title: 'Hapus laporan ini?',
      message: `Laporan ${target.number} akan dihapus permanen.`,
      confirmText: 'Ya, Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      const next = reports.filter((r) => r.id !== target.id);
      await saveReports(next);
      setReports(next);
      if (form.id === target.id) {
        lockedRef.current = '';
        const fresh = emptyForm(next);
        setBaseline(JSON.stringify(fresh));
        setForm(fresh);
      }
      toast.success('Laporan dihapus');
    } catch {
      toast.error('Gagal menghapus laporan');
    }
  };

  const handleDelete = () => deleteReport({ id: form.id, number: form.number });
  // Salinan di modal memakai sheetId="" agar #printable-document tetap unik di halaman.
  const openFull = () => {
    open(
      (close) => (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-heading font-bold text-lg text-ink-900">Preview PDF</h3>
            <button type="button" onClick={() => close()} className="size-11 flex items-center justify-center rounded-lg text-ink-500 hover:bg-yellow-50 cursor-pointer" aria-label="Tutup">
              <FiX className="text-lg" />
            </button>
          </div>
          <PreviewCanvas report={report} calc={calc} company={company} sheetId="" heightCap="68dvh" />
        </div>
      ),
      { size: 'xl' },
    );
  };

  if (loading) return <SkeletonPage />;
  if (loadError) return <ErrorState message={loadError} onRetry={() => window.location.reload()} />;

  const profit = form.basis === 'profit';
  const selectedBoothNames = form.branches.map((b) => b.name).join(', ');

  const summary = (
    <Section>
      <p className="text-xs text-ink-500">
        Bayar ke mitra · {isEvent ? form.eventName || 'Event' : reportPeriodText(form)}
        {form.paidAt && <Badge variant="success" size="sm" className="ml-2">Lunas</Badge>}
      </p>
      <p className="font-heading font-black text-3xl text-ink-900 mt-1 wrap-break-word">{formatRupiah(calc.partnerTotal)}</p>
      <p className="text-xs text-ink-700 mt-1">
        MemoriBox.id simpan <span className="font-bold">{formatRupiah(calc.ownerAmount)}</span>
      </p>
      <dl className="mt-4 pt-3 border-t border-line space-y-1.5 text-xs">
        <div className="flex justify-between gap-3"><dt className="text-ink-500">Pemasukan {isEvent ? 'event' : 'booth'} ({form.trx} transaksi)</dt><dd className="font-semibold tabular-nums">{formatRupiah(calc.income)}</dd></div>
        {calc.fee > 0 && <div className="flex justify-between gap-3"><dt className="text-ink-500">Fee payment gateway</dt><dd className="font-semibold tabular-nums text-danger">-{formatRupiah(calc.fee)}</dd></div>}
        {calc.costTotal > 0 && <div className="flex justify-between gap-3"><dt className="text-ink-500">Biaya</dt><dd className="font-semibold tabular-nums text-danger">-{formatRupiah(calc.costTotal)}</dd></div>}
        <div className="flex justify-between gap-3 pt-1.5 border-t border-line"><dt className="font-bold text-ink-900">{profit ? 'Keuntungan dibagi' : 'Omzet dibagi'}</dt><dd className="font-bold tabular-nums">{formatRupiah(calc.base)}</dd></div>
      </dl>
    </Section>
  );

  return (
    <div className="space-y-5">
      {/* Kartu kontrol (sama dengan Invoice): judul + nomor laporan, tombol aksi, lalu tab tampilan dan status */}
      <div className="bg-surface p-4 sm:p-5 rounded-xl border border-line space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="min-w-0 xl:flex-1">
            <h3 className="text-xl sm:text-2xl font-bold text-ink-900 font-heading tracking-tight">Bagi Hasil</h3>
            <p className="text-sm text-ink-500 mt-0.5 tabular-nums">{form.number}</p>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto min-w-0 max-w-full p-1 -m-1 [&>*]:shrink-0">
            <Btn variant="secondary" icon={FiFilePlus} onClick={newReport} aria-label="Buat laporan baru">Laporan Baru</Btn>
            <Btn variant="dark" icon={FiSave} loading={saving} onClick={handleSave}>Simpan</Btn>
            <Btn variant="primary" icon={FiDownload} loading={downloading} onClick={handleDownload}>Unduh PDF</Btn>
            <Btn variant="secondary" icon={FiEye} onClick={openFull}>Pratinjau</Btn>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-3 border-t border-line">
          <div className="flex items-center gap-1 bg-yellow-50 border border-line p-1 rounded-xl overflow-x-auto">
            <SegButton active={viewMode === 'split'} onClick={() => setViewMode('split')} icon={FiColumns}>Split View</SegButton>
            <SegButton active={editorOnly} onClick={() => setViewMode('editor')} icon={FiEdit2}>Editor</SegButton>
            <SegButton active={previewOnly} onClick={() => setViewMode('preview')} icon={FiMaximize2}>Pratinjau A4</SegButton>
            <SegButton active={historyOnly} onClick={() => setViewMode('history')} icon={FiLayers} badge={reports.length}>Riwayat</SegButton>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-ink-500 shrink-0">
            <span className="tabular-nums text-xs font-bold text-yellow-800 bg-yellow-100 px-2.5 py-0.5 rounded-lg border border-yellow-300">{form.number}</span>
            <span>•</span>
            <span className="font-semibold text-ink-900">{form.paidAt ? 'Lunas' : form.id ? 'Tersimpan' : 'Belum disimpan'}</span>
          </div>
        </div>
      </div>

      {offline && (
        <p className="text-xs text-ink-700 bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2" role="status">
          Server tidak terjangkau. Laporan ditampilkan dari salinan di perangkat ini.
        </p>
      )}
      <FormError error={formError} />

      {historyOnly && (
        <Section title="Riwayat laporan" description="Buka laporan untuk mengubahnya, atau hapus yang tidak dipakai lagi.">
          <div className="max-w-sm mb-4">
            <Field icon={FiSearch} type="search" aria-label="Cari laporan" placeholder="Cari no. laporan, mitra, atau periode..." value={searchHistory} onChange={(e) => setSearchHistory(e.target.value)} />
          </div>
          {reports.length === 0 ? (
            <EmptyBlock icon={FiFileText} title="Belum ada laporan tersimpan" text='Isi formulir lalu klik "Simpan" untuk menyimpan laporan bagi hasil pertama.' />
          ) : historyRows.length === 0 ? (
            <p className="text-sm text-ink-500 py-8 text-center">Tidak ada laporan yang cocok dengan pencarian.</p>
          ) : (
            <DataTable
              rows={historyRows}
              rowKey={(r) => r.id}
              onRowClick={openReport}
              columns={[
                {
                  key: 'number',
                  header: 'No. laporan',
                  render: (r) => (
                    <span className="inline-flex items-center gap-2">
                      <span className="tabular-nums font-bold">{r.number}</span>
                      {r.paidAt && <Badge variant="success" size="sm">Lunas</Badge>}
                    </span>
                  ),
                },
                { key: 'period', header: 'Periode / Event', render: (r) => r.periodText },
                { key: 'partners', header: 'Mitra', render: (r) => <span className="text-ink-700">{r.partnerNames || '-'}</span> },
                { key: 'total', header: 'Dibayar ke mitra', className: 'text-right', render: (r) => <span className="tabular-nums font-bold text-yellow-800">{formatRupiah(r.partnerTotal)}</span> },
              ]}
              rowActions={(r) => (
                <>
                  <IconButton icon={FiEdit2} label={`Ubah laporan ${r.number}`} onClick={() => openReport(r)} />
                  <IconButton icon={FiTrash2} label={`Hapus laporan ${r.number}`} tone="danger" onClick={() => deleteReport(r)} />
                </>
              )}
              renderCard={(r) => (
                <div className="p-4">
                  <button type="button" onClick={() => openReport(r)} className="w-full text-left cursor-pointer">
                    <span className="flex items-center justify-between gap-2">
                      <span className="tabular-nums font-bold text-ink-900">{r.number}</span>
                      {r.paidAt && <Badge variant="success" size="sm">Lunas</Badge>}
                    </span>
                    <span className="block text-xs text-ink-500 mt-0.5">{r.periodText}{r.partnerNames ? ` • ${r.partnerNames}` : ''}</span>
                    <span className="block tabular-nums font-bold text-yellow-800 mt-2">{formatRupiah(r.partnerTotal)}</span>
                  </button>
                  <div className="flex items-center justify-end gap-1 mt-2 pt-2 border-t border-line">
                    <IconButton icon={FiEdit2} label={`Ubah laporan ${r.number}`} onClick={() => openReport(r)} />
                    <IconButton icon={FiTrash2} label={`Hapus laporan ${r.number}`} tone="danger" onClick={() => deleteReport(r)} />
                  </div>
                </div>
              )}
            />
          )}
        </Section>
      )}

      <div
        className={`grid grid-cols-1 gap-5 items-start ${historyOnly ? 'hidden' : ''} ${
          previewOnly || editorOnly ? '' : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]'
        }`}
      >
        {/* KIRI: satu kartu formulir (disembunyikan, bukan dibongkar, saat mode pratinjau agar isian tidak hilang) */}
        <div className={`bg-white border border-line rounded-xl p-4 sm:p-6 space-y-6 min-w-0 ${previewOnly ? 'hidden' : ''}`}>
          <Block>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                {isEvent ? (
                  <>
                <Label>Event</Label>
                {legacyEvent ? (
                  <div className="rounded-lg border border-line bg-bg px-3 py-2 text-sm">
                    <p className="font-semibold text-ink-900">{form.eventName}</p>
                    <p className="text-xs text-ink-500">{form.dateFrom} s/d {form.dateTo} · Event tidak terhubung ke daftar Event</p>
                  </div>
                ) : (
                  <CustomListbox
                    options={eventOptions}
                    value={form.eventId || ''}
                    placeholder={savedEvents.length || !eventError ? 'Pilih event' : 'Daftar event gagal dimuat'}
                    onChange={selectEvent}
                  />
                )}
                {eventError && <p className="text-xs text-danger mt-1.5">{eventError} Pemasukan bisa diisi manual.</p>}
                {!eventError && savedEvents.length === 0 && <p className="text-xs text-ink-500 mt-1.5">Belum ada event. Buat dulu di menu Photobox &gt; Event.</p>}
                {form.eventId && <p className="text-xs text-ink-500 mt-1.5">{form.branches.map((b) => b.name).join(', ')} · {eventDays.length} hari</p>}
                  </>
                ) : (
                  <>
                <Label>Booth</Label>
                <div className="flex flex-wrap items-center gap-2">
                  {form.branches.map((b) => (
                    <span key={b.id} className="inline-flex items-center gap-1.5 h-10 pl-3 pr-1 rounded-lg bg-yellow-50 border border-yellow-200 text-sm font-semibold text-ink-900 max-w-full">
                      <span className="truncate">{b.name}</span>
                      <button
                        type="button"
                        onClick={() => patch({ branches: form.branches.filter((x) => x.id !== b.id) })}
                        className="size-8 flex items-center justify-center rounded-md text-ink-500 hover:bg-yellow-100 shrink-0"
                        aria-label={`Hapus booth ${b.name}`}
                      >
                        <FiX size={14} />
                      </button>
                    </span>
                  ))}
                  <div className="min-w-44 flex-1">
                    <CustomListbox
                      options={branchOptions}
                      value=""
                      placeholder={branches.length || !branchError ? '+ Tambah booth' : 'Daftar booth gagal dimuat'}
                      onChange={(id) => {
                        const b = branches.find((x) => x.id === id);
                        if (b) patch({ branches: [...form.branches, { id: b.id, name: b.account?.name || `Cabang #${b.id}` }] });
                      }}
                    />
                  </div>
                </div>
                {branchError && <p className="text-xs text-danger mt-1.5">{branchError} Pemasukan bisa diisi manual.</p>}
                  </>
                )}
              </div>
              <div>
                <Label>Jenis laporan</Label>
                <div className="flex items-center gap-1 bg-yellow-50 border border-line p-1 rounded-xl w-fit max-w-full overflow-x-auto" role="radiogroup" aria-label="Jenis laporan">
                  <SegButton active={!isEvent} onClick={() => switchMode('month')}>Bulanan</SegButton>
                  <SegButton active={isEvent} onClick={() => switchMode('event')}>Event</SegButton>
                </div>
                {!isEvent && (
                  <div className="mt-3">
                    <Label>Periode</Label>
                    <CustomListbox options={PERIODS} value={form.period} onChange={(period) => patch({ period })} />
                  </div>
                )}
              </div>
            </div>
          </Block>

          <Block title="Mitra dapat berapa persen?">
            <div className="space-y-4">
              {form.partners.map((p) => (
                <div key={p.id} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <Field value={p.name} onChange={(e) => updatePartner(p.id, { name: e.target.value })} placeholder="Nama mitra, mis. Kopi Senja" aria-label="Nama mitra" />
                    </div>
                    <div className="w-28 shrink-0">
                      <Field
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        inputMode="decimal"
                        value={p.percent}
                        onChange={(e) => updatePartner(p.id, { percent: e.target.value })}
                        aria-label="Persen mitra"
                      />
                    </div>
                    <span className="text-sm font-bold text-ink-700 shrink-0">%</span>
                    {form.partners.length > 1 && (
                      <button
                        type="button"
                        onClick={() => patch({ partners: form.partners.filter((x) => x.id !== p.id) })}
                        className="size-11 flex items-center justify-center rounded-lg text-ink-500 hover:text-danger hover:bg-red-50 shrink-0"
                        aria-label="Hapus mitra"
                      >
                        <FiTrash2 size={16} />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowContact((s) => ({ ...s, [p.id]: !s[p.id] }))}
                    className="inline-flex items-center gap-1 text-xs font-bold text-yellow-800 min-h-11 cursor-pointer"
                  >
                    {showContact[p.id] ? <FiChevronUp size={13} /> : <FiChevronDown size={13} />}
                    Kontak &amp; alamat mitra (opsional, tampil di PDF)
                  </button>
                  {showContact[p.id] && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Field value={p.contact} onChange={(e) => updatePartner(p.id, { contact: e.target.value })} placeholder="No. WhatsApp / email" aria-label="Kontak mitra" />
                      <Field value={p.address} onChange={(e) => updatePartner(p.id, { address: e.target.value })} placeholder="Alamat" aria-label="Alamat mitra" />
                    </div>
                  )}
                </div>
              ))}
              <Btn variant="secondary" icon={FiPlus} className="border-dashed!" onClick={() => patch({ partners: [...form.partners, { ...emptyPartner(), percent: 0 }] })}>
                Tambah mitra lain
              </Btn>
              <p className={`text-xs ${calc.overAllocated ? 'text-danger font-bold' : 'text-ink-500'}`}>
                Total mitra {Number(calc.partnerPercent.toFixed(2))}% · MemoriBox.id {Number(calc.ownerPercent.toFixed(2))}%
                {calc.overAllocated ? ' (melebihi 100%)' : ''}
              </p>
            </div>
          </Block>

          <Block title="Dihitung dari">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Dasar perhitungan">
              {[
                { id: 'gross', title: 'Total pemasukan', desc: 'Tanpa hitung biaya.' },
                { id: 'profit', title: 'Keuntungan', desc: 'Pemasukan dikurangi biaya (kertas, listrik, dll).' },
              ].map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={form.basis === o.id}
                  onClick={() => patch({ basis: o.id })}
                  className={`text-left rounded-lg border px-4 py-3 min-h-11 cursor-pointer transition ${
                    form.basis === o.id ? 'border-yellow-500 bg-yellow-50 ring-1 ring-yellow-500' : 'border-line bg-white hover:bg-yellow-50/50'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className={`size-4 rounded-full border-2 flex items-center justify-center shrink-0 ${form.basis === o.id ? 'border-yellow-600' : 'border-ink-300'}`}>
                      {form.basis === o.id && <span className="size-2 rounded-full bg-yellow-600" />}
                    </span>
                    <span className="text-sm font-bold text-ink-900">{o.title}</span>
                  </span>
                  <span className="block text-xs text-ink-500 mt-1 pl-6">{o.desc}</span>
                </button>
              ))}
            </div>
          </Block>

          <Block title="Pemasukan dan potongan">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Field
                  label={isEvent ? 'Pemasukan event (Rp)' : 'Pemasukan booth (Rp)'}
                  inputMode="numeric"
                  value={form.income}
                  onChange={(e) => patch({ income: formatThousand(e.target.value) })}
                  placeholder="0"
                  helper={
                    incomeState === 'loading'
                      ? 'Memuat dari server photobox...'
                      : form.trx
                        ? `${form.trx} transaksi${isEvent ? (form.eventName ? ` dari ${form.eventName}` : '') : selectedBoothNames ? ` dari ${selectedBoothNames}` : ''}. Bisa diubah manual.`
                        : `Terisi otomatis setelah memilih ${isEvent ? 'event' : 'booth'}. Bisa diisi manual.`
                  }
                />
                {incomeState === 'error' && (
                  <p className="text-xs text-danger mt-1.5" role="alert">Gagal memuat pemasukan dari server. Isi manual atau coba lagi.</p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    lockedRef.current = '';
                    setRefreshKey((k) => k + 1);
                  }}
                  disabled={!branchKey || incomeState === 'loading'}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-yellow-800 min-h-11 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <FiRefreshCw size={13} className={incomeState === 'loading' ? 'animate-spin' : ''} />
                  Muat ulang dari server
                </button>
              </div>
              <Field
                label="Fee payment gateway (%)"
                inputMode="decimal"
                value={form.feePct}
                onChange={(e) => patch({ feePct: e.target.value.replace(/[^\d,.]/g, '') })}
                placeholder="0"
                helper={calc.fee ? `Potongan ${formatRupiah(calc.fee)}` : 'Kosongkan bila tidak ada potongan.'}
              />
            </div>
          </Block>

          {profit && (
            <Block title="Biaya">
              <div className="space-y-3">
                {form.costs.map((c) => (
                  <div key={c.id} className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <Field value={c.name} onChange={(e) => updateCost(c.id, { name: e.target.value })} placeholder="Nama biaya, mis. Kertas foto" aria-label="Nama biaya" />
                    </div>
                    <div className="w-36 shrink-0">
                      <Field
                        inputMode="numeric"
                        value={c.amount ? formatThousand(c.amount) : ''}
                        onChange={(e) => updateCost(c.id, { amount: parseRawNumber(e.target.value) })}
                        placeholder="Rp"
                        aria-label="Nominal biaya"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => patch({ costs: form.costs.filter((x) => x.id !== c.id) })}
                      className="size-11 flex items-center justify-center rounded-lg text-ink-500 hover:text-danger hover:bg-red-50 shrink-0"
                      aria-label="Hapus biaya"
                    >
                      <FiTrash2 size={16} />
                    </button>
                  </div>
                ))}
                {form.costs.length === 0 && <p className="text-xs text-ink-500">Belum ada biaya. Tambahkan bila ada biaya yang dikurangkan sebelum dibagi.</p>}
                <Btn variant="secondary" icon={FiPlus} className="border-dashed!" onClick={() => patch({ costs: [...form.costs, emptyCost()] })}>
                  Tambah biaya
                </Btn>
              </div>
            </Block>
          )}

          <Block title="Status pembayaran">
            {form.paidAt ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <DateInput label="Dibayar pada" value={form.paidAt} onChange={(d) => d && patch({ paidAt: d })} max={todayString()} />
                <div>
                  <Btn variant="secondary" icon={FiX} onClick={() => patch({ paidAt: '' })}>Batalkan status lunas</Btn>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <Btn variant="secondary" icon={FiCheckCircle} onClick={() => patch({ paidAt: todayString() })}>Tandai sudah dibayar</Btn>
                <p className="text-xs text-ink-500">Belum dibayar ke mitra. Lunas akan tampil di PDF.</p>
              </div>
            )}
            {dirty && form.id && <p className="text-xs text-ink-500">Klik Simpan agar perubahan status tercatat.</p>}
          </Block>

          <Block title="Stempel">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-sm font-semibold text-ink-900 block">Cap stempel resmi MemoriBox.id</span>
                <span className="text-xs text-ink-500">Tampil di atas tanda tangan &quot;Dibuat oleh&quot;.</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={form.showStamp}
                aria-label="Tampilkan cap stempel"
                onClick={() => patch({ showStamp: !form.showStamp })}
                className="flex items-center gap-2 min-h-11 cursor-pointer shrink-0"
              >
                <span className={`relative w-10 h-6 rounded-full transition-colors ${form.showStamp ? 'bg-yellow-500' : 'bg-ink-300'}`}>
                  <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${form.showStamp ? 'translate-x-4' : ''}`} />
                </span>
                <span className={`text-xs font-bold ${form.showStamp ? 'text-success' : 'text-ink-500'}`}>{form.showStamp ? 'Aktif' : 'Nonaktif'}</span>
              </button>
            </div>
            {form.showStamp && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-ink-500">Model cap stempel</span>
                <div className="flex items-center gap-1 bg-yellow-50 p-1 rounded-xl border border-line" role="radiogroup" aria-label="Model cap stempel">
                  <SegButton active={form.stampShape === 'oval'} onClick={() => patch({ stampShape: 'oval' })}>Oval (Bisnis)</SegButton>
                  <SegButton active={form.stampShape === 'round'} onClick={() => patch({ stampShape: 'round' })}>Bulat</SegButton>
                </div>
              </div>
            )}
          </Block>

          <Block title="Catatan">
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => patch({ notes: e.target.value })}
              placeholder="Catatan tambahan yang tampil di PDF (opsional)"
              className="w-full p-3 rounded-lg border border-line bg-surface text-sm text-ink-900 placeholder:text-ink-300 focus:outline-none focus:ring-2 focus:ring-yellow-500 resize-y"
              aria-label="Catatan"
            />
          </Block>

          {form.id && (
            <div className="flex justify-end">
              <Btn variant="ghost" icon={FiTrash2} className="text-danger!" onClick={handleDelete}>Hapus laporan ini</Btn>
            </div>
          )}
        </div>

        {/* KANAN: pratinjau + ringkasan */}
        <div className={`space-y-5 min-w-0 ${editorOnly ? 'hidden' : ''} ${previewOnly ? 'max-w-212.5 mx-auto w-full' : 'lg:sticky lg:top-4'}`}>
          <Section title="Preview PDF" description="Seret untuk menggeser, cubit untuk zoom.">
            <PreviewCanvas report={report} calc={calc} company={company} sheetRef={sheetRef} onExpand={openFull} />
          </Section>
          {summary}
        </div>
      </div>
    </div>
  );
}
