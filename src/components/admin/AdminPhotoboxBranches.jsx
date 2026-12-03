'use client';

import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { FiSearch, FiPlus, FiMapPin, FiEdit2, FiPower, FiTrash2, FiChevronRight, FiDollarSign, FiPrinter, FiClock, FiCamera } from 'react-icons/fi';
import { formatRupiah } from '@/lib/utils';
import { formatThousand } from '@/lib/invoiceUtils';
import { photoboxApi, flag, digitsOnly } from '@/lib/photobox';
import { usePhotoboxList } from '@/lib/usePhotoboxList';
import { useModal } from '@/components/ui/ModalProvider';
import Badge from '@/components/ui/Badge';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { PageHeader, Section, DataTable, Pager, EmptyBlock, StatTile, InfoRow, ImageTileSelect, RemoteImage, Btn as Button, Field as Input, FormActions, FormError } from '@/components/admin/PhotoboxUi';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const priceString = (v) => String(Math.round(Number(v) || 0));
const templateImage = (t) => t.layoutImage?.source;
const stickerImage = (s) => s.stickerSource;

const StatusBadge = ({ active }) => <Badge variant={active ? 'success' : 'neutral'} size="sm">{active ? 'Aktif' : 'Nonaktif'}</Badge>;

/** Template atau sticker milik satu cabang: tampil sebagai kotak gambar, bisa diatur langsung di halaman. */
function AssignSection({ branchId, kind }) {
  const isTemplate = kind === 'templates';
  const label = isTemplate ? 'Template' : 'Sticker';
  const [all, setAll] = useState([]);
  const [assigned, setAssigned] = useState([]);
  const [selected, setSelected] = useState([]);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    Promise.all([
      photoboxApi(isTemplate ? 'photo-session-templates' : 'photo-session-stickers'),
      photoboxApi(`${isTemplate ? 'branch-templates' : 'branch-stickers'}/${branchId}`),
    ])
      .then(([list, mine]) => {
        setAll(list?.content || []);
        setAssigned(mine?.content || []);
        setLoading(false);
      })
      .catch((err) => {
        setError(err?.message || `Gagal memuat ${label.toLowerCase()}.`);
        setLoading(false);
      });
  }, [branchId, isTemplate, label]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const startEdit = () => {
    setSelected(assigned.map((x) => x.id));
    setEditing(true);
  };

  const save = async () => {
    setBusy(true);
    try {
      await photoboxApi(`${isTemplate ? 'branch-templates' : 'branch-stickers'}/${branchId}`, {
        method: 'PUT',
        body: isTemplate ? { photoSessionTemplateIds: selected } : { photoSessionStickerIds: selected },
      });
      toast.success(`${label} cabang diperbarui`);
      setEditing(false);
      load();
    } catch (err) {
      toast.error(err?.message || 'Gagal menyimpan.');
    } finally {
      setBusy(false);
    }
  };

  const imageOf = isTemplate ? templateImage : stickerImage;
  const aspect = isTemplate ? 'aspect-[2/3]' : 'aspect-square';

  return (
    <Section
      title={`${label} cabang${loading || error ? '' : ` (${assigned.length})`}`}
      action={
        !loading && !error && !editing ? (
          <Button size="sm" variant="secondary" icon={FiEdit2} onClick={startEdit}>Atur</Button>
        ) : null
      }
    >
      {error ? (
        <ErrorState title="Gagal memuat" message={error} onRetry={load} />
      ) : loading ? (
        <Skeleton className="h-28" />
      ) : editing ? (
        <div className="space-y-4">
          <ImageTileSelect items={all} value={selected} onChange={setSelected} imageOf={imageOf} aspect={aspect} emptyText={`Belum ada ${label.toLowerCase()}. Tambahkan dulu di menu ${label}.`} />
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-line">
            <Button variant="secondary" onClick={() => setEditing(false)} disabled={busy}>Batal</Button>
            <Button variant="primary" onClick={save} loading={busy}>Simpan {label}</Button>
          </div>
        </div>
      ) : assigned.length === 0 ? (
        <p className="text-sm text-ink-500">Belum ada {label.toLowerCase()} untuk cabang ini. Klik &quot;Atur&quot; untuk memilih.</p>
      ) : (
        <ul className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-2.5">
          {assigned.map((item) => (
            <li key={item.id} className="min-w-0">
              <RemoteImage src={imageOf(item)} alt={item.name} className={`w-full ${aspect} rounded-lg border border-line p-1`} />
              <p className="mt-1 text-[11px] font-medium text-ink-700 truncate" title={item.name}>{item.name}</p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function BranchDetail({ id, onBack, onEdit, onChanged }) {
  const { confirm } = useModal();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    photoboxApi(`branches/${id}`)
      .then(setData)
      .catch((err) => setError(err?.message || 'Gagal memuat detail cabang.'));
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  if (error) {
    return (
      <div className="space-y-4">
        <PageHeader title="Detail Cabang" onBack={onBack} />
        <ErrorState title="Gagal memuat" message={error} onRetry={load} />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="space-y-4" aria-busy="true">
        <PageHeader title="Detail Cabang" onBack={onBack} />
        <Skeleton className="h-24" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const active = flag(data, 'isActive', 'active');
  const name = data.account?.name || `Cabang #${data.id}`;

  const toggle = async () => {
    const ok = await confirm({
      title: `${active ? 'Nonaktifkan' : 'Aktifkan'} cabang "${name}"?`,
      message: active ? 'Mesin cabang ini tidak dapat bertransaksi selama nonaktif.' : 'Mesin cabang ini dapat bertransaksi kembali.',
      confirmText: active ? 'Nonaktifkan' : 'Aktifkan',
      tone: active ? 'danger' : undefined,
    });
    if (!ok) return;
    try {
      await photoboxApi(`branches/active-deactive/${id}`, { method: 'PATCH' });
      toast.success(active ? 'Cabang dinonaktifkan' : 'Cabang diaktifkan');
      load();
      onChanged();
    } catch (err) {
      toast.error(err?.message || 'Aksi gagal diproses.');
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Hapus cabang "${name}"?`,
      message: 'Akun dan data cabang akan dihapus. Tindakan ini tidak dapat dibatalkan.',
      confirmText: 'Hapus cabang',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await photoboxApi(`branches/${id}`, { method: 'DELETE' });
      toast.success('Cabang dihapus');
      onChanged();
      onBack();
    } catch (err) {
      toast.error(err?.message || 'Gagal menghapus cabang.');
    }
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader
        title={name}
        subtitle={data.account?.email}
        onBack={onBack}
        badge={<StatusBadge active={active} />}
        actions={
          <>
            <Button size="sm" variant="secondary" icon={FiPower} onClick={toggle}>{active ? 'Nonaktifkan' : 'Aktifkan'}</Button>
            <Button size="sm" variant="primary" icon={FiEdit2} onClick={() => onEdit(data)}>Ubah</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile icon={FiDollarSign} label="Harga foto" value={formatRupiah(data.photoPrice)} />
        <StatTile icon={FiPrinter} label="Harga cetak" value={formatRupiah(data.printPrice)} />
        <StatTile icon={FiClock} label="Durasi sesi" value={`${data.photoSessionDuration} dtk`} />
        <StatTile icon={FiCamera} label="Durasi shutter" value={`${data.shutterDuration} dtk`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[22rem_minmax(0,1fr)] gap-4 items-start">
        <Section title="Informasi">
          <dl>
            <InfoRow label="Kode pos">{data.postalCode || '-'}</InfoRow>
            <InfoRow label="Splash screen">{data.splashScreen?.name || '-'}</InfoRow>
            <InfoRow label="PIN keluar">{flag(data, 'isExitPinExist', 'exitPinExist') ? 'Sudah diatur' : 'Belum diatur'}</InfoRow>
          </dl>
          {data.splashScreen?.splashScreenSource && (
            <RemoteImage src={data.splashScreen.splashScreenSource} alt="Splash screen" className="mt-3 w-full aspect-video rounded-lg border border-line" />
          )}
        </Section>
        <div className="space-y-4 min-w-0">
          <AssignSection branchId={id} kind="templates" />
          <AssignSection branchId={id} kind="stickers" />
        </div>
      </div>

      <div className="pt-2">
        <Button variant="ghost" icon={FiTrash2} onClick={remove} className="text-red-600! hover:bg-red-50!">Hapus cabang</Button>
      </div>
    </div>
  );
}

/** Formulir cabang (halaman penuh): mode tambah (akun baru + template/sticker awal) atau ubah info. */
function BranchForm({ existing, onDone, onCancel }) {
  const isEdit = Boolean(existing);
  const [name, setName] = useState(existing?.account?.name || '');
  const [email, setEmail] = useState(existing?.account?.email || '');
  const [postalCode, setPostalCode] = useState(existing?.postalCode || '');
  const [splashId, setSplashId] = useState(existing?.splashScreen?.id ?? null);
  const [photoPrice, setPhotoPrice] = useState(existing ? priceString(existing.photoPrice) : '');
  const [printPrice, setPrintPrice] = useState(existing ? priceString(existing.printPrice) : '');
  const [duration, setDuration] = useState(existing ? String(existing.photoSessionDuration) : '');
  const [shutter, setShutter] = useState(existing ? String(existing.shutterDuration) : '');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [splashes, setSplashes] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [stickers, setStickers] = useState([]);
  const [templateIds, setTemplateIds] = useState([]);
  const [stickerIds, setStickerIds] = useState([]);
  const [loadingRefs, setLoadingRefs] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      photoboxApi('splash-screens', { signal }),
      isEdit ? Promise.resolve(null) : photoboxApi('photo-session-templates', { signal }),
      isEdit ? Promise.resolve(null) : photoboxApi('photo-session-stickers', { signal }),
    ])
      .then(([s, t, k]) => {
        setSplashes(s?.content || []);
        setTemplates(t?.content || []);
        setStickers(k?.content || []);
        setLoadingRefs(false);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setError(err?.message || 'Gagal memuat data pendukung.');
        setLoadingRefs(false);
      });
    return () => controller.abort();
  }, [isEdit]);

  const submit = async (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const pp = Number(photoPrice);
    const pr = Number(printPrice);
    const dur = Number(duration);
    const sh = Number(shutter);

    if (!cleanName) return setError('Nama cabang wajib diisi.');
    if (!EMAIL_RE.test(cleanEmail)) return setError('Email tidak valid.');
    if (!/^\d{5}$/.test(postalCode)) return setError('Kode pos harus 5 digit angka.');
    if (!splashId) return setError('Pilih splash screen.');
    if (photoPrice === '' || printPrice === '') return setError('Harga foto dan harga cetak wajib diisi.');
    if (!(pp > 0)) return setError('Harga foto harus lebih dari 0 (pembayaran QRIS menolak nilai 0).');
    if (!Number.isInteger(dur) || dur < 1) return setError('Durasi sesi harus bilangan bulat positif (detik).');
    if (!Number.isInteger(sh) || sh < 1) return setError('Durasi shutter harus bilangan bulat positif (detik).');
    if (!isEdit) {
      if (!password) return setError('Kata sandi wajib diisi.');
      if (password !== passwordConfirmation) return setError('Konfirmasi kata sandi tidak sama.');
    }

    setError('');
    setBusy(true);
    try {
      const info = {
        name: cleanName,
        email: cleanEmail,
        postalCode,
        splashScreenId: splashId,
        photoPrice: String(pp),
        printPrice: String(pr),
        photoSessionDuration: dur,
        shutterDuration: sh,
      };
      if (isEdit) await photoboxApi(`branches/${existing.id}/via-admin`, { method: 'PATCH', body: info });
      else {
        await photoboxApi('branches/register', {
          method: 'POST',
          body: { ...info, password, passwordConfirmation, photoSessionTemplateIds: templateIds, photoSessionStickerIds: stickerIds },
        });
      }
      onDone();
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan cabang.');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 max-w-4xl">
      <PageHeader title={isEdit ? 'Ubah Info Cabang' : 'Tambah Cabang'} onBack={onCancel} sticky actions={<FormActions onCancel={onCancel} busy={busy} saveLabel={isEdit ? 'Simpan perubahan' : 'Tambah cabang'} />} />
      <FormError error={error} />

      <Section title="Data cabang">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="Nama cabang *" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={50} />
          <Input label="Email login *" value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" maxLength={100} />
          {!isEdit && (
            <>
              <Input label="Kata sandi *" value={password} onChange={(e) => setPassword(e.target.value)} type="password" revealable autoComplete="new-password" />
              <Input label="Ulangi kata sandi *" value={passwordConfirmation} onChange={(e) => setPasswordConfirmation(e.target.value)} type="password" revealable autoComplete="new-password" />
            </>
          )}
          <Input label="Kode pos *" value={postalCode} onChange={(e) => setPostalCode(digitsOnly(e.target.value).slice(0, 5))} inputMode="numeric" placeholder="12345" />
        </div>
        <p className="mt-5 mb-3 pt-4 border-t border-line text-xs font-bold text-ink-500 uppercase tracking-wide">Harga &amp; durasi</p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Input label="Harga foto (Rp) *" value={formatThousand(photoPrice)} onChange={(e) => setPhotoPrice(digitsOnly(e.target.value))} inputMode="numeric" placeholder="25.000" />
          <Input label="Harga cetak (Rp) *" value={formatThousand(printPrice)} onChange={(e) => setPrintPrice(digitsOnly(e.target.value))} inputMode="numeric" placeholder="10.000" />
          <Input label="Durasi sesi (detik) *" value={duration} onChange={(e) => setDuration(digitsOnly(e.target.value))} inputMode="numeric" placeholder="300" />
          <Input label="Durasi shutter (detik) *" value={shutter} onChange={(e) => setShutter(digitsOnly(e.target.value))} inputMode="numeric" placeholder="5" />
        </div>
      </Section>

      <Section title="Splash screen *">
        {loadingRefs ? (
          <Skeleton className="h-24" />
        ) : (
          <ImageTileSelect items={splashes} value={splashId} onChange={setSplashId} imageOf={(s) => s.splashScreenSource} single aspect="aspect-video" emptyText="Belum ada splash screen. Tambahkan dulu di menu Splash." />
        )}
      </Section>

      {!isEdit && (
        <>
          <Section title="Template">
            {loadingRefs ? <Skeleton className="h-24" /> : <ImageTileSelect items={templates} value={templateIds} onChange={setTemplateIds} imageOf={templateImage} aspect="aspect-[2/3]" emptyText="Belum ada template. Bisa ditambahkan nanti." />}
          </Section>
          <Section title="Sticker">
            {loadingRefs ? <Skeleton className="h-24" /> : <ImageTileSelect items={stickers} value={stickerIds} onChange={setStickerIds} imageOf={stickerImage} emptyText="Belum ada sticker. Bisa ditambahkan nanti." />}
          </Section>
        </>
      )}

    </form>
  );
}

export default function AdminPhotoboxBranches() {
  const [view, setView] = useState({ name: 'list' }); // list | detail {id} | form {branch}
  const list = usePhotoboxList('branches', { size: 10 });

  if (view.name === 'form') {
    return (
      <div className="pb-24 lg:pb-0">
        <BranchForm
          key={view.branch?.id ?? 'new'}
          existing={view.branch}
          onCancel={() => setView(view.branch ? { name: 'detail', id: view.branch.id } : { name: 'list' })}
          onDone={() => {
            toast.success(view.branch ? 'Info cabang diperbarui' : 'Cabang ditambahkan');
            list.reload();
            setView(view.branch ? { name: 'detail', id: view.branch.id } : { name: 'list' });
          }}
        />
      </div>
    );
  }

  if (view.name === 'detail') {
    return (
      <BranchDetail
        key={view.id}
        id={view.id}
        onBack={() => setView({ name: 'list' })}
        onEdit={(branch) => setView({ name: 'form', branch })}
        onChanged={list.reload}
      />
    );
  }

  const columns = [
    {
      key: 'name',
      header: 'Cabang',
      render: (b) => (
        <div className="flex items-center gap-3 min-w-0">
          <span className="size-9 rounded-lg bg-bg text-ink-500 flex items-center justify-center shrink-0"><FiMapPin size={16} aria-hidden="true" /></span>
          <span className="font-bold truncate">{b.account?.name || `Cabang #${b.id}`}</span>
        </div>
      ),
    },
    { key: 'email', header: 'Email', render: (b) => <span className="text-ink-700">{b.account?.email || '-'}</span> },
    { key: 'status', header: 'Status', render: (b) => <StatusBadge active={flag(b, 'isActive', 'active')} /> },
  ];

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader title="Cabang" actions={<Button icon={FiPlus} onClick={() => setView({ name: 'form', branch: null })}>Tambah Cabang</Button>} />
      <div className="max-w-sm">
        <Input icon={FiSearch} placeholder="Cari nama atau email cabang" value={list.keyword} onChange={(e) => list.setKeyword(e.target.value)} aria-label="Cari cabang" />
      </div>

      {list.error ? (
        <ErrorState title="Gagal memuat cabang" message={list.error} onRetry={list.reload} />
      ) : list.loading ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : list.items.length === 0 ? (
        <EmptyBlock
          icon={FiMapPin}
          title={list.query ? 'Cabang tidak ditemukan' : 'Belum ada cabang'}
          action={!list.query && <Button icon={FiPlus} onClick={() => setView({ name: 'form', branch: null })}>Tambah Cabang</Button>}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={list.items}
          rowKey={(b) => b.id}
          onRowClick={(b) => setView({ name: 'detail', id: b.id })}
          rowActions={() => <FiChevronRight className="text-ink-300" aria-hidden="true" />}
          renderCard={(b) => (
            <button type="button" onClick={() => setView({ name: 'detail', id: b.id })} className="w-full min-h-16 flex items-center gap-3 px-4 py-3 text-left cursor-pointer">
              <span className="size-10 rounded-lg bg-bg text-ink-500 flex items-center justify-center shrink-0"><FiMapPin size={18} aria-hidden="true" /></span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-ink-900 truncate">{b.account?.name || `Cabang #${b.id}`}</span>
                <span className="block text-xs text-ink-500 truncate">{b.account?.email || '-'}</span>
              </span>
              <StatusBadge active={flag(b, 'isActive', 'active')} />
            </button>
          )}
        />
      )}

      {!list.error && !list.loading && <Pager page={list.page} totalPages={list.totalPages} totalElements={list.totalElements} label="cabang" onPage={list.setPage} />}
    </div>
  );
}
