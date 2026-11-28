'use client';

import React, { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { FiSearch, FiPlus, FiEdit2, FiTrash2, FiLayout, FiCopy, FiX } from 'react-icons/fi';
import { photoboxApi, uploadImage, keyFromUrl } from '@/lib/photobox';
import { usePhotoboxList } from '@/lib/usePhotoboxList';
import { useModal } from '@/components/ui/ModalProvider';
import Badge from '@/components/ui/Badge';
import CustomListbox from '@/components/ui/CustomListbox';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import PhotoboxImageField from '@/components/admin/PhotoboxImageField';
import { PageHeader, Section, EmptyBlock, RemoteImage, IconButton, Btn as Button, Field as Input, FormActions, FormError } from '@/components/admin/PhotoboxUi';

const FRAME_FIELDS = [
  { key: 'order', label: 'Urutan', min: 0 },
  { key: 'x', label: 'X', min: 0 },
  { key: 'y', label: 'Y', min: 0 },
  { key: 'width', label: 'Lebar', min: 0 },
  { key: 'height', label: 'Tinggi', min: 0 },
  { key: 'rotation', label: 'Rotasi', min: null }, // boleh negatif
  { key: 'layer', label: 'Layer', min: 0 },
];

const emptyFrame = (n) => ({ order: String(n), x: '0', y: '0', width: '300', height: '300', rotation: '0', layer: String(n - 1) });
const toInt = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/** Pratinjau tata letak. Bingkai foto bisa diseret untuk memindahkan posisinya (X dan Y ikut berubah). */
function LayoutPreview({ imageUrl, canvasW, canvasH, layoutLayer, frames, selected, onSelect, onMove }) {
  const boxRef = useRef(null);
  const drag = useRef(null);
  const cw = toInt(canvasW);
  const ch = toInt(canvasH);

  if (!(cw > 0) || !(ch > 0)) {
    return <p className="text-xs text-ink-500">Isi lebar dan tinggi kanvas untuk melihat pratinjau.</p>;
  }

  const start = (e, i) => {
    e.preventDefault();
    onSelect(i);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { i, sx: e.clientX, sy: e.clientY, ox: toInt(frames[i].x) || 0, oy: toInt(frames[i].y) || 0 };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d || !boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    const scale = cw / rect.width; // piksel layar -> satuan kanvas
    onMove(d.i, Math.max(0, Math.round(d.ox + (e.clientX - d.sx) * scale)), Math.max(0, Math.round(d.oy + (e.clientY - d.sy) * scale)));
  };
  const end = () => {
    drag.current = null;
  };

  return (
    <div
      ref={boxRef}
      className="relative mx-auto bg-[repeating-conic-gradient(var(--color-bg)_0%_25%,white_0%_50%)] bg-[length:16px_16px] border border-line rounded-lg overflow-hidden touch-none select-none"
      style={{ aspectRatio: `${cw} / ${ch}`, maxHeight: '70vh', maxWidth: '100%' }}
    >
      {imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" draggable={false} className="absolute inset-0 size-full object-fill pointer-events-none" style={{ zIndex: Number(layoutLayer) || 0 }} />
      )}
      {frames.map((f, i) => {
        const x = toInt(f.x);
        const y = toInt(f.y);
        const w = toInt(f.width);
        const h = toInt(f.height);
        if ([x, y, w, h].some((n) => Number.isNaN(n))) return null;
        const on = selected === i;
        return (
          <div
            key={i}
            onPointerDown={(e) => start(e, i)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            className={`absolute flex items-center justify-center text-xs font-bold text-ink-900 cursor-move border-2 ${on ? 'border-yellow-600 bg-yellow-400/50' : 'border-dashed border-yellow-600/70 bg-yellow-300/30'}`}
            style={{
              left: `${(x / cw) * 100}%`,
              top: `${(y / ch) * 100}%`,
              width: `${(w / cw) * 100}%`,
              height: `${(h / ch) * 100}%`,
              transform: `rotate(${Number(f.rotation) || 0}deg)`,
              zIndex: (Number(f.layer) || 0) + 1,
            }}
          >
            {f.order}
          </div>
        );
      })}
    </div>
  );
}

function TemplateForm({ existing, categories, onDone, onCancel }) {
  const isEdit = Boolean(existing);
  const [name, setName] = useState(existing?.name || '');
  const [category, setCategory] = useState(existing?.category || '');
  const [file, setFile] = useState(null);
  const [layoutLayer, setLayoutLayer] = useState(String(existing?.layoutImage?.layer ?? 0));
  const [canvasW, setCanvasW] = useState(String(existing?.canvas?.width ?? ''));
  const [canvasH, setCanvasH] = useState(String(existing?.canvas?.height ?? ''));
  const [frames, setFrames] = useState(
    existing?.frames?.length
      ? existing.frames.map((f) => Object.fromEntries(FRAME_FIELDS.map(({ key }) => [key, String(f[key])])))
      : [emptyFrame(1)]
  );
  const [selected, setSelected] = useState(0);
  const [advanced, setAdvanced] = useState(false); // tampilkan kolom Urutan dan Layer
  const [previewUrl, setPreviewUrl] = useState(existing?.layoutImage?.source || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Pratinjau memakai gambar yang baru dipilih bila ada.
  useEffect(() => {
    if (!file) return undefined;
    const u = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreviewUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const setFrame = (i, key, value) => setFrames((list) => list.map((f, idx) => (idx === i ? { ...f, [key]: value } : f)));
  const moveFrame = (i, x, y) => setFrames((list) => list.map((f, idx) => (idx === i ? { ...f, x: String(x), y: String(y) } : f)));
  const addFrame = () => {
    setFrames((list) => [...list, emptyFrame(list.length + 1)]);
    setSelected(frames.length);
  };
  const duplicateFrame = (i) => {
    setFrames((list) => [...list, { ...list[i], order: String(list.length + 1), layer: String(list.length) }]);
    setSelected(frames.length);
  };
  const removeFrame = (i) => {
    setFrames((list) => list.filter((_, idx) => idx !== i));
    setSelected(0);
  };

  const submit = async (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanCategory = category.trim();
    if (!cleanName) return setError('Nama template wajib diisi.');
    if (!cleanCategory) return setError('Kategori wajib diisi.');
    if (!isEdit && !file) return setError('Pilih gambar layout terlebih dahulu.');

    const cw = toInt(canvasW);
    const ch = toInt(canvasH);
    const layer = toInt(layoutLayer);
    if (![cw, ch, layer].every(Number.isInteger) || cw < 1 || ch < 1 || layer < 0) return setError('Lebar dan tinggi kanvas wajib diisi (bilangan bulat positif).');
    if (frames.length === 0) return setError('Tambahkan minimal satu bingkai foto.');

    const parsedFrames = [];
    for (let i = 0; i < frames.length; i += 1) {
      const out = {};
      for (const { key, label, min } of FRAME_FIELDS) {
        const n = toInt(frames[i][key]);
        if (!Number.isInteger(n)) return setError(`Bingkai ${i + 1}: "${label}" harus bilangan bulat.`);
        if (min !== null && n < min) return setError(`Bingkai ${i + 1}: "${label}" tidak boleh negatif.`);
        out[key] = n;
      }
      parsedFrames.push(out);
    }

    setError('');
    setBusy(true);
    try {
      const key = file ? await uploadImage(file, 'TEMPLATE') : keyFromUrl(existing.layoutImage?.source);
      if (!key) throw new Error('Gambar lama tidak dapat dikenali. Pilih gambar baru.');
      const body = {
        name: cleanName,
        category: cleanCategory,
        layoutImage: { source: key, layer },
        frames: parsedFrames,
        canvas: { width: cw, height: ch },
      };
      if (isEdit) await photoboxApi(`photo-session-templates/${existing.id}`, { method: 'PUT', body });
      else await photoboxApi('photo-session-templates', { method: 'POST', body });
      onDone();
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan template.');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <PageHeader title={isEdit ? 'Ubah Template' : 'Tambah Template'} onBack={onCancel} sticky actions={<FormActions onCancel={onCancel} busy={busy} />} />
      <FormError error={error} />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_22rem] gap-4 items-start">
        <div className="space-y-4 min-w-0">
          <Section title="Informasi">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Nama *" value={name} onChange={(e) => setName(e.target.value)} placeholder="Strip 4 Foto" autoFocus maxLength={255} />
              <div>
                <Input label="Kategori *" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Strip" list="photobox-template-categories" maxLength={100} />
                <datalist id="photobox-template-categories">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>
          </Section>

          <Section title="Gambar & kanvas" description="Ukuran kanvas adalah satuan koordinat bingkai, bukan piksel gambar.">
            <div className="space-y-4">
              <PhotoboxImageField label={`Gambar layout ${isEdit ? '' : '*'}`} url={existing?.layoutImage?.source} file={file} onChange={setFile} aspectClass="aspect-[16/7]" />
              <div className="grid grid-cols-3 gap-3">
                <Input label="Lebar kanvas *" value={canvasW} onChange={(e) => setCanvasW(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="1200" />
                <Input label="Tinggi kanvas *" value={canvasH} onChange={(e) => setCanvasH(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="1800" />
                <Input label="Layer gambar" value={layoutLayer} onChange={(e) => setLayoutLayer(e.target.value.replace(/\D/g, ''))} inputMode="numeric" />
              </div>
            </div>
          </Section>

          <Section
            title={`Bingkai foto (${frames.length})`}
            action={<Button variant="secondary" icon={FiPlus} onClick={addFrame}>Tambah</Button>}
            flush
          >
            {(() => {
              const cols = FRAME_FIELDS.filter((c) => advanced || (c.key !== 'order' && c.key !== 'layer'));
              const grid = { gridTemplateColumns: `1.75rem repeat(${cols.length}, minmax(0, 1fr)) 5rem` };
              return (
                <div className="px-3 sm:px-4 pb-3">
                  <div className="grid items-center gap-1.5 py-2 text-[11px] font-bold text-ink-500" style={grid}>
                    <span>#</span>
                    {cols.map((c) => (
                      <span key={c.key} className="text-center">{c.label}</span>
                    ))}
                    <span />
                  </div>
                  <ul className="space-y-1.5">
                    {frames.map((f, i) => (
                      <li key={i} className={`grid items-center gap-1.5 rounded-lg ${selected === i ? 'bg-yellow-50' : ''}`} style={grid} onFocusCapture={() => setSelected(i)} onClick={() => setSelected(i)}>
                        <span className="text-xs font-bold text-ink-700 text-center">{i + 1}</span>
                        {cols.map((c) => (
                          <input
                            key={c.key}
                            type="number"
                            step="1"
                            min={c.min ?? undefined}
                            value={f[c.key]}
                            onChange={(e) => setFrame(i, c.key, e.target.value)}
                            aria-label={`${c.label} bingkai ${i + 1}`}
                            className="w-full min-w-0 h-9 px-1.5 rounded-md border border-line bg-white text-sm text-center text-ink-900 focus:outline-none focus:ring-2 focus:ring-yellow-500"
                          />
                        ))}
                        <div className="flex items-center justify-end">
                          <button type="button" onClick={() => duplicateFrame(i)} className="size-8 flex items-center justify-center rounded-md text-ink-500 hover:bg-bg cursor-pointer" aria-label={`Gandakan bingkai ${i + 1}`} title="Gandakan"><FiCopy size={14} /></button>
                          <button type="button" onClick={() => frames.length > 1 && removeFrame(i)} disabled={frames.length === 1} className="size-8 flex items-center justify-center rounded-md text-red-600 hover:bg-red-50 disabled:opacity-30 cursor-pointer" aria-label={`Hapus bingkai ${i + 1}`} title="Hapus"><FiX size={15} /></button>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <label className="mt-3 flex items-center gap-2 text-xs text-ink-700 cursor-pointer select-none min-h-8">
                    <input type="checkbox" checked={advanced} onChange={(e) => setAdvanced(e.target.checked)} className="size-4 accent-yellow-500" />
                    Tampilkan Urutan dan Layer (terisi otomatis)
                  </label>
                </div>
              );
            })()}
          </Section>
        </div>

        <div className="lg:sticky lg:top-24 min-w-0">
          <Section title="Pratinjau" description="Geser kotak untuk mengatur posisi.">
            <LayoutPreview imageUrl={previewUrl} canvasW={canvasW} canvasH={canvasH} layoutLayer={layoutLayer} frames={frames} selected={selected} onSelect={setSelected} onMove={moveFrame} />
          </Section>
        </div>
      </div>

    </form>
  );
}

export default function AdminPhotoboxTemplates() {
  const { confirm } = useModal();
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(null); // null = daftar; { existing } = form
  const list = usePhotoboxList('photo-session-templates', { paged: false, extra: { category } });

  useEffect(() => {
    const controller = new AbortController();
    photoboxApi('photo-session-templates/categories', { signal: controller.signal })
      .then((res) => setCategories(res?.content || []))
      .catch(() => {});
    return () => controller.abort();
  }, [list.items.length]);

  const remove = async (item) => {
    const ok = await confirm({
      title: `Hapus template "${item.name}"?`,
      message: 'Template ini tidak akan tersedia lagi di aplikasi photobox. Tindakan ini tidak dapat dibatalkan.',
      confirmText: 'Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await photoboxApi(`photo-session-templates/${item.id}`, { method: 'DELETE' });
      toast.success('Template dihapus');
      list.reload();
    } catch (err) {
      toast.error(err?.message || 'Gagal menghapus.');
    }
  };

  if (form) {
    return (
      <div className="pb-24 lg:pb-0">
        <TemplateForm
          key={form.existing?.id ?? 'new'}
          existing={form.existing}
          categories={categories}
          onCancel={() => setForm(null)}
          onDone={() => {
            toast.success('Template disimpan');
            setForm(null);
            list.reload();
          }}
        />
      </div>
    );
  }

  const categoryOptions = [{ value: '', label: 'Semua kategori' }, ...categories.map((c) => ({ value: c, label: c }))];

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader title="Template" actions={<Button icon={FiPlus} onClick={() => setForm({ existing: null })}>Tambah Template</Button>} />
      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,20rem)_14rem] gap-2">
        <Input icon={FiSearch} placeholder="Cari template" value={list.keyword} onChange={(e) => list.setKeyword(e.target.value)} aria-label="Cari template" />
        <CustomListbox options={categoryOptions} value={category} onChange={setCategory} />
      </div>

      {list.error ? (
        <ErrorState title="Gagal memuat template" message={list.error} onRetry={list.reload} />
      ) : list.loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-64" />
          ))}
        </div>
      ) : list.items.length === 0 ? (
        <EmptyBlock
          icon={FiLayout}
          title={list.query || category ? 'Template tidak ditemukan' : 'Belum ada template'}
          text={list.query || category ? 'Coba kata kunci atau kategori lain.' : 'Buat template pertama untuk dipakai di cabang.'}
          action={!list.query && !category && <Button icon={FiPlus} onClick={() => setForm({ existing: null })}>Tambah Template</Button>}
        />
      ) : (
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {list.items.map((t) => (
            <li key={t.id} className="bg-white border border-line rounded-xl overflow-hidden flex flex-col min-w-0">
              <RemoteImage src={t.layoutImage?.source} alt={t.name} className="w-full aspect-[2/3] p-2" />
              <div className="border-t border-line px-3 pt-2.5 pb-1.5">
                <p className="text-sm font-bold text-ink-900 truncate" title={t.name}>{t.name}</p>
                <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                  <Badge variant="neutral" size="sm">{t.category}</Badge>
                  <span className="text-[11px] text-ink-500">{t.frames?.length ?? 0} foto</span>
                </div>
              </div>
              <div className="flex items-center justify-end px-1 pb-1">
                <IconButton icon={FiEdit2} label={`Ubah ${t.name}`} onClick={() => setForm({ existing: t })} />
                <IconButton icon={FiTrash2} label={`Hapus ${t.name}`} tone="danger" onClick={() => remove(t)} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
