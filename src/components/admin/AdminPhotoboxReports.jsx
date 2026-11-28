'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import toast from 'react-hot-toast';
import { FiDownload, FiDollarSign, FiShoppingBag, FiTrendingUp, FiBarChart2 } from 'react-icons/fi';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { formatRupiah, todayYmd } from '@/lib/utils';
import { photoboxApi, fetchAllBranches, mapLimit, monthLabel } from '@/lib/photobox';
import CustomListbox from '@/components/ui/CustomListbox';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { PageHeader, Section, StatTile, DataTable, EmptyBlock, Btn } from '@/components/admin/PhotoboxUi';

const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const LINE_COLORS = ['var(--color-yellow-500)', 'var(--color-ink-900)', 'var(--color-info)', 'var(--color-success)', 'var(--color-danger)', 'var(--color-ink-500)'];
const MAX_LINES = 6;

const compact = (v) => {
  const n = Number(v) || 0;
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}jt`;
  if (n >= 1_000) return `${+(n / 1_000).toFixed(0)}rb`;
  return String(n);
};

export default function AdminPhotoboxReports() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [branches, setBranches] = useState(null);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [exporting, setExporting] = useState(false);

  const [yearData, setYearData] = useState(null); // perbandingan setahun, dimuat sesuai permintaan
  const [yearLoading, setYearLoading] = useState(false);
  const [yearError, setYearError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetchAllBranches(controller.signal)
      .then(setBranches)
      .catch((err) => {
        if (err?.name !== 'AbortError') setError(err?.message || 'Gagal memuat daftar cabang.');
      });
    return () => controller.abort();
  }, [reloadKey]);

  // Laporan bulanan: satu panggilan dashboard per cabang (4 sekaligus agar server tidak kewalahan).
  useEffect(() => {
    if (!branches) return undefined;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRows(null);
    setError('');
    mapLimit(branches, 4, async (b) => {
      const o = await photoboxApi('dashboards', { query: { month, year, branchInformationId: b.id } });
      return {
        id: b.id,
        name: b.account?.name || `Cabang #${b.id}`,
        income: Number(o?.totalIncome) || 0,
        trx: o?.totalTransaction ?? 0,
        promo: o?.totalTransactionUsePromo ?? 0,
        noPromo: o?.totalTransactionNotUsePromo ?? 0,
      };
    })
      .then((result) => {
        if (!cancelled) setRows(result.sort((a, b) => b.income - a.income));
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'Gagal memuat laporan.');
      });
    return () => {
      cancelled = true;
    };
  }, [branches, month, year, reloadKey]);

  // Perubahan tahun/cabang membuat data setahun usang.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setYearData(null);
    setYearError('');
  }, [year, branches]);

  const loadYear = useCallback(async () => {
    if (!branches) return;
    setYearLoading(true);
    setYearError('');
    try {
      const results = await mapLimit(branches, 4, async (b) => {
        const c = await photoboxApi('dashboards/charts', { query: { year, branchInformationId: b.id } });
        return { name: b.account?.name || `Cabang #${b.id}`, series: c?.incomeCharts || [] };
      });
      const ranked = results
        .map((r) => ({ ...r, total: r.series.reduce((s, d) => s + (Number(d.value) || 0), 0) }))
        .sort((a, b) => b.total - a.total)
        .slice(0, MAX_LINES);
      const months = ranked[0]?.series.map((d) => d.key) || [];
      const data = months.map((key, i) => {
        const point = { label: monthLabel(key) };
        ranked.forEach((r) => {
          point[r.name] = Number(r.series[i]?.value) || 0;
        });
        return point;
      });
      setYearData({ data, names: ranked.map((r) => r.name), totalBranches: results.length });
    } catch (err) {
      setYearError(err?.message || 'Gagal memuat perbandingan setahun.');
    } finally {
      setYearLoading(false);
    }
  }, [branches, year]);

  const totals = useMemo(() => {
    const list = rows || [];
    const income = list.reduce((s, r) => s + r.income, 0);
    const trx = list.reduce((s, r) => s + r.trx, 0);
    return { income, trx, avg: trx > 0 ? income / trx : 0 };
  }, [rows]);

  const exportExcel = async () => {
    if (!rows) return;
    setExporting(true);
    try {
      const { default: ExcelJS } = await import('exceljs');
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Laporan');
      ws.addRow([`Laporan Photobox ${MONTH_NAMES[month - 1]} ${year}`]).font = { bold: true, size: 13 };
      ws.addRow([`Diunduh ${todayYmd()}`]);
      ws.addRow([]);
      const head = ws.addRow(['Cabang', 'Transaksi', 'Pakai promo', 'Tanpa promo', 'Pendapatan (Rp)', 'Rata-rata/transaksi (Rp)', 'Kontribusi (%)']);
      head.font = { bold: true };
      rows.forEach((r) => {
        ws.addRow([r.name, r.trx, r.promo, r.noPromo, r.income, r.trx > 0 ? Math.round(r.income / r.trx) : 0, totals.income > 0 ? +((r.income / totals.income) * 100).toFixed(1) : 0]);
      });
      const total = ws.addRow(['Total', totals.trx, rows.reduce((s, r) => s + r.promo, 0), rows.reduce((s, r) => s + r.noPromo, 0), totals.income, Math.round(totals.avg), 100]);
      total.font = { bold: true };
      [28, 12, 12, 12, 18, 22, 14].forEach((w, i) => {
        ws.getColumn(i + 1).width = w;
      });
      ws.getColumn(5).numFmt = '#,##0';
      ws.getColumn(6).numFmt = '#,##0';
      const buffer = await wb.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `laporan-photobox-${year}-${String(month).padStart(2, '0')}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Laporan diunduh');
    } catch (err) {
      toast.error(err?.message || 'Gagal membuat Excel.');
    } finally {
      setExporting(false);
    }
  };

  const monthOptions = MONTH_NAMES.map((label, i) => ({ value: i + 1, label }));
  const yearOptions = Array.from({ length: 5 }, (_, i) => ({ value: now.getFullYear() - i, label: String(now.getFullYear() - i) }));

  const columns = [
    { key: 'name', header: 'Cabang', render: (r) => <span className="font-bold">{r.name}</span> },
    { key: 'trx', header: 'Transaksi', className: 'text-right', render: (r) => r.trx },
    { key: 'promo', header: 'Pakai promo', className: 'text-right', render: (r) => r.promo },
    { key: 'income', header: 'Pendapatan', className: 'text-right', render: (r) => <span className="font-bold">{formatRupiah(r.income)}</span> },
    { key: 'avg', header: 'Rata-rata', className: 'text-right', render: (r) => <span className="text-ink-700">{r.trx > 0 ? formatRupiah(r.income / r.trx) : '-'}</span> },
    { key: 'share', header: 'Kontribusi', className: 'text-right', render: (r) => <span className="text-ink-700">{totals.income > 0 ? `${((r.income / totals.income) * 100).toFixed(1)}%` : '-'}</span> },
  ];

  const chartRows = (rows || []).slice(0, 10).map((r) => ({ name: r.name, income: r.income }));

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader
        title="Laporan"
        subtitle={`Pendapatan per cabang · ${MONTH_NAMES[month - 1]} ${year}`}
        actions={<Btn variant="secondary" icon={FiDownload} loading={exporting} disabled={!rows || rows.length === 0} onClick={exportExcel}>Unduh Excel</Btn>}
      />

      <div className="grid grid-cols-2 gap-3 max-w-md">
        <CustomListbox label="Bulan" options={monthOptions} value={month} onChange={setMonth} />
        <CustomListbox label="Tahun" options={yearOptions} value={year} onChange={setYear} />
      </div>

      {error ? (
        <ErrorState title="Gagal memuat laporan" message={error} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : !rows ? (
        <div className="space-y-3" aria-busy="true">
          <div className="grid grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
          <Skeleton className="h-64" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyBlock icon={FiBarChart2} title="Belum ada cabang" text="Daftarkan cabang dulu di menu Cabang." />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <StatTile icon={FiDollarSign} label="Total pendapatan" value={formatRupiah(totals.income)} />
            <StatTile icon={FiShoppingBag} label="Total transaksi" value={totals.trx} />
            <StatTile icon={FiTrendingUp} label="Rata-rata per transaksi" value={formatRupiah(totals.avg)} />
          </div>

          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            renderCard={(r) => (
              <div className="px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-bold text-ink-900 truncate">{r.name}</span>
                  <span className="text-sm font-heading font-bold text-ink-900 shrink-0">{formatRupiah(r.income)}</span>
                </div>
                <p className="text-xs text-ink-500 mt-0.5">
                  {r.trx} transaksi · {r.promo} pakai promo · {totals.income > 0 ? `${((r.income / totals.income) * 100).toFixed(1)}%` : '-'} dari total
                </p>
              </div>
            )}
          />

          <Section title="Peringkat pendapatan">
            <div style={{ height: Math.max(160, chartRows.length * 40 + 24) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartRows} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={compact} />
                  <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(v) => [formatRupiah(v), 'Pendapatan']} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                  <Bar dataKey="income" fill="var(--color-yellow-500)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>

          <Section
            title={`Perbandingan cabang ${year}`}
            action={!yearData && <Btn variant="secondary" loading={yearLoading} onClick={loadYear}>Tampilkan</Btn>}
          >
            {yearError ? (
              <ErrorState title="Gagal memuat" message={yearError} onRetry={loadYear} />
            ) : !yearData ? (
              <p className="text-sm text-ink-500">{yearLoading ? 'Memuat…' : 'Belum dimuat.'}</p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={yearData.data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                    <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={48} tickFormatter={compact} />
                    <Tooltip formatter={(v, name) => [formatRupiah(v), name]} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {yearData.names.map((n, i) => (
                      <Line key={n} type="monotone" dataKey={n} stroke={LINE_COLORS[i % LINE_COLORS.length]} strokeWidth={2} dot={false} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </Section>
        </>
      )}
    </div>
  );
}
