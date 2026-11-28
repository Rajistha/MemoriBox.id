'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { FiServer, FiActivity, FiAlertCircle, FiMapPin, FiShoppingBag, FiDollarSign, FiRefreshCw, FiCheckCircle, FiAlertTriangle, FiSettings } from 'react-icons/fi';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { formatRupiah } from '@/lib/utils';
import Badge from '@/components/ui/Badge';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { PageHeader, Section, StatTile, EmptyBlock, Btn } from '@/components/admin/PhotoboxUi';

const REFRESH_MS = 30_000;
const MAX_SAMPLES = 30;

const clock = (iso) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

// Waktu respons diukur dari server web ke backend (lintas wilayah, ditambah jabat tangan TLS di tiap panggilan),
// jadi 300-900 ms itu wajar. Cepat < 1000 ms, lambat < 2500 ms, selebihnya sangat lambat.
const speed = (ms) => (ms < 1000 ? { label: 'Cepat', variant: 'success' } : ms < 2500 ? { label: 'Lambat', variant: 'warning' } : { label: 'Sangat lambat', variant: 'danger' });

function StatusCard({ icon: Icon, title, ok, detail, ms, error }) {
  return (
    <div className={`bg-white border rounded-xl p-4 flex items-start gap-3 min-w-0 ${ok ? 'border-line' : 'border-red-200'}`}>
      <span className={`size-10 rounded-lg flex items-center justify-center shrink-0 ${ok ? 'bg-green-50 text-success' : 'bg-red-50 text-danger'}`}>
        <Icon size={18} aria-hidden="true" />
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-bold text-ink-900">{title}</p>
          <Badge variant={ok ? 'success' : 'danger'} size="sm">{ok ? 'Normal' : 'Bermasalah'}</Badge>
        </div>
        <p className="text-xs text-ink-500 mt-1 break-words">{ok ? detail : error || detail}</p>
        {typeof ms === 'number' && (
          <p className="text-xs mt-1.5 text-ink-700">
            Respons <span className="font-bold">{ms} ms</span>{' '}
            {ok && <Badge variant={speed(ms).variant} size="sm">{speed(ms).label}</Badge>}
          </p>
        )}
      </div>
    </div>
  );
}

export default function AdminServerApps() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [auto, setAuto] = useState(true);
  const [samples, setSamples] = useState([]);
  const [alerts, setAlerts] = useState(null); // { inactive: [], quiet: [] | null }
  const busy = useRef(false);
  const deepNext = useRef(true); // pemeriksaan per cabang hanya saat awal dan saat tombol Periksa ditekan

  const check = useCallback(async (manual = false) => {
    if (busy.current) return;
    busy.current = true;
    if (manual) setRefreshing(true);
    const deep = manual || deepNext.current;
    deepNext.current = false;
    try {
      const res = await fetch(`/api/photobox-status${deep ? '?deep=1' : ''}`, { cache: 'no-store' });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message || 'Gagal memeriksa server.');
      setData(body);
      setError('');
      if (body.configured && body.api?.ok) {
        setAlerts((prev) => ({ inactive: body.api.inactive || [], quiet: body.api.quietChecked ? body.api.quiet : prev?.quiet ?? null }));
      }
      if (body.configured) {
        setSamples((prev) => [...prev, { time: clock(body.checkedAt), health: body.health?.ms ?? null, api: body.api?.ms ?? null }].slice(-MAX_SAMPLES));
      }
    } catch (err) {
      setError(err?.message || 'Gagal memeriksa server.');
    } finally {
      busy.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    check();
  }, [check]);

  useEffect(() => {
    if (!auto) return undefined;
    const t = setInterval(() => {
      if (!document.hidden) check(); // tab tersembunyi: lewati agar backend tidak dipanggil percuma
    }, REFRESH_MS);
    return () => clearInterval(t);
  }, [auto, check]);

  const header = (
    <PageHeader
      title="Server Apps"
      subtitle={data?.target ? `Backend photobox · ${data.target}` : 'Status backend photobox'}
      actions={
        <>
          <label className="hidden sm:flex items-center gap-2 text-xs text-ink-700 cursor-pointer select-none">
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="size-4 accent-yellow-500" />
            Otomatis 30 dtk
          </label>
          <Btn variant="secondary" icon={FiRefreshCw} loading={refreshing} onClick={() => check(true)}>Periksa</Btn>
        </>
      }
    />
  );

  if (loading) {
    return (
      <div className="space-y-4 pb-24 lg:pb-0" aria-busy="true">
        {header}
        <Skeleton className="h-16" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="space-y-4 pb-24 lg:pb-0">
        {header}
        <ErrorState title="Gagal memeriksa server" message={error} onRetry={() => check(true)} />
      </div>
    );
  }

  if (data && data.configured === false) {
    return (
      <div className="space-y-4 pb-24 lg:pb-0">
        {header}
        <EmptyBlock
          icon={FiSettings}
          title="Integrasi photobox belum dikonfigurasi"
          text="Isi PHOTOBOX_API_URL, PHOTOBOX_EMAIL, dan PHOTOBOX_PASSWORD di environment server web, lalu muat ulang halaman ini."
        />
      </div>
    );
  }

  const healthOk = data.health?.ok;
  const apiOk = data.api?.ok;
  const allOk = healthOk && apiOk;

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      {header}

      <div className={`rounded-xl border px-4 py-3 flex items-center gap-3 ${allOk ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
        {allOk ? <FiCheckCircle className="text-success shrink-0" size={20} aria-hidden="true" /> : <FiAlertTriangle className="text-danger shrink-0" size={20} aria-hidden="true" />}
        <div className="min-w-0">
          <p className="text-sm font-bold text-ink-900">{allOk ? 'Semua sistem normal' : 'Ada gangguan pada server photobox'}</p>
          <p className="text-xs text-ink-700">Diperiksa pukul {clock(data.checkedAt)}{auto ? ' · diperbarui otomatis' : ''}</p>
        </div>
      </div>

      {error && <p className="text-xs text-danger font-medium" role="alert">{error}</p>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <StatusCard icon={FiServer} title="Server" ok={healthOk} detail={`Status ${data.health?.status || 'UP'}`} ms={data.health?.ms} error={data.health?.error || `Status ${data.health?.status}`} />
        <StatusCard icon={FiActivity} title="API & akun web" ok={apiOk} detail="Login dan pembacaan data berhasil" ms={data.api?.ms} error={data.api?.error} />
      </div>

      {apiOk && (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          <StatTile icon={FiMapPin} label="Cabang" value={data.api.branches} hint={`${data.api.activeBranches} aktif${data.api.branches > data.api.branchesCounted ? ' (dari 100 pertama)' : ''}`} />
          <StatTile icon={FiShoppingBag} label="Transaksi hari ini" value={data.api.todayTransactions ?? '-'} />
          <StatTile icon={FiDollarSign} label="Pendapatan hari ini" value={data.api.todayIncome != null ? formatRupiah(data.api.todayIncome) : '-'} />
        </div>
      )}

      {apiOk && alerts && (alerts.inactive.length > 0 || (alerts.quiet && alerts.quiet.length > 0)) && (
        <Section title="Perhatian" description="Indikator, bukan kepastian.">
          <ul className="space-y-2">
            {alerts.inactive.map((n) => (
              <li key={`i-${n}`} className="flex items-start gap-2 text-sm text-ink-900">
                <FiAlertCircle className="text-warning shrink-0 mt-0.5" aria-hidden="true" />
                <span><span className="font-bold">{n}</span> berstatus nonaktif.</span>
              </li>
            ))}
            {(alerts.quiet || []).map((n) => (
              <li key={`q-${n}`} className="flex items-start gap-2 text-sm text-ink-900">
                <FiAlertCircle className="text-warning shrink-0 mt-0.5" aria-hidden="true" />
                <span><span className="font-bold">{n}</span> aktif tetapi belum ada transaksi hari ini.</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Waktu respons" description="Diukur dari server web ke backend.">
        {samples.length < 2 ? (
          <p className="text-sm text-ink-500">Grafik muncul setelah dua kali pemeriksaan.</p>
        ) : (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={samples} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
                <XAxis dataKey="time" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={44} unit=" ms" />
                <Tooltip formatter={(v, name) => [`${v} ms`, name]} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Line type="monotone" dataKey="health" name="Server" stroke="var(--color-yellow-500)" strokeWidth={2.5} dot={false} connectNulls />
                <Line type="monotone" dataKey="api" name="API" stroke="var(--color-ink-700)" strokeWidth={2} dot={false} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Section>
    </div>
  );
}
