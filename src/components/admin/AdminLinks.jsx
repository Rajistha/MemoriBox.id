'use client';

import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  FiPlus,
  FiTrash2,
  FiEdit2,
  FiEye,
  FiEyeOff,
  FiLink,
  FiCamera,
  FiCalendar,
  FiTag,
  FiStar,
  FiGlobe,
  FiShare2,
  FiSettings,
  FiImage,
  FiArrowUp,
  FiArrowDown,
  FiExternalLink,
  FiSave,
  FiX,
} from 'react-icons/fi';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useModal } from '@/components/ui/ModalProvider';
import { PageHeader, Btn, Field, IconButton, EmptyBlock, ModalForm, FormGroup } from '@/components/admin/PhotoboxUi';
import { supabase } from '@/lib/supabase';
import { openExternal } from '@/lib/openExternal';
import { siteUrl, isLocalHost } from '@/lib/domains';
import { DEFAULT_LINKTREE_PROFILE, DEFAULT_LINKS } from '@/lib/linktreeDefaults';
import LinkTreeView from '@/components/landing/LinkTreeView';

const PRESET_ICONS = [
  { id: 'camera', label: 'Kamera', Icon: FiCamera },
  { id: 'calendar', label: 'Jadwal', Icon: FiCalendar },
  { id: 'image', label: 'Galeri', Icon: FiImage },
  { id: 'ticket', label: 'Pricelist', Icon: FiTag },
  { id: 'star', label: 'Unggulan', Icon: FiStar },
  { id: 'globe', label: 'Website', Icon: FiGlobe },
  { id: 'whatsapp', label: 'WhatsApp', Icon: FiShare2 },
  { id: 'link', label: 'Tautan', Icon: FiLink },
];

const isHeader = (item) => item.type === 'header';
const EMPTY_LINK = { title: '', subtitle: '', url: '', badge: '', isHighlighted: false, openNewTab: false, isActive: true, icon: 'camera', sectionId: '' };

/**
 * Pratinjau halaman bio publik di bingkai ponsel. Memakai komponen yang sama dengan halaman asli, jadi tampilannya identik
 * dan ikut berubah saat tautan diedit (termasuk yang belum disimpan). Isinya tidak bisa diklik; hanya bisa digulir.
 */
function BioPreview({ profile, links, className = '' }) {
  return (
    <div className={`rounded-3xl border-4 border-ink-900 bg-white overflow-hidden ${className}`}>
      <div className="h-full overflow-y-auto overscroll-contain">
        <div className="pointer-events-none select-none" aria-hidden="true">
          <LinkTreeView profile={profile} links={links} preview />
        </div>
      </div>
    </div>
  );
}

/** Form (isi modal) tambah / ubah satu tautan bio. Perubahan baru masuk daftar lokal; disimpan ke database lewat "Simpan perubahan". */
function LinkForm({ link, onCancel, onSubmit }) {
  const [form, setForm] = useState(link ? { ...EMPTY_LINK, ...link, sectionId: '' } : EMPTY_LINK);
  const [error, setError] = useState('');

  const submit = (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.url.trim()) return setError('Judul dan URL wajib diisi.');
    onSubmit({ ...form, title: form.title.trim(), url: form.url.trim() });
  };

  return (
    <ModalForm title={link ? 'Ubah Tautan' : 'Tambah Tautan'} subtitle="Tautan tampil di halaman bio publik." onSubmit={submit} onCancel={onCancel} saveLabel="Simpan tautan" error={error}>
      <Field label="Judul tautan *" placeholder="Misal: Booking Jadwal Photobooth" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus />
      <Field label="Sub-judul / keterangan" placeholder="Misal: Cek ketersediaan tanggal & reservasi" value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} />
      <Field label="Target URL *" placeholder="https://... atau /#pricelist" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
      <div>
        <span className="block text-xs font-bold text-ink-700 tracking-wide mb-1.5">Ikon tautan</span>
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Ikon tautan">
          {PRESET_ICONS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={form.icon === id}
              onClick={() => setForm({ ...form, icon: id })}
              className={`min-h-14 p-2 rounded-lg border flex flex-col items-center justify-center gap-1 transition cursor-pointer ${form.icon === id ? 'bg-yellow-500 text-ink-900 border-yellow-500 font-bold' : 'bg-white hover:bg-bg text-ink-700 border-line'}`}
            >
              <Icon size={16} aria-hidden="true" />
              <span className="text-xs">{label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="grid sm:grid-cols-2 gap-4 items-end">
        <Field label="Badge (opsional)" placeholder="Misal: Populer" value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} />
        <label className="flex items-center gap-3 min-h-10 cursor-pointer select-none">
          <input type="checkbox" checked={form.isHighlighted} onChange={(e) => setForm({ ...form, isHighlighted: e.target.checked })} className="size-5 accent-yellow-500" />
          <span className="text-sm font-medium text-ink-900">Sorot utama</span>
        </label>
      </div>
    </ModalForm>
  );
}

/** Form (isi modal) tambah / ubah header kategori. */
function SectionForm({ section, onCancel, onSubmit }) {
  const [title, setTitle] = useState(section?.title || '');
  const [error, setError] = useState('');

  const submit = (e) => {
    e.preventDefault();
    if (!title.trim()) return setError('Nama header wajib diisi.');
    onSubmit(title.trim());
  };

  return (
    <ModalForm title={section ? 'Ubah Header Kategori' : 'Tambah Header Kategori'} subtitle="Pengelompok tautan di halaman bio." onSubmit={submit} onCancel={onCancel} saveLabel="Simpan header" error={error}>
      <Field label="Nama header / kategori *" placeholder="Misal: Layanan & Booking" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
    </ModalForm>
  );
}

/** Form (isi modal) pengaturan profil bio-link; langsung disimpan ke database. */
function ProfileForm({ profile, onCancel, onSave }) {
  const [draft, setDraft] = useState(() => structuredClone(profile));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!draft.name?.trim() || !draft.handle?.trim()) return setError('Nama brand dan handle wajib diisi.');
    setError('');
    setBusy(true);
    const ok = await onSave(draft);
    if (!ok) setBusy(false);
  };

  return (
    <ModalForm title="Profil Bio-Link" subtitle="Identitas dan media sosial di halaman bio." onSubmit={submit} onCancel={onCancel} busy={busy} saveLabel="Simpan profil" error={error}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Nama brand *" value={draft.name || ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoFocus />
        <Field label="Handle *" value={draft.handle || ''} onChange={(e) => setDraft({ ...draft, handle: e.target.value })} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="bio-text" className="text-xs font-bold text-ink-700 tracking-wide">Bio ringkas</label>
        <textarea
          id="bio-text"
          rows={3}
          value={draft.bio || ''}
          onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
          className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-sm text-ink-900 resize-y focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
        />
      </div>
      <FormGroup title="Tautan media sosial">
        <div className="space-y-3">
          {(draft.socials || []).map((soc, idx) => (
            <Field
              key={soc.platform}
              label={soc.label || soc.platform}
              type="url"
              inputMode="url"
              value={soc.url || ''}
              placeholder={`URL ${soc.platform}`}
              onChange={(e) => setDraft({ ...draft, socials: draft.socials.map((s, i) => (i === idx ? { ...s, url: e.target.value } : s)) })}
            />
          ))}
        </div>
      </FormGroup>
    </ModalForm>
  );
}

export default function AdminLinks() {
  const { confirm, open } = useModal();
  const [profile, setProfile] = useState(DEFAULT_LINKTREE_PROFILE);
  const [links, setLinks] = useState(DEFAULT_LINKS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const { data, error } = await supabase.from('settings').select('value').eq('key', 'linktree').maybeSingle();
      if (error) throw error;
      if (data?.value) {
        if (data.value.profile) setProfile(data.value.profile);
        if (data.value.links && Array.isArray(data.value.links)) setLinks(data.value.links);
      }
    } catch (err) {
      // Jangan biarkan editor terbuka dengan data bawaan: menyimpan akan menimpa bio-link asli di database.
      console.error('Gagal memuat bio-link:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const init = async () => {
      await loadData();
    };
    init();
  }, []);

  /** Menyimpan seluruh dokumen bio-link. Mengembalikan true bila berhasil. */
  const handleSaveAll = async (newLinks = links, newProfile = profile) => {
    setSaving(true);
    try {
      const updated_at = new Date().toISOString();
      const { error } = await supabase.from('settings').upsert({ key: 'linktree', value: { profile: newProfile, links: newLinks, updated_at }, updated_at }, { onConflict: 'key' });
      if (error) throw error;
      setDirty(false);
      toast.success('Bio-link berhasil disimpan!');
      return true;
    } catch (err) {
      console.error('Simpan bio-link gagal:', err);
      toast.error(`Gagal menyimpan bio-link: ${err?.message || 'Error'}`);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const change = (next) => {
    setLinks(next);
    setDirty(true);
  };

  const move = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= links.length) return;
    const copy = [...links];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    change(copy);
  };

  const toggleActive = (id) => change(links.map((l) => (l.id === id ? { ...l, isActive: l.isActive === false } : l)));

  const handleDelete = async (item) => {
    const ok = await confirm({ title: 'Hapus item ini?', message: `"${item.title}" akan dihapus dari daftar bio-link. Klik "Simpan perubahan" untuk menerapkannya.`, confirmText: 'Hapus', tone: 'danger' });
    if (!ok) return;
    change(links.filter((l) => l.id !== item.id));
    toast.success('Item dihapus dari daftar');
  };

  // Form tautan, header kategori, dan profil tampil sebagai modal (bottom sheet di layar sempit).
  const openLink = (link) =>
    open(
      (close) => (
        <LinkForm
          link={link}
          onCancel={() => close()}
          onSubmit={(values) => {
            if (link) change(links.map((l) => (l.id === link.id ? { ...l, ...values } : l)));
            else change([...links, { id: `link_${Date.now()}`, type: 'link', clicks: 0, ...values }]);
            close();
          }}
        />
      ),
      { size: 'md' },
    );

  const openSection = (section) =>
    open(
      (close) => (
        <SectionForm
          section={section}
          onCancel={() => close()}
          onSubmit={(title) => {
            if (section) change(links.map((l) => (l.id === section.id ? { ...l, title } : l)));
            else change([...links, { id: `header_${Date.now()}`, type: 'header', title, isActive: true }]);
            close();
          }}
        />
      ),
      { size: 'md' },
    );

  const openProfile = () =>
    open(
      (close) => (
        <ProfileForm
          profile={profile}
          onCancel={() => close()}
          onSave={async (draft) => {
            const ok = await handleSaveAll(links, draft);
            if (ok) {
              setProfile(draft);
              close();
            }
            return ok;
          }}
        />
      ),
      { size: 'md' },
    );

  // Di layar sempit pratinjau tidak muat di samping daftar, jadi dibuka lewat tombol sebagai modal.
  const openPreview = () =>
    open(
      (close) => (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-heading font-bold text-lg text-ink-900">Pratinjau halaman bio</h3>
            <button type="button" onClick={() => close()} className="size-11 flex items-center justify-center rounded-lg text-ink-500 hover:bg-yellow-50 cursor-pointer" aria-label="Tutup">
              <FiX className="text-lg" />
            </button>
          </div>
          <BioPreview profile={profile} links={links} className="h-[70dvh] max-w-sm w-full mx-auto" />
        </div>
      ),
      { size: 'md' },
    );

  if (loadError) return <ErrorState title="Gagal memuat bio-link" message="Editor dikunci agar data bio-link Anda tidak tertimpa." onRetry={loadData} />;

  const publicUrl = isLocalHost() ? '/bio' : siteUrl('link');

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader
        title="Tautan Bio"
        subtitle={siteUrl('link').replace('https://', '')}
        actions={
          <div className="flex items-center gap-2 overflow-x-auto">
            <Btn variant="secondary" icon={FiExternalLink} onClick={() => openExternal(publicUrl)} className="shrink-0">Buka halaman</Btn>
            <Btn variant="secondary" icon={FiSettings} onClick={openProfile} className="shrink-0">Profil</Btn>
            <Btn variant="primary" icon={FiSave} onClick={() => handleSaveAll()} disabled={!dirty} loading={saving} className="shrink-0">Simpan perubahan</Btn>
          </div>
        }
      />

      {dirty && <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2" role="status">Ada perubahan yang belum disimpan.</p>}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_22rem] gap-5 items-start">
      <div className="space-y-4 min-w-0">
      <div className="flex items-center gap-2 overflow-x-auto">
        <Btn variant="primary" icon={FiPlus} onClick={() => openLink(null)} className="shrink-0">Tambah tautan</Btn>
        <Btn variant="secondary" icon={FiPlus} onClick={() => openSection(null)} className="shrink-0">Tambah header kategori</Btn>
        <Btn variant="secondary" icon={FiEye} onClick={openPreview} className="shrink-0 lg:hidden">Pratinjau</Btn>
      </div>

      {loading ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : links.length === 0 ? (
        <EmptyBlock icon={FiLink} title="Belum ada tautan" text='Klik "Tambah tautan" untuk membuat yang pertama.' />
      ) : (
        <ul className="space-y-2">
          {links.map((item, idx) => {
            const upDown = (
              <>
                <IconButton icon={FiArrowUp} label={`Naikkan ${item.title}`} onClick={() => move(idx, -1)} disabled={idx === 0} />
                <IconButton icon={FiArrowDown} label={`Turunkan ${item.title}`} onClick={() => move(idx, 1)} disabled={idx === links.length - 1} />
              </>
            );

            if (isHeader(item)) {
              return (
                <li key={item.id} className="bg-bg border border-line rounded-xl p-2 pl-4 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs uppercase font-bold tracking-wide text-ink-700 bg-white px-2 py-0.5 rounded-md border border-line shrink-0">Kategori</span>
                    <h4 className="font-bold text-sm text-ink-900 font-heading truncate">{item.title}</h4>
                  </div>
                  <div className="flex items-center shrink-0">
                    {upDown}
                    <IconButton icon={FiEdit2} label={`Ubah kategori ${item.title}`} onClick={() => openSection(item)} />
                    <IconButton icon={FiTrash2} label={`Hapus kategori ${item.title}`} tone="danger" onClick={() => handleDelete(item)} />
                  </div>
                </li>
              );
            }

            const IconComp = PRESET_ICONS.find((p) => p.id === item.icon)?.Icon || FiLink;
            const inactive = item.isActive === false;
            return (
              <li key={item.id} className={`bg-white border rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${inactive ? 'opacity-60 border-line' : item.isHighlighted ? 'border-yellow-400' : 'border-line'}`}>
                <div className="flex items-center gap-3 min-w-0">
                  <span className="size-10 rounded-lg bg-yellow-100 text-yellow-800 flex items-center justify-center shrink-0">
                    <IconComp size={18} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-sm text-ink-900 truncate font-heading">{item.title}</h4>
                      {item.badge && <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-800 border border-yellow-200 shrink-0">{item.badge}</span>}
                    </div>
                    {item.subtitle && <p className="text-xs text-ink-500 truncate">{item.subtitle}</p>}
                    <p className="text-xs text-ink-500 tabular-nums truncate">{item.url}</p>
                  </div>
                </div>
                <div className="flex items-center justify-end shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-line">
                  <span className="text-xs font-semibold text-ink-700 bg-bg border border-line px-2.5 py-1 rounded-md mr-1">{item.clicks || 0} klik</span>
                  <IconButton icon={inactive ? FiEyeOff : FiEye} label={inactive ? `Aktifkan ${item.title}` : `Nonaktifkan ${item.title}`} onClick={() => toggleActive(item.id)} />
                  {upDown}
                  <IconButton icon={FiEdit2} label={`Ubah tautan ${item.title}`} onClick={() => openLink(item)} />
                  <IconButton icon={FiTrash2} label={`Hapus tautan ${item.title}`} tone="danger" onClick={() => handleDelete(item)} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      </div>

      {/* Pratinjau langsung (layar lebar); layar sempit memakai tombol Pratinjau. */}
      <aside className="hidden lg:block lg:sticky lg:top-4" aria-label="Pratinjau halaman bio">
        <p className="text-xs font-bold text-ink-700 tracking-wide mb-2">Pratinjau langsung</p>
        <BioPreview profile={profile} links={links} className="h-[640px] max-h-[78dvh]" />
        <p className="text-xs text-ink-500 mt-2">Ikut berubah saat Anda mengedit, termasuk yang belum disimpan.</p>
      </aside>
      </div>
    </div>
  );
}
