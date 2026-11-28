-- ============================================================================
-- PENGERASAN KEAMANAN (aman dijalankan berulang)
-- Jalankan di Supabase SQL Editor SETELAH mengambil cadangan/snapshot.
-- Tidak mengubah data, hanya hak akses.
-- ============================================================================

-- 1. Tabel `settings` tidak boleh terbaca penuh oleh anon.
--    Kebijakan lama "Anon read settings" memakai `using (true)`, sehingga siapa pun yang memegang kunci anon
--    (kunci ini publik di bundel JavaScript) bisa menjalankan `GET /rest/v1/settings?select=*` dan membaca
--    target keuntungan, pengeluaran operasional, dan laporan Bagi Hasil (nama, kontak, alamat, dan nominal mitra).
--    Halaman publik hanya membutuhkan 4 kunci ini (lihat src/lib/publicData.js); sisanya hanya untuk admin.
drop policy if exists "Anon read settings" on public.settings;
drop policy if exists "Anon read public settings" on public.settings;
create policy "Anon read public settings" on public.settings
  for select to anon
  using (key in ('pricelist', 'offline_locations', 'site_profile', 'linktree'));

-- Admin (authenticated) tetap penuh lewat kebijakan "Auth full settings" yang sudah ada.

-- 2. View kompatibilitas `site_settings` berjalan dengan hak pemilik view dan melewati RLS tabel `settings`.
--    Jadikan view mengikuti hak pemanggil agar pembatasan di atas tidak bisa dilewati lewat view ini.
do $$
begin
  if exists (select 1 from pg_views where schemaname = 'public' and viewname = 'site_settings') then
    alter view public.site_settings set (security_invoker = true);
  end if;
end $$;

-- 3. recalc_event_finance berstatus SECURITY DEFINER tanpa pemeriksaan login. Cabut dari anon/public.
--    Fungsi lain yang memanggilnya (crew_add_session, dst.) berjalan sebagai pemilik, jadi tidak terpengaruh.
revoke execute on function public.recalc_event_finance(bigint) from public, anon;
grant execute on function public.recalc_event_finance(bigint) to authenticated;

-- ============================================================================
-- Verifikasi (baca-saja), jalankan sebagai anon lewat REST atau SQL Editor dengan `set role anon;`:
--   select key from public.settings;   -- hanya 4 kunci publik yang muncul
--   reset role;
-- ============================================================================

-- ============================================================================
-- 4. queue_state_for(bigint, uuid) menerima ID event berurutan dan dulu bisa dipanggil anon, sehingga siapa pun
--    dapat membaca nama event, tanggal, dan nama depan tamu antrean semua event (IDOR enumerasi ID).
--    Halaman publik memakai fungsi berbasis token (get_live_event, take_queue_ticket, get_crew_queue_data), bukan fungsi ini.
--    Fungsi lain yang memanggilnya berjalan sebagai pemilik (SECURITY DEFINER), jadi tidak terpengaruh.
--    Uji dulu: buka layar TV, tiket tamu, dan terminal kru setelah menjalankan ini.
-- ============================================================================
revoke execute on function public.queue_state_for(bigint, uuid) from public, anon;
grant execute on function public.queue_state_for(bigint, uuid) to authenticated;

-- ============================================================================
-- 5. Bucket gambar tanpa batas ukuran dan jenis berkas. Hanya akun admin yang bisa mengunggah, tetapi satu akun yang
--    bocor tetap bisa menaruh berkas apa saja (termasuk SVG/HTML yang menjalankan skrip) di domain penyimpanan publik.
--    Batasi ke gambar raster, maksimal 10 MB. Aplikasi sudah mengompres semua unggahan menjadi WebP.
--    Bucket 'pricelist' sengaja tidak diubah karena bisa berisi dokumen selain gambar.
-- ============================================================================
update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'image/avif']
where id in ('gallery', 'logos', 'avatars');
