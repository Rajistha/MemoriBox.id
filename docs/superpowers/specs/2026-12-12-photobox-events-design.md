# Event Photobox (Mimo Apps) — design

## Intent
Backend photobox hanya mengelompokkan transaksi per cabang dan per hari. Satu akun cabang dipakai berganti-ganti event, sehingga omzet, jumlah transaksi, dan kertas terpakai per event tidak bisa dilihat. Halaman baru memungkinkan admin mendefinisikan event di sisi web.

## Goals
- Buat/ubah/hapus event: nama, satu atau lebih cabang, tanggal mulai dan selesai.
- Daftar event dengan omzet, jumlah transaksi, dan kertas terpakai.
- Rincian event dengan filter per hari dan ekspor CSV.

- Halaman Bagi Hasil: dasar perhitungan salah satu dari booth (bulanan) atau event tersimpan; mode Event memilih event dari daftar, bukan mengetik manual.

## Non-goals
- Tidak mengubah backend photobox sama sekali (hanya membaca lewat proxy yang sudah ada).
- Tidak ada rentang jam: sebuah cabang dianggap hanya memegang satu event pada satu hari (keputusan pengguna).

## Anti-goals
- Event yang tumpang tindih pada cabang dan hari yang sama tidak boleh dibuat diam-diam; harus ditolak dengan pesan jelas.

## Constraints
- Data transaksi: `createdAt`, `branchInformationId/Name`, `type` (PHOTO_BOX | ADDITIONAL_PRINT), `price`, `paymentStatus`. Hanya `SUCCESS` dihitung.
- Pengambilan transaksi memakai `fetchAllTransactions({date, branchInformationId})` yang sudah ada, per cabang per hari.
- Penyimpanan event: tabel baru di Supabase milik web, akses hanya admin (RLS), mengikuti pola tabel admin yang ada.

## Approaches
1. **Tabel Supabase + hitung di browser (dipilih):** event disimpan di Supabase; angka dihitung dari transaksi backend saat halaman dibuka. Sederhana, tidak menduplikasi data, selalu mengikuti backend. Kekurangan: event panjang butuh banyak panggilan (hari x cabang), dibatasi dengan `mapLimit`.
2. Snapshot angka ke Supabase: cepat dibuka, tetapi bisa basi dan butuh sinkronisasi. Ditolak.
3. Simpan di backend: melanggar permintaan "jangan usik backend".

## Decisions
- Menu baru "Event" di grup Photobox pada sidebar.
- Kertas = jumlah transaksi sukses (Foto + Cetak tambahan), 1 transaksi = 1 lembar. Asumsi saya; mudah diubah di satu fungsi.
- Filter hari di rincian: "Semua hari" atau satu tanggal dalam rentang event.

## Left to the builder
Detail tata letak, validasi form, dan nama kolom tabel mengikuti pola komponen Photobox yang ada (PhotoboxUi).
