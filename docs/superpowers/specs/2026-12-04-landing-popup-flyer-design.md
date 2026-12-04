# Popup Landing & Portofolio Flyer — Desain Singkat

Tanggal: 2026-12-04. Status: menunggu persetujuan.

## Tujuan dan alasan

Admin ingin menampilkan iklan sebagai popup di landing `memoribox.id` (bisa ditutup) dan memamerkan flyer lama sebagai portofolio. Popup bisa berupa promo bertema kode (seperti referensi gambar) atau gambar flyer unggahan.

## Tujuan / Bukan tujuan

- Tujuan: popup promo, popup poster (gambar), bagian "Flyer" di landing, pengelolaan dari panel `app`.
- Bukan tujuan: statistik klik, banyak popup tampil bersamaan, popup di halaman selain landing, tabel database baru.
- Anti-tujuan: popup mengganggu (muncul berulang, tak bisa ditutup) atau merusak skor kecepatan landing.

## Pendekatan (dipilih: A)

- **A (dipilih)**: popup disimpan di tabel `settings` (JSON, key baru, mis. `landing_popups`); flyer memakai `gallery_images` kategori "Flyer". Tanpa migrasi tabel, mengikuti pola yang ada.
- B (ditolak): tabel `popups` khusus. Berlebihan untuk 1–5 popup.

## Keputusan dari pengguna

1. Pendekatan A.
2. Flyer punya bagian tersendiri di landing (grid/carousel, klik untuk memperbesar).
3. Tombol popup promo **menyalin kode promo** (bukan membuka WhatsApp/halaman paket). Notifikasi "Tersalin" berupa toast.

## Rancangan

**Dua jenis popup (revisi 2026-12-04, berdasarkan referensi pengguna):**

- **Poster** (popup gambar): satu poster saja, bukan daftar. Data di `settings` key `landing_poster`: `enabled`, `imageUrl`, `linkUrl` (opsional), `updatedAt`. Tanpa periode/audience. Admin berupa satu kartu pengaturan: unggah gambar, tautan tujuan (opsional, dibuka di tab baru), sakelar "Aktifkan Pop-up". Di landing: kartu putih di tengah layar (mobile dan desktop), gambar utuh (`object-contain`), tombol X bulat di sudut kanan atas kartu, latar gelap buram. Kalau tautan diisi, poster bisa diklik.
- **Promo** (daftar, key `landing_popups`): item `id`, `enabled`, `startDate`, `endDate`, `audience` (semua/mobile/desktop), `title`, `body`, `price`, `priceStrike`, `code`, `buttonText`, `updatedAt`. Bottom sheet di mobile, kartu tengah di desktop.

**Prioritas (keputusan saya, bisa dikoreksi):** bila poster aktif dan promo aktif, hanya satu tampil per kunjungan; poster didahulukan. Setelah ditutup, X hanya menutup (muncul lagi saat refresh); kotak centang "Jangan tampilkan lagi", bila dicentang saat ditutup, menyembunyikan popup 12 jam.

**Admin:** satu menu "Popup" berisi dua bagian: kartu Poster (gaya referensi, memakai token kita, bukan merah) dan daftar Promo (form modal).

**Landing (client)**: komponen `'use client'` memuat popup aktif dan dalam periode, memilih satu (terbaru), menampilkannya 2–3 detik setelah halaman dibuka. Mobile = bottom sheet, desktop = modal tengah; tutup lewat X, `Esc`, klik latar. Setelah ditutup, tidak muncul lagi 24 jam (`localStorage`, dibungkus `try/catch`). Dimuat dari sisi client agar tidak tertahan ISR 5 menit.

**Admin**: menu baru "Popup" di panel `app`; daftar dengan skeleton/kosong/galat; tambah/ubah lewat **modal** (form kecil), unggah gambar lewat modal dropzone, kompres WebP via `compressImage.js`, bucket `gallery`. Tanggal pakai modal kalender, dropdown pakai Listbox kustom.

**Flyer**: bagian "Flyer" di landing membaca `gallery_images` kategori "Flyer" lewat `getLandingData()`; diunggah dari form Galeri yang sudah ada (tambah kategori "Flyer"). Gambar flyer juga bisa dipilih sebagai gambar popup.

**Kendala proyek**: token `design.md` saja, tanpa `alert/confirm/window.open`, area sentuh 44px, ikon-only ber-`aria-label`, benar di 320/768/1280px, lint + build bersih.

## Diserahkan ke pembangun

- Letak persis menu "Popup" di sidebar/`AdminPanel`, dan cara baca/tulis `settings` yang dipakai form admin lain (belum saya baca mendalam).
- Letak bagian "Flyer" di urutan landing.
- Kebijakan RLS: pembacaan `settings` key baru oleh `anon` harus dicek.

## Revisi 2026-12-04 (kedua)

- **Promo diambil dari Mimo Apps › Voucher.** Tidak ada lagi tombol "Tambah Promo" di menu Popup. Popup promo diatur dari bagian "Popup promo" di form voucher (checkbox "Tampilkan sebagai popup dari bawah layar", judul, isi singkat, kode yang ditampilkan, teks tombol, perangkat, pratinjau). Nama, nilai potongan, dan masa berlaku diambil dari voucher.
- Pengaturan popup disimpan di Supabase (`landing_popups`, kunci `voucherId`) karena backend voucher terpisah dan tidak punya kolom popup. Hapus voucher ikut membersihkan popup-nya.
- Harga coret/harga promo dihapus; judul besar popup memakai teks potongan voucher ("Diskon 10%" / "Potongan Rp 10.000").
- Menu Popup kini berisi kartu Poster dan daftar promo popup (aktif/nonaktif, hapus).
- Tampilan: latar blur bergaris diagonal, tombol tutup gaya stiker (kuning, berputar saat disentuh), poster seperti kertas ditempel selotip dan sedikit miring, aman di layar pendek (`dvh`, scroll).

## Revisi 2026-12-04 (ketiga)
- **Catatan cabang pada flyer:** saat mengunggah/mengubah foto berkategori Flyer di menu Galeri, admin bisa memilih "Berlaku di cabang" (daftar dari Mimo Apps › Cabang). Kosong = "Info umum" (tanpa cabang). Disimpan di `settings` key `flyer_branches` (peta id foto → nama cabang), tanpa migrasi tabel. Di landing, catatan tampil di bawah flyer dan di penampil layar penuh ("Cabang <nama>").

## Revisi 2026-12-04 (keempat): halaman Promo
- **Tabel baru `promo_posters`** (migrasi: `supabase/migration_promo_posters.sql`, juga ditambahkan di `schema.sql`): judul, keterangan, gambar, tanggal mulai/selesai, lokasi (teks bebas: tempat atau cabang), aktif, urutan. RLS: anon hanya membaca yang aktif; admin login penuh.
- **Halaman publik `/promo`** (ISR 5 menit): poster bergaya kertas ditempel, label Berlangsung/Segera, periode, lokasi; promo yang lewat tanggal selesai disembunyikan. Ada di navbar dan sitemap; `promo` masuk daftar slug cadangan shortlink.
- **Admin:** menu "Promo" (Konten) dengan form modal. Lokasi: dropdown berisi daftar menu **Lokasi** (lokasi offline), plus "Semua lokasi".
- **Catatan cabang flyer** kini juga memakai daftar menu Lokasi (bukan cabang Mimo Apps).
- Bagian Flyer di landing tetap sebagai portofolio dan punya tombol ke `/promo`. Poster popup bisa memakai gambar/judul/periode dari poster promo.

## Revisi 2026-12-04 (kelima): poster promo sebagai popup
- Kartu "Poster popup" di menu Popup untuk iklan lepas: **tanpa lokasi** dan tanpa pemilih poster promo.
- Poster di menu **Promo** punya centang "Tampilkan juga sebagai popup di landing" (kolom `show_as_popup`, ada di migrasi). Popup memakai gambar, judul, keterangan, periode, dan lokasi poster itu dan mengarah ke `/promo`; berhenti otomatis setelah tanggal selesai atau bila disembunyikan.
- Prioritas satu popup per kunjungan: poster iklan lepas > poster promo (yang terbaru diubah) > popup promo voucher.
