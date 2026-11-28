// Analisis transaksi photobox dari daftar transaksi backend (tanpa mengubah database apa pun).
// Backend hanya bisa menyaring per tanggal, jadi tiap hari diambil sekali lalu DIRINGKAS (jumlah per jam dan per status).
// Ringkasan hari yang sudah lewat tidak berubah lagi, sehingga disimpan di browser dan tidak diambil ulang.

import { fetchAllTransactions, mapLimit } from '@/lib/photobox';

const CACHE_PREFIX = 'pbx-analytics-v2:';
const FINAL_AFTER_DAYS = 2; // hari yang lebih tua dari ini dianggap final (status PENDING sudah selesai)
const STATUSES = ['SUCCESS', 'PENDING', 'EXPIRED', 'CANCELED', 'FAILURE'];

export const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

const pad = (n) => String(n).padStart(2, '0');

/** Tanggal hari ini di WIB (zona waktu yang dipakai backend), format YYYY-MM-DD. */
export const todayWib = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

/** Jam sekarang di WIB (0-23). */
export const hourWib = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false }).format(new Date())) % 24;

const toUtcNoon = (ymd) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
};

export const addDays = (ymd, n) => {
  const d = toUtcNoon(ymd);
  d.setUTCDate(d.getUTCDate() + n);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

export const weekdayOf = (ymd) => toUtcNoon(ymd).getUTCDay();

/** N hari terakhir termasuk hari ini, urut dari yang paling lama. */
export const lastDays = (n) => {
  const today = todayWib();
  return Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)));
};

const isFinal = (ymd) => ymd <= addDays(todayWib(), -FINAL_AFTER_DAYS);

const cacheKey = (ymd, branchId) => `${CACHE_PREFIX}${branchId}:${ymd}`;

const readCache = (ymd, branchId) => {
  try {
    const raw = window.localStorage.getItem(cacheKey(ymd, branchId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const writeCache = (ymd, branchId, summary) => {
  try {
    window.localStorage.setItem(cacheKey(ymd, branchId), JSON.stringify(summary));
  } catch {
    // penyimpanan penuh atau diblokir: abaikan, data diambil ulang lain kali
  }
};

/** createdAt dari backend berformat "HH:mm dd/MM/yyyy" (WIB). Mengembalikan jam 0-23 atau null. */
const hourOf = (createdAt) => {
  const m = /^(\d{1,2}):\d{2}/.exec(String(createdAt || ''));
  const h = m ? Number(m[1]) : NaN;
  return Number.isInteger(h) && h >= 0 && h <= 23 ? h : null;
};

/** Meringkas transaksi satu hari menjadi angka-angka kecil yang aman disimpan. */
export const summarizeDay = (date, rows) => {
  const hoursSuccess = Array(24).fill(0);
  const hoursAll = Array(24).fill(0);
  const status = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  let income = 0;
  rows.forEach((t) => {
    const h = hourOf(t.createdAt);
    if (h !== null) {
      hoursAll[h] += 1;
      if (t.paymentStatus === 'SUCCESS') hoursSuccess[h] += 1;
    }
    if (status[t.paymentStatus] !== undefined) status[t.paymentStatus] += 1;
    if (t.paymentStatus === 'SUCCESS') income += Number(t.price) || 0;
  });
  return { date, total: rows.length, hoursSuccess, hoursAll, status, income };
};

/** Rencana pemuatan: mana yang sudah ada di cache dan mana yang harus diambil dari backend. */
export const planDays = (dates, branchId = 0) => {
  const cached = {};
  const toFetch = [];
  dates.forEach((d) => {
    const hit = isFinal(d) ? readCache(d, branchId) : null;
    if (hit) cached[d] = hit;
    else toFetch.push(d);
  });
  return { cached, toFetch };
};

/** Mengambil ringkasan untuk daftar tanggal (3 panggilan sekaligus). `onDay` dipanggil tiap hari selesai. */
export async function loadDays(dates, { branchId = 0, signal, onDay } = {}) {
  await mapLimit(dates, 3, async (date) => {
    const rows = await fetchAllTransactions({ date, branchInformationId: branchId, signal });
    const summary = summarizeDay(date, rows);
    if (isFinal(date)) writeCache(date, branchId, summary);
    onDay?.(summary);
  });
}

/** Jendela `size` jam berturutan dengan jumlah terbesar (atau terkecil bila `lowest`), dibatasi pada rentang [from, to]. */
export const windowOf = (hours, size, { lowest = false, from = 0, to = 23 } = {}) => {
  let best = null;
  for (let start = from; start + size - 1 <= to; start += 1) {
    const sum = hours.slice(start, start + size).reduce((s, v) => s + v, 0);
    if (best === null || (lowest ? sum < best.sum : sum > best.sum)) best = { start, end: start + size, sum };
  }
  return best;
};

export const hourRange = (w) => `${pad(w.start)}.00–${pad(w.end)}.00`;

/** Menggabungkan ringkasan harian yang dipilih menjadi angka total untuk grafik dan saran. */
export function aggregate(summaries, { onlySuccess = true } = {}) {
  const hours = Array(24).fill(0);
  const status = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  let income = 0;
  summaries.forEach((s) => {
    const src = onlySuccess ? s.hoursSuccess : s.hoursAll;
    src.forEach((v, h) => {
      hours[h] += v;
    });
    STATUSES.forEach((k) => {
      status[k] += s.status[k] || 0;
    });
    income += s.income || 0;
  });
  const total = STATUSES.reduce((sum, k) => sum + status[k], 0);
  const finished = total - status.PENDING;
  const notCompleted = status.EXPIRED + status.CANCELED + status.FAILURE;
  return {
    hours,
    status,
    income,
    total,
    success: status.SUCCESS,
    successRate: finished > 0 ? status.SUCCESS / finished : null,
    notCompletedRate: finished > 0 ? notCompleted / finished : null,
    finished,
  };
}

/** Prakiraan hari ini: rata-rata per jam dari hari dengan nama hari yang sama (tanpa hari ini). Butuh >= 2 contoh. */
export function forecastToday(summaries) {
  const today = todayWib();
  const wd = weekdayOf(today);
  const samples = summaries.filter((s) => s.date !== today && weekdayOf(s.date) === wd);
  if (samples.length < 2) return { enough: false, samples: samples.length, weekday: wd };
  const hours = Array(24).fill(0);
  samples.forEach((s) => s.hoursSuccess.forEach((v, h) => {
    hours[h] += v / samples.length;
  }));
  const total = hours.reduce((s, v) => s + v, 0);
  return { enough: true, samples: samples.length, weekday: wd, hours, total, peak: windowOf(hours, 2) };
}

/** Rata-rata transaksi berhasil per nama hari (hanya hari yang punya >= 1 contoh). */
export function weekdayAverages(summaries) {
  const sums = Array(7).fill(0);
  const counts = Array(7).fill(0);
  summaries.forEach((s) => {
    const wd = weekdayOf(s.date);
    sums[wd] += s.status.SUCCESS || 0;
    counts[wd] += 1;
  });
  return sums.map((sum, wd) => ({ weekday: wd, samples: counts[wd], avg: counts[wd] ? sum / counts[wd] : 0 }));
}

/**
 * Saran berbasis aturan (bukan AI). Setiap saran: { tone: 'warn' | 'tip' | 'info', text }.
 * Dengan data sedikit, saran sengaja dibatasi agar tidak menyesatkan.
 */
export function buildInsights(agg, summaries) {
  const out = [];
  if (agg.success < 20) {
    out.push({ tone: 'info', text: `Baru ${agg.success} transaksi berhasil pada rentang ini. Saran di bawah belum tentu akurat, tambah rentang hari atau tunggu data bertambah.` });
  }

  const peak = windowOf(agg.hours, 2);
  if (peak && peak.sum > 0) {
    out.push({ tone: 'tip', text: `Jam paling ramai ${hourRange(peak)} (${peak.sum} transaksi). Pastikan kertas, tinta, dan petugas siap sebelum jam itu.` });
  }

  // Jam sepi: hanya di antara jam pertama dan terakhir yang pernah ada transaksi, dan hanya bila rentangnya cukup lebar.
  const active = agg.hours.map((v, h) => (v > 0 ? h : -1)).filter((h) => h >= 0);
  if (active.length > 0 && agg.success >= 20) {
    const from = active[0];
    const to = active[active.length - 1];
    if (to - from >= 5) {
      const quiet = windowOf(agg.hours, 2, { lowest: true, from, to });
      if (quiet && peak && quiet.sum < peak.sum * 0.4) {
        out.push({ tone: 'tip', text: `Jam ${hourRange(quiet)} paling sepi (${quiet.sum} transaksi). Pertimbangkan voucher atau promo khusus jam itu.` });
      }
    }
  }

  if (agg.notCompletedRate !== null && agg.finished >= 20) {
    const pct = Math.round(agg.notCompletedRate * 100);
    if (pct >= 15) {
      out.push({ tone: 'warn', text: `${pct}% pembayaran tidak selesai (kedaluwarsa, dibatalkan, atau gagal). Periksa apakah QR mudah dipindai, koneksi mesin stabil, dan durasi pembayaran cukup.` });
    }
  }

  const perDay = weekdayAverages(summaries).filter((d) => d.samples >= 2);
  if (perDay.length >= 3 && agg.success >= 20) {
    const best = perDay.reduce((a, b) => (b.avg > a.avg ? b : a));
    const worst = perDay.reduce((a, b) => (b.avg < a.avg ? b : a));
    if (best.avg > 0 && worst.weekday !== best.weekday) {
      out.push({ tone: 'info', text: `${DAY_NAMES[best.weekday]} paling ramai (rata-rata ${best.avg.toFixed(1)} transaksi), ${DAY_NAMES[worst.weekday]} paling sepi (${worst.avg.toFixed(1)}).` });
    }
  }

  if (out.length === 0 || (out.length === 1 && agg.success < 20)) {
    out.push({ tone: 'info', text: 'Belum ada hal yang perlu diperhatikan.' });
  }
  return out;
}
