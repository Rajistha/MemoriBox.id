// Lokasi photobooth tetap ("Find Memoribox Offline"). Disimpan di tabel `settings`, key 'offline_locations'.
export const OFFLINE_KEY = 'offline_locations';

export const OFFLINE_STATUS = [
  { value: 'open', label: 'Buka sekarang' },
  { value: 'soon', label: 'Segera hadir' },
  { value: 'closed', label: 'Tutup sementara' },
];

export const statusLabel = (v) => OFFLINE_STATUS.find((s) => s.value === v)?.label || 'Buka sekarang';

export const mapsLink = (loc) =>
  loc.maps_url ||
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${loc.partner || ''} ${loc.title || ''} ${loc.city || ''}`.trim())}`;

// Slug untuk alamat halaman profil: huruf kecil, kata dipisah tanda hubung. Dasar: judul lokasi.
export const slugify = (v) =>
  String(v || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

const strList = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean) : []);

export const locationPath = (loc) => `/lokasi/${loc.slug}`;

export const normalizeLocations = (value) => {
  const items = Array.isArray(value?.items) ? value.items : [];
  const used = new Set();
  return items
    .filter((l) => l && l.title)
    .map((l) => {
      // Slug unik: dipakai alamat /lokasi/<slug>. Bila bentrok, ditambah nomor urut.
      const base = slugify(l.slug || l.title) || 'lokasi';
      let slug = base;
      for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
      used.add(slug);
      return {
        id: l.id,
        slug,
        title: l.title,
        partner: l.partner || '',
        city: l.city || '',
        image_url: l.image_url || '',
        maps_url: l.maps_url || '',
        status: l.status || 'open',
        active: l.active !== false,
        // Profil lengkap (halaman /lokasi/<slug>); semuanya opsional.
        description: l.description || '',
        address: l.address || '',
        whatsapp: l.whatsapp || '',
        hours: strList(l.hours),
        facilities: strList(l.facilities),
        photos: strList(l.photos),
      };
    });
};
