// Klien server untuk backend Memori Box (memori-box-server, Spring Boot).
// HANYA dipakai di route handler (server). Kredensial akun backend berasal dari env tanpa awalan
// NEXT_PUBLIC_, sehingga tidak pernah sampai ke browser:
//   PHOTOBOX_API_URL   mis. https://api.memoribox.id
//   PHOTOBOX_EMAIL     akun backend dengan role ADMIN atau SUPER_ADMIN
//   PHOTOBOX_PASSWORD  kata sandi akun tersebut
// Token JWT disimpan di memori server dan diperbarui otomatis; database Supabase tidak tersentuh.

const TIMEZONE = 'Asia/Jakarta';
const SAFETY_MS = 30_000; // perbarui token 30 detik sebelum kedaluwarsa

let cache = { accessToken: null, refreshToken: null, expiresAt: 0 };
let inflight = null;

export class PhotoboxError extends Error {
  constructor(message, status = 502, data = null) {
    super(message);
    this.name = 'PhotoboxError';
    this.status = status;
    this.data = data;
  }
}

const baseUrl = () => (process.env.PHOTOBOX_API_URL || '').replace(/\/+$/, '');

export const isPhotoboxConfigured = () =>
  Boolean(baseUrl() && process.env.PHOTOBOX_EMAIL && process.env.PHOTOBOX_PASSWORD);

// Membaca masa berlaku (exp) dari JWT tanpa verifikasi; hanya untuk menjadwalkan pembaruan token.
const tokenExpiry = (token) => {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return payload.exp ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
};

const readJson = async (res) => {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

async function post(path, body) {
  let res;
  try {
    res = await fetch(`${baseUrl()}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Client-Timezone': TIMEZONE },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new PhotoboxError('Server photobox tidak dapat dihubungi.', 502);
  }
  return { res, data: await readJson(res) };
}

function store(data) {
  cache = {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken || cache.refreshToken,
    expiresAt: tokenExpiry(data.accessToken) || Date.now() + 10 * 60_000,
  };
}

async function login() {
  const { res, data } = await post('/api/v1/accounts/login', {
    email: process.env.PHOTOBOX_EMAIL,
    password: process.env.PHOTOBOX_PASSWORD,
    userAgent: 'MemoriBox Web',
  });
  if (!res.ok || !data?.accessToken) {
    cache = { accessToken: null, refreshToken: null, expiresAt: 0 };
    throw new PhotoboxError('Login ke server photobox gagal. Periksa akun PHOTOBOX_EMAIL dan PHOTOBOX_PASSWORD.', 502);
  }
  if (data.role && !['ADMIN', 'SUPER_ADMIN'].includes(data.role)) {
    cache = { accessToken: null, refreshToken: null, expiresAt: 0 };
    throw new PhotoboxError('Akun photobox harus berperan ADMIN atau SUPER_ADMIN.', 502);
  }
  store(data);
}

async function refresh() {
  const { res, data } = await post('/api/v1/accounts/refresh-token', { refreshToken: cache.refreshToken });
  if (!res.ok || !data?.accessToken) return false;
  store(data);
  return true;
}

// Satu proses pembaruan dipakai bersama agar request paralel tidak membuat banyak sesi login.
async function ensureToken(force = false) {
  if (!force && cache.accessToken && Date.now() < cache.expiresAt - SAFETY_MS) return cache.accessToken;
  if (!inflight) {
    inflight = (async () => {
      if (!force && cache.refreshToken && (await refresh())) return;
      await login();
    })().finally(() => {
      inflight = null;
    });
  }
  await inflight;
  return cache.accessToken;
}

const buildQuery = (query) => {
  const params = new URLSearchParams();
  Object.entries(query || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  });
  const s = params.toString();
  return s ? `?${s}` : '';
};

async function call(path, { method, query, body }, token) {
  return fetch(`${baseUrl()}/api/v1/${path}${buildQuery(query)}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Client-Timezone': TIMEZONE,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  });
}

/** Memanggil `GET/POST /api/v1/<path>` di backend. Mengembalikan { status, data }; galat jaringan/konfigurasi dilempar sebagai PhotoboxError. */
export async function photoboxFetch(path, { method = 'GET', query, body } = {}) {
  if (!isPhotoboxConfigured()) {
    throw new PhotoboxError('Integrasi photobox belum dikonfigurasi di server (PHOTOBOX_API_URL, PHOTOBOX_EMAIL, PHOTOBOX_PASSWORD).', 503);
  }
  let token = await ensureToken();
  let res;
  try {
    res = await call(path, { method, query, body }, token);
    // Token ditolak (mis. sesi dicabut): login ulang satu kali lalu coba lagi.
    if (res.status === 401) {
      token = await ensureToken(true);
      res = await call(path, { method, query, body }, token);
    }
  } catch (err) {
    if (err instanceof PhotoboxError) throw err;
    throw new PhotoboxError('Server photobox tidak dapat dihubungi.', 502);
  }
  return { status: res.status, data: await readJson(res) };
}
