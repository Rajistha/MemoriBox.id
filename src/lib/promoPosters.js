// Poster promo (tabel `promo_posters`): normalisasi baris, label periode, dan status berdasarkan tanggal.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const ymd = (v) => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : '');

const fmt = (v, withYear = true) => {
  const [y, m, d] = v.split('-');
  return `${Number(d)} ${MONTHS[Number(m) - 1]}${withYear ? ` ${y}` : ''}`;
};

export const PROMO_STATUS_LABEL = { active: 'Berlangsung', soon: 'Segera', ended: 'Berakhir' };

/** Label periode: "1 Des – 31 Des 2026", "Mulai 1 Des 2026", "Sampai 31 Des 2026", atau "Tanpa batas waktu". */
export const periodLabel = (start, end) => {
  const s = ymd(start);
  const e = ymd(end);
  if (s && e) {
    if (s === e) return fmt(s);
    return `${fmt(s, s.slice(0, 4) !== e.slice(0, 4))} – ${fmt(e)}`;
  }
  if (s) return `Mulai ${fmt(s)}`;
  if (e) return `Sampai ${fmt(e)}`;
  return 'Tanpa batas waktu';
};

/** Status menurut tanggal hari ini (YYYY-MM-DD): berakhir bila lewat tanggal selesai, segera bila belum mulai. */
export const promoStatus = (start, end, today) => {
  const s = ymd(start);
  const e = ymd(end);
  if (e && e < today) return 'ended';
  if (s && s > today) return 'soon';
  return 'active';
};

/** Baris database (snake_case) -> objek siap pakai. */
export const normalizePromoPoster = (row) => ({
  id: String(row?.id ?? ''),
  title: str(row?.title),
  description: str(row?.description),
  imageUrl: str(row?.image_url),
  startDate: ymd(row?.start_date),
  endDate: ymd(row?.end_date),
  location: str(row?.location),
  isActive: row?.is_active !== false,
  showAsPopup: row?.show_as_popup === true,
});
