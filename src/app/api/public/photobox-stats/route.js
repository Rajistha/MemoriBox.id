import { NextResponse } from 'next/server';
import { photoboxFetch, isPhotoboxConfigured } from '@/lib/photoboxServer';

// Angka ringkas untuk landing page (publik): jumlah cabang aktif dan jumlah sesi foto tahun ini.
// Hanya angka agregat, tanpa nama cabang atau data pribadi. Dicache di memori server dan di CDN agar backend tidak dipanggil tiap kunjungan.
export const dynamic = 'force-dynamic';

const TTL_MS = 10 * 60_000;
let cache = { at: 0, data: null };

const respond = (body) =>
  NextResponse.json(body, { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600' } });

export async function GET() {
  if (!isPhotoboxConfigured()) return respond({ available: false });
  if (cache.data && Date.now() - cache.at < TTL_MS) return respond(cache.data);

  try {
    const year = new Date().getFullYear();
    const [branches, charts] = await Promise.all([
      photoboxFetch('branches', { query: { page: 0, size: 100 } }),
      photoboxFetch('dashboards/charts', { query: { year, branchInformationId: 0 } }),
    ]);
    if (branches.status >= 400 || charts.status >= 400) throw new Error('backend');

    const list = branches.data?.content || [];
    const activeBranches = list.filter((b) => (b.isActive ?? b.active) === true).length;
    const sessions = (charts.data?.totalTransactionCharts || []).reduce((sum, d) => sum + (Number(d.value) || 0), 0);

    cache = { at: Date.now(), data: { available: true, year, activeBranches, sessions } };
    return respond(cache.data);
  } catch {
    // Backend sedang bermasalah: pakai angka terakhir bila ada, kalau tidak sembunyikan bagian ini.
    return respond(cache.data || { available: false });
  }
}
