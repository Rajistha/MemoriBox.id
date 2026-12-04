/* eslint-disable @next/next/no-img-element */
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiTrash2, FiEye, FiEyeOff, FiImage, FiMessageSquare, FiUpload, FiX } from 'react-icons/fi';
import { supabase } from '@/lib/supabase';
import compressImage from '@/lib/compressImage';
import { POPUP_KEY, POSTER_KEY, POPUP_AUDIENCE, normalizePoster, normalizePopups } from '@/lib/landingPopups';
import { normalizePromoPoster } from '@/lib/promoPosters';
import { writePopupItems } from '@/lib/popupStore';
import { formatDate } from '@/lib/utils';
import { useModal } from '@/components/ui/ModalProvider';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { PageHeader, Btn, Field, IconButton, EmptyBlock, FormGroup, FormError, Section } from '@/components/admin/PhotoboxUi';

const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const isHttp = (v) => /^https?:\/\/\S+$/i.test(v);
const audienceLabel = (v) => POPUP_AUDIENCE.find((a) => a.value === v)?.label || 'Semua perangkat';

const saveSetting = async (key, value) => {
  const { error } = await supabase.from('settings').upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw error;
};

const uploadPoster = async (file) => {
  const name = `popup/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
  const { error } = await supabase.storage.from('gallery').upload(name, file, { contentType: file.type || 'image/webp' });
  if (error) throw new Error(`Unggah gambar gagal: ${error.message}`);
  return supabase.storage.from('gallery').getPublicUrl(name).data.publicUrl;
};

/** Isi modal: daftar poster dari menu Promo untuk dipakai sebagai gambar popup. */
function PromoPicker({ onPick, onClose }) {
  return (
    <div>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h3 className="font-heading font-bold text-lg text-ink-900">Pilih dari Promo</h3>
          <p className="text-xs text-ink-500">Ketuk poster untuk dipakai sebagai gambar popup.</p>
        </div>
        <IconButton icon={FiX} label="Tutup" onClick={() => onClose?.()} />
      </div>
      <PromoPickerList onPick={onPick} />
    </div>
  );
}

function PromoPickerList({ onPick }) {
  const [list, setList] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase
      .from('promo_posters')
      .select('id,title,description,image_url,is_active')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) setFailed(true);
        else setList((data || []).map(normalizePromoPoster));
      });
    return () => { alive = false; };
  }, []);

  if (failed) return <p className="text-sm text-danger">Gagal memuat poster promo.</p>;
  if (!list) return <div className="grid grid-cols-2 gap-3" aria-busy="true"><Skeleton className="h-48" /><Skeleton className="h-48" /></div>;
  if (list.length === 0) return <p className="text-sm text-ink-500">Belum ada poster di menu Promo.</p>;
  return (
    <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      {list.map((p) => (
        <li key={p.id}>
          <button type="button" onClick={() => onPick(p)} aria-label={`Pakai poster ${p.title}`} className="w-full min-h-11 rounded-xl border border-line hover:border-yellow-500 transition cursor-pointer p-2 text-left">
            <img src={p.imageUrl} alt={p.title} className="w-full aspect-3/4 object-cover rounded-lg" />
            <span className="block mt-1.5 text-xs font-bold text-ink-900 line-clamp-2">{p.title}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Kartu pengaturan poster: satu gambar, tautan tujuan opsional, dan sakelar aktif. */
function PosterCard({ poster, onSaved }) {
  const inputRef = useRef(null);
  const { open } = useModal();
  const [pickedUrl, setPickedUrl] = useState('');
  const [cleared, setCleared] = useState(false);
  const [file, setFile] = useState(null);
  const [localPreview, setLocalPreview] = useState('');
  const [linkUrl, setLinkUrl] = useState(poster.linkUrl);
  const [enabled, setEnabled] = useState(poster.enabled);
  const [title, setTitle] = useState(poster.title);
  const [body, setBody] = useState(poster.body);
  const [promoId, setPromoId] = useState(poster.promoId); // poster Promo sumber; lokasi dan periode diambil darinya saat popup tampil
  const [compressing, setCompressing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Pratinjau file baru; URL dilepas saat file berganti atau kartu ditutup agar tidak bocor memori.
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

  const preview = localPreview || pickedUrl || (cleared ? '' : poster.imageUrl);

  // Buang gambar yang sedang dipilih atau tersimpan; baru berlaku setelah "Simpan perubahan".
  const removeImage = () => {
    setFile(null);
    setPickedUrl('');
    setCleared(true);
    setPromoId('');
  };

  // Pilih gambar dari poster yang sudah ada di menu Promo (tanpa unggah ulang).
  const pickFromPromo = () =>
    open((close) => <PromoPicker onClose={close} onPick={(p) => {
      setFile(null);
      setCleared(false);
      setPickedUrl(p.imageUrl);
      setTitle(p.title.slice(0, 80));
      setBody(p.description.slice(0, 200));
      setPromoId(p.id);
      setError('');
      close();
    }} />, { size: 'md' });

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
      setPromoId('');
      setPickedUrl('');
      setCleared(false);
    } catch (err) {
      setError(`Gagal mengompres gambar: ${err?.message || 'tidak diketahui'}`);
    } finally {
      setCompressing(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!preview && enabled) return setError('Unggah gambar poster sebelum mengaktifkan pop-up.');
    if (linkUrl.trim() && !isHttp(linkUrl.trim())) return setError('Tautan harus diawali http:// atau https://');
    setError('');
    setBusy(true);
    try {
      const imageUrl = file ? await uploadPoster(file) : pickedUrl || (cleared ? '' : poster.imageUrl);
      const next = { enabled, imageUrl, linkUrl: linkUrl.trim(), title: title.trim(), body: body.trim(), promoId, updatedAt: new Date().toISOString() };
      await saveSetting(POSTER_KEY, next);
      setFile(null);
      setPickedUrl('');
      setCleared(false);
      onSaved(next);
      toast.success('Poster disimpan');
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan poster.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Poster pop-up" description="Satu gambar poster yang tampil saat pengunjung membuka landing page.">
      <form onSubmit={submit} className="space-y-4">
        <FormError error={error} />
        <FormGroup title="Gambar poster" description="JPG, PNG, atau WebP. Dikompres otomatis ke WebP.">
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pick} />
          <div className="relative w-full sm:w-auto sm:inline-block max-w-full">
          {preview && (
            <button
              type="button"
              onClick={removeImage}
              aria-label="Hapus gambar poster"
              className="absolute top-2 right-2 z-10 size-11 rounded-full bg-white/90 border border-line shadow-card flex items-center justify-center text-ink-900 hover:bg-white cursor-pointer"
            >
              <FiX aria-hidden="true" className="size-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={compressing}
            className="min-h-11 w-full sm:w-auto max-w-full rounded-xl border-2 border-dashed border-ink-300 bg-bg hover:border-yellow-500 transition cursor-pointer disabled:opacity-60 p-3 flex flex-col items-center justify-center gap-2"
            aria-label="Pilih gambar poster"
          >
            {preview ? (
              <img src={preview} alt="Pratinjau poster" className="max-h-64 max-w-full rounded-lg object-contain" />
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
          </div>
          <div className="mt-2">
            <Btn type="button" variant="secondary" onClick={pickFromPromo} className="shrink-0">Pilih dari Promo</Btn>
          </div>
        </FormGroup>

        <Field label="Judul poster (opsional)" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="mis. Promo Natal & Tahun Baru" maxLength={80} helper="Tampil di bawah gambar, pada kertas poster. Untuk promo berperiode dan berlokasi, pakai menu Promo." />
        <label className="block">
          <span className="block text-xs font-bold text-ink-700 tracking-wide mb-1.5">Keterangan singkat (opsional)</span>
          <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} maxLength={200} placeholder="mis. Booking sekarang, potongan Rp10.000 untuk semua paket." className="w-full rounded-lg border border-ink-300 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-500 focus:outline-none focus:border-yellow-500" />
        </label>

        <Field
          label="Tautan tujuan (opsional)"
          value={linkUrl}
          onChange={(e) => setLinkUrl(e.target.value)}
          placeholder="https://contoh.com/promo"
          inputMode="url"
          helper="Kalau diisi, poster bisa diklik dan membuka tautan ini di tab baru. Kosongkan bila poster hanya pengumuman."
        />

        <div className="flex items-center justify-between gap-4 rounded-xl border border-line p-4">
          <div className="min-w-0">
            <p className="text-sm font-bold text-ink-900">Aktifkan pop-up</p>
            <p className="text-xs text-ink-500">Bila dimatikan, poster tidak tampil walau gambarnya sudah diisi.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Aktifkan pop-up poster"
            onClick={() => setEnabled((v) => !v)}
            className={`relative shrink-0 h-8 w-14 rounded-full transition-colors cursor-pointer ${enabled ? 'bg-yellow-500' : 'bg-ink-300'}`}
          >
            <span className={`absolute top-1 left-1 size-6 rounded-full bg-white shadow-card transition-transform ${enabled ? 'translate-x-6' : ''}`} />
          </button>
        </div>

        <div className="flex justify-end">
          <Btn type="submit" variant="primary" loading={busy || compressing} className="shrink-0">Simpan perubahan</Btn>
        </div>
      </form>
    </Section>
  );
}

export default function AdminPopups() {
  const { confirm } = useModal();
  const [poster, setPoster] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const { data, error } = await supabase.from('settings').select('key,value').in('key', [POSTER_KEY, POPUP_KEY]);
      if (error) throw error;
      const byKey = (k) => (data || []).find((r) => r.key === k)?.value;
      setPoster(normalizePoster(byKey(POSTER_KEY)));
      setItems(normalizePopups(byKey(POPUP_KEY)));
    } catch (err) {
      console.error('Gagal memuat popup:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Seluruh daftar promo disimpan sebagai satu dokumen JSON; state berubah hanya setelah database berhasil.
  const persist = async (next) => {
    await writePopupItems(next);
    setItems(next);
  };

  const toggle = async (promo) => {
    try {
      await persist(items.map((p) => (p.id === promo.id ? { ...p, enabled: !p.enabled, updatedAt: new Date().toISOString() } : p)));
      toast.success(promo.enabled ? 'Promo dinonaktifkan' : 'Promo diaktifkan');
    } catch (err) {
      toast.error(`Gagal menyimpan: ${err.message}`);
    }
  };

  const remove = async (promo) => {
    const ok = await confirm({ title: 'Hapus popup promo?', message: `Popup "${promo.title}" akan dihapus dari landing. Voucher-nya di Mimo Apps tidak ikut terhapus.`, confirmText: 'Ya, Hapus', tone: 'danger' });
    if (!ok) return;
    try {
      await persist(items.filter((p) => p.id !== promo.id));
      toast.success('Popup promo dihapus');
    } catch (err) {
      toast.error(`Gagal menghapus: ${err.message}`);
    }
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader title="Popup Iklan" subtitle="Poster dan promo yang tampil sebagai popup di landing page." />

      {loadError ? (
        <ErrorState title="Gagal memuat popup" onRetry={load} />
      ) : loading ? (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-96" />
          <Skeleton className="h-40" />
        </div>
      ) : (
        <>
          <PosterCard poster={poster} onSaved={setPoster} />

          <Section title="Promo" description="Promo dibuat dari Mimo Apps › Voucher (bagian Popup promo di form voucher). Bila poster aktif, hanya poster yang tampil.">
            {items.length === 0 ? (
              <EmptyBlock icon={FiMessageSquare} title="Belum ada promo popup" text='Buka Mimo Apps › Voucher, buat atau ubah voucher, lalu aktifkan "Tampilkan sebagai popup".' />
            ) : (
              <ul className="space-y-3">
                {items.map((p) => (
                    <li key={p.id} className={`border border-line rounded-xl p-4 ${p.enabled ? '' : 'opacity-70'}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-heading font-bold text-ink-900 wrap-break-word">{p.title}</p>
                          <p className="text-xs text-ink-500 mt-0.5">
                            Kode {p.code || '-'}
                            {p.discountText && ` · ${p.discountText}`}
                          </p>
                          <p className="text-xs text-ink-500 mt-0.5">
                            {p.startDate || p.endDate
                              ? `${p.startDate ? formatDate(p.startDate, { shortMonth: true }) : 'Sekarang'} – ${p.endDate ? formatDate(p.endDate, { shortMonth: true }) : 'tanpa batas'}`
                              : 'Tanpa batas waktu'}
                            {` · ${audienceLabel(p.audience)}`}
                          </p>
                        </div>
                        <span className={`shrink-0 px-2.5 py-0.5 rounded-full text-xs font-bold border ${p.enabled ? 'bg-green-50 text-success border-green-200' : 'bg-bg text-ink-500 border-line'}`}>
                          {p.enabled ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </div>
                      <div className="mt-3 pt-3 border-t border-line flex items-center gap-1 overflow-x-auto">
                        <IconButton icon={p.enabled ? FiEyeOff : FiEye} label={p.enabled ? `Nonaktifkan ${p.title}` : `Aktifkan ${p.title}`} onClick={() => toggle(p)} />
                        <span className="flex-1" />
                        <IconButton icon={FiTrash2} label={`Hapus popup ${p.title}`} tone="danger" onClick={() => remove(p)} />
                      </div>
                    </li>
                ))}
              </ul>
            )}
          </Section>
        </>
      )}
    </div>
  );
}
