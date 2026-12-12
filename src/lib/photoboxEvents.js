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

/** Ringkasan transaksi: hanya yang berstatus SUCCESS; satu transaksi dihitung satu lembar kertas. */
export function summarizeTransactions(txs) {
  let revenue = 0;
  let count = 0;
  for (const t of txs || []) {
    if (t.paymentStatus !== 'SUCCESS') continue;
    revenue += Number(t.price) || 0;
    count += 1;
  }
  return { revenue, count, paper: count };
}
