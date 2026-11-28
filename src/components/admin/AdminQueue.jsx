'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FiPlus,
  FiExternalLink,
  FiTv,
  FiUserCheck,
  FiCopy,
  FiCheck,
  FiUsers,
  FiRefreshCw,
  FiSearch,
  FiCalendar,
  FiSettings,
  FiCamera,
  FiDollarSign,
  FiPercent,
  FiChevronRight,
  FiRotateCcw,
  FiSlash,
} from 'react-icons/fi';
import { SiWhatsapp } from 'react-icons/si';
import toast from 'react-hot-toast';
import { formatEvent } from '@/lib/eventModel';
import PricingConfigForm from '@/components/admin/PricingConfigForm';
import QueueConsole from '@/components/queue/QueueConsole';
import { useModal } from '@/components/ui/ModalProvider';
import { usePolling } from '@/lib/usePolling';
import { openExternal } from '@/lib/openExternal';
import { supabase } from '@/lib/supabase';
import { queueGuestUrl, queueDisplayUrl, queueCrewUrl, queueQrUrl, liveUrl, daysUntil, todayString, newToken, MONTHS } from '@/lib/appUrls';
import { formatDate, formatRupiah } from '@/lib/utils';
import { PageHeader, Section, StatTile, Btn, Field, IconButton, EmptyBlock } from '@/components/admin/PhotoboxUi';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { eventTotal, voucherCount, eventSharing, eventStudioNet, isPercentMode } from '@/lib/photoSession';

// Kolom ringan untuk daftar acara (tanpa JSON sesi yang besar); baris lengkap dimuat saat acara dibuka.
const LIST_COLUMNS =
  'id,name,date,venue,queue_token,queue_slug,queue_crew_token,share_token,crew_token,pricing_mode,voucher_price,no_voucher_price,session_price,print_price,share_per_voucher,share_percent';

const TABS = [
  { id: 'queue', label: 'Kontrol Antrean' },
  { id: 'access', label: 'Tautan & Akses' },
];

export default function AdminQueue() {
  const { confirm, open } = useModal();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState(null);

  const [selectedEvent, setSelectedEvent] = useState(null);
  const [activeTab, setActiveTab] = useState('queue');

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const { data, error } = await supabase
        .from('financial_events')
        .select(LIST_COLUMNS)
        .order('date', { ascending: false });
      if (error) throw error;
      setEvents((data || []).map(formatEvent));
    } catch (err) {
      console.warn('Queue events fetch error:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      await fetchEvents();
    };
    init();
  }, [fetchEvents]);

  // Muat baris lengkap (termasuk sesi) agar kartu keuangan akurat; dipanggil saat masuk acara dan tiap sesi tercatat.
  const reloadSelected = useCallback(async (id) => {
    const { data, error } = await supabase.from('financial_events').select('*').eq('id', id).single();
    if (error || !data) return null;
    const fresh = formatEvent(data);
    setSelectedEvent((prev) => (prev && prev.id === id ? fresh : prev));
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, ...fresh, sessions: undefined } : e)));
    return fresh;
  }, []);

  // Kartu keuangan ikut berubah saat kru menyelesaikan tamu dari terminal mereka (tidak hanya dari panel ini).
  usePolling(() => selectedEvent && reloadSelected(selectedEvent.id), 8000, !!selectedEvent);

  const handleEnterEvent = (ev) => {
    setSelectedEvent(ev);
    setActiveTab('queue');
    reloadSelected(ev.id);
  };

  const handleCopy = async (url, key) => {
    const full = url.startsWith('http') ? url : `${window.location.origin}${url}`;
    try {
      await navigator.clipboard.writeText(full);
      setCopiedKey(key);
      toast.success('Tautan disalin');
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast.error('Gagal menyalin tautan');
    }
  };

  // Ubah token akses di database lalu sinkronkan ke state. Tautan lama langsung tidak berlaku.
  const updateToken = async (patch, okMessage) => {
    const id = selectedEvent.id;
    const { error } = await supabase.from('financial_events').update(patch).eq('id', id);
    if (error) {
      toast.error('Gagal memperbarui tautan: ' + (error.message || 'Error'));
      return false;
    }
    setSelectedEvent((prev) => (prev ? { ...prev, ...patch } : prev));
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    toast.success(okMessage);
    return true;
  };

  const enableCrewLink = () => updateToken({ queue_crew_token: newToken() }, 'Link kru diaktifkan');

  const regenerateCrewLink = async () => {
    const ok = await confirm({
      title: 'Buat ulang link kru?',
      message: 'Link kru yang sudah dibagikan langsung tidak berlaku. Kirim link baru ke kru booth.',
      confirmText: 'Buat ulang',
    });
    if (ok) updateToken({ queue_crew_token: newToken() }, 'Link kru baru dibuat');
  };

  const disableCrewLink = async () => {
    const ok = await confirm({
      title: 'Nonaktifkan link kru?',
      message: 'Kru tidak bisa lagi membuka terminal sampai link diaktifkan kembali. Panel admin ini tetap berfungsi.',
      confirmText: 'Nonaktifkan',
      tone: 'danger',
    });
    if (ok) updateToken({ queue_crew_token: null }, 'Link kru dinonaktifkan');
  };

  // Live Album Publik: mematikan = mengosongkan share_token (halaman live berhenti memuat data); menyalakan = token baru.
  const enableLiveAlbum = () => updateToken({ share_token: newToken() }, 'Live album diaktifkan');

  const disableLiveAlbum = async () => {
    const ok = await confirm({
      title: 'Nonaktifkan live album?',
      message: 'Halaman live untuk mitra dan pelanggan langsung berhenti menampilkan data sesi sampai diaktifkan kembali.',
      confirmText: 'Nonaktifkan',
      tone: 'danger',
    });
    if (ok) updateToken({ share_token: null }, 'Live album dinonaktifkan');
  };

  const regenerateGuestLink = async () => {
    const ok = await confirm({
      title: 'Buat ulang link antrean tamu?',
      message: 'QR dan link tamu yang sudah dibagikan tidak berlaku lagi. Cetak ulang atau bagikan QR yang baru.',
      confirmText: 'Buat ulang',
      tone: 'danger',
    });
    if (ok) updateToken({ queue_token: newToken() }, 'Link tamu baru dibuat. QR lama tidak berlaku.');
  };

  // Bagikan tautan lewat WhatsApp (pengguna memilih kontak/grup sendiri di aplikasi WhatsApp).
  const shareWhatsApp = (label, url) => {
    const full = url.startsWith('http') ? url : `${window.location.origin}${url}`;
    const text = `${label} ${selectedEvent?.name || ''}\n${full}`.trim();
    openExternal(`https://wa.me/?text=${encodeURIComponent(text)}`);
  };

  // Satu pengaturan untuk mode skema, harga, dan bagi hasil. Disimpan ke database lalu pemasukan & bagi hasil dihitung ulang.
  const savePricingConfig = async (values) => {
    const id = selectedEvent.id;
    const { error } = await supabase.from('financial_events').update(values).eq('id', id);
    if (error) throw error;
    const { error: rpcError } = await supabase.rpc('recalc_event_finance', { p_event_id: id });
    if (rpcError) throw rpcError;
    const fresh = await reloadSelected(id);
    if (!fresh) throw new Error('Gagal memuat ulang acara');
    toast.success('Pengaturan tersimpan');
  };

  // Form pengaturan harga kecil, jadi tampil sebagai modal (bottom sheet di layar sempit).
  const handleOpenConfig = () => {
    if (!selectedEvent) return;
    open((close) => <PricingConfigForm event={selectedEvent} onClose={() => close()} onSave={savePricingConfig} />, { size: 'md' });
  };

  // Acara TIDAK dibuat di sini: satu-satunya pintu masuk adalah menu Jadwal (Kunci Tanggal), lalu otomatis muncul di Kas, Antrean, dan Sesi.
  const today = todayString();
  const eventGroups = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    const filtered = events.filter((ev) => (ev.name || '').toLowerCase().includes(needle));
    return [
      {
        key: 'upcoming',
        title: 'Akan datang',
        dim: false,
        list: filtered.filter((e) => (e.date || '') >= today).sort((a, b) => (a.date || '').localeCompare(b.date || '')),
      },
      {
        key: 'past',
        title: 'Sudah lewat',
        dim: true,
        list: filtered.filter((e) => (e.date || '') < today).sort((a, b) => (b.date || '').localeCompare(a.date || '')),
      },
    ];
  }, [events, searchQuery, today]);

  // =========================================================================
  // VIEW 1: DAFTAR ACARA (dikelompokkan Akan datang / Sudah lewat)
  // =========================================================================
  if (!selectedEvent) {
    const hasAny = eventGroups.some((g) => g.list.length > 0);
    return (
      <div className="space-y-4 pb-24 lg:pb-0">
        <PageHeader
          title="Antrean"
          subtitle="Pilih acara untuk mengelola antrean tamu secara langsung."
          actions={
            <IconButton icon={FiRefreshCw} label="Segarkan data" onClick={fetchEvents} />
          }
        />

        <Field icon={FiSearch} type="search" aria-label="Cari acara" placeholder="Cari acara..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />

        {loading ? (
          <div className="space-y-2" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        ) : loadError ? (
          <ErrorState title="Gagal memuat daftar acara" onRetry={fetchEvents} />
        ) : !hasAny ? (
          <EmptyBlock
            icon={FiCalendar}
            title={events.length === 0 ? 'Belum ada acara' : 'Acara tidak ditemukan'}
            text={events.length === 0 ? 'Acara dibuat lewat menu Jadwal (Kunci Tanggal), lalu otomatis muncul di sini.' : 'Coba kata kunci lain.'}
          />
        ) : (
          eventGroups.map(
            (group) =>
              group.list.length > 0 && (
                <section key={group.key} className="space-y-2">
                  <h3 className="text-xs font-bold text-ink-500 uppercase tracking-wide px-1">
                    {group.title} · {group.list.length}
                  </h3>
                  <ul className="bg-white border border-line rounded-xl divide-y divide-line overflow-hidden">
                    {group.list.map((ev) => {
                      const d = ev.date && !group.dim ? daysUntil(ev.date, today) : null;
                      return (
                        <li key={ev.id}>
                          <button
                            type="button"
                            onClick={() => handleEnterEvent(ev)}
                            className="w-full min-h-16 flex items-center gap-4 text-left px-4 py-3 hover:bg-yellow-50/40 transition-colors cursor-pointer"
                          >
                            <div className="w-11 shrink-0 text-center leading-none">
                              <div className="text-lg font-bold tabular-nums text-ink-900">{ev.date ? Number(ev.date.slice(8, 10)) : '–'}</div>
                              <div className="text-xs text-ink-500 mt-1">{ev.date ? MONTHS[Number(ev.date.slice(5, 7)) - 1] : ''}</div>
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className={`text-sm font-bold truncate ${group.dim ? 'text-ink-500' : 'text-ink-900'}`}>{ev.name}</p>
                              <p className="text-xs text-ink-500 truncate">
                                {d !== null && (d === 0 ? 'Hari ini' : d === 1 ? 'Besok' : `${d} hari lagi`)}
                                {d !== null && ev.venue ? ' • ' : ''}
                                {ev.venue || (d === null ? 'Venue belum diatur' : '')}
                              </p>
                            </div>
                            <FiChevronRight className="text-ink-300 shrink-0" aria-hidden="true" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )
          )
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: RUANG KERJA ACARA
  // =========================================================================
  const tvUrl = queueDisplayUrl(selectedEvent);
  const qrUrl = queueQrUrl(selectedEvent);
  const guestUrl = queueGuestUrl(selectedEvent);
  // queueCrewUrl akan jatuh ke token lain bila token kru kosong, jadi tautan hanya dibuat saat token kru ada.
  const crewUrlLink = selectedEvent.queue_crew_token ? queueCrewUrl(selectedEvent) : '';
  const liveCustomerUrl = selectedEvent.share_token ? liveUrl(selectedEvent) : '';

  const quickLinks = [
    { key: 'tv', label: 'Layar TV', icon: <FiTv size={14} />, url: tvUrl },
    { key: 'qr', label: 'Kios QR', icon: <FiUsers size={14} />, url: qrUrl },
    { key: 'guest', label: 'Tiket Tamu', icon: <FiCopy size={14} />, url: guestUrl },
    { key: 'crew', label: 'Terminal Kru', icon: <FiUserCheck size={14} />, url: crewUrlLink },
  ].filter((l) => l.url);

  const percentMode = isPercentMode(selectedEvent);
  const sessionCount = (selectedEvent.sessions || []).length;

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader
        title={selectedEvent.name}
        subtitle={formatDate(selectedEvent.date)}
        onBack={() => setSelectedEvent(null)}
        actions={<IconButton icon={FiSettings} label="Pengaturan harga dan bagi hasil" onClick={handleOpenConfig} />}
      />

      {/* Akses cepat: satu baris yang bisa digeser, tiap kartu = salin + buka */}
      <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
        {quickLinks.map((l) => (
          <div key={l.key} className="shrink-0 min-w-50 flex-1 p-2 pl-3 bg-white border border-line rounded-xl flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="size-8 rounded-lg bg-yellow-100 text-yellow-800 flex items-center justify-center shrink-0">{l.icon}</span>
              <span className="text-xs font-bold text-ink-900 truncate">{l.label}</span>
            </div>
            <div className="flex items-center shrink-0">
              <IconButton icon={copiedKey === l.key ? FiCheck : FiCopy} label={`Salin tautan ${l.label}`} onClick={() => handleCopy(l.url, l.key)} />
              <IconButton icon={FiExternalLink} label={`Buka ${l.label}`} onClick={() => openExternal(l.url)} />
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-1 border-b border-line overflow-x-auto" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            onClick={() => setActiveTab(t.id)}
            className={`shrink-0 min-h-10 px-4 -mb-px border-b-2 text-sm font-bold transition cursor-pointer ${
              activeTab === t.id ? 'border-yellow-500 text-ink-900' : 'border-transparent text-ink-500 hover:text-ink-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'queue' && (
        <div className="space-y-4">
          {/* Admin memakai 'admin:<id>' (hanya sah untuk user login) sehingga tidak bergantung pada link kru. */}
          <QueueConsole key={selectedEvent.id} token={`admin:${selectedEvent.id}`} onSessionsChanged={() => reloadSelected(selectedEvent.id)} />

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatTile icon={FiCamera} label="Total sesi foto" value={sessionCount} hint={`${voucherCount(selectedEvent)} voucher terpakai`} />
            <StatTile icon={FiDollarSign} label="Omzet kotor sesi" value={formatRupiah(eventTotal(selectedEvent))} hint="Semua sesi terdata" />
            <StatTile
              icon={FiPercent}
              label="Bagi hasil mitra"
              value={formatRupiah(eventSharing(selectedEvent))}
              hint={percentMode ? `${selectedEvent.share_percent || 20}% dari omzet kotor` : `@${formatRupiah(selectedEvent.share_per_voucher || 0)} / voucher`}
            />
            <StatTile icon={FiDollarSign} label="Laba bersih" value={formatRupiah(eventStudioNet(selectedEvent))} hint="Omzet dikurangi bagi hasil" />
          </div>
        </div>
      )}

      {activeTab === 'access' && (
        <Section title="Tautan & Akses Acara" description="Bagikan tautan ke tamu, kru, dan mitra.">
          <div className="space-y-3">
            {[
              {
                key: 'guest_tab',
                label: 'Antrean Tamu (QR)',
                hint: 'Dibagikan ke tamu lewat QR di TV atau tablet.',
                url: guestUrl,
                wa: 'Ambil nomor antrean photobooth:',
                actions: [{ key: 'regen', label: 'Buat ulang', icon: FiRotateCcw, onClick: regenerateGuestLink }],
              },
              {
                key: 'crew_tab',
                label: 'Terminal Kru (tanpa login)',
                hint: 'Kru memanggil antrean dan mengatur cetak dari HP. Kirim ke WhatsApp kru booth.',
                url: crewUrlLink,
                wa: 'Terminal kru antrean:',
                actions: [
                  { key: 'regen', label: 'Buat ulang', icon: FiRotateCcw, onClick: regenerateCrewLink },
                  { key: 'off', label: 'Nonaktifkan', icon: FiSlash, onClick: disableCrewLink, danger: true },
                ],
                emptyAction: { label: 'Aktifkan Link Kru', onClick: enableCrewLink },
              },
              {
                key: 'live_tab',
                label: 'Live Album Publik',
                hint: 'Untuk mitra/pelanggan memantau sesi.',
                url: liveCustomerUrl,
                wa: 'Pantau sesi foto live:',
                actions: [{ key: 'off', label: 'Nonaktifkan', icon: FiSlash, onClick: disableLiveAlbum, danger: true }],
                emptyAction: { label: 'Aktifkan Live Album', onClick: enableLiveAlbum },
                emptyText: 'Live album sedang nonaktif.',
              },
            ].map((row) => (
              <div key={row.key} className="p-4 bg-bg border border-line rounded-xl space-y-2">
                <p className="text-sm font-bold text-ink-900">{row.label}</p>
                <p className="text-xs text-ink-500">{row.hint}</p>
                {row.url ? (
                  <>
                    <p className="tabular-nums text-xs text-ink-700 truncate">{row.url}</p>
                    <div className="flex items-center gap-2 pt-1 overflow-x-auto">
                      <Btn variant="secondary" icon={FiCopy} onClick={() => handleCopy(row.url, row.key)} className="shrink-0">Salin</Btn>
                      <Btn variant="secondary" icon={SiWhatsapp} onClick={() => shareWhatsApp(row.wa, row.url)} className="shrink-0">WhatsApp</Btn>
                      <Btn variant="primary" icon={FiExternalLink} onClick={() => openExternal(row.url)} className="shrink-0">Buka</Btn>
                      {row.actions.map((act) => (
                        <Btn key={act.key} variant="secondary" icon={act.icon} onClick={act.onClick} className={`shrink-0 ${act.danger ? 'text-red-700!' : ''}`}>
                          {act.label}
                        </Btn>
                      ))}
                    </div>
                  </>
                ) : (
                  row.emptyAction && (
                    <div className="pt-1">
                      <p className="text-xs font-semibold text-amber-800 mb-2">{row.emptyText || 'Link kru sedang nonaktif.'}</p>
                      <Btn variant="primary" icon={FiPlus} onClick={row.emptyAction.onClick}>{row.emptyAction.label}</Btn>
                    </div>
                  )
                )}
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
