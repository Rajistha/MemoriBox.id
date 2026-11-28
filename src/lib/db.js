// supabase-js TIDAK melempar saat query ditolak (RLS, jaringan, constraint); hasilnya berupa { data, error }.
// `unwrap` mengubahnya menjadi exception agar blok try/catch pemanggil benar-benar menangkap kegagalan
// dan UI tidak menampilkan "berhasil" untuk data yang tidak tersimpan.
export const unwrap = (result) => {
  if (result?.error) throw result.error;
  return result?.data ?? null;
};

/**
 * Mengambil SEMUA baris sebuah query dengan membaginya per halaman. PostgREST memotong hasil diam-diam di 1000 baris,
 * sehingga `select('*')` biasa membuat total keuangan salah begitu data melewati batas itu.
 * `buildQuery` harus membuat query BARU tiap dipanggil dan memiliki urutan tetap (mis. .order('id')) agar halaman tidak tumpang tindih.
 */
export async function fetchAllRows(buildQuery, pageSize = 1000, maxPages = 100) {
  const rows = [];
  for (let page = 0; page < maxPages; page++) {
    const from = page * pageSize;
    const { data, error } = await buildQuery().range(from, from + pageSize - 1);
    if (error) throw error;
    const batch = data || [];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

export default unwrap;
