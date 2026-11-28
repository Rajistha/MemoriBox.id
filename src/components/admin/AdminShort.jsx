'use client';

import React, { useState, useEffect } from 'react';
import { FiPlus, FiCopy, FiTrash2, FiCheck, FiLink, FiBarChart2, FiRefreshCw, FiEye, FiEyeOff, FiArrowUpRight, FiScissors } from 'react-icons/fi';
import toast from 'react-hot-toast';
import ShortlinkForm from '@/components/admin/ShortlinkForm';
import { useModal } from '@/components/ui/ModalProvider';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { PageHeader, Btn, Field, IconButton, DataTable, EmptyBlock, StatTile } from '@/components/admin/PhotoboxUi';
import { supabase } from '@/lib/supabase';
import { formatNumberWithDots } from '@/lib/utils';
import { siteUrl, ROOT_DOMAIN } from '@/lib/domains';

/** Tombol status aktif/nonaktif shortlink (klik untuk membalik). */
function StatusToggle({ active, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={active}
      className={`inline-flex items-center gap-1 min-h-8 px-2.5 rounded-full text-xs font-bold cursor-pointer border transition ${
        active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-bg text-ink-500 border-line'
      }`}
    >
      {active ? <FiEye size={12} /> : <FiEyeOff size={12} />}
      <span>{active ? 'Aktif' : 'Nonaktif'}</span>
    </button>
  );
}

export default function AdminShort() {
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const { confirm, open } = useModal();

  const fetchShortlinks = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const { data, error } = await supabase.from('short_links').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      setLinks(data || []);
    } catch (err) {
      console.warn('Shortlink load error:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const init = async () => {
      await fetchShortlinks();
    };
    init();
  }, []);

  // Slug dan tujuan diisi bersamaan lewat form modal, disimpan langsung ke database.
  const submitCreate = async ({ slug, destination }) => {
    const { data, error } = await supabase
      .from('short_links')
      .insert([{ slug, destination, title: slug, clicks: 0, is_active: true }])
      .select()
      .single();
    if (error) throw error;
    setLinks((prev) => [data, ...prev]);
    toast.success(`Shortlink /${slug} dibuat`);
  };

  const handleDelete = async (item) => {
    const ok = await confirm({
      title: `Hapus shortlink /${item.slug}?`,
      message: `Pengunjung yang membuka ${ROOT_DOMAIN}/${item.slug} tidak akan dialihkan lagi ke ${item.destination}.`,
      confirmText: 'Hapus Tautan',
      tone: 'danger',
    });
    if (!ok) return;

    const { error } = await supabase.from('short_links').delete().eq('slug', item.slug);
    if (error) {
      toast.error('Gagal menghapus shortlink');
      return;
    }
    setLinks((prev) => prev.filter((l) => l.slug !== item.slug));
    toast.success(`Shortlink /${item.slug} dihapus`);
  };

  const handleToggleActive = async (slug) => {
    const current = links.find((l) => l.slug === slug);
    if (!current) return;
    const next = current.is_active === false;
    const { error } = await supabase.from('short_links').update({ is_active: next }).eq('slug', slug);
    if (error) {
      toast.error('Gagal memperbarui status');
      return;
    }
    setLinks((prev) => prev.map((l) => (l.slug === slug ? { ...l, is_active: next } : l)));
    toast.success(next ? 'Shortlink diaktifkan' : 'Shortlink dinonaktifkan');
  };

  const handleCopy = async (slug) => {
    try {
      await navigator.clipboard.writeText(siteUrl('', `/${slug}`));
      setCopiedSlug(slug);
      toast.success('Tautan berhasil disalin!');
      setTimeout(() => setCopiedSlug(''), 2000);
    } catch {
      toast.error('Gagal menyalin tautan');
    }
  };

  const needle = searchQuery.trim().toLowerCase();
  const filteredLinks = links.filter(
    (l) => (l.slug || '').toLowerCase().includes(needle) || (l.destination || '').toLowerCase().includes(needle) || (l.title || '').toLowerCase().includes(needle)
  );
  const totalClicks = links.reduce((sum, l) => sum + (Number(l.clicks) || 0), 0);
  const activeCount = links.filter((l) => l.is_active !== false).length;

  // Form buat shortlink tampil sebagai modal (bottom sheet di layar sempit).
  const openCreate = () => open((close) => <ShortlinkForm existing={links} onClose={() => close()} onSubmit={submitCreate} />, { size: 'md' });

  const columns = [
    {
      key: 'slug',
      header: 'Short URL',
      render: (l) => (
        <div className="min-w-0">
          <p className="font-bold tabular-nums"><span className="text-yellow-800">/</span>{l.slug}</p>
          <p className="text-xs text-ink-500 truncate">{ROOT_DOMAIN}/{l.slug}</p>
        </div>
      ),
    },
    {
      key: 'dest',
      header: 'Tujuan asli',
      render: (l) => (
        <a href={l.destination} target="_blank" rel="noopener noreferrer" className="text-ink-700 hover:text-ink-900 hover:underline inline-flex items-center gap-1.5 max-w-xs">
          <span className="truncate">{l.destination}</span>
          <FiArrowUpRight size={13} className="shrink-0 text-ink-500" aria-hidden="true" />
        </a>
      ),
    },
    { key: 'clicks', header: 'Klik', className: 'text-right', render: (l) => <span className="font-bold tabular-nums">{formatNumberWithDots(l.clicks || 0)}</span> },
    { key: 'status', header: 'Status', render: (l) => <StatusToggle active={l.is_active !== false} onToggle={() => handleToggleActive(l.slug)} /> },
  ];

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader
        title="Shortlink"
        subtitle="Tautan pendek yang dialihkan ke alamat tujuan."
        actions={
          <>
            <IconButton icon={FiRefreshCw} label="Segarkan data" onClick={fetchShortlinks} />
            <Btn icon={FiPlus} onClick={openCreate} className="shrink-0">Buat Shortlink</Btn>
          </>
        }
      />

      {!loadError && (
        <div className="grid grid-cols-3 gap-3 max-w-2xl">
          <StatTile icon={FiScissors} label="Shortlink" value={loading ? '–' : links.length} />
          <StatTile icon={FiEye} label="Aktif" value={loading ? '–' : activeCount} />
          <StatTile icon={FiBarChart2} label="Total klik" value={loading ? '–' : formatNumberWithDots(totalClicks)} />
        </div>
      )}

      <Field icon={FiLink} type="search" aria-label="Cari shortlink" placeholder="Cari slug atau URL tujuan..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />

      {loadError ? (
        <ErrorState title="Gagal memuat shortlink" onRetry={fetchShortlinks} />
      ) : loading ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : filteredLinks.length === 0 ? (
        <EmptyBlock
          icon={FiScissors}
          title={needle ? 'Shortlink tidak ditemukan' : 'Belum ada shortlink'}
          text={needle ? 'Coba kata kunci lain.' : 'Klik "Buat Shortlink" untuk membuat yang pertama.'}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={filteredLinks}
          rowKey={(l) => l.slug}
          rowActions={(l) => (
            <>
              <IconButton icon={copiedSlug === l.slug ? FiCheck : FiCopy} label={`Salin tautan /${l.slug}`} onClick={() => handleCopy(l.slug)} />
              <IconButton icon={FiTrash2} label={`Hapus /${l.slug}`} tone="danger" onClick={() => handleDelete(l)} />
            </>
          )}
          renderCard={(l) => (
            <div className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold tabular-nums text-ink-900"><span className="text-yellow-800">/</span>{l.slug}</p>
                  <a href={l.destination} target="_blank" rel="noopener noreferrer" className="text-xs text-ink-500 hover:underline block truncate">{l.destination}</a>
                </div>
                <StatusToggle active={l.is_active !== false} onToggle={() => handleToggleActive(l.slug)} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-ink-500 tabular-nums">{formatNumberWithDots(l.clicks || 0)} klik</span>
                <div className="flex items-center gap-1">
                  <IconButton icon={copiedSlug === l.slug ? FiCheck : FiCopy} label={`Salin tautan /${l.slug}`} onClick={() => handleCopy(l.slug)} />
                  <IconButton icon={FiTrash2} label={`Hapus /${l.slug}`} tone="danger" onClick={() => handleDelete(l)} />
                </div>
              </div>
            </div>
          )}
        />
      )}
    </div>
  );
}
