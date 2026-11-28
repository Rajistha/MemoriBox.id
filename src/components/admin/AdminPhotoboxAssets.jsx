'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { FiSearch, FiPlus, FiEdit2, FiTrash2, FiImage } from 'react-icons/fi';
import { photoboxApi, uploadImage, keyFromUrl } from '@/lib/photobox';
import { usePhotoboxList } from '@/lib/usePhotoboxList';
import { useModal } from '@/components/ui/ModalProvider';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import PhotoboxImageField from '@/components/admin/PhotoboxImageField';
import { PageHeader, Section, EmptyBlock, RemoteImage, IconButton, Btn as Button, Field as Input, FormActions, FormError } from '@/components/admin/PhotoboxUi';

// Sticker dan splash screen punya bentuk yang sama: nama + satu gambar. Satu komponen, dua konfigurasi.
export const ASSET_CONFIGS = {
  sticker: {
    path: 'photo-session-stickers',
    field: 'stickerSource',
    fileType: 'STICKER',
    noun: 'Sticker',
    title: 'Sticker',
    subtitle: 'Sticker yang bisa dipilih pelanggan saat sesi foto.',
    namePlaceholder: 'Sticker Bunga',
    aspect: 'aspect-square',
    grid: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5',
  },
  splash: {
    path: 'splash-screens',
    field: 'splashScreenSource',
    fileType: 'SPLASH_SCREEN',
    noun: 'Splash Screen',
    title: 'Splash Screen',
    subtitle: 'Gambar layar awal yang tampil di mesin photobox.',
    namePlaceholder: 'Splash Natal',
    aspect: 'aspect-video',
    grid: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  },
};

function AssetForm({ config, existing, onDone, onCancel }) {
  const [name, setName] = useState(existing?.name || '');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isEdit = Boolean(existing);

  const submit = async (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return setError('Nama wajib diisi.');
    if (!isEdit && !file) return setError('Pilih gambar terlebih dahulu.');
    setError('');
    setBusy(true);
    try {
      // Gambar baru diunggah dulu; tanpa gambar baru, pakai key gambar lama.
      const key = file ? await uploadImage(file, config.fileType) : keyFromUrl(existing[config.field]);
      if (!key) throw new Error('Gambar lama tidak dapat dikenali. Pilih gambar baru.');
      const body = { name: cleanName, [config.field]: key };
      if (isEdit) await photoboxApi(`${config.path}/${existing.id}`, { method: 'PUT', body });
      else await photoboxApi(config.path, { method: 'POST', body });
      onDone();
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan.');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 max-w-3xl">
      <PageHeader title={`${isEdit ? 'Ubah' : 'Tambah'} ${config.noun}`} onBack={onCancel} sticky actions={<FormActions onCancel={onCancel} busy={busy} />} />
      <FormError error={error} />
      <Section title="Detail">
        <div className="space-y-4">
          <Input label="Nama *" value={name} onChange={(e) => setName(e.target.value)} placeholder={config.namePlaceholder} autoFocus maxLength={255} />
          <PhotoboxImageField
            label={`Gambar ${isEdit ? '' : '*'}`}
            url={existing?.[config.field]}
            file={file}
            onChange={setFile}
            aspectClass={config.aspect}
          />
        </div>
      </Section>
    </form>
  );
}

export default function AdminPhotoboxAssets({ kind }) {
  const config = ASSET_CONFIGS[kind];
  const { confirm } = useModal();
  const list = usePhotoboxList(config.path, { paged: false });
  const [form, setForm] = useState(null); // null = daftar; { existing } = form

  const remove = async (item) => {
    const ok = await confirm({
      title: `Hapus ${config.noun.toLowerCase()} "${item.name}"?`,
      message: 'Item ini tidak akan tersedia lagi di aplikasi photobox. Tindakan ini tidak dapat dibatalkan.',
      confirmText: 'Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await photoboxApi(`${config.path}/${item.id}`, { method: 'DELETE' });
      toast.success(`${config.noun} dihapus`);
      list.reload();
    } catch (err) {
      toast.error(err?.message || 'Gagal menghapus.');
    }
  };

  if (form) {
    return (
      <div className="pb-24 lg:pb-0">
        <AssetForm
          key={form.existing?.id ?? 'new'}
          config={config}
          existing={form.existing}
          onCancel={() => setForm(null)}
          onDone={() => {
            toast.success(`${config.noun} disimpan`);
            setForm(null);
            list.reload();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader title={config.title} subtitle={config.subtitle} actions={<Button icon={FiPlus} onClick={() => setForm({ existing: null })}>Tambah {config.noun}</Button>} />
      <div className="max-w-sm">
        <Input icon={FiSearch} placeholder={`Cari ${config.noun.toLowerCase()}`} value={list.keyword} onChange={(e) => list.setKeyword(e.target.value)} aria-label={`Cari ${config.noun.toLowerCase()}`} />
      </div>

      {list.error ? (
        <ErrorState title={`Gagal memuat ${config.noun.toLowerCase()}`} message={list.error} onRetry={list.reload} />
      ) : list.loading ? (
        <div className={`grid gap-3 ${config.grid}`} aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-48" />
          ))}
        </div>
      ) : list.items.length === 0 ? (
        <EmptyBlock
          icon={FiImage}
          title={list.query ? `${config.noun} tidak ditemukan` : `Belum ada ${config.noun.toLowerCase()}`}
          text={list.query ? 'Coba kata kunci lain.' : 'Unggah yang pertama untuk mulai dipakai di cabang.'}
          action={!list.query && <Button icon={FiPlus} onClick={() => setForm({ existing: null })}>Tambah {config.noun}</Button>}
        />
      ) : (
        <ul className={`grid gap-3 ${config.grid}`}>
          {list.items.map((item) => (
            <li key={item.id} className="bg-white border border-line rounded-xl overflow-hidden flex flex-col min-w-0">
              <RemoteImage src={item[config.field]} alt={item.name} className={`w-full ${config.aspect} p-2`} />
              <div className="flex items-center gap-1 border-t border-line pl-3 pr-1 py-1">
                <p className="flex-1 min-w-0 text-sm font-bold text-ink-900 truncate" title={item.name}>{item.name}</p>
                <IconButton icon={FiEdit2} label={`Ubah ${item.name}`} onClick={() => setForm({ existing: item })} />
                <IconButton icon={FiTrash2} label={`Hapus ${item.name}`} tone="danger" onClick={() => remove(item)} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
