/* eslint-disable @next/next/no-img-element */
'use client';

import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import toast from 'react-hot-toast';
import { FiTrash2, FiUpload, FiImage, FiPlus, FiEdit2 } from 'react-icons/fi';
import compressImage from '@/lib/compressImage';
import { readOfflineNames } from '@/lib/offlineStore';
import { readFlyerBranches, setFlyerBranch } from '@/lib/popupStore';
import ErrorState from '@/components/ui/ErrorState';
import CustomListbox from '@/components/ui/CustomListbox';
import { Skeleton } from '@/components/ui/Skeleton';
import { useModal } from '@/components/ui/ModalProvider';
import { PageHeader, Btn, Field, IconButton, EmptyBlock, ModalForm, FormGroup } from '@/components/admin/PhotoboxUi';

const MAX_INPUT_BYTES = 20 * 1024 * 1024; // 20MB limit
const CATEGORIES = ['Semua', 'Event', 'Wedding', 'Corporate', 'Birthday', 'Graduation', 'Flyer'];
const NO_BRANCH = { value: '', label: 'Info umum (tanpa cabang)' };
const CATEGORY_OPTIONS = CATEGORIES.filter((c) => c !== 'Semua').map((c) => ({ value: c, label: c }));

/** Form (isi modal) tambah foto baru (dengan unggah + kompres WebP) atau ubah data foto yang sudah ada. */
function PhotoForm({ image, notes = {}, onCancel, onSaved }) {
  const isEdit = !!image;
  const fileInputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [localPreview, setLocalPreview] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [category, setCategory] = useState(image?.category || 'Event');
  const [title, setTitle] = useState(image?.title ?? 'Event Handled');
  const [alt, setAlt] = useState(image?.alt ?? 'Photobooth event Memoribox');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Flyer: catatan cabang opsional (kosong = info umum). Daftar cabang dimuat dari Mimo Apps saat kategori Flyer dipilih.
  const [branch, setBranch] = useState(image ? notes[image.id] || '' : '');
  const [branches, setBranches] = useState(null); // null = belum dimuat
  const [branchError, setBranchError] = useState(false);
  const isFlyer = category === 'Flyer';

  useEffect(() => {
    if (!isFlyer || branches !== null) return undefined;
    let cancelled = false;
    readOfflineNames()
      .then((names) => !cancelled && setBranches(names))
      .catch(() => {
        if (cancelled) return;
        setBranchError(true);
        setBranches([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isFlyer, branches]);

  const branchOptions = [NO_BRANCH, ...new Set([...(branch ? [branch] : []), ...(branches || [])])].map((o) => (typeof o === 'string' ? { value: o, label: o } : o));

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

  const preview = localPreview || image?.url || '';

  const handleFileChange = async (e) => {
    const selected = e.target.files?.[0];
    e.target.value = '';
    if (!selected) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type)) return setError('Format harus JPG, JPEG, PNG, atau WebP.');
    if (selected.size > MAX_INPUT_BYTES) return setError('Ukuran file maksimal 20 MB.');
    setError('');
    setCompressing(true);
    try {
      const compressed = await compressImage(selected);
      setFile(compressed);
      const kb = (n) => (n / 1024).toFixed(0);
      toast.success(`Dikompres: ${kb(selected.size)} KB → ${kb(compressed.size)} KB (WebP)`);
    } catch (err) {
      setError('Gagal mengompres gambar: ' + (err?.message || 'Unknown error'));
    } finally {
      setCompressing(false);
    }
  };

  // Catatan cabang hanya untuk kategori Flyer; gagal menyimpan catatan tidak membatalkan foto.
  const saveBranch = async (imageId) => {
    const wanted = isFlyer ? branch : '';
    if (!wanted && !notes[imageId]) return wanted;
    try {
      await setFlyerBranch(imageId, wanted);
    } catch (err) {
      toast.error(`Foto tersimpan, tetapi catatan cabang gagal: ${err?.message || 'galat'}`);
    }
    return wanted;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return setError('Judul foto wajib diisi.');
    if (!isEdit && !file) return setError('Pilih gambar terlebih dahulu.');
    setError('');
    setBusy(true);
    try {
      if (isEdit) {
        const patch = { title: title.trim(), category, alt: alt.trim() };
        const { error: updateError } = await supabase.from('gallery_images').update(patch).eq('id', image.id);
        if (updateError) throw updateError;
        const savedBranch = await saveBranch(image.id);
        toast.success('Data foto diperbarui');
        onSaved({ ...image, ...patch }, savedBranch);
        return;
      }
      const fileExt = file.name ? file.name.split('.').pop() : 'webp';
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
      const { error: uploadError } = await supabase.storage.from('gallery').upload(fileName, file);
      if (uploadError) throw uploadError;
      const publicUrl = supabase.storage.from('gallery').getPublicUrl(fileName).data.publicUrl;
      const { data, error: insertError } = await supabase.from('gallery_images').insert([{ url: publicUrl, category, title: title.trim(), alt: alt.trim() }]).select().single();
      if (insertError) throw insertError;
      const savedBranch = await saveBranch(data.id);
      toast.success('Foto ditambahkan ke galeri');
      onSaved(data, savedBranch);
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan foto.');
      setBusy(false);
    }
  };

  return (
    <ModalForm title={isEdit ? 'Ubah Foto' : 'Tambah Foto'} subtitle="Foto tampil di galeri situs publik." onSubmit={submit} onCancel={onCancel} busy={busy || compressing} saveLabel={isEdit ? 'Perbarui foto' : 'Simpan foto'} error={error}>
      <FormGroup title="Foto" description={isEdit ? 'File foto tidak bisa diganti. Hapus dan unggah ulang bila perlu.' : 'JPG, PNG, atau WebP. Dikompres otomatis ke WebP.'}>
        <input type="file" ref={fileInputRef} accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} className="hidden" />
        {isEdit ? (
          <img src={image.url} alt={image.alt || image.title} className="max-h-64 rounded-lg border border-line object-contain bg-bg" />
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={compressing}
            className="w-full border border-dashed border-ink-300 hover:border-yellow-500 hover:bg-yellow-50/50 rounded-xl p-5 text-center transition flex flex-col items-center justify-center gap-2 bg-bg cursor-pointer min-h-40 disabled:opacity-60"
            aria-label="Pilih file foto"
          >
            {preview ? (
              <img src={preview} alt="Pratinjau foto" className="h-40 object-cover rounded-lg border border-line" />
            ) : (
              <>
                <span className="size-10 rounded-lg bg-yellow-100 text-yellow-800 flex items-center justify-center">
                  <FiUpload size={18} aria-hidden="true" />
                </span>
                <span className="text-sm font-medium text-ink-700">{compressing ? 'Mengompres otomatis ke WebP...' : 'Klik untuk memilih file'}</span>
              </>
            )}
            {preview && <span className="text-xs font-bold text-yellow-800">{compressing ? 'Mengompres...' : 'Ganti file'}</span>}
          </button>
        )}
      </FormGroup>

      <Field label="Judul foto *" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
      <CustomListbox label="Kategori" options={CATEGORY_OPTIONS} value={category} onChange={setCategory} />
      {isFlyer && (
        <div className="space-y-1.5">
          <CustomListbox label="Berlaku di cabang" options={branchOptions} value={branch} onChange={setBranch} />
          <p className="text-xs text-ink-500">
            {branches === null
              ? 'Memuat daftar lokasi...'
              : branchError
                ? 'Daftar lokasi gagal dimuat. Biarkan kosong untuk info umum, atau coba buka form ini lagi.'
                : 'Pilih lokasi (dari menu Lokasi) bila flyer ini khusus satu cabang. Untuk info biasa, biarkan "Info umum".'}
          </p>
        </div>
      )}
      <Field label="Teks alternatif" value={alt} onChange={(e) => setAlt(e.target.value)} helper="Deskripsi singkat foto untuk pembaca layar dan SEO." />
    </ModalForm>
  );
}

export default function AdminGallery() {
  const { confirm, open } = useModal();
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [activeCategory, setActiveCategory] = useState('Semua');
  const [notes, setNotes] = useState({}); // catatan cabang flyer: { [id foto]: nama cabang }

  const fetchImages = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const { data, error } = await supabase.from('gallery_images').select('id, url, category, title, alt, created_at').order('created_at', { ascending: false });
      if (error) throw error;
      setImages(data || []);
      readFlyerBranches().then(setNotes).catch(() => setNotes({})); // catatan opsional: gagal dimuat tidak menghalangi galeri
    } catch (error) {
      console.error('Gagal memuat galeri:', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const init = async () => {
      await fetchImages();
    };
    init();
  }, []);

  const handleDelete = async (img) => {
    const ok = await confirm({
      title: 'Hapus foto ini?',
      message: `Foto "${img.title}" akan dihapus permanen dari galeri website.`,
      confirmText: 'Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    const { error } = await supabase.from('gallery_images').delete().eq('id', img.id);
    if (error) {
      toast.error('Gagal menghapus foto');
      return;
    }
    setImages((prev) => prev.filter((i) => i.id !== img.id));
    if (notes[img.id]) setFlyerBranch(img.id, '').then(setNotes).catch(() => {}); // bersihkan catatan cabang milik foto ini
    toast.success('Foto dihapus');
  };

  const handleSaved = (saved, branch = '') => {
    setNotes((n) => {
      const next = { ...n };
      if (branch) next[saved.id] = branch;
      else delete next[saved.id];
      return next;
    });
    setImages((prev) => (prev.some((i) => i.id === saved.id) ? prev.map((i) => (i.id === saved.id ? saved : i)) : [saved, ...prev]));
  };

  // Form tambah/ubah foto tampil sebagai modal (bottom sheet di layar sempit).
  const openForm = (image) =>
    open((close) => <PhotoForm image={image} notes={notes} onCancel={close} onSaved={(saved, branch) => { handleSaved(saved, branch); close(); }} />, { size: 'md' });

  const filteredImages = activeCategory === 'Semua' ? images : images.filter((img) => img.category === activeCategory);

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader title="Galeri" subtitle="Foto yang tampil di galeri situs publik." actions={<Btn icon={FiPlus} onClick={() => openForm(null)} className="shrink-0">Tambah Foto</Btn>} />

      <div className="flex items-center gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filter kategori">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={activeCategory === cat}
            onClick={() => setActiveCategory(cat)}
            className={`shrink-0 min-h-10 px-3.5 rounded-lg text-xs font-bold transition border cursor-pointer ${
              activeCategory === cat ? 'bg-yellow-500 text-ink-900 border-yellow-500' : 'bg-white hover:bg-bg text-ink-700 border-line'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {loadError ? (
        <ErrorState title="Gagal memuat galeri" onRetry={fetchImages} />
      ) : loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : filteredImages.length === 0 ? (
        <EmptyBlock icon={FiImage} title={images.length === 0 ? 'Belum ada foto' : 'Tidak ada foto di kategori ini'} text={images.length === 0 ? 'Klik "Tambah Foto" untuk mengunggah foto pertama.' : 'Pilih kategori lain.'} />
      ) : (
        <ul className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {filteredImages.map((img) => (
            <li key={img.id} className="bg-white border border-line rounded-xl overflow-hidden flex flex-col min-w-0">
              <img src={img.url} alt={img.alt || img.title} loading="lazy" className="w-full aspect-4/3 object-cover bg-bg" />
              <div className="p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink-900 truncate">{img.title}</p>
                  <p className="text-xs text-yellow-800 font-semibold truncate">{img.category}{notes[img.id] ? ` · ${notes[img.id]}` : ''}</p>
                </div>
                <div className="flex items-center shrink-0">
                  <IconButton icon={FiEdit2} label={`Ubah foto ${img.title}`} onClick={() => openForm(img)} />
                  <IconButton icon={FiTrash2} label={`Hapus foto ${img.title}`} tone="danger" onClick={() => handleDelete(img)} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
