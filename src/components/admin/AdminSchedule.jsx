'use client';

import React, { useState, useEffect } from 'react';
import { FiCalendar, FiTrash2, FiPlus, FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import toast from 'react-hot-toast';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { supabase } from '@/lib/supabase';
import { useModal } from '@/components/ui/ModalProvider';
import { formatDate, toYmd, todayYmd } from '@/lib/utils';
import { PageHeader, Section, Btn, Field, IconButton, DateInput, EmptyBlock, FormActions, FormError } from '@/components/admin/PhotoboxUi';

const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

/** Modal kecil untuk mengunci satu tanggal sebagai booked. Database otomatis membuat acara terkait (Kas, Antrean, Sesi) lewat trigger. */
function ScheduleForm({ initialDate, taken, onClose, onSaved }) {
  const [date, setDate] = useState(initialDate);
  const [name, setName] = useState('');
  const [venue, setVenue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!date) return setError('Tanggal wajib dipilih.');
    if (!name.trim()) return setError('Nama acara atau klien wajib diisi.');
    if (taken.has(date)) return setError(`Tanggal ${formatDate(date)} sudah dikunci.`);
    setError('');
    setBusy(true);
    try {
      const { data, error: insertError } = await supabase.from('booked_dates').insert([{ date, event_name: name.trim() }]).select().single();
      if (insertError) throw insertError;

      // Venue disimpan di acara yang dibuat otomatis oleh database (tautannya baru terisi setelah trigger berjalan).
      if (venue.trim()) {
        try {
          const { data: link } = await supabase.from('booked_dates').select('event_id').eq('id', data.id).single();
          if (!link?.event_id) throw new Error('Acara belum tertaut');
          const { error: venueError } = await supabase.from('financial_events').update({ venue: venue.trim() }).eq('id', link.event_id);
          if (venueError) throw venueError;
        } catch (venueErr) {
          console.error('Simpan venue gagal:', venueErr);
          toast.error('Jadwal terkunci, tetapi venue gagal disimpan.');
        }
      }

      toast.success(`"${name.trim()}" pada ${formatDate(date)} dikunci. Acara otomatis muncul di Kas, Antrean, dan Sesi.`, { duration: 5000 });
      onSaved({ id: data.id, date: data.date, eventName: data.event_name });
      onClose();
    } catch (err) {
      console.error('Simpan jadwal gagal:', err);
      setError(err?.message || 'Gagal menyimpan jadwal.');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h3 className="font-heading font-bold text-lg text-ink-900">Kunci Jadwal</h3>
        <p className="text-xs text-ink-500 mt-0.5">Tanggal yang dikunci tampil sebagai booked di situs publik.</p>
      </div>
      <FormError error={error} />
      <DateInput inline label="Tanggal *" value={date} onChange={setDate} />
      <Field label="Nama acara / klien *" value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Wedding Cindy & Arya" autoFocus />
      <Field label="Lokasi / venue (opsional)" value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="Contoh: Gedung Serbaguna, Jakarta" />
      <div className="flex items-center justify-end gap-2 pt-1">
        <FormActions onCancel={onClose} busy={busy} saveLabel="Simpan jadwal" />
      </div>
    </form>
  );
}

export function AdminSchedule() {
  const { confirm, open, notify } = useModal();
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [activeTab, setActiveTab] = useState('upcoming'); // 'upcoming' | 'past'

  // Bulan yang ditampilkan di kalender mini
  const [viewDate, setViewDate] = useState(() => new Date());
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayIndex = new Date(year, month, 1).getDay();

  const fetchSchedules = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const { data, error } = await supabase.from('booked_dates').select('*').order('date', { ascending: true });
      if (error) throw error;
      setSchedules((data || []).map((item) => ({ id: item.id, date: item.date, eventName: item.event_name || 'Event Booked', eventId: item.event_id || null })));
    } catch (err) {
      console.error('Gagal memuat jadwal:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const init = async () => {
      await fetchSchedules();
    };
    init();
  }, []);

  const handleDeleteSchedule = async (sched) => {
    const ok = await confirm({
      title: 'Batalkan jadwal?',
      message: `Yakin ingin membatalkan jadwal "${sched.eventName || 'Event'}" pada ${formatDate(sched.date)}? Tanggal ini akan kembali berstatus TERSEDIA.`,
      confirmText: 'Ya, hapus jadwal',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      const { error } = await supabase.from('booked_dates').delete().eq('id', sched.id);
      if (error) throw error;
      setSchedules((prev) => prev.filter((s) => s.id !== sched.id));

      // Database hanya menghapus acara terkait bila kosong (tanpa sesi, pemasukan, transaksi, atau antrean). Beri tahu bila acara dipertahankan.
      let kept = false;
      if (sched.eventId) {
        const { data: ev } = await supabase.from('financial_events').select('id').eq('id', sched.eventId).maybeSingle();
        kept = !!ev;
      }
      if (kept) {
        await notify({
          title: 'Jadwal dibatalkan, acara tetap ada',
          message: `Tanggal ${formatDate(sched.date)} kembali tersedia, tetapi acara "${sched.eventName}" tidak ikut terhapus karena sudah memiliki sesi, pemasukan, transaksi, atau antrean. Hapus acara itu dari menu Kas bila tidak diperlukan.`,
        });
      } else {
        toast.success('Jadwal dibatalkan.');
      }
    } catch (err) {
      console.error('Hapus jadwal gagal:', err);
      toast.error(`Gagal membatalkan jadwal: ${err?.message || 'Error'}`);
    }
  };

  const todayStr = todayYmd();

  // Form kunci jadwal tampil sebagai modal kecil (bottom sheet di layar sempit).
  const openForm = (date) =>
    open(
      (close) => (
        <ScheduleForm
          initialDate={date}
          taken={new Set(schedules.map((s) => s.date))}
          onClose={close}
          onSaved={(s) => setSchedules((prev) => [...prev, s])}
        />
      ),
      { size: 'md' },
    );

  const upcomingList = schedules.filter((s) => s.date >= todayStr).sort((a, b) => a.date.localeCompare(b.date));
  const pastList = schedules.filter((s) => s.date < todayStr).sort((a, b) => b.date.localeCompare(a.date));
  const displayList = activeTab === 'upcoming' ? upcomingList : pastList;

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader title="Jadwal" subtitle="Kunci tanggal acara agar tampil booked di situs publik." actions={<Btn icon={FiPlus} onClick={() => openForm(toYmd(tomorrow))} className="shrink-0">Kunci Tanggal</Btn>} />

      {loadError ? (
        <ErrorState title="Gagal memuat jadwal" onRetry={fetchSchedules} />
      ) : loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4" aria-busy="true">
          <Skeleton className="lg:col-span-7 h-96" />
          <Skeleton className="lg:col-span-5 h-96" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Kalender (7 kolom) */}
          <Section
            className="lg:col-span-7"
            title={`${MONTH_NAMES[month]} ${year}`}
            action={
              <div className="flex items-center gap-1">
                <IconButton icon={FiChevronLeft} label="Bulan sebelumnya" onClick={() => setViewDate(new Date(year, month - 1, 1))} />
                <IconButton icon={FiChevronRight} label="Bulan berikutnya" onClick={() => setViewDate(new Date(year, month + 1, 1))} />
              </div>
            }
          >
            <div className="grid grid-cols-7 gap-1 text-center font-bold text-xs text-ink-500 uppercase tracking-wide mb-2">
              {WEEKDAYS.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: firstDayIndex }).map((_, i) => (
                <div key={`empty-${i}`} className="h-11" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const day = i + 1;
                const dateStr = toYmd(new Date(year, month, day));
                const sched = schedules.find((s) => s.date === dateStr);
                const isPast = dateStr < todayStr;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => (sched ? handleDeleteSchedule(sched) : openForm(dateStr))}
                    className={`h-11 rounded-lg flex flex-col items-center justify-center text-xs font-semibold transition cursor-pointer border ${
                      sched
                        ? 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100 font-bold'
                        : isPast
                          ? 'bg-bg border-line text-ink-300'
                          : 'bg-white border-line text-ink-700 hover:bg-yellow-50 hover:border-yellow-300 hover:text-ink-900'
                    }`}
                    aria-label={sched ? `${formatDate(dateStr)}: booked, ${sched.eventName}. Klik untuk membatalkan.` : `${formatDate(dateStr)}: tersedia. Klik untuk mengunci.`}
                    title={sched ? `Booked: ${sched.eventName}` : 'Tersedia (klik untuk kunci)'}
                  >
                    <span>{day}</span>
                    {sched && <span className="size-1.5 rounded-full bg-red-600 mt-0.5" />}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-line flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-ink-500 font-medium">
              <div className="flex items-center gap-2">
                <span className="size-3.5 rounded bg-white border border-ink-300" />
                <span>Tersedia (klik untuk kunci)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-3.5 rounded bg-red-50 border border-red-200" />
                <span>Booked (klik untuk hapus)</span>
              </div>
            </div>
          </Section>

          {/* Daftar jadwal (5 kolom) */}
          <Section className="lg:col-span-5" title="Daftar jadwal">
            <div className="flex p-1 mb-4 bg-bg border border-line rounded-lg" role="tablist">
              {[
                ['upcoming', `Mendatang (${upcomingList.length})`],
                ['past', `Riwayat (${pastList.length})`],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === id}
                  onClick={() => setActiveTab(id)}
                  className={`flex-1 h-10 text-xs font-bold rounded-md transition cursor-pointer ${activeTab === id ? 'bg-white text-ink-900 border border-line' : 'text-ink-500 hover:text-ink-900'}`}
                >
                  {label}
                </button>
              ))}
            </div>

            {displayList.length === 0 ? (
              <EmptyBlock icon={FiCalendar} title="Belum ada jadwal" text="Belum ada jadwal terdaftar pada tab ini." />
            ) : (
              <ul className="space-y-2 overflow-y-auto max-h-[400px] pr-1">
                {displayList.map((sched) => (
                  <li key={sched.id} className="p-3 bg-bg border border-line rounded-lg flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="size-9 rounded-lg bg-yellow-100 flex items-center justify-center text-yellow-800 shrink-0">
                        <FiCalendar size={16} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-heading font-bold text-sm text-ink-900 truncate">{sched.eventName || 'Acara Booked'}</p>
                        <p className="text-xs text-ink-500">{formatDate(sched.date)}</p>
                      </div>
                    </div>
                    <IconButton icon={FiTrash2} label={`Batalkan jadwal ${sched.eventName}`} tone="danger" onClick={() => handleDeleteSchedule(sched)} />
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      )}
    </div>
  );
}

export default AdminSchedule;
