// Klien browser untuk data photobox. Semua permintaan lewat /api/photobox (proxy server), bukan langsung ke backend.

const MONTHS_ID = {
  JANUARY: 'Jan', FEBRUARY: 'Feb', MARCH: 'Mar', APRIL: 'Apr', MAY: 'Mei', JUNE: 'Jun',
  JULY: 'Jul', AUGUST: 'Agu', SEPTEMBER: 'Sep', OCTOBER: 'Okt', NOVEMBER: 'Nov', DECEMBER: 'Des',
};

// Lombok + Jackson menamai properti boolean `isActive` menjadi `active`; terima kedua bentuk agar tidak bergantung pada versi backend.
export const flag = (obj, ...names) => {
  for (const n of names) if (obj && obj[n] !== undefined && obj[n] !== null) return Boolean(obj[n]);
  return false;
};

export const monthLabel = (key) => MONTHS_ID[String(key).toUpperCase()] || key;

export const PROMO_TYPES = {
  POTONGAN_PERSENTASE: 'Persentase',
  POTONGAN_NOMINAL: 'Nominal',
};

export class PhotoboxApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'PhotoboxApiError';
    this.status = status;
  }
}

/** Pemanggil API photobox. Melempar PhotoboxApiError bila status bukan 2xx. */
export async function photoboxApi(path, { method = 'GET', query, body, signal } = {}) {
  const params = new URLSearchParams();
  Object.entries(query || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  });
  const qs = params.toString();

  let res;
  try {
    res = await fetch(`/api/photobox/${path}${qs ? `?${qs}` : ''}`, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new PhotoboxApiError('Koneksi terputus. Periksa internet Anda.', 0);
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    // isi kosong atau bukan JSON
  }
  if (!res.ok) {
    throw new PhotoboxApiError(data?.message || data?.error || 'Permintaan gagal diproses.', res.status);
  }
  return data;
}

/** Memuat seluruh cabang (untuk filter/dropdown). Backend memberi halaman; ambil sampai habis dengan batas aman. */
export async function fetchAllBranches(signal) {
  const items = [];
  for (let page = 0; page < 10; page += 1) {
    const res = await photoboxApi('branches', { query: { page, size: 100 }, signal });
    items.push(...(res?.content || []));
    const totalPages = res?.page?.totalPages ?? 1;
    if (page + 1 >= totalPages) break;
  }
  return items;
}

/**
 * Unggah gambar langsung dari browser ke S3 (tidak melewati server Next.js/Vercel).
 * 1) minta presigned URL ke backend lewat proxy (JSON kecil), 2) PUT berkas ke URL itu. Mengembalikan `key` untuk backend.
 * Bucket S3 harus mengizinkan CORS dari domain web (method PUT, header Content-Type dan x-amz-*).
 */
export async function uploadImage(file, type) {
  if (!file || !/^image\/[a-z0-9.+-]+$/i.test(file.type || '')) throw new PhotoboxApiError('Hanya berkas gambar yang didukung.', 400);

  // Metadata S3 dikirim sebagai header HTTP, jadi hanya ASCII yang aman. Nama kunci huruf kecil (S3 menurunkan hurufnya).
  const metadata = {
    originalfilename: String(file.name || 'upload').replace(/[^ -~]/g, '_').slice(0, 100),
    size: String(Math.max(1, Math.round(file.size / 1024))),
    uploadat: new Date().toISOString(),
  };

  const presigned = await photoboxApi('files', { method: 'POST', body: { type, contentType: file.type, metadata } });
  if (!presigned?.presignedUrl || !presigned?.key) throw new PhotoboxApiError('Gagal menyiapkan unggahan.', 502);

  // Header yang ikut ditandatangani pada presigned URL harus dikirim persis sama.
  const signed = (new URL(presigned.presignedUrl).searchParams.get('X-Amz-SignedHeaders') || '').split(';').filter(Boolean);
  const headers = {};
  for (const name of signed) {
    if (name === 'host' || name === 'content-length') continue; // diisi otomatis oleh browser
    if (name === 'content-type') headers['Content-Type'] = file.type;
    else if (name === 'x-amz-acl') headers[name] = 'public-read';
    else if (name === 'x-amz-server-side-encryption') headers[name] = 'AES256';
    else if (name === 'x-amz-content-sha256') headers[name] = 'UNSIGNED-PAYLOAD';
    else if (name.startsWith('x-amz-meta-') && metadata[name.slice('x-amz-meta-'.length)] !== undefined) {
      headers[name] = metadata[name.slice('x-amz-meta-'.length)];
    } else {
      throw new PhotoboxApiError('Konfigurasi unggahan tidak dikenali.', 502);
    }
  }

  let put;
  try {
    put = await fetch(presigned.presignedUrl, { method: 'PUT', headers, body: file });
  } catch {
    // Galat jaringan pada PUT lintas-origin hampir selalu berarti CORS bucket S3 belum mengizinkan domain ini.
    throw new PhotoboxApiError('Unggahan diblokir. Pastikan CORS bucket S3 mengizinkan domain web ini.', 0);
  }
  if (!put.ok) throw new PhotoboxApiError(`Penyimpanan menolak unggahan (kode ${put.status}).`, put.status);
  return presigned.key;
}

/** Backend mengirim URL lengkap, tetapi menerima `key` (mis. STICKER/uuid). Ambil key dari URL gambar yang sudah ada. */
export const keyFromUrl = (url) => {
  const m = /((?:TEMPLATE|STICKER|SPLASH_SCREEN)\/[0-9a-f-]{36})(?:[?#].*)?$/i.exec(String(url || ''));
  return m ? m[1] : '';
};

/** Nominal rupiah dari teks angka (membuang titik/spasi). */
export const digitsOnly = (v) => String(v ?? '').replace(/\D/g, '');

/** Menjalankan `fn` untuk tiap item dengan paling banyak `limit` panggilan sekaligus; urutan hasil sama dengan urutan item. */
export async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      results[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Semua transaksi pada satu tanggal (dan cabang), menelusuri semua halaman. Maks 1.000 baris. */
export async function fetchAllTransactions({ date, branchInformationId = 0, signal }) {
  const all = [];
  for (let page = 0; page < 10; page += 1) {
    const res = await photoboxApi('transactions', { query: { date, branchInformationId, page, size: 100, sort: 'createdAt,desc' }, signal });
    all.push(...(res?.content || []));
    if (page + 1 >= (res?.page?.totalPages ?? 1)) break;
  }
  return all;
}
