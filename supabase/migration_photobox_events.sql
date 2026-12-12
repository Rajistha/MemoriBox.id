-- ============================================================================
-- Event Photobox (menu Mimo Apps > Event): nama event, cabang yang dipakai, dan rentang tanggal.
-- Angka omzet/transaksi/kertas dihitung di web dari transaksi backend photobox, tidak disimpan di sini.
-- Larangan bentrok (cabang yang sama di hari yang sama) ditegakkan di aplikasi (src/lib/photoboxEvents.js).
-- Aman dijalankan berulang (idempotent). Jalankan di Supabase SQL Editor.
-- ============================================================================

create table if not exists public.photobox_events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  branch_ids integer[] not null,
  start_date date not null,
  end_date date not null,
  created_at timestamptz not null default now(),
  constraint photobox_events_period_check check (end_date >= start_date),
  constraint photobox_events_branches_check check (cardinality(branch_ids) > 0)
);

create index if not exists photobox_events_start_idx on public.photobox_events (start_date desc);

alter table public.photobox_events enable row level security;

-- Hanya admin (login) yang boleh membaca dan mengubah; pengunjung (anon) tidak punya akses.
drop policy if exists "Auth full photobox_events" on public.photobox_events;
create policy "Auth full photobox_events" on public.photobox_events for all to authenticated using (true) with check (true);
