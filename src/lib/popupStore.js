import { supabase } from '@/lib/supabase';
import { POPUP_KEY, normalizePopups } from '@/lib/landingPopups';
import { FLYER_NOTES_KEY, normalizeFlyerNotes } from '@/lib/flyerNotes';

// Baca/tulis daftar promo popup di tabel `settings` (dipakai menu Popup dan form Voucher di Mimo Apps).
export const readPopupItems = async () => {
  const { data, error } = await supabase.from('settings').select('value').eq('key', POPUP_KEY).maybeSingle();
  if (error) throw error;
  return normalizePopups(data?.value);
};

export const writePopupItems = async (items) => {
  const { error } = await supabase.from('settings').upsert({ key: POPUP_KEY, value: { items }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw error;
};

// Catatan cabang flyer (peta id foto -> nama cabang). Baca-ubah-tulis satu dokumen kecil.
export const readFlyerBranches = async () => {
  const { data, error } = await supabase.from('settings').select('value').eq('key', FLYER_NOTES_KEY).maybeSingle();
  if (error) throw error;
  return normalizeFlyerNotes(data?.value);
};

/** Mengisi catatan cabang satu flyer; `branch` kosong = hapus catatan (info umum). */
export const setFlyerBranch = async (imageId, branch) => {
  const map = await readFlyerBranches();
  const key = String(imageId);
  if (branch && branch.trim()) map[key] = branch.trim();
  else delete map[key];
  const { error } = await supabase.from('settings').upsert({ key: FLYER_NOTES_KEY, value: { map }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw error;
  return map;
};
