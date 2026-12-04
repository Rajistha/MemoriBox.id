-- ============================================================================
-- Halaman Promo (memoribox.id/promo): kumpulan poster promo dengan periode dan lokasi (tempat atau cabang).
-- Aman dijalankan berulang (idempotent). Jalankan di Supabase SQL Editor.
-- ============================================================================

create table if not exists public.promo_posters (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  image_url text not null,
  start_date date,                       -- kosong = langsung berlaku
  end_date date,                         -- kosong = tanpa batas waktu
  location text not null default '',     -- nama tempat atau cabang; kosong = semua lokasi
  is_active boolean not null default true,
  show_as_popup boolean not null default false,  -- true = tampil juga sebagai popup di landing selama periodenya
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint promo_posters_period_check check (start_date is null or end_date is null or end_date >= start_date)
);

-- Tabel yang sudah dibuat sebelumnya: tambahkan kolom popup.
alter table public.promo_posters add column if not exists show_as_popup boolean not null default false;

create index if not exists promo_posters_active_idx on public.promo_posters (is_active, end_date);

alter table public.promo_posters enable row level security;

-- Pengunjung (anon) hanya boleh membaca poster yang diaktifkan; admin (login) boleh semuanya.
drop policy if exists "Anon read promo posters" on public.promo_posters;
create policy "Anon read promo posters" on public.promo_posters for select using (is_active = true);

drop policy if exists "Auth full promo_posters" on public.promo_posters;
create policy "Auth full promo_posters" on public.promo_posters for all to authenticated using (true) with check (true);
