// Logika murni event photobox (tanpa impor `@/` agar bisa dites dengan `node --test`).
export const MAX_EVENT_DAYS = 92;

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const toUtc = (ymd) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const toYmd = (ms) => new Date(ms).toISOString().slice(0, 10);
const DAY = 86_400_000;

/** Semua tanggal dari `startDate` sampai `endDate` (inklusif), urut. Kosong bila tanggal tidak valid atau terbalik. */
export function eventDays(startDate, endDate) {
  if (!YMD.test(startDate || '') || !YMD.test(endDate || '')) return [];
  const from = toUtc(startDate);
  const to = toUtc(endDate);
  if (to < from) return [];
  const days = [];
  for (let t = from; t <= to; t += DAY) days.push(toYmd(t));
  return days;
}

/** Memeriksa draft event terhadap event lain. `others` boleh memuat event yang sedang diedit (dilewati lewat `id`). */
export function validateEvent(draft, others = []) {
  const fail = (error) => ({ ok: false, error });
  if (!String(draft?.name || '').trim()) return fail('Isi nama event terlebih dahulu.');
  if (!Array.isArray(draft.branchIds) || draft.branchIds.length === 0) return fail('Pilih minimal satu cabang.');
  if (!YMD.test(draft.startDate || '') || !YMD.test(draft.endDate || '')) return fail('Pilih tanggal mulai dan selesai.');
  if (draft.endDate < draft.startDate) return fail('Tanggal selesai tidak boleh sebelum tanggal mulai.');
  if (eventDays(draft.startDate, draft.endDate).length > MAX_EVENT_DAYS) {
    return fail(`Rentang event maksimal ${MAX_EVENT_DAYS} hari.`);
  }
  for (const o of others) {
    if (draft.id && o.id === draft.id) continue;
    const sharesBranch = o.branchIds.some((id) => draft.branchIds.includes(id));
    const overlaps = draft.startDate <= o.endDate && o.startDate <= draft.endDate;
    if (sharesBranch && overlaps) {
      return fail(`Cabang yang sama sudah dipakai event "${o.name}" (${o.startDate} s/d ${o.endDate}).`);
    }
  }
  return { ok: true, error: '' };
}

/**
 * Lembar kertas satu transaksi. Transaksi belum lunas = 0. Foto = 1 lembar. Cetak tambahan = harga dibagi harga cetak
 * cabang (API tidak mengirim jumlah cetak), minimal 1; bila harga cetak cabang tidak diketahui dihitung 1.
 * `printPrices`: { [branchId]: harga cetak }. Baris perlu membawa `_branchId` (diisi fetchEventTransactions).
 */
export function paperOf(tx, printPrices = {}) {
  if (tx.paymentStatus !== 'SUCCESS') return 0;
  if (tx.type !== 'ADDITIONAL_PRINT') return 1;
  const unit = Number(printPrices[tx._branchId]) || 0;
  const price = Number(tx.price) || 0;
  return unit > 0 ? Math.max(1, Math.round(price / unit)) : 1;
}

/** Ringkasan transaksi: hanya yang berstatus SUCCESS dihitung; `count` = jumlah transaksi, `paper` = jumlah lembar. */
export function summarizeTransactions(txs, printPrices = {}) {
  let revenue = 0;
  let count = 0;
  let paper = 0;
  for (const t of txs || []) {
    if (t.paymentStatus !== 'SUCCESS') continue;
    revenue += Number(t.price) || 0;
    count += 1;
    paper += paperOf(t, printPrices);
  }
  return { revenue, count, paper };
}

const emptyBucket = () => ({ revenue: 0, count: 0, photoCount: 0, printCount: 0, printSheets: 0, paper: 0, unpaid: 0 });

const addTo = (bucket, tx, printPrices) => {
  if (tx.paymentStatus !== 'SUCCESS') {
    bucket.unpaid += 1;
    return;
  }
  const sheets = paperOf(tx, printPrices);
  bucket.revenue += Number(tx.price) || 0;
  bucket.count += 1;
  bucket.paper += sheets;
  if (tx.type === 'ADDITIONAL_PRINT') {
    bucket.printCount += 1;
    bucket.printSheets += sheets;
  } else {
    bucket.photoCount += 1;
  }
};

/**
 * Rincian untuk laporan event: total, per hari (semua tanggal di `days`, termasuk yang kosong), dan per cabang
 * (pendapatan terbesar dulu). `photoCount` = transaksi foto, `printCount` = transaksi cetak tambahan,
 * `printSheets` = lembar dari cetak tambahan, `paper` = seluruh lembar, `unpaid` = transaksi yang belum lunas.
 */
export function reportBreakdown(rows, days, printPrices = {}) {
  const total = emptyBucket();
  const dayMap = new Map(days.map((d) => [d, { day: d, ...emptyBucket() }]));
  const branchMap = new Map();
  for (const tx of rows || []) {
    addTo(total, tx, printPrices);
    if (dayMap.has(tx._day)) addTo(dayMap.get(tx._day), tx, printPrices);
    if (!branchMap.has(tx._branchId)) {
      branchMap.set(tx._branchId, { branchId: tx._branchId, name: tx.branchInformationName || `Cabang #${tx._branchId}`, ...emptyBucket() });
    }
    addTo(branchMap.get(tx._branchId), tx, printPrices);
  }
  return {
    total,
    perDay: [...dayMap.values()],
    perBranch: [...branchMap.values()].sort((a, b) => b.revenue - a.revenue),
  };
}
