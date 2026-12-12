# Admin Web: Toggle Pembayaran Cabang — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin dapat menyalakan atau mematikan pembayaran per cabang dari halaman Cabang di admin web, dan melihat statusnya di detail cabang.

**Architecture:** Semua perubahan ada di satu komponen, `AdminPhotoboxBranches.jsx`. Toggle menjadi bagian dari `BranchForm` dan dikirim lewat `PATCH branches/{id}/via-admin` (atau `POST branches/register` untuk cabang baru). Proxy `/api/photobox` sudah meneruskan isi body apa adanya, jadi tidak perlu diubah. Status ditampilkan di `BranchDetail` dan di tabel daftar.

**Tech Stack:** Next.js 16 (App Router), React 19, Tailwind v4, react-icons, react-hot-toast. Tidak ada kerangka tes otomatis di repo ini; verifikasi memakai `npm run lint`, `npm run build`, dan uji manual.

**Spec:** `../../../../memori-box-server/docs/superpowers/specs/2026-12-11-branch-payment-toggle-design.md` (bagian "Admin panel"). Server dan kios dikerjakan di rencana terpisah.

## Global Constraints

- **Kontrak JSON dengan server:** nama field `isPaymentEnabled` (boolean) pada request (register dan update) dan respons cabang. Rencana server harus memakai `@JsonProperty("isPaymentEnabled")` agar nama ini tetap, bukan `paymentEnabled`. Untuk membaca respons, web tetap menerima kedua nama lewat helper `flag(data, 'isPaymentEnabled', 'paymentEnabled')` yang sudah ada di `src/lib/photobox.js`.
- Cabang yang field-nya tidak ada di respons dianggap **berbayar** (menyala). Helper `flag` mengembalikan `false` bila field tidak ada, jadi pembacaan harus memakai pembungkus yang memberi default `true` (lihat Task 1).
- Jangan ubah `src/app/api/photobox/[...path]/route.js`. Daftar putih endpoint dan penerusan body sudah cukup.
- Validasi yang ada tetap berlaku: harga foto harus lebih dari 0 walau pembayaran dimatikan, karena `original_price` dicatat di transaksi event.
- Teks antarmuka berbahasa Indonesia, mengikuti komponen yang ada (`Section`, `Field`, `Badge`, `InfoRow`, `Btn` dari `PhotoboxUi`).

## Review Focus

1. Respons server lama tanpa field flag: cabang tampil "Berbayar", dan form edit tidak mengirim `isPaymentEnabled: false` secara tidak sengaja (Task 1).
2. Admin menyimpan form tanpa menyentuh toggle: nilai flag yang tersimpan tidak berubah (Task 2).
3. Mematikan pembayaran tanpa konfirmasi bisa membuat cabang gratis tak sengaja: harus ada peringatan jelas di form (Task 2).
4. Cabang baru (register) tanpa menyentuh toggle: berbayar (Task 2).
5. Kegagalan simpan (galat server): toggle tidak berpindah diam-diam dari nilai tersimpan, pesan galat tampil (Task 2).

---

### Task 1: Baca status pembayaran dan tampilkan di daftar dan detail

**Files:**
- Modify: `src/components/admin/AdminPhotoboxBranches.jsx` (helper, `BranchDetail`, kolom tabel di `AdminPhotoboxBranches`)

**Interfaces:**
- Produces: `paymentOn(branch): boolean` di file yang sama. `true` bila field `isPaymentEnabled` atau `paymentEnabled` tidak ada atau bukan `false`. Dipakai oleh Task 2.

- [ ] **Step 1: Tambah `paymentOn(branch)`** di dekat `StatusBadge`: mengembalikan `false` hanya jika `branch.isPaymentEnabled === false` atau `branch.paymentEnabled === false`, selain itu `true`.
- [ ] **Step 2: Tampilkan di `BranchDetail`.** Tambah satu `InfoRow` berlabel "Pembayaran" di bagian Informasi: "Berbayar" bila `paymentOn(data)`, selain itu `Badge` "Mode event (gratis)" (varian yang sudah ada, mis. `warning`).
- [ ] **Step 3: Tampilkan di tabel daftar cabang.** Tambah kolom `payment` ("Pembayaran") di array kolom `DataTable` dengan `Badge` yang sama, plus entri di tampilan kartu mobile bila ada (lihat baris yang merender `StatusBadge` di blok mobile).
- [ ] **Step 4: Verifikasi.** `npm run lint` tanpa galat baru. Buka halaman admin cabang: semua cabang yang ada tampil "Berbayar" (server belum punya field).
- [ ] **Step 5: Commit**

```bash
git add src/components/admin/AdminPhotoboxBranches.jsx
git commit -m "feat(admin): show branch payment mode in list and detail"
```

---

### Task 2: Toggle di formulir cabang

**Files:**
- Modify: `src/components/admin/AdminPhotoboxBranches.jsx` (`BranchForm`)

**Interfaces:**
- Consumes: `paymentOn` (Task 1).
- Produces: field `isPaymentEnabled: boolean` pada body `PATCH branches/{id}/via-admin` dan `POST branches/register`.

- [ ] **Step 1: Tambah state** `paymentEnabled` di `BranchForm`, nilai awal `existing ? paymentOn(existing) : true`.
- [ ] **Step 2: Tambah kontrol "Pembayaran"** di `Section` "Data cabang", setelah blok "Harga & durasi". Bentuknya saklar (checkbox bergaya Tailwind) berlabel "Pembayaran aktif". Saat dimatikan, tampilkan kotak peringatan di bawahnya: "Mode event: semua sesi foto dan cetak di cabang ini gratis dan tidak melewati pembayaran. Gunakan hanya untuk acara yang sudah dibayar di luar aplikasi." Tidak ada komponen saklar bawaan di `PhotoboxUi`, jadi buat inline dengan token warna yang dipakai file ini.
- [ ] **Step 3: Kirim nilainya.** Tambahkan `isPaymentEnabled: paymentEnabled` ke objek `info` di `submit`, sehingga ikut ke PATCH (edit) dan POST register (tambah).
- [ ] **Step 4: Verifikasi.** `npm run lint` dan `npm run build` lulus. Uji manual terhadap server yang sudah mendukung flag:
  1. Ubah cabang, matikan toggle, simpan: detail menampilkan "Mode event (gratis)".
  2. Nyalakan lagi, simpan: kembali "Berbayar".
  3. Ubah nama saja tanpa menyentuh toggle: status pembayaran tidak berubah.
  4. Tambah cabang baru tanpa menyentuh toggle: "Berbayar".
  5. Putuskan koneksi atau pakai server yang menolak: pesan galat tampil dan form tetap terbuka.
- [ ] **Step 5: Commit**

```bash
git add src/components/admin/AdminPhotoboxBranches.jsx
git commit -m "feat(admin): add payment toggle to branch form"
```

---

## Self-Review

- **Cakupan spec bagian admin:** toggle di halaman edit cabang dengan peringatan (Task 2), status terlihat tanpa membuka form (Task 1). Bagian server dan kios tidak termasuk.
- **Urutan:** deploy ke Vercel baru setelah server mendukung field `isPaymentEnabled`. Sebelum itu, server mengabaikan field yang tidak dikenal atau menolaknya, tergantung konfigurasi Jackson `FAIL_ON_UNKNOWN_PROPERTIES`. Periksa ini di rencana server sebelum merilis web.
- **Risiko yang diketahui:** tidak ada tes otomatis di repo web, jadi regresi hanya tertangkap lewat uji manual di Task 2 Step 4.
