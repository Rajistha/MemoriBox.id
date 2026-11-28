import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { photoboxFetch, PhotoboxError } from '@/lib/photoboxServer';

// Proxy tipis ke backend photobox. Browser hanya bicara dengan route ini; token backend tidak keluar dari server.
// Jalur /api dikecualikan dari src/proxy.js, jadi login Supabase diperiksa langsung di sini.
export const dynamic = 'force-dynamic';

const ID = '\\d+';
const rule = (methods, pattern) => ({ methods, pattern: new RegExp(`^${pattern}$`) });

// Daftar putih endpoint. Akun admin (/accounts) dan endpoint milik mesin photobox/DOKU (transaksi baru, notify, cetak)
// sengaja tidak diteruskan. `files` (POST) hanya meminta presigned URL; berkas diunggah browser langsung ke S3.
const RULES = [
  rule(['GET'], 'dashboards(/charts)?'),
  rule(['POST'], 'files'),

  rule(['GET'], `branches(/${ID})?`),
  rule(['POST'], 'branches/register'),
  rule(['PATCH'], `branches/${ID}/via-admin`),
  rule(['PATCH'], `branches/active-deactive/${ID}`),
  rule(['DELETE'], `branches/${ID}`),

  rule(['GET', 'PUT'], `branch-templates/${ID}`),
  rule(['GET', 'PUT'], `branch-stickers/${ID}`),

  rule(['GET', 'POST'], 'photo-session-templates'),
  rule(['GET'], 'photo-session-templates/categories'),
  rule(['GET', 'PUT', 'DELETE'], `photo-session-templates/${ID}`),

  rule(['GET', 'POST'], 'photo-session-stickers'),
  rule(['GET', 'PUT', 'DELETE'], `photo-session-stickers/${ID}`),

  rule(['GET', 'POST'], 'splash-screens'),
  rule(['GET', 'PUT', 'DELETE'], `splash-screens/${ID}`),

  rule(['GET', 'POST'], 'promo-codes'),
  rule(['GET', 'PATCH', 'DELETE'], `promo-codes/${ID}`),
  rule(['GET'], 'promo-code-details'),

  rule(['GET'], 'transactions(/overview)?'),
];

const QUERY_KEYS = ['keyword', 'category', 'page', 'size', 'sort', 'date', 'month', 'year', 'branchInformationId', 'promoCodeId'];
const WITH_BODY = ['POST', 'PUT', 'PATCH'];

const json = (body, status) => {
  // 204 tidak boleh membawa isi.
  if (status === 204) return new NextResponse(null, { status, headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
};

async function handle(request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return json({ message: 'Sesi berakhir. Silakan login ulang.' }, 401);

  const path = request.nextUrl.pathname.replace(/^\/api\/photobox\/?/, '').replace(/\/+$/, '');
  const method = request.method;
  const matched = RULES.filter((r) => r.pattern.test(path));
  if (matched.length === 0) return json({ message: 'Endpoint tidak ditemukan.' }, 404);
  if (!matched.some((r) => r.methods.includes(method))) return json({ message: 'Metode tidak diizinkan.' }, 405);

  let body;
  if (method !== 'GET') {
    // Tolak permintaan lintas situs: Origin (bila ada) harus sama dengan host aplikasi.
    const origin = request.headers.get('origin');
    if (origin) {
      // Origin bisa berisi "null" (iframe tersandbox) yang bukan URL valid: anggap lintas situs, bukan galat 500.
      let originHost = null;
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = null;
      }
      if (originHost !== request.headers.get('host')) {
        return json({ message: 'Asal permintaan tidak diizinkan.' }, 403);
      }
    }
  }
  if (WITH_BODY.includes(method)) {
    // Isi boleh kosong (mis. PATCH aktif/nonaktif cabang); bila ada, harus JSON yang valid.
    try {
      const text = await request.text();
      body = text ? JSON.parse(text) : undefined;
    } catch {
      return json({ message: 'Isi permintaan tidak valid.' }, 400);
    }
  }

  const query = {};
  QUERY_KEYS.forEach((key) => {
    const value = request.nextUrl.searchParams.get(key);
    if (value !== null) query[key] = value;
  });

  try {
    const { status, data } = await photoboxFetch(path, { method, query, body });
    return json(data, status);
  } catch (err) {
    if (err instanceof PhotoboxError) return json({ message: err.message }, err.status);
    return json({ message: 'Terjadi kesalahan pada server.' }, 500);
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
