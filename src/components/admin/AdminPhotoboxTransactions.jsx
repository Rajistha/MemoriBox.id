'use client';

import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { FiDollarSign, FiShoppingBag, FiTag, FiPercent, FiExternalLink, FiList, FiSearch, FiDownload } from 'react-icons/fi';
import { toCsv, downloadTextFile } from '@/lib/csv';
import { formatRupiah, todayYmd } from '@/lib/utils';
import { photoboxApi, fetchAllBranches, fetchAllTransactions } from '@/lib/photobox';
import { usePhotoboxList } from '@/lib/usePhotoboxList';
import CustomListbox from '@/components/ui/CustomListbox';
import Badge from '@/components/ui/Badge';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { PageHeader, StatTile, DataTable, Pager, EmptyBlock, DateInput, Field, Btn } from '@/components/admin/PhotoboxUi';

const STATUS = {
  SUCCESS: { label: 'Berhasil', variant: 'success' },
  PENDING: { label: 'Menunggu', variant: 'warning' },
  EXPIRED: { label: 'Kedaluwarsa', variant: 'neutral' },
  CANCELED: { label: 'Dibatalkan', variant: 'neutral' },
  FAILURE: { label: 'Gagal', variant: 'danger' },
};
const TYPE_LABEL = { PHOTO_BOX: 'Foto', ADDITIONAL_PRINT: 'Cetak tambahan' };

const StatusBadge = ({ status }) => {
  const st = STATUS[status] || { label: status, variant: 'neutral' };
  return <Badge variant={st.variant} size="sm">{st.label}</Badge>;
};

const ResultLink = ({ url }) =>
  url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className="size-10 flex items-center justify-center rounded-lg text-ink-700 hover:bg-bg" aria-label="Buka hasil foto" title="Buka hasil foto">
      <FiExternalLink size={16} />
    </a>
  ) : null;

export default function AdminPhotoboxTransactions() {
  const [date, setDate] = useState(todayYmd());
  const [branchId, setBranchId] = useState(0);
  const [branches, setBranches] = useState([]);
  const [overview, setOverview] = useState(null);
  const [overviewError, setOverviewError] = useState('');
  const [search, setSearch] = useState('');
  const [all, setAll] = useState(null); // seluruh transaksi hari itu, dimuat hanya saat pencarian dipakai
  const [allError, setAllError] = useState('');
  const [exporting, setExporting] = useState(false);

  const q = search.trim().toLowerCase();
  const searching = q.length > 0;

  const list = usePhotoboxList('transactions', {
    size: 15,
    sort: 'createdAt,desc',
    search: false,
    extra: { date, branchInformationId: branchId },
  });

  useEffect(() => {
    const controller = new AbortController();
    fetchAllBranches(controller.signal)
      .then(setBranches)
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOverview(null);
    setOverviewError('');
    photoboxApi('transactions/overview', { query: { date, branchInformationId: branchId }, signal: controller.signal })
      .then(setOverview)
      .catch((err) => {
        if (err?.name !== 'AbortError') setOverviewError(err?.message || 'Gagal memuat ringkasan.');
      });
    return () => controller.abort();
  }, [date, branchId, list.items.length]);

  // Pencarian: backend hanya menyaring per tanggal dan cabang, jadi seluruh transaksi hari itu dimuat lalu disaring di sini.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAll(null);
    setAllError('');
    if (!searching) return undefined;
    const controller = new AbortController();
    fetchAllTransactions({ date, branchInformationId: branchId, signal: controller.signal })
      .then(setAll)
      .catch((err) => {
        if (err?.name !== 'AbortError') setAllError(err?.message || 'Gagal memuat transaksi.');
      });
    return () => controller.abort();
  }, [searching, date, branchId]);

  const filtered = useMemo(() => {
    if (!searching || !all) return null;
    return all.filter((t) => `${t.orderNumber} ${t.branchInformationName} ${t.promoCodeName || ''} ${STATUS[t.paymentStatus]?.label || t.paymentStatus}`.toLowerCase().includes(q));
  }, [all, q, searching]);

  // Ekspor seluruh transaksi pada tanggal + cabang terpilih (bukan hanya halaman yang tampil), mengabaikan kolom pencarian.
  const handleExport = async () => {
    setExporting(true);
    try {
      const rows = await fetchAllTransactions({ date, branchInformationId: branchId });
      if (rows.length === 0) {
        toast('Tidak ada transaksi untuk diekspor');
        return;
      }
      const csv = toCsv(rows, [
        { header: 'Nomor Pesanan', value: (t) => t.orderNumber },
        { header: 'Waktu', value: (t) => t.createdAt },
        { header: 'Cabang', value: (t) => t.branchInformationName },
        { header: 'Jenis', value: (t) => TYPE_LABEL[t.type] || t.type },
        { header: 'Promo', value: (t) => t.promoCodeName || '' },
        { header: 'Harga', value: (t) => Number(t.price) || 0 },
        { header: 'Status', value: (t) => STATUS[t.paymentStatus]?.label || t.paymentStatus },
      ]);
      downloadTextFile(`transaksi-${date}.csv`, csv);
      toast.success(`${rows.length} transaksi diekspor`);
    } catch {
      toast.error('Gagal mengekspor transaksi');
    } finally {
      setExporting(false);
    }
  };

  const branchOptions = useMemo(
    () => [{ value: 0, label: 'Semua cabang' }, ...branches.map((b) => ({ value: b.id, label: b.account?.name || `Cabang #${b.id}` }))],
    [branches]
  );

  const columns = [
    {
      key: 'order',
      header: 'Pesanan',
      render: (t) => (
        <div className="min-w-0">
          <p className="font-bold truncate">{t.orderNumber}</p>
          <p className="text-xs text-ink-500">{t.createdAt}</p>
        </div>
      ),
    },
    { key: 'branch', header: 'Cabang', render: (t) => t.branchInformationName },
    { key: 'type', header: 'Jenis', render: (t) => TYPE_LABEL[t.type] || t.type },
    { key: 'promo', header: 'Promo', render: (t) => <span className="text-ink-700">{t.promoCodeName || '-'}</span> },
    { key: 'price', header: 'Harga', className: 'text-right', render: (t) => <span className="font-bold">{formatRupiah(t.price)}</span> },
    { key: 'status', header: 'Status', render: (t) => <StatusBadge status={t.paymentStatus} /> },
  ];

  const table = (rows) => (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(t) => t.id}
      rowActions={(t) => <ResultLink url={t.photoSessionUrlResultUrl} />}
      renderCard={(t) => (
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-ink-900 truncate">{t.orderNumber}</p>
            <p className="text-xs text-ink-500 truncate">{t.branchInformationName} · {TYPE_LABEL[t.type] || t.type}</p>
            <p className="text-xs text-ink-500 truncate">{t.createdAt}{t.promoCodeName ? ` · Promo: ${t.promoCodeName}` : ''}</p>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className="text-sm font-heading font-bold text-ink-900">{formatRupiah(t.price)}</span>
            <StatusBadge status={t.paymentStatus} />
          </div>
          <ResultLink url={t.photoSessionUrlResultUrl} />
        </div>
      )}
    />
  );

  const skeleton = (
    <div className="space-y-2" aria-busy="true">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-14" />
      ))}
    </div>
  );

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader
        title="Transaksi"
        actions={
          <div className="flex items-center gap-2 overflow-x-auto shrink-0">
            <Btn variant="secondary" icon={FiDownload} loading={exporting} onClick={handleExport} className="shrink-0">Ekspor CSV</Btn>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
        <DateInput label="Tanggal" value={date} onChange={(d) => d && setDate(d)} max={todayYmd()} />
        <CustomListbox label="Cabang" options={branchOptions} value={branchId} onChange={setBranchId} />
      </div>

      {overviewError ? (
        <p className="text-xs text-danger font-medium" role="alert">{overviewError}</p>
      ) : !overview ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatTile icon={FiDollarSign} label="Pendapatan" value={formatRupiah(overview.totalIncome)} />
          <StatTile icon={FiShoppingBag} label="Transaksi" value={overview.totalTransaction} />
          <StatTile icon={FiTag} label="Pakai promo" value={overview.totalTransactionUsePromo} />
          <StatTile icon={FiPercent} label="Tanpa promo" value={overview.totalTransactionNotUsePromo} />
        </div>
      )}

      <div className="max-w-md">
        <Field icon={FiSearch} placeholder="Cari nomor pesanan, cabang, atau promo" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Cari transaksi" helper="Pada tanggal yang dipilih." />
      </div>

      {searching ? (
        allError ? (
          <ErrorState title="Gagal memuat transaksi" message={allError} onRetry={() => setSearch((s) => s + ' ')} />
        ) : !filtered ? (
          skeleton
        ) : filtered.length === 0 ? (
          <EmptyBlock icon={FiList} title="Tidak ditemukan" text="Tidak ada transaksi yang cocok pada tanggal dan cabang ini." />
        ) : (
          <>
            {table(filtered)}
            <p className="text-xs text-ink-500">{filtered.length} transaksi cocok</p>
          </>
        )
      ) : list.error ? (
        <ErrorState title="Gagal memuat transaksi" message={list.error} onRetry={list.reload} />
      ) : list.loading ? (
        skeleton
      ) : list.items.length === 0 ? (
        <EmptyBlock icon={FiList} title="Belum ada transaksi" text="Tidak ada transaksi pada tanggal dan cabang ini." />
      ) : (
        <>
          {table(list.items)}
          <Pager page={list.page} totalPages={list.totalPages} totalElements={list.totalElements} label="transaksi" onPage={list.setPage} />
        </>
      )}
    </div>
  );
}
