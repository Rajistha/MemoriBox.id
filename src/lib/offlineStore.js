import { supabase } from '@/lib/supabase';
import { OFFLINE_KEY, normalizeLocations } from '@/lib/offlineLocations';

/** Nama lokasi offline (menu Lokasi di admin) untuk pilihan cepat di form. Melempar galat bila gagal dimuat. */
export const readOfflineNames = async () => {
  const { data, error } = await supabase.from('settings').select('value').eq('key', OFFLINE_KEY).maybeSingle();
  if (error) throw error;
  return normalizeLocations(data?.value).map((l) => l.title);
};
