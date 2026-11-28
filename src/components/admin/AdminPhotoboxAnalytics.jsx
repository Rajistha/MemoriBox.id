'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { FiCheckCircle, FiTrendingUp, FiClock, FiShoppingBag, FiAlertTriangle, FiInfo, FiZap, FiBarChart2, FiDownloadCloud } from 'react-icons/fi';
import { BarChart, Bar, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { formatRupiah } from '@/lib/utils';
import { fetchAllBranches } from '@/lib/photobox';
import CustomListbox from '@/components/ui/CustomListbox';
import {
  lastDays,
  planDays,
  loadDays,
  aggregate,
  forecastToday,
  buildInsights,
  windowOf,
  hourRange,
  todayWib,
  hourWib,
  DAY_NAMES,
} from '@/lib/photoboxAnalytics';
import ErrorState from '@/components/ui/ErrorState';
import { PageHeader, Section, StatTile, EmptyBlock, Btn } from '@/components/admin/PhotoboxUi';

const RANGES = [7, 14, 30];
const hh = (h) => String(h).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, h) => h);

const STATUS_META = [
  { key: 'SUCCESS', label: 'Berhasil', color: 'var(--color-success)' },
  { key: 'PENDING', label: 'Menunggu', color: 'var(--color-warning)' },
  { key: 'EXPIRED', label: 'Kedaluwarsa', color: 'var(--color-ink-300)' },
  { key: 'CANCELED', label: 'Dibatalkan', color: 'var(--color-ink-500)' },
  { key: 'FAILURE', label: 'Gagal', color: 'var(--color-danger)' },
];

const TONE = {
  warn: { icon: FiAlertTriangle, cls: 'text-warning' },
  tip: { icon: FiZap, cls: 'text-yellow-700' },
  info: { icon: FiInfo, cls: 'text-ink-500' },
};

export default function AdminPhotoboxAnalytics() {
  const [range, setRange] = useState(14);
  const [onlySuccess, setOnlySuccess] = useState(true);
  const [branchId, setBranchId] = useState(0);
  const [branches, setBranches] = useState([]);
  const [store, setStore] = useState({}); // cabang -> tanggal -> ringkasan harian
  const days = useMemo(() => store[branchId] || {}, [store, branchId]);
  const [missing, setMissing] = useState(null); // tanggal yang belum dimuat pada rentang ini (null = belum dihitung)
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState('');
  const abortRef = useRef(null);
  const daysRef = useRef({});

  const dates = useMemo(() => lastDays(range), [range]);

  const fetchDays = useCallback(async (list, branch) => {
    if (list.length === 0) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError('');
    setProgress({ done: 0, total: list.length });
    try {
      await loadDays(list, {
        branchId: branch,
        signal: controller.signal,
        onDay: (summary) => {
          setStore((prev) => ({ ...prev, [branch]: { ...prev[branch], [summary.date]: summary } }));
          setProgress((p) => ({ ...p, done: p.done + 1 }));
        },
      });
      setMissing((prev) => (prev ? prev.filter((d) => !list.includes(d)) : prev));
    } catch (err) {
      if (err?.name !== 'AbortError') setError(err?.message || 'Gagal memuat data transaksi.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Salinan terbaru `days` untuk dibaca di efek tanpa membuatnya bergantung pada `days`.
  useEffect(() => {
    daysRef.current = days;
  }, [days]);

  // Saat rentang berubah: pakai cache untuk hari yang sudah final dan data yang sudah dimuat; hanya jika yang kurang
  // tinggal satu hari (biasanya hari ini), langsung diambil. Selebihnya menunggu tombol "Muat data".
  useEffect(() => {
    const { cached, toFetch } = planDays(dates, branchId);
    const have = daysRef.current;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStore((prev) => ({ ...prev, [branchId]: { ...cached, ...prev[branchId] } }));
    const need = toFetch.filter((d) => d === todayWib() || !have[d]);
    setMissing(need);
    if (need.length <= 1) fetchDays(need, branchId);
    return () => abortRef.current?.abort();
  }, [dates, branchId, fetchDays]);

  useEffect(() => {
    const controller = new AbortController();
    fetchAllBranches(controller.signal).then(setBranches).catch(() => {});
    return () => controller.abort();
  }, []);

  const branchOptions = useMemo(
    () => [{ value: 0, label: 'Semua cabang' }, ...branches.map((b) => ({ value: b.id, label: b.account?.name || `Cabang #${b.id}` }))],
    [branches]
  );
  const branchName = branchOptions.find((o) => o.value === branchId)?.label || 'Semua cabang';

  const summaries = useMemo(() => dates.map((d) => days[d]).filter(Boolean), [dates, days]);
  const agg = useMemo(() => aggregate(summaries, { onlySuccess }), [summaries, onlySuccess]);
  const aggSuccess = useMemo(() => aggregate(summaries, { onlySuccess: true }), [summaries]);
  const insights = useMemo(() => buildInsights(aggSuccess, summaries), [aggSuccess, summaries]);
  const forecast = useMemo(() => forecastToday(summaries), [summaries]);

  const pendingFetch = (missing || []).filter((d) => !days[d]);
  const needsButton = !loading && pendingFetch.length > 1;
  const peak = windowOf(agg.hours, 2);
  const daysWithData = summaries.length;

  const hourData = HOURS.map((h) => ({ label: hh(h), value: agg.hours[h] }));
  const topHours = new Set([...HOURS].sort((a, b) => agg.hours[b] - agg.hours[a]).slice(0, 3).filter((h) => agg.hours[h] > 0));

  const todaySummary = days[todayWib()];
  const nowH = hourWib();
  const forecastData = forecast.enough
    ? HOURS.map((h) => ({
        label: hh(h),
        forecast: Math.round(forecast.hours[h] * 10) / 10,
        today: todaySummary && h <= nowH ? todaySummary.hoursSuccess[h] : null,
      }))
    : [];

  const rateData = summaries
    .map((s) => {
      const finished = s.total - (s.status.PENDING || 0);
      return { label: s.date.slice(8) + '/' + s.date.slice(5, 7), rate: finished > 0 ? Math.round(((s.status.SUCCESS || 0) / finished) * 100) : null };
    })
    .filter((d) => d.rate !== null);

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader title="Analisis" subtitle={`${branchName} · ${range} hari terakhir`} />

      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <div className="w-full sm:w-64">
          <CustomListbox label="Cabang" options={branchOptions} value={branchId} onChange={setBranchId} />
        </div>
        <div className="inline-flex rounded-lg border border-line bg-white p-0.5" role="group" aria-label="Rentang hari">
          {RANGES.map((r) => (
            <button key={r} type="button" onClick={() => setRange(r)} aria-pressed={range === r} className={`h-9 px-4 rounded-md text-sm font-bold cursor-pointer transition ${range === r ? 'bg-yellow-100 text-ink-900' : 'text-ink-500 hover:text-ink-900'}`}>
              {r} hari
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-ink-700 cursor-pointer select-none">
          <input type="checkbox" checked={onlySuccess} onChange={(e) => setOnlySuccess(e.target.checked)} className="size-4 accent-yellow-500" />
          Hanya transaksi berhasil (grafik jam ramai)
        </label>
      </div>

      {needsButton && (
        <div className="bg-white border border-line rounded-xl p-4 flex flex-wrap items-center gap-3">
          <FiDownloadCloud className="text-ink-500 shrink-0" size={20} aria-hidden="true" />
          <p className="flex-1 min-w-48 text-sm text-ink-700">
            Perlu memuat <span className="font-bold">{pendingFetch.length} hari</span> data transaksi.
          </p>
          <Btn variant="primary" onClick={() => fetchDays(pendingFetch, branchId)}>Muat data</Btn>
        </div>
      )}

      {loading && (
        <div className="bg-white border border-line rounded-xl p-4" aria-busy="true">
          <p className="text-sm text-ink-700 mb-2">Memuat data… {progress.done} dari {progress.total} hari</p>
          <div className="h-2 rounded-full bg-bg overflow-hidden">
            <div className="h-full bg-yellow-500 transition-all" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
          </div>
        </div>
      )}

      {error && <ErrorState title="Gagal memuat data" message={error} onRetry={() => fetchDays(pendingFetch, branchId)} />}

      {daysWithData === 0 && !loading && !needsButton && !error ? (
        <EmptyBlock icon={FiBarChart2} title="Belum ada data" text="Belum ada transaksi pada rentang ini." />
      ) : daysWithData > 0 ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatTile icon={FiShoppingBag} label="Transaksi berhasil" value={aggSuccess.success} hint={`${formatRupiah(aggSuccess.income)} · ${daysWithData} hari data`} />
            <StatTile icon={FiTrendingUp} label="Rata-rata per hari" value={daysWithData ? (aggSuccess.success / daysWithData).toFixed(1) : '-'} />
            <StatTile icon={FiClock} label="Jam tersibuk" value={peak && peak.sum > 0 ? hourRange(peak) : '-'} hint={peak && peak.sum > 0 ? `${peak.sum} transaksi` : undefined} />
            <StatTile icon={FiCheckCircle} label="Tingkat berhasil" value={aggSuccess.successRate !== null ? `${Math.round(aggSuccess.successRate * 100)}%` : '-'} />
          </div>

          <Section title="Saran">
            <ul className="space-y-2.5">
              {insights.map((it, i) => {
                const t = TONE[it.tone] || TONE.info;
                const Icon = t.icon;
                return (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-ink-900">
                    <Icon className={`shrink-0 mt-0.5 ${t.cls}`} aria-hidden="true" />
                    <span>{it.text}</span>
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section title="Jam ramai">
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} interval={1} />
                  <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={32} allowDecimals={false} />
                  <Tooltip formatter={(v) => [`${v} transaksi`, 'Jumlah']} labelFormatter={(l) => `Pukul ${l}.00`} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                  <Bar dataKey="value" radius={[3, 3, 0, 0]}>
                    {hourData.map((d, i) => (
                      <Cell key={d.label} fill={topHours.has(i) ? 'var(--color-yellow-500)' : 'var(--color-yellow-200)'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>

          <Section title={`Prakiraan hari ini (${DAY_NAMES[forecast.weekday]})`}>
            {!forecast.enough ? (
              <p className="text-sm text-ink-500">
                Butuh minimal 2 hari {DAY_NAMES[forecast.weekday]} sebagai contoh. Pilih rentang 14 hari atau lebih.
              </p>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-ink-900">
                  Biasanya sekitar <span className="font-bold">{Math.round(forecast.total)} transaksi</span> pada hari {DAY_NAMES[forecast.weekday]}
                  {forecast.peak && forecast.peak.sum > 0 ? <>, paling ramai pukul <span className="font-bold">{hourRange(forecast.peak)}</span></> : null}.
                  {todaySummary ? <> Sejauh ini hari ini: <span className="font-bold">{todaySummary.status.SUCCESS}</span> transaksi berhasil.</> : null}
                </p>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={forecastData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} interval={1} />
                      <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={32} allowDecimals />
                      <Tooltip labelFormatter={(l) => `Pukul ${l}.00`} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="forecast" name="Perkiraan" fill="var(--color-yellow-200)" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="today" name="Hari ini" fill="var(--color-yellow-500)" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </Section>

          <Section title="Tingkat pembayaran">
            {aggSuccess.total === 0 ? (
              <p className="text-sm text-ink-500">Belum ada data.</p>
            ) : (
              <div className="space-y-4">
                <div className="flex h-3 rounded-full overflow-hidden bg-bg" role="img" aria-label="Komposisi status pembayaran">
                  {STATUS_META.map((s) => {
                    const v = aggSuccess.status[s.key];
                    return v > 0 ? <div key={s.key} style={{ width: `${(v / aggSuccess.total) * 100}%`, background: s.color }} title={`${s.label}: ${v}`} /> : null;
                  })}
                </div>
                <ul className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {STATUS_META.map((s) => (
                    <li key={s.key} className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs text-ink-500">
                        <span className="size-2.5 rounded-full shrink-0" style={{ background: s.color }} aria-hidden="true" />
                        <span className="truncate">{s.label}</span>
                      </div>
                      <p className="text-lg font-heading font-bold text-ink-900">{aggSuccess.status[s.key]}</p>
                    </li>
                  ))}
                </ul>
                {rateData.length >= 2 && (
                  <div className="h-48">
                    <p className="text-xs font-bold text-ink-500 mb-1">Tingkat berhasil per hari (%)</p>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={rateData} margin={{ top: 8, right: 8, left: 0, bottom: 16 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={16} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={32} />
                        <Tooltip formatter={(v) => [`${v}%`, 'Berhasil']} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                        <Line type="monotone" dataKey="rate" stroke="var(--color-success)" strokeWidth={2.5} dot={{ r: 2.5 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            )}
          </Section>
        </>
      ) : null}
    </div>
  );
}
