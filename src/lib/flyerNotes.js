// Catatan "berlaku di cabang mana" untuk flyer portofolio. Disimpan di tabel `settings`, key 'flyer_branches',
// berupa peta { [id foto galeri]: 'Nama cabang' }. Flyer tanpa entri = info umum (tidak terikat cabang).
export const FLYER_NOTES_KEY = 'flyer_branches';

export const normalizeFlyerNotes = (value) => {
  const map = value?.map && typeof value.map === 'object' && !Array.isArray(value.map) ? value.map : {};
  const out = {};
  Object.entries(map).forEach(([id, name]) => {
    if (typeof name === 'string' && name.trim()) out[String(id)] = name.trim();
  });
  return out;
};

/** Teks catatan di landing: "Cabang <nama>" (tidak digandakan bila nama sudah diawali "Cabang"). */
export const flyerNoteLabel = (name) => (name ? (/^cabang\b/i.test(name) ? name : `Cabang ${name}`) : '');
