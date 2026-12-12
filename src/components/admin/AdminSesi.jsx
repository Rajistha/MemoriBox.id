'use client';

import React, { useState, useEffect } from 'react';
import {
  FiPlus,
  FiMinus,
  FiExternalLink,
  FiTrash2,
  FiCamera,
  FiCopy,
  FiCheck,
  FiRefreshCw,
  FiSearch,
  FiDollarSign,
  FiUserCheck,
  FiSlash,
  FiFolder,
  FiPercent,
  FiSettings,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import { formatEvent } from '@/lib/eventModel';
import PricingConfigForm from '@/components/admin/PricingConfigForm';
import { useModal } from '@/components/ui/ModalProvider';
import { usePolling } from '@/lib/usePolling';
import { openExternal } from '@/lib/openExternal';
import { supabase } from '@/lib/supabase';
import { formatRupiah, formatDateTime, formatDate } from '@/lib/utils';
import {
  VOUCHER_PRICE,
  NO_VOUCHER_PRICE,
  PRINT_PRICE,
  SESSION_PRICE,
  eventTotal,
  voucherCount,
  paperCount,
  eventSharing,
  eventStudioNet,
  isPercentMode,
  sessionPrice,
} from '@/lib/photoSession';
import { liveUrl, crewUrl, newToken } from '@/lib/appUrls';
import { PageHeader, Btn, Field, IconButton, EmptyBlock } from '@/components/admin/PhotoboxUi';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';

export default function AdminSesi() {
  const { confirm, open } = useModal();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [events, setEvents] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [activeTab, setActiveTab] = useState('sessions'); // 'sessions' | 'crew' | 'customer'
  const [copiedKey, setCopiedKey] = useState(null);

  // Quick session input state
  const [noVoucher, setNoVoucher] = useState(false);
  const [prints, setPrints] = useState(0);

  const fetchEvents = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const { data, error } = await supabase.rpc('admin_event_list');
      if (error) throw error;
      setEvents((data || []).map(formatEvent));
    } catch (err) {
      console.warn('Sesi events fetch error:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const { data, error } = await supabase.rpc('admin_event_list');
        if (error) throw error;
        if (!ignore) setEvents((data || []).map(formatEvent));
      } catch (err) {
        console.warn('Initial load sesi events error:', err);
        if (!ignore) setLoadError(true);
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, []);

  // Sesi yang dicatat kru atau dari antrean muncul otomatis: ambil ulang sesi acara terbuka tiap 8 detik.
  usePolling(
    async () => {
      if (!selectedEvent) return;
      const id = selectedEvent.id;
      const { data } = await supabase.from('financial_events').select('sessions,income').eq('id', id).single();
      if (!data) return;
      const sessions = data.sessions || [];
      setSelectedEvent((prev) => (prev && prev.id === id ? { ...prev, sessions, income: data.income, session_count: sessions.length } : prev));
      setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, session_count: sessions.length, income: data.income } : e)));
    },
    8000,
    !!selectedEvent && !detailLoading
  );

  // Daftar tidak membawa JSON sesi; baris lengkap dimuat sekali saat acara dibuka.
  const handleEnterEvent = async (ev) => {
    setSelectedEvent(ev);
    setActiveTab('sessions');
    if (Array.isArray(ev.sessions) && ev.sessions.length > 0) return;
    setDetailLoading(true);
    try {
      const { data, error } = await supabase.from('financial_events').select('*').eq('id', ev.id).single();
      if (error) throw error;
      const fresh = { ...formatEvent(data), session_count: (data.sessions || []).length };
      setSelectedEvent((prev) => (prev && prev.id === ev.id ? fresh : prev));
      setEvents((prev) => prev.map((e) => (e.id === ev.id ? { ...e, session_count: fresh.session_count } : e)));
    } catch (err) {
      console.error('Muat sesi acara gagal:', err);
      toast.error('Gagal memuat sesi acara');
    } finally {
      setDetailLoading(false);
    }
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

  // Terapkan hasil server (sesi + pemasukan terbaru) ke state tampilan.
  const applyServerSessions = (result) => {
    const sessions = result.sessions || [];
    const patch = { sessions, income: result.income, session_count: sessions.length };
    setSelectedEvent((prev) => (prev ? { ...prev, ...patch } : prev));
    setEvents((prev) => prev.map((ev) => (ev.id === selectedEvent.id ? { ...ev, ...patch } : ev)));
  };

  // Pencatatan lewat RPC atomik: tidak menimpa sesi yang dicatat kru pada saat yang sama
  // dan otomatis menghitung ulang pemasukan serta bagi hasil.
  const handleAddSession = async () => {
    if (!selectedEvent) return;
    try {
      const { data, error } = await supabase.rpc('admin_add_session', {
        p_event_id: selectedEvent.id,
        p_id: `s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        p_no_voucher: noVoucher,
        p_prints: prints,
      });
      if (error || !data) throw error || new Error('Sesi ditolak server');
      applyServerSessions(data);
      setNoVoucher(false);
      setPrints(0);
      toast.success('Sesi foto dicatat');
    } catch (err) {
      console.error('Catat sesi gagal:', err);
      toast.error('Gagal mencatat sesi');
    }
  };

  const handleDeleteSession = async (sessionId) => {
    if (!selectedEvent) return;
    const ok = await confirm({
      title: 'Hapus sesi foto?',
      message: 'Sesi ini dihapus permanen dan omzet serta bagi hasil dihitung ulang.',
      confirmText: 'Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      const { data, error } = await supabase.rpc('admin_delete_session', {
        p_event_id: selectedEvent.id,
        p_id: sessionId,
      });
      if (error || !data) throw error || new Error('Penghapusan ditolak server');
      applyServerSessions(data);
      toast.success('Sesi dihapus');
    } catch (err) {
      console.error('Hapus sesi gagal:', err);
      toast.error('Gagal menghapus sesi');
    }
  };

  // Satu pengaturan untuk mode skema, harga, dan bagi hasil. Disimpan ke database lalu pemasukan & bagi hasil dihitung ulang.
  const savePricingConfig = async (values) => {
    const id = selectedEvent.id;
    const { error } = await supabase.from('financial_events').update(values).eq('id', id);
    if (error) throw error;
    const { error: rpcError } = await supabase.rpc('recalc_event_finance', { p_event_id: id });
    if (rpcError) throw rpcError;
    const { data, error: readError } = await supabase.from('financial_events').select('*').eq('id', id).single();
    if (readError) throw readError;
    const fresh = { ...formatEvent(data), session_count: (data.sessions || []).length };
    setSelectedEvent(fresh);
    setEvents((prev) => prev.map((e) => (e.id === id ? fresh : e)));
    toast.success('Pengaturan tersimpan');
  };

  // Form pengaturan harga kecil, jadi tampil sebagai modal (bottom sheet di layar sempit).
  // Saklar Live Album: mematikan = mengosongkan share_token (halaman live berhenti memuat data); menyalakan = token baru.
  const setLiveToken = async (value, okMessage) => {
    const id = selectedEvent.id;
    const { error } = await supabase.from('financial_events').update({ share_token: value }).eq('id', id);
    if (error) {
      toast.error('Gagal memperbarui live album: ' + (error.message || 'Error'));
      return;
    }
    setSelectedEvent((prev) => (prev ? { ...prev, share_token: value } : prev));
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, share_token: value } : e)));
    toast.success(okMessage);
  };

  const enableLive = () => setLiveToken(newToken(), 'Live album diaktifkan');

  const disableLive = async () => {
    const ok = await confirm({
      title: 'Nonaktifkan live album?',
      message: 'Halaman live untuk mitra dan pelanggan langsung berhenti menampilkan data sesi sampai diaktifkan kembali.',
      confirmText: 'Nonaktifkan',
      tone: 'danger',
    });
    if (ok) setLiveToken(null, 'Live album dinonaktifkan');
  };

  const handleOpenConfig = () => {
    if (!selectedEvent) return;
    open((close) => <PricingConfigForm event={selectedEvent} onClose={() => close()} onSave={savePricingConfig} />, { size: 'md' });
  };

  // Acara TIDAK dibuat di sini: satu-satunya pintu masuk adalah menu Jadwal (Kunci Tanggal), lalu otomatis muncul di Kas, Antrean, dan Sesi.
  const filteredEvents = events.filter((ev) =>
    ev.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // =========================================================================
  // VIEW 1: EVENT LIST (Daftar Acara Sesi)
  // =========================================================================
  if (!selectedEvent) {
    return (
      <div className="space-y-4 pb-24 lg:pb-0">
        <PageHeader
          title="Sesi Foto"
          subtitle="Pilih acara untuk mencatat sesi dan memantau pemasukan."
          actions={
            <IconButton icon={FiRefreshCw} label="Segarkan data" onClick={fetchEvents} />
          }
        />

        <Field icon={FiSearch} type="search" aria-label="Cari acara" placeholder="Cari acara..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
        ) : loadError ? (
          <ErrorState title="Gagal memuat daftar acara" onRetry={fetchEvents} />
        ) : filteredEvents.length === 0 ? (
          <EmptyBlock
            icon={FiFolder}
            title={searchQuery.trim() ? 'Acara tidak ditemukan' : 'Belum ada acara'}
            text={searchQuery.trim() ? 'Coba kata kunci lain.' : 'Acara dibuat lewat menu Jadwal (Kunci Tanggal), lalu otomatis muncul di sini.'}
          />
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredEvents.map((ev) => {
              const count = ev.session_count ?? (ev.sessions || []).length;
              const gross = eventTotal(ev);
              const paper = paperCount(ev);

              return (
                <li key={ev.id}>
                  <button
                    type="button"
                    onClick={() => handleEnterEvent(ev)}
                    className="w-full h-full text-left bg-white border border-line hover:border-yellow-500 rounded-xl p-4 transition-colors cursor-pointer flex flex-col justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-heading font-bold text-sm text-ink-900 min-w-0 truncate">{ev.name}</h3>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-yellow-50 text-yellow-800 border border-yellow-200 shrink-0">
                          {count} sesi
                        </span>
                      </div>
                      <p className="text-xs tabular-nums text-ink-500 mt-1 truncate">
                        {formatDate(ev.date)} • {ev.venue || 'Venue belum diatur'} • {paper} lembar
                      </p>
                    </div>
                    <div className="pt-3 border-t border-line flex items-center justify-between">
                      <span className="text-sm tabular-nums font-bold text-ink-900">{formatRupiah(gross)}</span>
                      <span className="text-xs font-bold text-yellow-800">Kelola sesi</span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: EVENT WORKSPACE (Masuk ke Acara - SnapHub Style)
  // =========================================================================
  const liveOn = Boolean(selectedEvent.share_token);
  const liveCustomerUrl = liveOn ? liveUrl(selectedEvent) : '';
  const crewInputUrl = crewUrl(selectedEvent);

  const isPercent = isPercentMode(selectedEvent);
  const grossTotal = eventTotal(selectedEvent);
  const totalVouchers = voucherCount(selectedEvent);
  const totalPaper = paperCount(selectedEvent);
  const partnerShareAmount = eventSharing(selectedEvent);
  const studioShareAmount = grossTotal - partnerShareAmount;

  const voucherPrice = selectedEvent.voucher_price || VOUCHER_PRICE;
  const noVoucherPrice = selectedEvent.no_voucher_price || NO_VOUCHER_PRICE;
  const sessionPriceVal = selectedEvent.session_price || SESSION_PRICE;
  const printPrice = selectedEvent.print_price || PRINT_PRICE;
  const calculatedSessionPrice = isPercent
    ? sessionPriceVal + prints * printPrice
    : (noVoucher ? noVoucherPrice : voucherPrice) + prints * printPrice;

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader
        title={selectedEvent.name}
        subtitle={`${formatDate(selectedEvent.date)}${liveOn ? ` • Token: ${selectedEvent.share_token}` : ' • Live album nonaktif'}`}
        onBack={() => setSelectedEvent(null)}
        actions={
          <>
            <IconButton icon={FiSettings} label="Pengaturan harga dan bagi hasil" onClick={handleOpenConfig} />
            <Btn variant="primary" icon={FiCamera} onClick={() => openExternal(liveCustomerUrl)} disabled={!liveOn} className="shrink-0">Live Customer</Btn>
            <Btn variant="secondary" icon={FiUserCheck} onClick={() => openExternal(crewInputUrl)} className="shrink-0">Kru Input</Btn>
          </>
        }
      />

      {/* Tab di dalam acara: Catat Sesi | Session Kru | Live Customer */}
      <div className="flex items-center gap-1 border-b border-line overflow-x-auto" role="tablist">
        {[
          { id: 'sessions', label: 'Catat & Riwayat Sesi' },
          { id: 'crew', label: 'Session Kru' },
          { id: 'customer', label: 'Live Customer' },
        ].map((t) => (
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

      {/* TAB 1: CATAT & RIWAYAT SESI */}
      {activeTab === 'sessions' && (
        <div className="space-y-6">
          {/* 4 Financial Metric Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-line rounded-xl p-4">
              <span className="text-xs font-semibold text-ink-500">Total Sesi</span>
              <p className="font-heading font-bold text-2xl text-ink-900 mt-1 tabular-nums">
                {(selectedEvent.sessions || []).length}
              </p>
              <span className="text-xs tabular-nums text-ink-500">
                {totalVouchers} Voucher
              </span>
            </div>

            <div className="bg-white border border-line rounded-xl p-4">
              <span className="text-xs font-semibold text-ink-500">Kertas Terpakai</span>
              <p className="font-heading font-bold text-2xl text-ink-900 mt-1 tabular-nums">
                {totalPaper}
              </p>
              <span className="text-xs tabular-nums text-ink-500">lembar cetak</span>
            </div>

            <div className="bg-white border border-line rounded-xl p-4">
              <span className="text-xs font-semibold text-ink-500">Omzet Kotor</span>
              <p className="font-heading font-bold text-2xl text-ink-900 mt-1 tabular-nums">
                {formatRupiah(grossTotal)}
              </p>
            </div>

            <div className="bg-white border border-line rounded-xl p-4">
              <span className="text-xs font-semibold text-ink-500">Bagi Hasil Mitra</span>
              <p className="font-heading font-bold text-2xl text-amber-700 mt-1 tabular-nums">
                {formatRupiah(partnerShareAmount)}
              </p>
            </div>

            <div className="bg-white border border-line rounded-xl p-4">
              <span className="text-xs font-semibold text-ink-500">Pendapatan Bersih Memoribox</span>
              <p className="font-heading font-bold text-2xl text-emerald-600 mt-1 tabular-nums">
                {formatRupiah(studioShareAmount)}
              </p>
            </div>
          </div>

          {/* Quick Input Bar - Crew Style (No Checkbox) */}
          <div className="bg-white border border-line rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-line">
              <div>
                <h3 className="font-heading font-bold text-sm text-ink-900">
                  Input Sesi Foto
                </h3>
              </div>
            </div>

            {/* Custom Input Configuration */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              {/* Toggle Sesi / Base Price Display */}
              {isPercent ? (
                <div className="md:col-span-5 flex items-center justify-between bg-bg border border-line rounded-xl px-3.5 py-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-ink-500 font-medium">Tarif Sesi:</span>
                    <span className="text-xs font-bold tabular-nums text-ink-900 bg-white px-2 py-0.5 rounded border border-line">
                      {formatRupiah(sessionPriceVal)}
                    </span>
                  </div>
                  <span className="text-xs text-amber-700 font-semibold tabular-nums">
                    Mitra {selectedEvent.share_percent || 20}%
                  </span>
                </div>
              ) : (
                <div className="md:col-span-5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNoVoucher(false)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                      !noVoucher
                        ? 'bg-yellow-400 text-ink-900 border-yellow-500'
                        : 'bg-bg text-ink-700 border-line hover:bg-yellow-50'
                    }`}
                  >
                    Voucher ({formatRupiah(voucherPrice)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setNoVoucher(true)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                      noVoucher
                        ? 'bg-ink-900 text-white border-slate-900'
                        : 'bg-bg text-ink-700 border-line hover:bg-yellow-50'
                    }`}
                  >
                    Non-Voucher ({formatRupiah(noVoucherPrice)})
                  </button>
                </div>
              )}

              {/* Extra Cetak Stepper */}
              <div className="md:col-span-4 flex items-center justify-between bg-bg border border-line rounded-xl px-3 py-1.5">
                <div>
                  <span className="text-xs font-bold text-ink-700 block">Ekstra Cetak</span>
                  <span className="text-xs text-ink-500 tabular-nums">
                    +{formatRupiah(printPrice)} / lembar
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPrints((p) => Math.max(0, p - 1))}
                    className="w-7 h-7 rounded-lg bg-white border border-line text-ink-700 font-bold flex items-center justify-center hover:bg-yellow-50 cursor-pointer"
                  >
                    <FiMinus size={13} />
                  </button>
                  <span className="w-5 text-center text-xs font-bold text-ink-900 tabular-nums">
                    {prints}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPrints((p) => p + 1)}
                    className="w-7 h-7 rounded-lg bg-white border border-line text-ink-700 font-bold flex items-center justify-center hover:bg-yellow-50 cursor-pointer"
                  >
                    <FiPlus size={13} />
                  </button>
                </div>
              </div>

              {/* Submit Button */}
              <div className="md:col-span-3">
                <Btn variant="primary" icon={FiPlus} onClick={handleAddSession} className="w-full">Catat Sesi ({formatRupiah(calculatedSessionPrice)})</Btn>
              </div>
            </div>
          </div>

          {/* Sessions Table */}
          <div className="bg-white border border-line rounded-xl overflow-hidden">
            <div className="p-4 border-b border-line flex items-center justify-between">
              <h3 className="font-heading font-bold text-sm text-ink-900">
                Riwayat Sesi Terdata ({selectedEvent.sessions?.length || 0})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-line bg-bg text-ink-700 font-bold">
                    <th className="py-3 px-4 w-12 text-center">No</th>
                    <th className="py-3 px-4">Waktu</th>
                    <th className="py-3 px-4">Tipe Sesi</th>
                    <th className="py-3 px-4 text-center">Extra Cetak</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(!selectedEvent.sessions || selectedEvent.sessions.length === 0) ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-xs text-ink-500">
                        {detailLoading ? 'Memuat sesi...' : 'Belum ada sesi foto yang tercatat.'}
                      </td>
                    </tr>
                  ) : (
                    selectedEvent.sessions.map((sess, idx) => (
                      <tr key={sess.id} className="hover:bg-bg/60 transition">
                        <td className="py-3 px-4 text-center tabular-nums text-ink-500">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4 tabular-nums text-ink-700">
                          {formatDateTime(sess.created_at)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                                isPercent
                                  ? 'bg-amber-100 text-amber-900 border border-amber-200'
                                  : sess.no_voucher
                                  ? 'bg-yellow-50 text-ink-700 border border-ink-300'
                                  : 'bg-yellow-100 text-yellow-800 border border-yellow-200'
                              }`}
                            >
                              {isPercent ? 'Sesi Foto' : sess.no_voucher ? 'Non-Voucher' : 'Voucher'}
                            </span>
                            {sess.queue_number && (
                              <span className="px-1.5 py-0.5 rounded-md text-xs tabular-nums font-bold bg-yellow-50 text-yellow-800 border border-yellow-200">
                                Antrean {sess.queue_number}
                              </span>
                            )}
                            {sess.customer_name && (
                              <span className="text-xs text-ink-500 font-medium">
                                ({sess.customer_name})
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center tabular-nums font-bold text-ink-700">
                          {sess.prints > 0 ? `+${sess.prints} lembar` : '-'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteSession(sess.id)}
                            className="size-11 inline-flex items-center justify-center text-ink-500 hover:text-red-600 hover:bg-red-50 rounded-xl transition cursor-pointer"
                            aria-label="Hapus sesi"
                          >
                            <FiTrash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SESSION KRU */}
      {activeTab === 'crew' && (
        <div className="space-y-6">
          <div className="bg-white border border-line rounded-xl p-6 space-y-5">
            <h3 className="font-heading font-bold text-base text-ink-900 pb-3 border-b border-line">
              Session Kru Fotografer & Operator
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-bg border border-line rounded-xl space-y-2">
                <span className="text-xs font-semibold text-ink-500">Token Session Kru</span>
                <p className="tabular-nums font-bold text-lg text-ink-900">
                  {selectedEvent.crew_token}
                </p>
                <p className="text-xs text-ink-500">
                  Kru dapat menggunakan token ini untuk login di tablet photobooth atau HP kru tanpa akun admin.
                </p>
              </div>

              <div className="p-4 bg-bg border border-line rounded-xl space-y-2">
                <span className="text-xs font-semibold text-ink-500">Tautan Kru Input Foto</span>
                <p className="tabular-nums text-xs text-ink-700 truncate">
                  {crewInputUrl}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <Btn variant="secondary" icon={FiCopy} onClick={() => handleCopy(crewInputUrl, 'crew_input')} className="shrink-0">Salin Link Kru</Btn>
                  <Btn variant="primary" icon={FiExternalLink} onClick={() => openExternal(crewInputUrl)} className="shrink-0">Buka Kru Input</Btn>
                </div>
              </div>
            </div>

            {/* Skema Harga MoU */}
            <div className="pt-4 border-t border-line space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-heading font-bold text-sm text-ink-900">
                  Skema Harga & Bagi Hasil ({isPercent ? 'Mode Persentase' : 'Mode Voucher'})
                </h4>
                <Btn variant="secondary" icon={FiSettings} onClick={handleOpenConfig} className="shrink-0">Ubah</Btn>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {isPercent ? (
                  <>
                    <div className="p-3 bg-bg rounded-xl border border-line">
                      <span className="text-ink-500 block">Tarif per Sesi</span>
                      <span className="tabular-nums font-bold text-ink-900 text-sm mt-0.5 block">
                        {formatRupiah(sessionPriceVal)}
                      </span>
                    </div>
                    <div className="p-3 bg-bg rounded-xl border border-line">
                      <span className="text-ink-500 block">Biaya Cetak Tambahan</span>
                      <span className="tabular-nums font-bold text-ink-900 text-sm mt-0.5 block">
                        {formatRupiah(printPrice)}
                      </span>
                    </div>
                    <div className="p-3 bg-bg rounded-xl border border-line">
                      <span className="text-ink-500 block">Bagi Hasil Mitra</span>
                      <span className="tabular-nums font-bold text-amber-700 text-sm mt-0.5 block">
                        {selectedEvent.share_percent || 0}% dari Omzet
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="p-3 bg-bg rounded-xl border border-line">
                      <span className="text-ink-500 block">Harga Voucher</span>
                      <span className="tabular-nums font-bold text-ink-900 text-sm mt-0.5 block">
                        {formatRupiah(selectedEvent.voucher_price)}
                      </span>
                    </div>
                    <div className="p-3 bg-bg rounded-xl border border-line">
                      <span className="text-ink-500 block">Non-Voucher</span>
                      <span className="tabular-nums font-bold text-ink-900 text-sm mt-0.5 block">
                        {formatRupiah(selectedEvent.no_voucher_price)}
                      </span>
                    </div>
                    <div className="p-3 bg-bg rounded-xl border border-line">
                      <span className="text-ink-500 block">Biaya Cetak Tambahan</span>
                      <span className="tabular-nums font-bold text-ink-900 text-sm mt-0.5 block">
                        {formatRupiah(selectedEvent.print_price)}
                      </span>
                    </div>
                    <div className="p-3 bg-bg rounded-xl border border-line flex flex-col justify-between">
                      <div>
                        <span className="text-ink-500 block">Bagi Hasil Mitra</span>
                        <span className="tabular-nums font-bold text-amber-700 text-sm mt-0.5 block">
                          {formatRupiah(selectedEvent.share_per_voucher)} /voucher
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LIVE CUSTOMER */}
      {activeTab === 'customer' && (
        <div className="space-y-6">
          <div className="bg-white border border-line rounded-xl p-6 space-y-5">
            <h3 className="font-heading font-bold text-base text-ink-900 pb-3 border-b border-line">
              Live Album Customer & Countdown
            </h3>

            <div className="p-4 bg-bg border border-line rounded-xl space-y-2">
              <span className="text-xs font-semibold text-ink-500">Tautan Live Album Tamu</span>
              {liveOn ? (
                <>
                  <p className="tabular-nums text-xs text-ink-700 truncate">{liveCustomerUrl}</p>
                  <div className="flex items-center gap-2 pt-2 overflow-x-auto">
                    <Btn variant="secondary" icon={FiCopy} onClick={() => handleCopy(liveCustomerUrl, 'live_album')} className="shrink-0">Salin Link Tamu</Btn>
                    <Btn variant="primary" icon={FiExternalLink} onClick={() => openExternal(liveCustomerUrl)} className="shrink-0">Buka Live Tamu</Btn>
                    <Btn variant="secondary" icon={FiSlash} onClick={disableLive} className="shrink-0 text-red-700!">Nonaktifkan</Btn>
                  </div>
                </>
              ) : (
                <div className="pt-1">
                  <p className="text-xs font-semibold text-amber-800 mb-2">Live album sedang nonaktif. Tamu yang membuka tautannya melihat pesan bahwa live dimatikan.</p>
                  <Btn variant="primary" icon={FiCamera} onClick={enableLive}>Aktifkan Live Album</Btn>
                </div>
              )}
            </div>

            {selectedEvent.drive_url && (
              <div className="p-4 bg-yellow-50/60 border border-yellow-200 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-yellow-800 block">Folder Google Drive / Cloud Album</span>
                  <p className="tabular-nums text-xs text-ink-700 truncate mt-0.5">
                    {selectedEvent.drive_url}
                  </p>
                </div>
                <Btn variant="primary" icon={FiExternalLink} onClick={() => openExternal(selectedEvent.drive_url)} className="shrink-0 ml-3">Buka Folder</Btn>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
