/* eslint-disable @next/next/no-img-element */
'use client';

import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import toast from 'react-hot-toast';
import { FiTrash2, FiUpload, FiPlus, FiEdit2, FiExternalLink, FiBriefcase } from 'react-icons/fi';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useModal } from '@/components/ui/ModalProvider';
import { PageHeader, Btn, Field, IconButton, EmptyBlock, ModalForm, FormGroup } from '@/components/admin/PhotoboxUi';

const MAX_FILE = 5 * 1024 * 1024; // 5 MB

/** Form tambah / ubah logo klien (isi modal). */
function LogoForm({ logo, onCancel, onSaved }) {
  const fileInputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [localPreview, setLocalPreview] = useState('');
  const [clientName, setClientName] = useState(logo?.client_name || '');
  const [instagramUrl, setInstagramUrl] = useState(logo?.instagram_url || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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

  const preview = localPreview || logo?.logo_url || '';

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (selected.size > MAX_FILE) {
      setError('Ukuran file maksimal 5MB.');
      return;
    }
    setError('');
    setFile(selected);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!clientName.trim()) return setError('Nama klien wajib diisi.');
    if (!logo && !file) return setError('Pilih file logo terlebih dahulu.');
    setError('');
    setBusy(true);
    try {
      let publicUrl = logo?.logo_url || '';
      if (file) {
        const fileExt = file.name ? file.name.split('.').pop() : 'png';
        const fileName = `logo_${Date.now()}.${fileExt}`;
        const { error: uploadError } = await supabase.storage.from('logos').upload(fileName, file);
        if (uploadError) throw uploadError;
        publicUrl = supabase.storage.from('logos').getPublicUrl(fileName).data.publicUrl;
      }
      const payload = { client_name: clientName.trim(), logo_url: publicUrl, instagram_url: instagramUrl.trim() };
      if (logo) {
        const { error: updateError } = await supabase.from('client_logos').update(payload).eq('id', logo.id);
        if (updateError) throw updateError;
        toast.success('Logo klien diperbarui');
        onSaved({ ...logo, ...payload });
      } else {
        const { data, error: insertError } = await supabase.from('client_logos').insert([payload]).select().single();
        if (insertError) throw insertError;
        toast.success('Logo klien ditambahkan');
        onSaved(data);
      }
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan logo.');
      setBusy(false);
    }
  };

  return (
    <ModalForm title={logo ? 'Ubah Logo' : 'Tambah Logo'} subtitle="Logo klien dan mitra yang tampil di situs publik." onSubmit={submit} onCancel={onCancel} busy={busy} saveLabel="Simpan logo" error={error}>
      <FormGroup title="File logo" description="PNG transparan disarankan. Maksimal 5MB.">
        <input type="file" ref={fileInputRef} accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={handleFileChange} className="hidden" />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full border border-dashed border-ink-300 hover:border-yellow-500 hover:bg-yellow-50/50 rounded-xl p-5 text-center transition flex flex-col items-center justify-center gap-2 bg-bg cursor-pointer min-h-32"
          aria-label="Pilih file logo"
        >
          {preview ? (
            <img src={preview} alt="Pratinjau logo" className="h-24 object-contain" />
          ) : (
            <>
              <span className="size-10 rounded-lg bg-yellow-100 text-yellow-800 flex items-center justify-center">
                <FiUpload size={18} aria-hidden="true" />
              </span>
              <span className="text-sm font-medium text-ink-700">Pilih logo</span>
            </>
          )}
          {preview && <span className="text-xs font-bold text-yellow-800">Ganti file</span>}
        </button>
      </FormGroup>
      <Field label="Nama klien / brand *" value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Misal: Bank Mandiri, Telkom, Tokopedia" autoFocus />
      <Field label="Tautan profil / Instagram (opsional)" type="url" value={instagramUrl} onChange={(e) => setInstagramUrl(e.target.value)} placeholder="https://instagram.com/nama_klien" inputMode="url" />
    </ModalForm>
  );
}

export default function AdminLogos() {
  const { confirm, open } = useModal();
  const [logos, setLogos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const fetchLogos = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const { data, error } = await supabase.from('client_logos').select('id, client_name, logo_url, instagram_url, created_at').order('created_at', { ascending: false });
      if (error) throw error;
      setLogos(data || []);
    } catch (error) {
      console.warn('Logos load error:', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const init = async () => {
      await fetchLogos();
    };
    init();
  }, []);

  const handleDelete = async (logo) => {
    const ok = await confirm({
      title: 'Hapus logo ini?',
      message: `Logo "${logo.client_name}" akan dihapus dari daftar partner.`,
      confirmText: 'Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    const { error } = await supabase.from('client_logos').delete().eq('id', logo.id);
    if (error) {
      toast.error('Gagal menghapus logo');
      return;
    }
    setLogos((prev) => prev.filter((l) => l.id !== logo.id));
    toast.success('Logo klien dihapus');
  };

  const handleSaved = (saved) => {
    setLogos((prev) => (prev.some((l) => l.id === saved.id) ? prev.map((l) => (l.id === saved.id ? saved : l)) : [saved, ...prev]));
  };

  // Form tambah/ubah logo tampil sebagai modal (bottom sheet di layar sempit).
  const openForm = (logo) =>
    open((close) => <LogoForm logo={logo} onCancel={close} onSaved={(saved) => { handleSaved(saved); close(); }} />, { size: 'md' });

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader title="Logo Mitra" subtitle="Logo klien dan mitra yang tampil di situs publik." actions={<Btn icon={FiPlus} onClick={() => openForm(null)} className="shrink-0">Tambah Logo</Btn>} />

      {loadError ? (
        <ErrorState title="Gagal memuat logo" onRetry={fetchLogos} />
      ) : loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3" aria-busy="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : logos.length === 0 ? (
        <EmptyBlock icon={FiBriefcase} title="Belum ada logo" text='Klik "Tambah Logo" untuk menambahkan logo klien pertama.' />
      ) : (
        <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {logos.map((logo) => (
            <li key={logo.id} className="bg-white border border-line rounded-xl p-4 flex flex-col items-center text-center min-w-0">
              <div className="size-20 rounded-lg bg-bg border border-line flex items-center justify-center p-2 mb-3 overflow-hidden">
                <img src={logo.logo_url} alt={logo.client_name} className="max-h-full max-w-full object-contain" />
              </div>
              <p className="font-bold text-sm text-ink-900 truncate max-w-full font-heading">{logo.client_name}</p>
              {logo.instagram_url ? (
                <a href={logo.instagram_url} target="_blank" rel="noreferrer" className="text-xs text-yellow-800 font-semibold hover:underline mt-1 inline-flex items-center gap-1">
                  Instagram <FiExternalLink size={10} aria-hidden="true" />
                </a>
              ) : (
                <span className="text-xs text-ink-300 mt-1">Tanpa tautan</span>
              )}
              <div className="mt-2 flex items-center">
                <IconButton icon={FiEdit2} label={`Ubah logo ${logo.client_name}`} onClick={() => openForm(logo)} />
                <IconButton icon={FiTrash2} label={`Hapus logo ${logo.client_name}`} tone="danger" onClick={() => handleDelete(logo)} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
