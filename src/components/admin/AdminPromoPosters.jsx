/* eslint-disable @next/next/no-img-element */
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiPlus, FiEdit2, FiTrash2, FiEye, FiEyeOff, FiImage, FiUpload, FiCalendar, FiMapPin } from 'react-icons/fi';
import { supabase } from '@/lib/supabase';
import compressImage from '@/lib/compressImage';
import { readOfflineNames } from '@/lib/offlineStore';
import { normalizePromoPoster, periodLabel, promoStatus, PROMO_STATUS_LABEL } from '@/lib/promoPosters';
import { todayYmd } from '@/lib/utils';
import { useModal } from '@/components/ui/ModalProvider';
import CustomListbox from '@/components/ui/CustomListbox';
import DateField from '@/components/ui/DateField';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { PageHeader, Btn, Field, IconButton, EmptyBlock, ModalForm, FormGroup } from '@/components/admin/PhotoboxUi';

const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const STATUS_CLS = {
  active: 'bg-green-50 text-success border-green-200',
  soon: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  ended: 'bg-bg text-ink-500 border-line',
};

/** Form (isi modal) tambah / ubah poster promo: gambar, judul, keterangan, periode, dan lokasi (tempat atau cabang). */
function PromoForm({ promo, onCancel, onSaved }) {
  const isEdit = Boolean(promo);
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [localPreview, setLocalPreview] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [title, setTitle] = useState(promo?.title || '');
  const [description, setDescription] = useState(promo?.description || '');
  const [startDate, setStartDate] = useState(promo?.startDate || '');
  const [endDate, setEndDate] = useState(promo?.endDate || '');
  const [location, setLocation] = useState(promo?.location || '');
  const [isActive, setIsActive] = useState(promo ? promo.isActive : true);
  const [showAsPopup, setShowAsPopup] = useState(promo ? promo.showAsPopup : false);
  const [locations, setLocations] = useState(null); // null = memuat
  const [locationError, setLocationError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Pilihan lokasi diambil dari menu Lokasi (lokasi offline).
  useEffect(() => {
    let cancelled = false;
    readOfflineNames()
      .then((names) => !cancelled && setLocations(names))
      .catch(() => {
        if (cancelled) return;
        setLocationError(true);
        setLocations([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Pratinjau file baru; URL dilepas saat file berganti atau form ditutup agar tidak bocor memori.
  useEffect(() => {
    if (!file) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLocalPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setLocalPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const preview = localPreview || promo?.imageUrl || '';

  // Lokasi lama yang sudah tidak ada di daftar tetap muncul agar tidak hilang saat poster diubah.
  const locationOptions = [{ value: '', label: 'Semua lokasi' }, ...[...new Set([...(location ? [location] : []), ...(locations || [])])].map((n) => ({ value: n, label: n }))];

  const pick = async (e) => {
    const raw = e.target.files?.[0];
    e.target.value = '';
    if (!raw) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(raw.type)) return setError('Format harus JPG, PNG, atau WebP.');
    if (raw.size > MAX_INPUT_BYTES) return setError('Ukuran file maksimal 20 MB.');
    setError('');
    setCompressing(true);
    try {
      setFile(await compressImage(raw));
    } catch (err) {
      setError(`Gagal mengompres gambar: ${err?.message || 'tidak diketahui'}`);
    } finally {
      setCompressing(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return setError('Judul promo wajib diisi.');
    if (!preview) return setError('Unggah gambar poster terlebih dahulu.');
    if (startDate && endDate && endDate < startDate) return setError('Tanggal selesai tidak boleh sebelum tanggal mulai.');
    setError('');
    setBusy(true);
    try {
      let imageUrl = promo?.imageUrl || '';
      if (file) {
        const name = `promo/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
        const { error: upErr } = await supabase.storage.from('gallery').upload(name, file, { contentType: file.type || 'image/webp' });
        if (upErr) throw new Error(`Unggah gambar gagal: ${upErr.message}`);
        imageUrl = supabase.storage.from('gallery').getPublicUrl(name).data.publicUrl;
      }
      const row = {
        title: title.trim(),
        description: description.trim(),
        image_url: imageUrl,
        start_date: startDate || null,
        end_date: endDate || null,
        location: location.trim(),
        is_active: isActive,
        show_as_popup: isActive && showAsPopup,
        updated_at: new Date().toISOString(),
      };
      const query = isEdit ? supabase.from('promo_posters').update(row).eq('id', promo.id) : supabase.from('promo_posters').insert([row]);
      const { data, error: dbErr } = await query.select().single();
      if (dbErr) throw dbErr;
      toast.success(isEdit ? 'Poster promo diperbarui' : 'Poster promo ditambahkan');
      onSaved(normalizePromoPoster(data));
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan poster promo.');
      setBusy(false);
    }
  };

  return (
    <ModalForm title={isEdit ? 'Ubah Poster Promo' : 'Tambah Poster Promo'} subtitle="Tampil di halaman memoribox.id/promo." onSubmit={submit} onCancel={onCancel} busy={busy || compressing} saveLabel="Simpan" error={error}>
      <FormGroup title="Poster *" description="JPG, PNG, atau WebP. Dikompres otomatis ke WebP.">
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pick} />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={compressing}
          className="min-h-11 w-full rounded-xl border-2 border-dashed border-ink-300 bg-bg hover:border-yellow-500 transition cursor-pointer disabled:opacity-60 p-3 flex flex-col items-center justify-center gap-2"
          aria-label="Pilih gambar poster"
        >
          {preview ? (
            <img src={preview} alt="Pratinjau poster" className="max-h-56 max-w-full rounded-lg object-contain" />
          ) : (
            <span className="flex items-center gap-2 text-sm font-semibold text-ink-700 px-6 py-3">
              <FiImage aria-hidden="true" /> {compressing ? 'Mengompres...' : 'Pilih gambar'}
            </span>
          )}
          {preview && (
            <span className="text-xs font-bold text-yellow-800 flex items-center gap-1">
              <FiUpload aria-hidden="true" /> {compressing ? 'Mengompres...' : 'Ganti gambar'}
            </span>
          )}
        </button>
      </FormGroup>

      <Field label="Judul promo *" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="mis. Promo Natal & Tahun Baru" maxLength={80} autoFocus />
      <label className="block">
        <span className="block text-xs font-bold text-ink-700 tracking-wide mb-1.5">Keterangan singkat</span>
        <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} placeholder="mis. Potongan Rp10.000 untuk semua paket." className="w-full rounded-lg border border-ink-300 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-500 focus:outline-none focus:border-yellow-500" />
      </label>

      <div className="grid sm:grid-cols-2 gap-4">
        <DateField label="Mulai" value={startDate} onChange={setStartDate} clearable placeholder="Langsung berlaku" />
        <DateField label="Selesai" value={endDate} onChange={setEndDate} clearable placeholder="Tanpa batas" />
      </div>

      <div className="space-y-1.5">
        <CustomListbox label="Lokasi (tempat atau cabang)" options={locationOptions} value={location} onChange={setLocation} />
        <p className="text-xs text-ink-500">
          {locations === null
            ? 'Memuat daftar lokasi...'
            : locationError
              ? 'Daftar lokasi gagal dimuat. Tutup lalu buka form ini lagi.'
              : locations.length === 0
                ? 'Belum ada lokasi. Tambahkan dulu di menu Lokasi.'
                : 'Pilih dari menu Lokasi. "Semua lokasi" bila promo berlaku di semua tempat.'}
        </p>
      </div>

      <label className="flex items-center gap-3 min-h-10 cursor-pointer select-none">
        <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="size-5 accent-yellow-500" />
        <span className="text-sm font-medium text-ink-900">Tampilkan di halaman promo</span>
      </label>
      <label className={`flex items-start gap-3 min-h-10 select-none ${isActive ? 'cursor-pointer' : 'opacity-50'}`}>
        <input type="checkbox" checked={isActive && showAsPopup} disabled={!isActive} onChange={(e) => setShowAsPopup(e.target.checked)} className="mt-0.5 size-5 accent-yellow-500" />
        <span>
          <span className="block text-sm font-medium text-ink-900">Tampilkan juga sebagai popup di landing</span>
          <span className="block text-xs text-ink-500">Selama periodenya berjalan. Berhenti otomatis setelah tanggal selesai.</span>
        </span>
      </label>
    </ModalForm>
  );
}

export default function AdminPromoPosters() {
  const { confirm, open } = useModal();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const { data, error } = await supabase.from('promo_posters').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      setItems((data || []).map(normalizePromoPoster));
    } catch (err) {
      console.error('Gagal memuat poster promo:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const openForm = (promo) =>
    open(
      (close) => (
        <PromoForm
          promo={promo}
          onCancel={close}
          onSaved={(saved) => {
            setItems((prev) => (prev.some((p) => p.id === saved.id) ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev]));
            close();
          }}
        />
      ),
      { size: 'lg' }
    );

  const toggle = async (p) => {
    const { error } = await supabase.from('promo_posters').update({ is_active: !p.isActive, updated_at: new Date().toISOString() }).eq('id', p.id);
    if (error) return toast.error(`Gagal menyimpan: ${error.message}`);
    setItems((prev) => prev.map((x) => (x.id === p.id ? { ...x, isActive: !p.isActive } : x)));
    toast.success(p.isActive ? 'Poster disembunyikan dari halaman promo' : 'Poster ditampilkan di halaman promo');
  };

  const remove = async (p) => {
    const ok = await confirm({ title: 'Hapus poster promo?', message: `"${p.title}" akan dihapus dari halaman promo dan tidak bisa dikembalikan.`, confirmText: 'Ya, Hapus', tone: 'danger' });
    if (!ok) return;
    const { error } = await supabase.from('promo_posters').delete().eq('id', p.id);
    if (error) return toast.error(`Gagal menghapus: ${error.message}`);
    setItems((prev) => prev.filter((x) => x.id !== p.id));
    toast.success('Poster promo dihapus');
  };

  const today = todayYmd();

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader
        title="Poster Promo"
        subtitle="Kumpulan poster di halaman memoribox.id/promo."
        actions={<Btn icon={FiPlus} onClick={() => openForm(null)} className="shrink-0">Tambah Poster</Btn>}
      />

      {loadError ? (
        <ErrorState title="Gagal memuat poster promo" onRetry={load} />
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-80" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyBlock icon={FiImage} title="Belum ada poster promo" text='Klik "Tambah Poster" untuk mengunggah poster pertama.' />
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((p) => {
            const status = promoStatus(p.startDate, p.endDate, today);
            return (
              <li key={p.id} className={`bg-white border border-line rounded-xl overflow-hidden flex flex-col min-w-0 ${p.isActive ? '' : 'opacity-70'}`}>
                <img src={p.imageUrl} alt={p.title} loading="lazy" className="w-full aspect-4/5 object-contain bg-bg" />
                <div className="p-4 flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-heading font-bold text-ink-900 wrap-break-word min-w-0">{p.title}</p>
                    <span className={`shrink-0 px-2.5 py-0.5 rounded-full text-xs font-bold border ${p.isActive ? STATUS_CLS[status] : STATUS_CLS.ended}`}>
                      {p.isActive ? PROMO_STATUS_LABEL[status] : 'Disembunyikan'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-ink-700 flex items-center gap-1.5"><FiCalendar className="shrink-0" aria-hidden="true" /> {periodLabel(p.startDate, p.endDate)}</p>
                  <p className="mt-1 text-xs text-ink-700 flex items-center gap-1.5"><FiMapPin className="shrink-0" aria-hidden="true" /> <span className="truncate">{p.location || 'Semua lokasi'}</span></p>
                  {p.showAsPopup && <p className="mt-2 inline-block rounded-full bg-yellow-100 border border-yellow-300 px-2.5 py-0.5 text-xs font-bold text-yellow-800">Tampil sebagai popup</p>}
                </div>
                <div className="px-3 pb-3 pt-2 border-t border-line flex items-center gap-1 overflow-x-auto">
                  <IconButton icon={p.isActive ? FiEyeOff : FiEye} label={p.isActive ? `Sembunyikan ${p.title}` : `Tampilkan ${p.title}`} onClick={() => toggle(p)} />
                  <span className="flex-1" />
                  <Btn variant="secondary" icon={FiEdit2} onClick={() => openForm(p)} className="shrink-0">Ubah</Btn>
                  <IconButton icon={FiTrash2} label={`Hapus ${p.title}`} tone="danger" onClick={() => remove(p)} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
