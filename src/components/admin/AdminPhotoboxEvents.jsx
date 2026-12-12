'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import toast from 'react-hot-toast';
import { FiPlus, FiEdit2, FiTrash2, FiCalendar, FiDollarSign, FiShoppingBag, FiFileText, FiCamera, FiDownload, FiEye } from 'react-icons/fi';
import { formatRupiah } from '@/lib/utils';
import { supabase } from '@/lib/supabase';
import { SITE_PROFILE_KEY, normalizeProfile } from '@/lib/siteProfile';
import { MEMORIBOX_LOGO_BASE64 } from '@/assets/logoBase64';
import { fetchAllBranches, mapLimit } from '@/lib/photobox';
import { listEvents, saveEvent, deleteEvent, fetchEventTransactions } from '@/lib/photoboxEventData';
import { eventDays, validateEvent, summarizeTransactions, paperOf, reportBreakdown } from '@/lib/photoboxEvents';
import { useModal } from '@/components/ui/ModalProvider';
import CustomListbox from '@/components/ui/CustomListbox';
import Badge from '@/components/ui/Badge';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { PageHeader, StatTile, DataTable, EmptyBlock, DateInput, Field, Btn, IconButton, ModalForm, FormError, Section } from '@/components/admin/PhotoboxUi';

const STATUS_LABEL = { SUCCESS: 'Berhasil', PENDING: 'Menunggu', EXPIRED: 'Kedaluwarsa', CANCELED: 'Dibatalkan', FAILURE: 'Gagal' };
const TYPE_LABEL = { PHOTO_BOX: 'Foto', ADDITIONAL_PRINT: 'Cetak tambahan' };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const dayLabel = (ymd) => {
  const [y, m, d] = String(ymd).split('-');
  return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`;
};
const periodLabel = (e) => (e.startDate === e.endDate ? dayLabel(e.startDate) : `${dayLabel(e.startDate)} – ${dayLabel(e.endDate)}`);

// Harga cetak per cabang (untuk menghitung lembar cetak tambahan dari harga transaksinya).
const printPricesOf = (branches) => Object.fromEntries(branches.map((b) => [b.id, Number(b.printPrice) || 0]));

const branchNameOf = (branches, id) => {
  const b = branches.find((x) => x.id === id);
  return b?.account?.name || `Cabang #${id}`;
};

function EventForm({ initial, events, branches, onCancel, onSaved }) {
  const [name, setName] = useState(initial?.name || '');
  const [branchIds, setBranchIds] = useState(initial?.branchIds || []);
  const [startDate, setStartDate] = useState(initial?.startDate || '');
  const [endDate, setEndDate] = useState(initial?.endDate || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const toggle = (id) => setBranchIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const submit = async (e) => {
    e.preventDefault();
    const draft = { id: initial?.id, name, branchIds, startDate, endDate };
    const check = validateEvent(draft, events);
    if (!check.ok) return setError(check.error);
    setBusy(true);
    setError('');
    try {
      onSaved(await saveEvent(draft));
    } catch (err) {
      setError(err?.message || 'Event gagal disimpan.');
      setBusy(false);
    }
  };

  return (
    <ModalForm title={initial ? 'Ubah event' : 'Event baru'} subtitle="Satu cabang hanya bisa dipakai satu event pada satu hari." onSubmit={submit} onCancel={onCancel} busy={busy} error={error}>
      <Field label="Nama event" value={name} onChange={(e) => setName(e.target.value)} placeholder="mis. Pesta Niaga 2026" />
      {/* Kalender tampil di dalam alur form (inline), bukan popover melayang, agar tidak terpotong area gulir modal. */}
      <div className="space-y-4">
        <DateInput inline label="Tanggal mulai" value={startDate} onChange={(d) => { setStartDate(d); if (!endDate || endDate < d) setEndDate(d); }} />
        <DateInput inline label="Tanggal selesai" value={endDate} onChange={setEndDate} min={startDate || undefined} />
      </div>
      <fieldset>
        <legend className="text-sm font-semibold text-ink-900 mb-2">Cabang yang dipakai</legend>
        <div className="max-h-48 overflow-y-auto space-y-1 border border-line rounded-lg p-2">
          {branches.length === 0 && <p className="text-xs text-ink-500 p-2">Daftar cabang belum termuat.</p>}
          {branches.map((b) => (
            <label key={b.id} className="flex items-center gap-2 px-2 py-2 rounded-md hover:bg-bg cursor-pointer text-sm">
              <input type="checkbox" checked={branchIds.includes(b.id)} onChange={() => toggle(b.id)} className="size-4 accent-yellow-500" />
              <span className="truncate">{b.account?.name || `Cabang #${b.id}`}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </ModalForm>
  );
}

function EventDetail({ event, branches, onBack }) {
  const [day, setDay] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState({ key: '', data: null, error: '' });
  const key = `${event.id}|${day}|${reloadKey}`;

  useEffect(() => {
    const controller = new AbortController();
    fetchEventTransactions({ event, day: day || null, signal: controller.signal })
      .then((data) => setResult({ key, data, error: '' }))
      .catch((err) => err?.name !== 'AbortError' && setResult({ key, data: null, error: err?.message || 'Transaksi event tidak dapat dimuat.' }));
    return () => controller.abort();
  }, [event, day, key]);

  // Hasil milik pilihan hari/muat-ulang sebelumnya dianggap belum ada (tampil skeleton).
  const current = result.key === key ? result : null;
  const data = current?.data || null;
  const error = current?.error || '';

  const dayOptions = useMemo(
    () => [{ value: '', label: 'Semua hari' }, ...eventDays(event.startDate, event.endDate).map((d) => ({ value: d, label: dayLabel(d) }))],
    [event]
  );
  const rows = useMemo(() => data?.rows || [], [data]);
  const printPrices = useMemo(() => printPricesOf(branches), [branches]);
  const summary = useMemo(() => summarizeTransactions(rows, printPrices), [rows, printPrices]);
  const split = useMemo(() => reportBreakdown(rows, [], printPrices).total, [rows, printPrices]);
  const perDay = useMemo(() => {
    if (day) return [];
    return reportBreakdown(rows, eventDays(event.startDate, event.endDate), printPrices).perDay;
  }, [rows, day, event, printPrices]);

  const dayColumns = [
    { key: 'day', header: 'Tanggal', render: (p) => <span className="font-bold text-ink-900">{dayLabel(p.day)}</span> },
    { key: 'sessions', header: 'Sesi', className: 'text-right', render: (p) => p.photoCount },
    { key: 'trx', header: 'Transaksi', className: 'text-right', render: (p) => p.count },
    { key: 'paper', header: 'Kertas (lembar)', className: 'text-right', render: (p) => p.paper },
    { key: 'revenue', header: 'Pendapatan', className: 'text-right', render: (p) => <span className="font-bold">{formatRupiah(p.revenue)}</span> },
  ];

  const [exporting, setExporting] = useState(false);
  const exportPdf = async () => {
    setExporting(true);
    try {
      let company = {};
      try {
        const { data: row } = await supabase.from('settings').select('value').eq('key', SITE_PROFILE_KEY).maybeSingle();
        company = normalizeProfile(row?.value);
      } catch {
        // profil opsional; kop memakai nama bawaan
      }
      const { buildEventReportPdf } = await import('@/lib/photoboxEventReport');
      await buildEventReportPdf({
        event,
        days: eventDays(event.startDate, event.endDate),
        day,
        rows,
        printPrices,
        truncated: Boolean(data?.truncated),
        company,
        logo: MEMORIBOX_LOGO_BASE64,
      });
      toast.success('Laporan PDF diunduh');
    } catch {
      toast.error('Laporan PDF gagal dibuat');
    } finally {
      setExporting(false);
    }
  };

  const columns = [
    { key: 'order', header: 'Pesanan', render: (t) => <div><p className="font-bold">{t.orderNumber}</p><p className="text-xs text-ink-500">{t.createdAt}</p></div> },
    { key: 'branch', header: 'Cabang', render: (t) => t.branchInformationName },
    { key: 'type', header: 'Jenis', render: (t) => TYPE_LABEL[t.type] || t.type },
    { key: 'price', header: 'Harga', className: 'text-right', render: (t) => <span className="font-bold">{formatRupiah(t.price)}</span> },
    { key: 'paper', header: 'Lembar', className: 'text-right', render: (t) => paperOf(t, printPrices) },
    { key: 'status', header: 'Status', render: (t) => <Badge variant={t.paymentStatus === 'SUCCESS' ? 'success' : 'neutral'} size="sm">{STATUS_LABEL[t.paymentStatus] || t.paymentStatus}</Badge> },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title={event.name}
        subtitle={`${periodLabel(event)} · ${event.branchIds.map((id) => branchNameOf(branches, id)).join(', ')}`}
        onBack={onBack}
        actions={<Btn variant="primary" icon={FiDownload} onClick={exportPdf} loading={exporting} disabled={!data}>Unduh laporan PDF</Btn>}
      />
      <div className="max-w-xs">
        <CustomListbox options={dayOptions} value={day} onChange={setDay} />
      </div>
      {error ? (
        <ErrorState title="Gagal memuat transaksi event" message={error} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : !data ? (
        <Skeleton className="h-28 w-full" />
      ) : (
        <>
          {data.truncated && (
            <p className="text-sm bg-yellow-50 border border-yellow-200 text-yellow-900 rounded-lg px-3 py-2">
              Data satu cabang pada satu hari mencapai batas 1.000 transaksi; angka bisa kurang.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <StatTile icon={FiDollarSign} label="Pendapatan" value={formatRupiah(summary.revenue)} />
            <StatTile icon={FiCamera} label="Total sesi" value={split.photoCount} hint="sesi foto berhasil" />
            <StatTile icon={FiShoppingBag} label="Transaksi berhasil" value={summary.count} hint="foto + cetak tambahan" />
            <StatTile icon={FiFileText} label="Kertas terpakai" value={summary.paper} hint={`${split.photoCount} foto + ${split.printSheets} cetak tambahan`} />
          </div>
          {!day && perDay.length > 1 && (
            <div className="space-y-2">
              <div>
                <h3 className="text-sm font-heading font-bold text-ink-900">Rincian per hari</h3>
                <p className="text-xs text-ink-500">Klik satu hari untuk melihat transaksinya.</p>
              </div>
              <DataTable
                columns={dayColumns}
                rows={perDay}
                rowKey={(p) => p.day}
                onRowClick={(p) => setDay(p.day)}
                renderCard={(p) => (
                  <button type="button" onClick={() => setDay(p.day)} className="w-full text-left p-3 cursor-pointer">
                    <p className="font-bold text-sm text-ink-900">{dayLabel(p.day)}</p>
                    <p className="text-xs text-ink-500 mt-0.5">{p.photoCount} sesi · {p.count} transaksi · {p.paper} lembar · {formatRupiah(p.revenue)}</p>
                  </button>
                )}
              />
            </div>
          )}
          {rows.length === 0 ? (
            <EmptyBlock icon={FiShoppingBag} title="Belum ada transaksi" text="Tidak ada transaksi pada cabang dan tanggal event ini." />
          ) : (
            <DataTable
              columns={columns}
              rows={rows}
              rowKey={(t) => `${t._day}-${t.id}`}
              maxHeight="32rem"
              renderCard={(t) => (
                <div className="p-3 text-sm">
                  <p className="font-bold truncate">{t.orderNumber}</p>
                  <p className="text-xs text-ink-500">{t.branchInformationName} · {TYPE_LABEL[t.type] || t.type}</p>
                  <p className="text-xs text-ink-500">{t.createdAt} · {STATUS_LABEL[t.paymentStatus] || t.paymentStatus} · {formatRupiah(t.price)}</p>
                </div>
              )}
            />
          )}
        </>
      )}
    </div>
  );
}

export default function AdminPhotoboxEvents() {
  const { open, confirm } = useModal();
  const [events, setEvents] = useState(null);
  const [branches, setBranches] = useState([]);
  const [error, setError] = useState('');
  const [stats, setStats] = useState({}); // id -> { summary } | { failed: true }
  const [selected, setSelected] = useState(null);

  const loadStats = useCallback(async (list, branchList) => {
    const printPrices = printPricesOf(branchList);
    await mapLimit(list, 2, async (ev) => {
      try {
        const { rows } = await fetchEventTransactions({ event: ev });
        setStats((s) => ({ ...s, [ev.id]: { summary: reportBreakdown(rows, [], printPrices).total } }));
      } catch {
        setStats((s) => ({ ...s, [ev.id]: { failed: true } }));
      }
    });
  }, []);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let ignore = false;
    Promise.all([listEvents(), fetchAllBranches().catch(() => [])])
      .then(([list, branchList]) => {
        if (ignore) return;
        setError('');
        setEvents(list);
        setBranches(branchList);
        loadStats(list, branchList);
      })
      .catch((err) => !ignore && setError(err?.message || 'Daftar event tidak dapat dimuat.'));
    return () => {
      ignore = true;
    };
  }, [reloadKey, loadStats]);

  const openForm = (initial) =>
    open(
      (close) => (
        <EventForm
          initial={initial}
          events={events || []}
          branches={branches}
          onCancel={close}
          onSaved={(saved) => {
            close();
            toast.success('Event disimpan');
            setStats((s) => { const { [saved.id]: _drop, ...rest } = s; return rest; });
            load();
          }}
        />
      ),
      { size: 'md' }
    );

  const remove = async (ev) => {
    const ok = await confirm({
      title: `Hapus event "${ev.name}"?`,
      message: 'Hanya data event yang dihapus. Transaksi photobox dan laporan Bagi Hasil yang sudah tersimpan tidak terpengaruh.',
      confirmText: 'Hapus event',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await deleteEvent(ev.id);
      toast.success('Event dihapus');
      load();
    } catch (err) {
      toast.error(err?.message || 'Event gagal dihapus');
    }
  };

  if (selected) return <EventDetail event={selected} branches={branches} onBack={() => setSelected(null)} />;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Event Photobox"
        subtitle="Kelompokkan transaksi per event: pilih cabang dan tanggalnya."
        actions={<Btn variant="primary" icon={FiPlus} onClick={() => openForm(null)} disabled={!events}>Event baru</Btn>}
      />
      {error ? (
        <ErrorState title="Gagal memuat event" message={error} onRetry={load} />
      ) : !events ? (
        <Skeleton className="h-32 w-full" />
      ) : events.length === 0 ? (
        <EmptyBlock icon={FiCalendar} title="Belum ada event" text="Buat event untuk melihat omzet dan kertas terpakai per event." />
      ) : (
        <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {events.map((ev) => {
            const st = stats[ev.id];
            return (
              <li key={ev.id} className="bg-white border border-line rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <button type="button" onClick={() => setSelected(ev)} className="text-left min-w-0 cursor-pointer">
                    <h3 className="font-heading font-bold text-sm text-ink-900 truncate">{ev.name}</h3>
                    <p className="text-xs text-ink-500 mt-0.5">{periodLabel(ev)}</p>
                    <p className="text-xs text-ink-500 truncate">{ev.branchIds.map((id) => branchNameOf(branches, id)).join(', ')}</p>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <IconButton icon={FiEdit2} label="Ubah event" onClick={() => openForm(ev)} />
                    <IconButton icon={FiTrash2} label="Hapus event" tone="danger" onClick={() => remove(ev)} />
                  </div>
                </div>
                <div className="flex items-end gap-3 pt-3 border-t border-line">
                <button type="button" onClick={() => setSelected(ev)} className="flex-1 min-w-0 grid grid-cols-3 gap-2 text-left cursor-pointer">
                  {[['Pendapatan', st?.summary && formatRupiah(st.summary.revenue)], ['Sesi', st?.summary?.photoCount], ['Kertas', st?.summary && `${st.summary.paper} lembar`]].map(([label, value]) => (
                    <span key={label} className="min-w-0">
                      <span className="block text-xs text-ink-500">{label}</span>
                      <span className="block text-sm font-bold text-ink-900 tabular-nums truncate">{st?.failed ? '-' : value ?? '…'}</span>
                    </span>
                  ))}
                </button>
                <Btn variant="secondary" icon={FiEye} onClick={() => setSelected(ev)} className="shrink-0">Detail</Btn>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
