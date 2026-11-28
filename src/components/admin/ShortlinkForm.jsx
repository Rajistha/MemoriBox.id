'use client';

import React, { useState } from 'react';
import { Field, ModalForm } from '@/components/admin/PhotoboxUi';
import { ROOT_DOMAIN } from '@/lib/domains';
import { RESERVED_SLUGS } from '@/lib/reservedSlugs';

// Kata yang dipakai halaman situs; tidak boleh jadi slug karena akan tertutup.
const RESERVED = RESERVED_SLUGS;

export const cleanSlug = (v) => String(v || '').toLowerCase().trim().replace(/[^a-z0-9-_]/g, '');

/**
 * Form (isi modal) membuat shortlink: slug dan alamat tujuan sekaligus. onSubmit harus menyimpan ke database dan melempar galat bila gagal.
 * onClose(true) dipanggil setelah berhasil, onClose(false) saat dibatalkan.
 */
export default function ShortlinkForm({ existing = [], onSubmit, onClose }) {
  const [slug, setSlug] = useState('');
  const [destination, setDestination] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    const clean = cleanSlug(slug);
    const url = destination.trim();
    if (!clean) return setError('Slug wajib diisi (huruf kecil, angka, tanda hubung).');
    if (RESERVED.includes(clean)) return setError(`"/${clean}" dipakai halaman situs. Pilih slug lain.`);
    if (existing.some((l) => l.slug === clean)) return setError(`Slug "/${clean}" sudah digunakan.`);
    if (!/^https?:\/\/\S+\.\S+/i.test(url)) return setError('Alamat tujuan harus berawalan http:// atau https://.');
    setError('');
    setBusy(true);
    try {
      await onSubmit({ slug: clean, destination: url });
      onClose(true);
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan shortlink.');
      setBusy(false);
    }
  };

  return (
    <ModalForm title="Buat Shortlink" subtitle="Tautan pendek yang diarahkan ke alamat tujuan." onSubmit={submit} onCancel={() => onClose(false)} busy={busy} error={error}>
      <Field label="Slug *" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="promo-november" autoFocus helper={`${ROOT_DOMAIN}/${cleanSlug(slug) || 'slug'}`} />
      <Field label="Alamat tujuan *" value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="https://..." inputMode="url" />
    </ModalForm>
  );
}
