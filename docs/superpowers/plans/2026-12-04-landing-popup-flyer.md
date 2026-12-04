# Popup Landing & Portofolio Flyer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Popup iklan (poster gambar tunggal & promo berdaftar) yang bisa ditutup di landing `memoribox.id`, dikelola dari admin, plus bagian "Flyer" tersendiri sebagai portofolio.

**Architecture:** Poster disimpan di `settings` key `landing_poster` (satu dokumen), promo di key `landing_popups` (daftar), mengikuti pola `offline_locations`. Landing memuatnya dari sisi client (kunci anon, RLS `settings` sudah `select using (true)`), sehingga tidak tertahan ISR 5 menit. Flyer memakai `gallery_images` kategori `Flyer`, dipisahkan dari galeri foto.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind v4 (token `design.md`), Supabase, react-hot-toast, react-icons/fi, `compressImage`.

**Spec:** `docs/superpowers/specs/2026-12-04-landing-popup-flyer-design.md`

## Global Constraints

- Tanpa `alert/confirm/prompt/window.print/window.open`; konfirmasi lewat `useModal()`.
- Tanpa heksadesimal baru; hanya token `design.md`. Teks di atas kuning = `ink-900`.
- Form tambah/ubah **promo** = **modal** (`open()` + `ModalForm`). Poster = satu kartu pengaturan di halaman tab Popup (bukan daftar). Jangan ubah form kecil lain.
- Area sentuh min 44x44px, ikon-only wajib `aria-label`; benar di 320/768/1280px tanpa scroll horizontal.
- Daftar data wajib punya skeleton, kosong, galat.
- Dilarang `git commit`/`git push` kecuali diminta pengguna (AGENTS.md 4.2). Langkah "Commit" ditiadakan; tinggalkan perubahan di working tree.
- Proyek tidak punya framework tes. Verifikasi = `npm run lint`, `npm run build`, grep aksi browser, dan uji manual di browser. Logika murni (`landingPopups.js`) diverifikasi dengan skrip `node` sekali pakai di scratchpad.
- Komentar dan docstring yang sudah ada dipertahankan; komentar baru dalam Bahasa Indonesia.

## Review Focus

- Poster aktif tanpa `imageUrl`, atau `enabled:false` walau gambar terisi: tidak tampil.
- Poster dan promo aktif bersamaan: hanya poster tampil.
- Poster berukuran sangat tinggi/lebar di layar 320px: gambar utuh, kartu tidak meluap viewport.
- Promo dengan tanggal selesai sebelum hari ini, atau tanggal mulai di masa depan: tidak boleh tampil.
- `localStorage` diblokir / mode privat: halaman tetap benar (popup tampil, tanpa error).
- Dua promo aktif sekaligus: hanya satu (yang terbaru) tampil.
- Harga coret lebih kecil/sama dengan harga promo atau kosong: tanpa badge diskon negatif/NaN.
- Judul panjang / kode promo panjang di layar 320px: tidak meluap horizontal.
- Flyer kategori `Flyer` tidak boleh muncul di carousel galeri foto atau halaman `/galeri`.
- Gambar poster dari URL non-Supabase: tidak ditampilkan (aman bagi `next/image`).

---

## File Structure

- Create `src/lib/landingPopups.js` — kunci, normalisasi, pemilihan popup aktif, hitung diskon (logika murni).
- Create `src/components/landing/PromoPopup.jsx` — popup landing (client).
- Create `src/components/landing/FlyerShowcase.jsx` — bagian portofolio Flyer (client, memakai `GalleryViewer`).
- Create `src/components/admin/AdminPopups.jsx` — daftar + form modal popup.
- Modify `src/lib/publicData.js` — pisahkan flyer dari galeri, tambah `flyers` pada `getLandingData`, saring galeri `getGallery`.
- Modify `src/app/sites/main/page.jsx` — pasang `<PromoPopup />` dan `<FlyerShowcase />`.
- Modify `src/components/admin/AdminGallery.jsx` — tambah kategori `Flyer`.
- Modify `src/components/admin/AdminPanel.jsx`, `AdminSidebar.jsx` — tab `popup`.

---

### Task 1: Logika data popup

**Files:**
- Create: `src/lib/landingPopups.js`

**Interfaces:**
- Produces:
  - `POPUP_KEY = 'landing_popups'` (daftar promo) dan `POSTER_KEY = 'landing_poster'`
  - `normalizePoster(value: any): { enabled: boolean, imageUrl: string, linkUrl: string, updatedAt: string }` — default `enabled:false`, string kosong.
  - `activePoster(poster): Poster | null` — hanya bila `enabled` dan `imageUrl` terisi.
  - `POPUP_AUDIENCE = [{ value: 'all', label: 'Semua perangkat' }, { value: 'mobile', label: 'Mobile' }, { value: 'desktop', label: 'Desktop' }]`
  - `normalizePopups(value: any): Popup[]` — membaca `value?.items`; membuang item tanpa `id`; mengisi default (`enabled` true kecuali `false`, `audience` 'all', string kosong, `price`/`priceStrike` jadi angka atau `null`).
  - `pickActivePopup(items: Popup[], today: string /* YYYY-MM-DD */, device: 'mobile' | 'desktop'): Popup | null` — hanya `enabled`, dalam `startDate..endDate` (kosong = terbuka), audience cocok, wajib punya `title`; pilih yang `updatedAt` terbaru. (Khusus promo; poster tidak punya periode/audience.)
  - `discountPercent(price: number|null, strike: number|null): number | null` — pembulatan; `null` bila salah satu kosong atau `strike <= price`.
  - Tipe `Popup` (promo): `{ id, enabled, startDate, endDate, audience, title, body, price, priceStrike, code, buttonText, updatedAt }`.

- [ ] **Step 1: Implement `landingPopups.js`** sesuai Interfaces (modul murni, tanpa impor).
- [ ] **Step 2: Verifikasi dengan skrip `node`** di `C:\Users\asus\AppData\Local\Temp\claude\e83a54c42204045f\67d72632-3681-4e63-9429-762424199e4e\scratchpad\check-popups.mjs` yang mengimpor berkas dan meng-assert:
  - `discountPercent(1490, 149000) === 99`, `discountPercent(1490, 1000) === null`, `discountPercent(null, 100) === null`.
  - `pickActivePopup` mengembalikan `null` untuk `endDate` kemarin, `startDate` besok, `enabled:false`, audience `mobile` saat device `desktop`, tipe `image` tanpa `imageUrl`.
  - Dua promo valid: yang `updatedAt` lebih baru terpilih.
  - `activePoster({enabled:true,imageUrl:''})` dan `activePoster({enabled:false,imageUrl:'x'})` keduanya `null`; `normalizePoster(null).enabled === false`.
  - `normalizePopups(null)` dan `normalizePopups({items:'x'})` mengembalikan `[]`.
  Jalankan: `node <path skrip>`. Expected: tanpa galat (exit 0).

### Task 2: Data publik — pisahkan Flyer dari galeri

**Files:**
- Modify: `src/lib/publicData.js` (`getLandingData` ~baris 92-119, `getGallery` ~baris 138-146)

**Interfaces:**
- Produces: `getLandingData()` mengembalikan tambahan `flyers: {id,url,category,title,alt}[]` (kategori `Flyer`, urut terbaru, maks 24, URL lolos `isAllowedImage`); `gallery` tidak lagi berisi kategori `Flyer`. Cabang tanpa klien Supabase mengembalikan `flyers: []`. `getGallery` juga mengecualikan `Flyer`.

- [ ] **Step 1:** Di `getLandingData`, ubah query galeri menjadi `.neq('category', 'Flyer')` dan tambah query kedua `.eq('category', 'Flyer')` (`limit(24)`) di dalam `Promise.all` yang sama; saring dengan `isAllowedImage`.
- [ ] **Step 2:** Di `getGallery`, tambahkan `.neq('category', 'Flyer')`.
- [ ] **Step 3: Verifikasi:** `npm run lint` bersih. (Uji perilaku di Task 7.)

### Task 3: Kategori Flyer di admin galeri

**Files:**
- Modify: `src/components/admin/AdminGallery.jsx:16` (`CATEGORIES`)

- [ ] **Step 1:** Tambah `'Flyer'` ke `CATEGORIES` (setelah `'Graduation'`). Filter dan Listbox kategori otomatis mengikutinya.
- [ ] **Step 2: Verifikasi:** `npm run lint` bersih.

### Task 4: Bagian Flyer di landing

**Files:**
- Create: `src/components/landing/FlyerShowcase.jsx`
- Modify: `src/app/sites/main/page.jsx` (destrukturisasi `flyers`; sisipkan setelah `<GalleryCarousel />`)

**Interfaces:**
- Consumes: `flyers` dari Task 2; `GalleryViewer`, `labelOf` dari `GalleryLightbox`; `SectionHeader`.
- Produces: `export default function FlyerShowcase({ flyers = [] })` — `null` bila kosong.

- [ ] **Step 1: Implement `FlyerShowcase`** (`'use client'`): `<section id="flyer">` dengan `SectionHeader eyebrow="Portofolio"` dan judul bertema flyer; grid `grid-cols-2 md:grid-cols-4`, kartu tombol rasio `aspect-4/5` (`next/image`, `sizes`, `loading="lazy"`), klik membuka `GalleryViewer` (state `viewing`). Gaya mengikuti kartu `GalleryCarousel` tanpa kemiringan berlebih; hanya token desain.
- [ ] **Step 2:** Pasang di `page.jsx`; teruskan `flyers`.
- [ ] **Step 3: Verifikasi:** `npm run lint` bersih; uji visual di Task 7.

### Task 5: Popup di landing

**Files:**
- Create: `src/components/landing/PromoPopup.jsx`
- Modify: `src/app/sites/main/page.jsx` (render `<PromoPopup />` di dalam `SiteShell`)

**Interfaces:**
- Consumes: `POPUP_KEY`, `normalizePopups`, `pickActivePopup`, `discountPercent` (Task 1); `supabase` dari `@/lib/supabase`; `formatRupiah` dari `@/lib/utils`; `ThemedToaster`; `toast`.
- Produces: `export default function PromoPopup()` (tanpa props).

- [ ] **Step 1: Implement `PromoPopup`** (`'use client'`):
  - Efek sekali jalan: baca `settings` key `POSTER_KEY` dan `POPUP_KEY` dalam satu query `.in('key', [...])`; `activePoster` didahulukan, bila `null` baru `pickActivePopup(normalizePopups(...), todayJakarta, device)`; `device` = `matchMedia('(max-width: 767px)')`; hari ini Jakarta via `toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })`. Galat jaringan: diam (tanpa popup).
  - Cek `localStorage['memoribox_popup_closed']` = `{ id, until }` (id poster = `'poster:' + updatedAt`, agar poster baru langsung tampil) (dibungkus `try/catch`); bila `id` sama dan `until > Date.now()`, jangan tampil. Tutup menyimpan `until = now + 24 jam`.
  - Tampil setelah 2500 ms. Mobile: bottom sheet (`fixed inset-x-0 bottom-0`, sudut atas membulat); desktop: kartu di tengah. Backdrop; tutup via tombol X (`aria-label="Tutup popup"`, 44x44), `Esc`, klik backdrop. `role="dialog"`, `aria-modal`, fokus ke tombol tutup, tanpa penguncian scroll berlebih (cukup `overflow-hidden` pada body selama tampil, dipulihkan saat tutup). Animasi memakai kelas `anim-fade-in` yang sudah ada atau Framer Motion `MotionGate`-aman.
  - Promo: label "PROMO", judul, `body`, harga `formatRupiah(price)` + harga coret + `-N%` (hanya bila `discountPercent` bukan `null`), kotak kode dengan tombol "Salin" dan tombol utama `buttonText` (default "Pakai promo"); keduanya `navigator.clipboard.writeText(code)` lalu `toast.success('Kode tersalin')` (`try/catch`; gagal → `toast.error`). Tombol utama disembunyikan bila `code` kosong. Render `<ThemedToaster />` di komponen ini karena landing belum memilikinya.
  - Poster: kartu putih di tengah (semua lebar layar, bukan bottom sheet), `max-w-lg`, gambar utuh (`next/image`, `object-contain`, tinggi maks ±80vh, `priority`), tombol X bulat putih menempel di sudut kanan atas kartu, latar `bg-ink-900/70 backdrop-blur-sm`. Bila `linkUrl` ada, gambar dibungkus `<a target="_blank" rel="noopener noreferrer">` (bukan `window.open`).
  - Gambar hanya dirender bila host `*.supabase.co` atau path `/`.
  - Layar 320px: `break-words`, `max-h` dengan scroll internal, tanpa meluap horizontal.
- [ ] **Step 2:** Pasang `<PromoPopup />` di `page.jsx`.
- [ ] **Step 3: Verifikasi:** `npm run lint` bersih.

### Task 6: Admin Popup

**Files:**
- Create: `src/components/admin/AdminPopups.jsx`
- Modify: `src/components/admin/AdminPanel.jsx` (impor dinamis ~baris 38; `KNOWN_TABS` baris 75; `OWN_HEADER_TABS` baris 79; `SUBTITLES` baris ~88; judul ~baris 202; render ~baris 339)
- Modify: `src/components/admin/AdminSidebar.jsx` (grup Konten, setelah `offline`: `{ id: 'popup', label: 'Popup', icon: FiMessageSquare }`, tambah impor ikon)

**Interfaces:**
- Consumes: Task 1; pola `AdminOffline.jsx` (`persist` = `upsert` ke `settings` `{ key: POPUP_KEY, value: { items }, updated_at }` `onConflict: 'key'`) dan `AdminGallery.jsx` (`PhotoForm` modal, unggah `compressImage` ke bucket `gallery` di folder `popup/`); `PhotoboxUi` (`PageHeader`, `Btn`, `Field`, `IconButton`, `EmptyBlock`, `ModalForm`, `FormGroup`), `CustomListbox`, `DateField`, `ErrorState`, `Skeleton`, `useModal`.
- Produces: `export default function AdminPopups()`; item baru memakai `id: 'pop_' + Date.now()` dan `updatedAt` ISO.

- [ ] **Step 0: Kartu Poster** di bagian atas `AdminPopups` (`Section` dari `PhotoboxUi`, judul "Pengaturan Pop-up", mengikuti referensi pengguna dengan token kita): area unggah gambar (klik pilih; JPG/PNG/WebP ≤ 20 MB; `compressImage`; pratinjau), kolom "Tautan Tujuan (Opsional)" (harus `http(s)://` bila diisi), sakelar "Aktifkan Pop-up" (`role="switch"`, `aria-checked`, 44px), tombol "Simpan Perubahan". Simpan: unggah gambar baru ke `gallery/popup/<ts>-<rand>.webp`, lalu `upsert` `settings` `{ key: POSTER_KEY, value: { enabled, imageUrl, linkUrl, updatedAt }, updated_at }` `onConflict: 'key'`; sukses → `toast.success`, galat → pesan di form. Tidak boleh mengaktifkan bila belum ada gambar. Skeleton saat memuat, `ErrorState` bila galat.
- [ ] **Step 1: Implement daftar promo** `AdminPopups`: muat dari `settings` (`maybeSingle`) → `normalizePopups`; skeleton, `ErrorState` dengan retry, `EmptyBlock`; kartu per popup (tipe/Badge, judul atau pratinjau gambar, periode, status aktif); toolbar `flex items-center gap-2 overflow-x-auto shrink-0` dengan tombol Aktif/Nonaktif (`FiEye/FiEyeOff`), Ubah, Hapus (`confirm` dari `useModal`, `tone: 'danger'`). Seluruh daftar disimpan lewat `persist`; state berubah hanya setelah sukses; galat → `toast.error`.
- [ ] **Step 2: Implement `PopupForm`** (promo; isi modal via `open((close) => <PopupForm .../>, { size: 'lg' })`): kolom aktif, `DateField` mulai/selesai, audience Listbox, judul*, isi, harga promo, harga coret, kode*, teks tombol. Validasi: tanggal selesai ≥ mulai. Panel pratinjau langsung yang meniru tampilan popup landing (layout dua kolom di layar lebar, ditumpuk di mobile) memakai komponen tampilan yang sama bila praktis; bila tidak, pratinjau ringan dengan token yang sama.
- [ ] **Step 3: Daftarkan tab `popup`** di `AdminPanel.jsx` dan `AdminSidebar.jsx` mengikuti baris `offline` (impor dinamis, `KNOWN_TABS`, `OWN_HEADER_TABS`, `SUBTITLES.popup = 'Kelola popup iklan di landing page.'`, judul `'Popup'`, render). Periksa bahwa `AdminBottomBar`/rute `/admin/popup` memakai daftar yang sama (`grep -rn "'offline'" src`) dan tambahkan `popup` di tiap tempat tambahan yang ditemukan.
- [ ] **Step 4: Verifikasi:** `npm run lint` bersih.

### Task 7: Verifikasi akhir

- [ ] **Step 1:** `npm run lint` → bersih.
- [ ] **Step 2:** `grep -rnE "\b(window\.)?(alert|confirm|prompt)\(|window\.print\(|window\.open\(" src/ || echo "Bersih"` → "Bersih" (catatan: `useModal().confirm(` tidak cocok karena berawalan `.`/destruktur; bila cocok pada kode baru, perbaiki).
- [ ] **Step 3:** `npm run build` → sukses tanpa galat.
- [ ] **Step 4: Uji manual** (`npm run dev`, buka `/admin/popup` lalu `/`) di 320/768/1280px:
  - Buat popup promo dengan harga 1490 / coret 149000 / kode `LIFETIME`; muncul ±2,5 detik setelah halaman dibuka; badge `-99%`; Salin dan tombol utama menyalin kode + toast; X/`Esc`/backdrop menutup; muat ulang → tidak muncul lagi (24 jam); hapus kunci `memoribox_popup_closed` → muncul lagi.
  - Poster: unggah di kartu Poster, aktifkan; tampil di tengah dengan X di sudut kartu, bisa ditutup; dengan dan tanpa `linkUrl` (klik → tab baru); sakelar mati → tidak tampil; poster aktif + promo aktif → hanya poster.
  - Dua promo aktif → hanya yang terbaru; tanggal selesai kemarin → tidak tampil; nonaktif → tidak tampil.
  - Unggah gambar kategori `Flyer` lewat Galeri → muncul di bagian Flyer, tidak muncul di carousel galeri maupun `/galeri`.
  - Tidak ada scroll horizontal di ketiga lebar.
- [ ] **Step 5:** Laporkan hasil apa adanya; tidak ada commit.
