# Event Photobox Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Halaman admin "Event" di area Photobox: buat event (nama, cabang, rentang tanggal) dan lihat omzet, transaksi, dan kertas terpakai per event, dengan filter per hari. Halaman Bagi Hasil memakai event tersimpan sebagai salah satu dasar perhitungan (booth ATAU event).

**Architecture:** Event disimpan di tabel Supabase baru `photobox_events` (hanya admin). Angka dihitung di browser dari transaksi backend yang sudah bisa dibaca lewat `fetchAllTransactions` (per tanggal x cabang). Logika murni (validasi, bentrok, ringkasan) dipisah di `photoboxEvents.js` agar bisa dites dengan `node --test`.

**Tech Stack:** Next.js (JSX, tanpa TypeScript), Supabase JS, komponen `PhotoboxUi`, `node:test` bawaan Node 24 (belum ada test runner di repo).

**Spec:** `docs/superpowers/specs/2026-12-12-photobox-events-design.md`

## Global Constraints

- Backend photobox tidak diubah; hanya dibaca lewat `photoboxApi` / `fetchAllTransactions`.
- Satu cabang hanya boleh ada di satu event pada satu hari (tanpa rentang jam).
- Hanya transaksi `paymentStatus === 'SUCCESS'` dihitung; kertas = 1 lembar per transaksi sukses (Foto dan Cetak tambahan).
- Tanggal berformat `YYYY-MM-DD`; teks antarmuka Bahasa Indonesia.
- Ikuti pola yang ada: tabel admin memakai policy `Auth full ...` seperti `supabase/migration_promo_posters.sql`; query Supabase dibungkus `unwrap` dari `@/lib/db`.

## Review Focus

- Dua event bersinggungan tepat di satu hari (selesai = mulai event lain) harus dianggap bentrok.
- Event satu hari (`startDate === endDate`) valid.
- Rentang terlalu panjang (> 92 hari) ditolak agar tidak memicu ratusan panggilan API.
- Cabang yang sudah dihapus dari backend tetap tampil sebagai `Cabang #id`, tidak membuat halaman error.
- Transaksi PENDING/EXPIRED/CANCELED/FAILURE tidak masuk omzet maupun kertas.
- Satu cabang-hari mengembalikan 1.000 baris (batas `fetchAllTransactions`): tampilkan peringatan bahwa angka mungkin terpotong.

---

### Task 1: Logika murni event

**Files:**
- Create: `src/lib/photoboxEvents.js`
- Test: `src/lib/photoboxEvents.test.mjs`
- Modify: `package.json` (tambah script `"test": "node --test src/lib/*.test.mjs"`)

**Interfaces:**
- Produces:
  - `eventDays(startDate: string, endDate: string) -> string[]` (inklusif, urut)
  - `validateEvent(draft: {id?, name, branchIds: number[], startDate, endDate}, others: Event[]) -> { ok: boolean, error: string }`
  - `summarizeTransactions(txs: Tx[]) -> { revenue: number, count: number, paper: number }`
  - `MAX_EVENT_DAYS = 92`

- [ ] **Step 1: Tulis test gagal** di `photoboxEvents.test.mjs` (impor `./photoboxEvents.js`, `node:test`, `node:assert/strict`): 
  - `eventDays('2026-12-30','2027-01-02')` sama dengan `['2026-12-30','2026-12-31','2027-01-01','2027-01-02']`; satu hari menghasilkan satu elemen.
  - `validateEvent` menolak: nama kosong, tanpa cabang, tanggal akhir < awal, rentang > 92 hari; menerima event satu hari.
  - Bentrok: event lain `{id:'a', name:'Nikahan', branchIds:[1,2], startDate:'2026-12-10', endDate:'2026-12-12'}`; draft cabang `[2]` mulai `2026-12-12` selesai `2026-12-13` → `ok:false`, `error` memuat `Nikahan`; draft cabang `[3]` di tanggal sama → `ok:true`; draft dengan `id:'a'` (mengedit dirinya sendiri) → tidak bentrok.
  - `summarizeTransactions` pada tiga transaksi (`SUCCESS` 50000, `SUCCESS` 20000, `PENDING` 30000) = `{revenue:70000, count:2, paper:2}`; array kosong = semua 0; `price` string numerik tetap dijumlahkan.
- [ ] **Step 2: Jalankan** `node --test src/lib/photoboxEvents.test.mjs`. Harapan: GAGAL (modul belum ada).
- [ ] **Step 3: Implementasikan** ketiga fungsi di `src/lib/photoboxEvents.js` (ESM, tanpa impor `@/`). `eventDays` memakai UTC agar bebas pergeseran zona waktu. Pesan error Bahasa Indonesia; pesan bentrok menyebut nama event dan tanggalnya.
- [ ] **Step 4: Jalankan** `npm test`. Harapan: semua PASS.
- [ ] **Step 5: Commit** `git add package.json src/lib/photoboxEvents.js src/lib/photoboxEvents.test.mjs && git commit -m "feat: photobox event logic"`

---

### Task 2: Tabel Supabase dan akses data

**Files:**
- Create: `supabase/migration_photobox_events.sql`
- Create: `src/lib/photoboxEventData.js`

**Interfaces:**
- Consumes: `eventDays` (Task 1); `fetchAllTransactions`, `mapLimit` dari `@/lib/photobox`; `unwrap` dari `@/lib/db`; klien Supabase browser seperti yang dipakai `AdminSesi.jsx`.
- Produces:
  - `listEvents() -> Promise<Event[]>` (urut `start_date` menurun)
  - `saveEvent(draft) -> Promise<Event>` (insert bila tanpa `id`, update bila ada)
  - `deleteEvent(id) -> Promise<void>`
  - `fetchEventTransactions({ event, day = null, signal }) -> Promise<{ rows: Tx[], truncated: boolean }>`; `day` kosong berarti semua hari event; tiap baris diberi `_day` (string tanggal). `truncated` true bila ada satu cabang-hari yang mengembalikan >= 1.000 baris.
  - Bentuk `Event`: `{ id: string, name: string, branchIds: number[], startDate: string, endDate: string }`

- [ ] **Step 1: Tulis migrasi** idempoten: tabel `public.photobox_events` (`id uuid pk default gen_random_uuid()`, `name text not null`, `branch_ids integer[] not null`, `start_date date not null`, `end_date date not null`, `created_at timestamptz default now()`, check `end_date >= start_date` dan `cardinality(branch_ids) > 0`), RLS aktif, hanya policy `Auth full photobox_events` untuk `authenticated` (tanpa akses anon). Catatan di komentar: larangan bentrok ditegakkan di aplikasi.
- [ ] **Step 2: Implementasikan** fungsi data di `photoboxEventData.js` dengan pemetaan snake_case ke camelCase. `fetchEventTransactions` memanggil `fetchAllTransactions({date, branchInformationId})` per kombinasi hari x cabang lewat `mapLimit(items, 4, fn)`.
- [ ] **Step 3: Verifikasi** `npm run lint` bersih. Verifikasi manual: jalankan migrasi di Supabase SQL Editor (oleh pemilik), cek tabel muncul dan pengguna anon tidak bisa membaca.
- [ ] **Step 4: Commit** `git add supabase/migration_photobox_events.sql src/lib/photoboxEventData.js && git commit -m "feat: photobox events table and data access"`

---

### Task 3: Daftar dan form event + menu

**Files:**
- Create: `src/components/admin/AdminPhotoboxEvents.jsx`
- Modify: `src/components/admin/AdminSidebar.jsx` (item `{ id: 'event', label: 'Event', icon: FiCalendar }` di section `photobox`, setelah `transaksi`)
- Modify: `src/components/admin/AdminPanel.jsx` (tambah `'event'` ke `KNOWN_TABS` dan `PHOTOBOX_TABS`, muat komponen lewat `load(...)` seperti komponen lain, render saat `activeTab === 'event'`, dan judul/deskripsi halaman bila ada peta judul)

**Interfaces:**
- Consumes: `listEvents`, `saveEvent`, `deleteEvent`, `fetchEventTransactions` (Task 2); `validateEvent`, `summarizeTransactions` (Task 1); `fetchAllBranches` (`@/lib/photobox`); `PageHeader`, `Section`, `ModalForm`, `Field`, `DateInput`, `StatTile`, `EmptyBlock`, `Btn`, `IconButton` dari `PhotoboxUi`.
- Produces: default export `AdminPhotoboxEvents` (tanpa props). Memegang state `selected` (event yang dibuka atau `null`); Task 4 menambahkan tampilan rincian saat `selected` terisi.

- [ ] **Step 1: Komponen daftar.** Muat event dan cabang saat mount; tampilkan kartu per event: nama, nama cabang (fallback `Cabang #id`), periode, dan tiga angka omzet / transaksi / kertas. Angka dihitung per event lewat `fetchEventTransactions` + `summarizeTransactions`, dimuat bertahap dengan skeleton dan tidak memblokir daftar; bila gagal tampilkan "-" dan tombol coba lagi.
- [ ] **Step 2: Form buat/ubah** (`ModalForm`): nama, pilihan banyak cabang, `DateInput` mulai dan selesai. Simpan memanggil `validateEvent(draft, events)`; bila `ok:false` tampilkan `error` lewat `FormError` dan jangan simpan. Hapus meminta konfirmasi.
- [ ] **Step 3: Pasang menu** (sidebar + `AdminPanel`) seperti Files di atas.
- [ ] **Step 4: Verifikasi** `npm run lint` bersih, lalu `npm run dev` dan cek manual di `/photobox`: menu "Event" muncul; membuat event berhasil; event bentrok ditolak dengan pesan; edit dan hapus bekerja. (Jika backend photobox sedang mati, daftar tetap tampil dan angka "-".)
- [ ] **Step 5: Commit** `git add src/components/admin && git commit -m "feat: photobox events list and form"`

---

### Task 4: Rincian event, filter hari, ekspor CSV

**Files:**
- Modify: `src/components/admin/AdminPhotoboxEvents.jsx` (tampilan rincian saat `selected` terisi)

**Interfaces:**
- Consumes: `fetchEventTransactions({event, day, signal})` -> `{rows, truncated}`; `eventDays`; `summarizeTransactions`; `toCsv`, `downloadTextFile` dari `@/lib/csv`; pola kolom dan `STATUS`/`TYPE_LABEL` dari `AdminPhotoboxTransactions.jsx` (salin konstanta kecil, jangan impor antar-komponen).

- [ ] **Step 1: Rincian.** `PageHeader` dengan tombol kembali, `StatTile` omzet / transaksi / kertas untuk pilihan hari saat ini, pemilih hari (`Semua hari` + tiap tanggal dari `eventDays`), dan `DataTable` transaksi (nomor pesanan, waktu, cabang, jenis, harga, status). Tambahkan ringkasan per hari (tanggal, transaksi, kertas) bila "Semua hari" dipilih.
- [ ] **Step 2: Peringatan terpotong.** Bila `truncated` true, tampilkan banner "Data satu cabang pada satu hari mencapai batas 1.000 transaksi; angka bisa kurang."
- [ ] **Step 3: Ekspor CSV** nama berkas `event-<nama>-<hari|semua>.csv`, kolom sama dengan tabel; hanya baris yang sedang tampil.
- [ ] **Step 4: Verifikasi** `npm run lint` dan `npm test` bersih; cek manual: ganti hari mengubah angka dan tabel, CSV terunduh dan terbuka benar, event dengan cabang yang sudah dihapus tampil `Cabang #id`.
- [ ] **Step 5: Commit** `git add src/components/admin/AdminPhotoboxEvents.jsx && git commit -m "feat: photobox event detail with day filter and CSV"`

---

### Task 5: Bagi Hasil berdasarkan booth atau event

**Files:**
- Modify: `src/components/admin/AdminRevenueShare.jsx`
- Modify: `src/lib/revenueShare.js` hanya bila `saveReports`/`loadReports` membuang field yang tidak dikenal (cek dulu; tujuannya `eventId` ikut tersimpan)

**Interfaces:**
- Consumes: `listEvents() -> Promise<Event[]>` (Task 2); `fetchAllBranches` yang sudah dipakai komponen ini; state `form` yang sudah punya `mode`, `eventName`, `dateFrom`, `dateTo`, `branches: {id,name}[]`.
- Produces: field baru `eventId: string | null` pada `emptyForm`, `reportToForm`, dan `formToReport`.

Aturan: kedua dasar saling meniadakan. Mode **Bulanan** = pilih booth + periode bulan (perilaku sekarang, tidak berubah). Mode **Event** = pilih satu event tersimpan; booth, nama event, dan tanggalnya diambil dari event itu dan tidak bisa diubah di form ini.

- [ ] **Step 1: Muat event** tersimpan lewat `listEvents()` bersama pemuatan booth yang ada; gagal memuat menampilkan pesan seperti `branchError` dan pemasukan tetap bisa diisi manual.
- [ ] **Step 2: Mode Event memakai pemilih event.** Di blok "Booth", sembunyikan pemilih booth saat `isEvent`. Ganti isian "Nama event" + dua `DateInput` dengan satu `CustomListbox` "Pilih event" (label: nama event, periode). Memilih event mengisi `eventId`, `eventName`, `dateFrom`, `dateTo`, `branches` (nama dari daftar booth, fallback `Cabang #id`), dan nomor laporan baru lewat `generateReportNumber(dateFrom, reports, 'event')` bila laporan belum tersimpan. Pemasukan otomatis yang sudah ada (berdasarkan `branches` + `dateFrom..dateTo`) tidak diubah.
- [ ] **Step 3: Validasi.** Di fungsi validasi simpan, mode event tanpa `eventId` dan tanpa laporan lama yang valid menghasilkan `'Pilih event terlebih dahulu.'`. Pesan lama "Isi nama event" dan "Pilih tanggal" dihapus.
- [ ] **Step 4: Laporan lama.** Laporan mode event yang tersimpan sebelum fitur ini (tanpa `eventId`) tetap bisa dibuka dan dicetak: tampilkan nama event dan tanggalnya sebagai teks baca-saja dengan catatan "Event tidak terhubung ke daftar Event", dan tetap bisa disimpan ulang.
- [ ] **Step 5: Verifikasi** `npm run lint` bersih; cek manual: Bulanan tidak berubah; mode Event hanya menampilkan pemilih event; memilih event memuat pemasukan otomatis dari booth dan tanggal event itu; PDF memuat nama event; laporan event lama masih terbuka.
- [ ] **Step 6: Commit** `git add src/components/admin/AdminRevenueShare.jsx src/lib/revenueShare.js && git commit -m "feat: revenue share by saved event or booth"`
