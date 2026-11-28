'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { FiDollarSign, FiShoppingBag, FiPercent, FiTag, FiRefreshCw } from 'react-icons/fi';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { formatRupiah } from '@/lib/utils';
import { photoboxApi, fetchAllBranches, monthLabel } from '@/lib/photobox';
import CustomListbox from '@/components/ui/CustomListbox';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { PageHeader, Section, StatTile, Btn as Button } from '@/components/admin/PhotoboxUi';

const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const RankList = ({ title, items, valueOf }) => (
  <Section title={title} flush>
    {items.length === 0 ? (
      <p className="p-5 text-sm text-ink-500">Belum ada data pada periode ini.</p>
    ) : (
      <ol className="divide-y divide-line">
        {items.map((item, i) => (
          <li key={item.id ?? i} className="flex items-center gap-3 px-4 sm:px-5 py-3 min-w-0">
            <span className="w-5 text-xs font-bold text-ink-300 shrink-0">{i + 1}</span>
            <span className="flex-1 min-w-0 truncate text-sm text-ink-900">{item.name}</span>
            <span className="text-sm font-bold text-ink-900 shrink-0">{valueOf(item)}</span>
          </li>
        ))}
      </ol>
    )}
  </Section>
);

const ChartCard = ({ title, data, formatter, tickFormatter }) => (
  <Section title={title}>
    <div className="h-60 sm:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={48} tickFormatter={tickFormatter} />
          <Tooltip formatter={(v) => [formatter(v), title]} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
          <Line type="monotone" dataKey="value" stroke="var(--color-yellow-500)" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  </Section>
);

const compact = (v) => {
  const n = Number(v) || 0;
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}jt`;
  if (n >= 1_000) return `${+(n / 1_000).toFixed(0)}rb`;
  return String(n);
};

export default function AdminPhotoboxDashboard() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [branchId, setBranchId] = useState(0);
  const [branches, setBranches] = useState([]);
  const [overview, setOverview] = useState(null);
  const [charts, setCharts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // Daftar cabang untuk filter. Kegagalan di sini tidak menghalangi dashboard "Semua cabang".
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
    setLoading(true);
    setError('');
    Promise.all([
      photoboxApi('dashboards', { query: { month, year, branchInformationId: branchId }, signal: controller.signal }),
      photoboxApi('dashboards/charts', { query: { year, branchInformationId: branchId }, signal: controller.signal }),
    ])
      .then(([o, c]) => {
        setOverview(o);
        setCharts(c);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setError(err?.message || 'Gagal memuat data photobox.');
        setLoading(false);
      });
    return () => controller.abort();
  }, [month, year, branchId, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  const monthOptions = MONTH_NAMES.map((label, i) => ({ value: i + 1, label }));
  const yearOptions = Array.from({ length: 5 }, (_, i) => ({ value: now.getFullYear() - i, label: String(now.getFullYear() - i) }));
  const branchOptions = useMemo(
    () => [{ value: 0, label: 'Semua cabang' }, ...branches.map((b) => ({ value: b.id, label: b.account?.name || `Cabang #${b.id}` }))],
    [branches]
  );

  const incomeSeries = (charts?.incomeCharts || []).map((d) => ({ label: monthLabel(d.key), value: Number(d.value) || 0 }));
  const trxSeries = (charts?.totalTransactionCharts || []).map((d) => ({ label: monthLabel(d.key), value: Number(d.value) || 0 }));

  const totalTrx = overview?.totalTransaction ?? 0;
  const promoPct = totalTrx > 0 ? Math.round(((overview?.totalTransactionUsePromo ?? 0) / totalTrx) * 100) : 0;

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader
        title="Ringkasan Photobox"
        subtitle={`${MONTH_NAMES[month - 1]} ${year}`}
        actions={<Button size="sm" variant="secondary" icon={FiRefreshCw} onClick={retry}>Muat ulang</Button>}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-3xl">
        <CustomListbox label="Bulan" options={monthOptions} value={month} onChange={setMonth} />
        <CustomListbox label="Tahun" options={yearOptions} value={year} onChange={setYear} />
        <CustomListbox label="Cabang" options={branchOptions} value={branchId} onChange={setBranchId} />
      </div>

      {error ? (
        <ErrorState title="Gagal memuat data photobox" message={error} onRetry={retry} />
      ) : loading ? (
        <div className="space-y-4" aria-busy="true">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
          <Skeleton className="h-72" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatTile icon={FiDollarSign} label="Pendapatan" value={formatRupiah(overview?.totalIncome)} />
            <StatTile icon={FiShoppingBag} label="Transaksi" value={totalTrx} />
            <StatTile icon={FiTag} label="Pakai promo" value={overview?.totalTransactionUsePromo ?? 0} hint={`${promoPct}% dari transaksi`} />
            <StatTile icon={FiPercent} label="Tanpa promo" value={overview?.totalTransactionNotUsePromo ?? 0} />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <ChartCard title={`Pendapatan ${year}`} data={incomeSeries} formatter={formatRupiah} tickFormatter={compact} />
            <ChartCard title={`Transaksi ${year}`} data={trxSeries} formatter={(v) => `${v} transaksi`} tickFormatter={compact} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <RankList title="Template terlaris" items={overview?.mostUsedTemplates || []} valueOf={(t) => `${t.totalUsed}x`} />
            <RankList title="Sticker terlaris" items={overview?.mostUsedStickers || []} valueOf={(s) => `${s.totalUsed}x`} />
            <RankList title="Cabang pendapatan tertinggi" items={overview?.mostHighIncomeBranches || []} valueOf={(b) => formatRupiah(b.income)} />
          </div>
        </>
      )}
    </div>
  );
}
