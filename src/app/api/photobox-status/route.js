import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { photoboxFetch, isPhotoboxConfigured, PhotoboxError } from '@/lib/photoboxServer';

// Pemeriksaan kesehatan backend photobox untuk halaman "Server Apps".
// Diukur dari server Next.js, sehingga waktu respons = jarak web ke backend (bukan dari browser pengguna).
export const dynamic = 'force-dynamic';

const json = (body, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

const todayYmd = () => {
  // Tanggal hari ini di zona waktu WIB, sama dengan yang dipakai backend.
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return parts; // YYYY-MM-DD
};

const timed = async (fn) => {
  const start = Date.now();
  try {
    const value = await fn();
    return { ok: true, ms: Date.now() - start, value };
  } catch (err) {
    return { ok: false, ms: Date.now() - start, error: err instanceof PhotoboxError ? err.message : 'Gagal menghubungi server.' };
  }
};

export async function GET(request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return json({ message: 'Sesi berakhir. Silakan login ulang.' }, 401);

  if (!isPhotoboxConfigured()) {
    return json({ configured: false, checkedAt: new Date().toISOString() });
  }

  const base = (process.env.PHOTOBOX_API_URL || '').replace(/\/+$/, '');
  let target = base;
  try {
    target = new URL(base).host;
  } catch {
    // biarkan apa adanya
  }

  // 1. Server hidup? (endpoint publik, tanpa login)
  const health = await timed(async () => {
    const res = await fetch(`${base}/actuator/health`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    let status = null;
    try {
      status = (await res.json())?.status ?? null;
    } catch {
      // isi bukan JSON
    }
    if (!res.ok && res.status !== 503) throw new PhotoboxError(`Server menjawab kode ${res.status}.`, 502);
    return { httpStatus: res.status, status: status || (res.ok ? 'UP' : 'DOWN') };
  });

  // 2. API + login akun web ke backend, sekaligus ringkasan data
  const today = todayYmd();
  const deep = request.nextUrl.searchParams.get('deep') === '1'; // pemeriksaan per cabang hanya saat diminta (awal/manual)
  const hourWib = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false }).format(new Date()));
  const apiCheck = await timed(async () => {
    const [branches, overview] = await Promise.all([
      photoboxFetch('branches', { query: { page: 0, size: 100 } }),
      photoboxFetch('transactions/overview', { query: { date: today } }),
    ]);
    if (branches.status >= 400) throw new PhotoboxError(branches.data?.message || `API menjawab kode ${branches.status}.`, branches.status);
    const list = branches.data?.content || [];
    const flag = (b) => (b.isActive ?? b.active) === true;
    const nameOf = (b) => b.account?.name || `Cabang #${b.id}`;

    // Peringatan: cabang nonaktif (gratis), dan cabang aktif yang belum ada transaksi hari ini (hanya setelah pukul 12 WIB
    // agar tidak memicu peringatan palsu di pagi hari; satu panggilan per cabang, jadi hanya saat deep=1).
    const inactive = list.filter((b) => !flag(b)).map(nameOf);
    let quiet = null;
    if (deep && hourWib >= 12) {
      quiet = [];
      const active = list.filter(flag).slice(0, 30);
      for (let i = 0; i < active.length; i += 5) {
        const chunk = active.slice(i, i + 5);
        const results = await Promise.all(chunk.map((b) => photoboxFetch('transactions/overview', { query: { date: today, branchInformationId: b.id } }).catch(() => null)));
        results.forEach((r, idx) => {
          if (r && r.status < 400 && (r.data?.totalTransaction ?? 1) === 0) quiet.push(nameOf(chunk[idx]));
        });
      }
    }
    return {
      inactive,
      quiet,
      quietChecked: quiet !== null,
      branches: branches.data?.page?.totalElements ?? list.length,
      activeBranches: list.filter(flag).length,
      branchesCounted: list.length,
      todayTransactions: overview.data?.totalTransaction ?? null,
      todayIncome: overview.data?.totalIncome ?? null,
    };
  });

  return json({
    configured: true,
    checkedAt: new Date().toISOString(),
    target,
    health: health.ok ? { ok: health.value.status === 'UP', status: health.value.status, ms: health.ms } : { ok: false, status: 'DOWN', ms: health.ms, error: health.error },
    api: apiCheck.ok ? { ok: true, ms: apiCheck.ms, ...apiCheck.value } : { ok: false, ms: apiCheck.ms, error: apiCheck.error },
  });
}
