'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import toast from 'react-hot-toast';
import { FiPlus, FiEdit2, FiTrash2, FiMapPin, FiArrowUp, FiArrowDown, FiImage, FiEye, FiEyeOff, FiX, FiExternalLink } from 'react-icons/fi';
import { supabase } from '@/lib/supabase';
import { compressImage } from '@/lib/compressImage';
import { OFFLINE_KEY, OFFLINE_STATUS, statusLabel, normalizeLocations, slugify } from '@/lib/offlineLocations';
import { useModal } from '@/components/ui/ModalProvider';
import CustomListbox from '@/components/ui/CustomListbox';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { PageHeader, Btn, Field, IconButton, EmptyBlock, FormActions, FormError, Section } from '@/components/admin/PhotoboxUi';

const BADGE = {
  open: 'bg-green-50 text-success border-green-200',
  soon: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  closed: 'bg-red-50 text-danger border-red-200',
};

const isHttp = (v) => /^https?:\/\/\S+$/i.test(v);

const MAX_EXTRA_PHOTOS = 6;
const areaCls = 'w-full rounded-lg border border-ink-300 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-500 focus:outline-none focus:border-yellow-500';
const toLines = (arr) => (Array.isArray(arr) ? arr.join('\n') : '');
const fromLines = (text) => text.split('\n').map((l) => l.trim()).filter(Boolean);

/**
 * Form halaman penuh tambah / ubah lokasi offline, termasuk isi halaman profil publik (/lokasi/<slug>).
 * onSave menyimpan ke database dan melempar galat bila gagal.
 */
function LocationForm({ initial, onSave, onBack }) {
  const [form, setForm] = useState({
    title: initial?.title || '',
    partner: initial?.partner || '',
    city: initial?.city || '',
    address: initial?.address || '',
    status: initial?.status || 'open',
    maps_url: initial?.maps_url || '',
    image_url: initial?.image_url || '',
    description: initial?.description || '',
    whatsapp: initial?.whatsapp || '',
    hours: toLines(initial?.hours),
    facilities: toLines(initial?.facilities),
  });
  const [file, setFile] = useState(null);
  const [localPreview, setLocalPreview] = useState('');
  const [keptPhotos, setKeptPhotos] = useState(initial?.photos || []);
  const [newPhotos, setNewPhotos] = useState([]); // [{ file, preview }]
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const extraRef = useRef(null);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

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

  // Pratinjau foto tambahan baru dilepas saat form ditutup.
  const newPhotosRef = useRef(newPhotos);
  useEffect(() => {
    newPhotosRef.current = newPhotos;
  }, [newPhotos]);
  useEffect(() => () => newPhotosRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  const preview = localPreview || initial?.image_url || '';
  const slug = initial?.slug || slugify(form.title);

  const compress = async (raw) => {
    if (!raw.type.startsWith('image/')) throw new Error('Hanya berkas gambar yang didukung.');
    return compressImage(raw);
  };

  const pickFile = async (e) => {
    const raw = e.target.files?.[0];
    e.target.value = '';
    if (!raw) return;
    setError('');
    try {
      setFile(await compress(raw));
    } catch (err) {
      setError(err?.message || 'Gagal memproses gambar. Coba berkas lain.');
    }
  };

  const pickExtra = async (e) => {
    const raws = Array.from(e.target.files || []);
    e.target.value = '';
    if (raws.length === 0) return;
    setError('');
    const room = MAX_EXTRA_PHOTOS - keptPhotos.length - newPhotos.length;
    try {
      const done = [];
      for (const raw of raws.slice(0, Math.max(room, 0))) {
        const f = await compress(raw);
        done.push({ file: f, preview: URL.createObjectURL(f) });
      }
      setNewPhotos((p) => [...p, ...done]);
      if (raws.length > room) setError(`Maksimal ${MAX_EXTRA_PHOTOS} foto tambahan.`);
    } catch (err) {
      setError(err?.message || 'Gagal memproses gambar. Coba berkas lain.');
    }
  };

  const removeNew = (i) => {
    setNewPhotos((p) => {
      URL.revokeObjectURL(p[i].preview);
      return p.filter((_, j) => j !== i);
    });
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return setError('Nama lokasi wajib diisi.');
    if (form.maps_url && !isHttp(form.maps_url.trim())) return setError('Link Google Maps harus diawali http:// atau https://');
    if (!preview) return setError('Foto utama lokasi wajib diunggah.');
    setError('');
    setBusy(true);
    try {
      await onSave(
        {
          ...form,
          title: form.title.trim(),
          maps_url: form.maps_url.trim(),
          whatsapp: form.whatsapp.replace(/[^\d+]/g, ''),
          hours: fromLines(form.hours),
          facilities: fromLines(form.facilities),
          slug,
        },
        file,
        keptPhotos,
        newPhotos.map((p) => p.file)
      );
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan lokasi.');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 pb-24 lg:pb-0">
      <PageHeader
        sticky
        title={initial ? 'Ubah Lokasi' : 'Tambah Lokasi'}
        subtitle="Isi profil lokasi yang tampil di situs publik."
        onBack={onBack}
        actions={<FormActions onCancel={onBack} busy={busy} saveLabel="Simpan lokasi" />}
      />
      <FormError error={error} />

      <Section title="Foto utama *" description="Tampil di kartu beranda dan bagian atas halaman profil.">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="relative w-full max-w-xl aspect-4/3 rounded-lg border-2 border-dashed border-ink-300 bg-bg overflow-hidden flex items-center justify-center hover:border-yellow-500 transition cursor-pointer"
          aria-label="Pilih foto utama lokasi"
        >
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Pratinjau lokasi" className="absolute inset-0 w-full h-full object-cover" />
          ) : (
            <span className="flex flex-col items-center gap-1 text-ink-500 text-sm">
              <FiImage className="text-2xl" aria-hidden="true" /> Klik untuk memilih foto
            </span>
          )}
        </button>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={pickFile} />
      </Section>

      <Section title="Informasi dasar">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Nama lokasi *" value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="mis. Memori Malang" autoFocus />
          <Field label="Nama mitra / tempat" value={form.partner} onChange={(e) => set({ partner: e.target.value })} placeholder="mis. Kopi Jaya" />
          <Field label="Kota" value={form.city} onChange={(e) => set({ city: e.target.value })} placeholder="mis. Malang" />
          <CustomListbox label="Status" options={OFFLINE_STATUS} value={form.status} onChange={(v) => set({ status: v })} />
        </div>
        {slug && (
          <p className="mt-3 text-xs text-ink-500 flex items-center gap-1.5 break-all">
            <FiExternalLink className="shrink-0" aria-hidden="true" /> Alamat halaman: /lokasi/{slug}
          </p>
        )}
      </Section>

      <Section title="Profil lokasi" description="Tampil di halaman profil. Semua kolom opsional; yang kosong tidak ditampilkan.">
        <div className="space-y-4">
          <label className="block">
            <span className="block text-sm font-semibold text-ink-900 mb-1.5">Tentang lokasi</span>
            <textarea rows={4} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="Ceritakan singkat tentang tempat dan layanan photobox di sini." className={areaCls} />
          </label>
          <Field label="Alamat lengkap" value={form.address} onChange={(e) => set({ address: e.target.value })} placeholder="mis. Jl. Ijen No. 12, Klojen" />
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Link Google Maps" value={form.maps_url} onChange={(e) => set({ maps_url: e.target.value })} placeholder="https://maps.app.goo.gl/..." inputMode="url" />
            <Field label="WhatsApp lokasi" value={form.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} placeholder="mis. 6281234567890 (kosong = nomor utama)" inputMode="tel" />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-sm font-semibold text-ink-900 mb-1.5">Jam operasional</span>
              <textarea rows={4} value={form.hours} onChange={(e) => set({ hours: e.target.value })} placeholder={'Satu baris satu jadwal, mis.\nSenin–Jumat: 10.00–21.00\nSabtu–Minggu: 09.00–22.00'} className={areaCls} />
            </label>
            <label className="block">
              <span className="block text-sm font-semibold text-ink-900 mb-1.5">Fasilitas</span>
              <textarea rows={4} value={form.facilities} onChange={(e) => set({ facilities: e.target.value })} placeholder={'Satu baris satu fasilitas, mis.\nCetak instan\nFoto digital via QR\nParkir luas'} className={areaCls} />
            </label>
          </div>
        </div>
      </Section>

      <Section title="Foto tambahan" description={`Galeri di halaman profil. Maksimal ${MAX_EXTRA_PHOTOS} foto.`}>
        <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {keptPhotos.map((u, i) => (
            <li key={u} className="relative aspect-4/3 rounded-lg overflow-hidden bg-bg border border-line">
              <Image src={u} alt={`Foto tambahan ${i + 1}`} fill sizes="240px" className="object-cover" />
              <button type="button" onClick={() => setKeptPhotos(keptPhotos.filter((x) => x !== u))} className="absolute top-1.5 right-1.5 size-9 rounded-lg bg-white/90 border border-line flex items-center justify-center text-ink-700 hover:text-danger" aria-label={`Hapus foto tambahan ${i + 1}`}>
                <FiX />
              </button>
            </li>
          ))}
          {newPhotos.map((p, i) => (
            <li key={p.preview} className="relative aspect-4/3 rounded-lg overflow-hidden bg-bg border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.preview} alt={`Foto baru ${i + 1}`} className="absolute inset-0 w-full h-full object-cover" />
              <button type="button" onClick={() => removeNew(i)} className="absolute top-1.5 right-1.5 size-9 rounded-lg bg-white/90 border border-line flex items-center justify-center text-ink-700 hover:text-danger" aria-label={`Batalkan foto baru ${i + 1}`}>
                <FiX />
              </button>
            </li>
          ))}
          {keptPhotos.length + newPhotos.length < MAX_EXTRA_PHOTOS && (
            <li>
              <button type="button" onClick={() => extraRef.current?.click()} className="w-full aspect-4/3 rounded-lg border-2 border-dashed border-ink-300 bg-bg flex flex-col items-center justify-center gap-1 text-ink-500 text-sm hover:border-yellow-500 transition cursor-pointer" aria-label="Tambah foto">
                <FiPlus className="text-xl" aria-hidden="true" /> Tambah foto
              </button>
            </li>
          )}
        </ul>
        <input ref={extraRef} type="file" accept="image/*" multiple className="hidden" onChange={pickExtra} />
      </Section>
    </form>
  );
}

export default function AdminOffline() {
  const { confirm } = useModal();
  const [editing, setEditing] = useState(undefined); // undefined = daftar, null = tambah, objek = ubah
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const { data, error } = await supabase.from('settings').select('value').eq('key', OFFLINE_KEY).maybeSingle();
      if (error) throw error;
      setItems(normalizeLocations(data?.value));
    } catch (err) {
      console.error('Gagal memuat lokasi offline:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Seluruh daftar disimpan sebagai satu dokumen JSON; state hanya berubah setelah database berhasil.
  const persist = async (next) => {
    const { error } = await supabase.from('settings').upsert({ key: OFFLINE_KEY, value: { items: next }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (error) throw error;
    setItems(next);
  };

  const uploadImage = async (file) => {
    const name = `offline/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
    const { error } = await supabase.storage.from('gallery').upload(name, file, { contentType: file.type || 'image/webp' });
    if (error) throw new Error(`Unggah foto gagal: ${error.message}`);
    return supabase.storage.from('gallery').getPublicUrl(name).data.publicUrl;
  };

  const saveLocation = async (loc, values, file, keptPhotos, newFiles) => {
    const image_url = file ? await uploadImage(file) : values.image_url;
    const uploaded = [];
    for (const f of newFiles) uploaded.push(await uploadImage(f));
    const photos = [...keptPhotos, ...uploaded];
    if (loc) {
      await persist(items.map((l) => (l.id === loc.id ? { ...l, ...values, image_url, photos } : l)));
      toast.success('Lokasi diperbarui');
    } else {
      await persist([...items, { ...values, image_url, photos, id: `loc_${Date.now()}`, active: true }]);
      toast.success('Lokasi ditambahkan');
    }
    setEditing(undefined);
  };

  const toggleActive = async (loc) => {
    try {
      await persist(items.map((l) => (l.id === loc.id ? { ...l, active: !l.active } : l)));
      toast.success(loc.active ? 'Lokasi disembunyikan dari website' : 'Lokasi ditampilkan di website');
    } catch (err) {
      toast.error(`Gagal menyimpan: ${err.message}`);
    }
  };

  const move = async (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    try {
      await persist(next);
    } catch (err) {
      toast.error(`Gagal mengubah urutan: ${err.message}`);
    }
  };

  const remove = async (loc) => {
    const ok = await confirm({
      title: 'Hapus lokasi?',
      message: `"${loc.title}" akan dihapus dari website dan tidak bisa dikembalikan.`,
      confirmText: 'Ya, Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await persist(items.filter((l) => l.id !== loc.id));
      toast.success('Lokasi dihapus');
    } catch (err) {
      toast.error(`Gagal menghapus: ${err.message}`);
    }
  };

  const openForm = (loc) => setEditing(loc);

  // Form tambah/ubah berupa halaman penuh (bukan modal).
  if (editing !== undefined) {
    return (
      <LocationForm
        key={editing?.id || 'new'}
        initial={editing}
        onBack={() => setEditing(undefined)}
        onSave={(values, file, kept, newFiles) => saveLocation(editing, values, file, kept, newFiles)}
      />
    );
  }

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader title="Lokasi Offline" subtitle="Lokasi photobox offline yang tampil di situs publik." actions={<Btn icon={FiPlus} onClick={() => openForm(null)} className="shrink-0">Tambah Lokasi</Btn>} />

      {loadError ? (
        <ErrorState title="Gagal memuat lokasi" onRetry={load} />
      ) : loading ? (
        <div className="grid md:grid-cols-2 gap-4" aria-busy="true">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      ) : items.length === 0 ? (
        <EmptyBlock icon={FiMapPin} title="Belum ada lokasi offline" text='Klik "Tambah Lokasi" untuk menambahkan yang pertama.' />
      ) : (
        <ul className="grid md:grid-cols-2 gap-4">
          {items.map((loc, i) => (
            <li key={loc.id} className={`bg-white border border-line rounded-xl overflow-hidden ${loc.active ? '' : 'opacity-70'}`}>
              <div className="relative aspect-video bg-bg">
                {loc.image_url && <Image src={loc.image_url} alt={loc.title} fill sizes="(max-width: 768px) 100vw, 480px" className="object-cover" />}
                {!loc.active && <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white text-xs font-bold text-ink-700 border border-line">Disembunyikan</span>}
              </div>
              <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-500 truncate">{loc.partner || 'Tanpa nama mitra'}</span>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wide border ${BADGE[loc.status]}`}>{statusLabel(loc.status)}</span>
                </div>
                <h3 className="font-heading font-bold text-base text-ink-900 mt-1.5">{loc.title}</h3>
                <p className="text-sm text-ink-500 mt-1 flex items-center gap-1.5"><FiMapPin className="shrink-0" aria-hidden="true" /> {loc.city || '-'}</p>

                <div className="mt-4 pt-3 border-t border-line flex items-center gap-1 overflow-x-auto">
                  <IconButton icon={FiArrowUp} label={`Naikkan ${loc.title}`} onClick={() => move(i, -1)} disabled={i === 0} />
                  <IconButton icon={FiArrowDown} label={`Turunkan ${loc.title}`} onClick={() => move(i, 1)} disabled={i === items.length - 1} />
                  <IconButton icon={loc.active ? FiEye : FiEyeOff} label={loc.active ? `Sembunyikan ${loc.title}` : `Tampilkan ${loc.title}`} onClick={() => toggleActive(loc)} />
                  <span className="flex-1" />
                  <Btn variant="secondary" icon={FiEdit2} onClick={() => openForm(loc)} className="shrink-0">Ubah</Btn>
                  <IconButton icon={FiTrash2} label={`Hapus ${loc.title}`} tone="danger" onClick={() => remove(loc)} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
