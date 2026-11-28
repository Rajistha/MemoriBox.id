// Logika Bagi Hasil: perhitungan, penomoran, dan penyimpanan laporan.
// Laporan disimpan di tabel `settings` (key 'revenue_share_reports') dengan cadangan localStorage; tidak memerlukan migrasi.
import { supabase } from '@/lib/supabase';

export const REVENUE_SHARE_KEY = 'revenue_share_reports';
const CACHE_KEY = 'memoribox_revenue_share_reports';

export const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export const newId = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

export const emptyPartner = () => ({ id: newId('mitra'), name: '', percent: 50, contact: '', address: '' });
export const emptyCost = () => ({ id: newId('biaya'), name: '', amount: 0 });

/** Format kunci periode 'YYYY-MM' menjadi 'November 2026'. */
export const periodLabel = (period) => {
  const [y, m] = String(period || '').split('-');
  const idx = Number(m) - 1;
  return MONTH_NAMES[idx] ? `${MONTH_NAMES[idx]} ${y}` : '-';
};

/** Daftar periode untuk dropdown: bulan berjalan mundur 24 bulan. */
export const periodOptions = (count = 24) => {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { value, label: periodLabel(value) };
  });
};

export const currentPeriod = () => periodOptions(1)[0].value;

/** Nomor laporan: BH-YYYYMM-NNN, urut per periode. */
export const generateReportNumber = (period, reports = []) => {
  const key = String(period).replace('-', '');
  const used = reports
    .map((r) => String(r.number || ''))
    .filter((n) => n.startsWith(`BH-${key}-`))
    .map((n) => Number(n.split('-')[2]) || 0);
  return `BH-${key}-${String((used.length ? Math.max(...used) : 0) + 1).padStart(3, '0')}`;
};

const num = (v) => Math.max(0, Number(v) || 0);

/**
 * Menghitung bagi hasil.
 * Fee payment gateway selalu dipotong dari pemasukan. Dasar `profit` memotong biaya periode juga; dasar `gross` tidak.
 * Bagian Memoribox = dasar bagi dikurangi seluruh bagian mitra (sisa pembulatan jatuh ke Memoribox).
 */
export function computeShare(form) {
  const income = num(form.income);
  const feePct = Math.min(100, num(form.feePct));
  const fee = Math.round((income * feePct) / 100);
  const net = Math.max(0, income - fee);
  const costs = (form.costs || []).filter((c) => num(c.amount) > 0);
  const costTotal = form.basis === 'profit' ? costs.reduce((s, c) => s + num(c.amount), 0) : 0;
  const base = Math.max(0, net - costTotal);
  const partners = (form.partners || []).map((p) => ({
    ...p,
    percent: Math.min(100, num(p.percent)),
    amount: Math.round((base * Math.min(100, num(p.percent))) / 100),
  }));
  const partnerPercent = partners.reduce((s, p) => s + p.percent, 0);
  const partnerTotal = partners.reduce((s, p) => s + p.amount, 0);
  return {
    income,
    feePct,
    fee,
    net,
    costs: form.basis === 'profit' ? costs : [],
    costTotal,
    base,
    partners,
    partnerPercent,
    partnerTotal,
    ownerPercent: Math.max(0, 100 - partnerPercent),
    ownerAmount: Math.max(0, base - partnerTotal),
    overAllocated: partnerPercent > 100,
  };
}

const readCache = () => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

const writeCache = (list) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(list));
  } catch {
    // penyimpanan penuh / diblokir: abaikan
  }
};

/** Memuat seluruh laporan. Mengembalikan { items, offline } agar UI dapat memberi tahu bila hanya memakai cadangan lokal. */
export async function loadReports() {
  try {
    const { data, error } = await supabase.from('settings').select('value').eq('key', REVENUE_SHARE_KEY).maybeSingle();
    if (error) throw error;
    const items = Array.isArray(data?.value?.items) ? data.value.items : [];
    writeCache(items);
    return { items, offline: false };
  } catch {
    return { items: readCache(), offline: true };
  }
}

/** Menyimpan seluruh daftar laporan. Melempar galat bila Supabase menolak; cadangan lokal tetap diperbarui. */
export async function saveReports(items) {
  writeCache(items);
  const { error } = await supabase
    .from('settings')
    .upsert({ key: REVENUE_SHARE_KEY, value: { items }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw error;
}
