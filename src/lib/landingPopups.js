// Popup iklan di landing. Disimpan di tabel `settings`:
// - key 'landing_poster'  : satu poster gambar { enabled, imageUrl, linkUrl, updatedAt }
// - key 'landing_popups'  : daftar promo { items: [...] }. Tiap promo berasal dari satu voucher di Mimo Apps
//   (voucherId); pengaturannya diisi dari bagian "Popup promo" pada form voucher.
export const POPUP_KEY = 'landing_popups';
export const POSTER_KEY = 'landing_poster';

export const POPUP_AUDIENCE = [
  { value: 'all', label: 'Semua perangkat' },
  { value: 'mobile', label: 'Mobile' },
  { value: 'desktop', label: 'Desktop' },
];

// Teks bawaan isi popup promo bila admin tidak mengisi "Isi singkat".
export const DEFAULT_PROMO_BODY = 'Pakai kode promo ini sebelum periodenya berakhir.';

const str = (v) => (typeof v === 'string' ? v.trim() : '');

export const normalizePoster = (value) => ({
  enabled: value?.enabled === true,
  imageUrl: str(value?.imageUrl),
  linkUrl: str(value?.linkUrl),
  title: str(value?.title),
  body: str(value?.body),
  promoId: str(value?.promoId),
  updatedAt: str(value?.updatedAt),
});

/** Poster hanya tampil bila diaktifkan dan gambarnya sudah ada. */
export const activePoster = (poster) => {
  const p = normalizePoster(poster);
  return p.enabled && p.imageUrl ? p : null;
};

export const normalizePopups = (value) => {
  const items = Array.isArray(value?.items) ? value.items : [];
  return items
    .filter((p) => p && p.id)
    .map((p) => ({
      id: String(p.id),
      voucherId: p.voucherId === undefined || p.voucherId === null ? '' : String(p.voucherId),
      enabled: p.enabled !== false,
      startDate: str(p.startDate),
      endDate: str(p.endDate),
      audience: ['mobile', 'desktop'].includes(p.audience) ? p.audience : 'all',
      title: str(p.title),
      body: str(p.body),
      discountText: str(p.discountText),
      code: str(p.code),
      buttonText: str(p.buttonText),
      updatedAt: str(p.updatedAt),
    }));
};

/**
 * Pilih satu promo yang boleh tampil hari ini di perangkat ini; bila beberapa, yang `updatedAt` terbaru.
 * `today` berformat YYYY-MM-DD (perbandingan teks aman untuk format ini).
 */
export const pickActivePopup = (items, today, device) => {
  const ok = (items || []).filter(
    (p) =>
      p.enabled &&
      p.title &&
      (!p.startDate || p.startDate <= today) &&
      (!p.endDate || p.endDate >= today) &&
      (p.audience === 'all' || p.audience === device)
  );
  if (ok.length === 0) return null;
  return ok.reduce((a, b) => ((b.updatedAt || '') > (a.updatedAt || '') ? b : a));
};

/** Menyisipkan/menimpa promo milik satu voucher (kunci: voucherId) pada daftar. */
export const upsertVoucherPopup = (items, popup) => {
  const rest = (items || []).filter((p) => p.voucherId !== popup.voucherId);
  return [popup, ...rest];
};

/** Membuang promo milik satu voucher dari daftar. */
export const removeVoucherPopup = (items, voucherId) => (items || []).filter((p) => p.voucherId !== String(voucherId));
