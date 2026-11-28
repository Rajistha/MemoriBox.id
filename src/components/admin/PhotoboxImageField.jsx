'use client';

import React, { useEffect, useRef, useState } from 'react';
import { FiImage, FiUploadCloud } from 'react-icons/fi';

const MAX_MB = 20;

/**
 * Pilih gambar langsung di halaman (klik atau seret), tanpa modal. Berkas belum diunggah di sini:
 * induk mengunggahnya saat formulir disimpan, sehingga membatalkan formulir tidak meninggalkan berkas yatim.
 * `url` = gambar yang sudah tersimpan (mode ubah); `file` = pilihan baru. Gambar diunggah apa adanya (tanpa kompresi).
 */
export default function PhotoboxImageField({ label, url, file, onChange, hint, aspectClass = 'aspect-video' }) {
  const inputRef = useRef(null);
  const [objectUrl, setObjectUrl] = useState('');
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!file) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setObjectUrl('');
      return undefined;
    }
    const u = URL.createObjectURL(file);
    setObjectUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const preview = objectUrl || url;

  const take = (picked) => {
    if (!picked) return;
    if (!picked.type.startsWith('image/')) return setError('Hanya berkas gambar yang didukung.');
    if (picked.size > MAX_MB * 1024 * 1024) return setError(`Ukuran gambar maksimal ${MAX_MB} MB.`);
    setError('');
    onChange(picked);
  };

  return (
    <div className="flex flex-col gap-1.5">
      {label && <span className="text-xs font-bold text-ink-700 tracking-wide">{label}</span>}
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} />
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); take(e.dataTransfer.files?.[0]); }}
        aria-label={preview ? 'Ganti gambar' : 'Pilih gambar'}
        className={`relative w-full ${aspectClass} max-h-72 rounded-xl border-2 border-dashed flex items-center justify-center overflow-hidden cursor-pointer transition focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-500 ${dragging ? 'border-yellow-500 bg-yellow-50' : 'border-line bg-bg hover:border-yellow-400'}`}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Pratinjau" className="size-full object-contain" />
        ) : (
          <span className="flex flex-col items-center gap-1.5 text-ink-500 px-4 text-center">
            <FiImage size={28} aria-hidden="true" />
            <span className="text-sm font-bold text-ink-700">Klik atau seret gambar ke sini</span>
            <span className="text-xs">JPG, PNG, WebP · maks {MAX_MB} MB</span>
          </span>
        )}
        {preview && (
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-white/95 border border-line px-2.5 py-1.5 text-xs font-bold text-ink-700 shadow-xs">
            <FiUploadCloud size={13} aria-hidden="true" /> Ganti gambar
          </span>
        )}
      </div>
      {file && <span className="text-xs text-ink-500 truncate">{file.name} · {(file.size / 1024).toFixed(0)} KB</span>}
      {error && <span className="text-xs text-danger font-medium" role="alert">{error}</span>}
      {hint && !error && <span className="text-xs text-ink-500">{hint}</span>}
    </div>
  );
}
