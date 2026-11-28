-- ============================================================================
-- SAKLAR LIVE CUSTOMER (aman dijalankan berulang)
-- Admin bisa mematikan halaman Live Album per acara dengan mengosongkan `share_token`, dan menyalakannya lagi dengan
-- membuat token baru (sama seperti menonaktifkan link kru antrean). Halaman live berhenti memuat data saat dimatikan,
-- sehingga tidak ada polling ke database dan tidak ada daftar sesi yang dikirim.
-- Tidak mengubah data atau skema; hanya mengganti fungsi get_live_event.
-- ============================================================================

create or replace function public.get_live_event(p_token text)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select case
    -- Live dimatikan admin (share_token kosong): kembalikan penanda saja, tanpa data acara.
    when e.share_token is null or e.share_token = '' then jsonb_build_object('disabled', true)
    else jsonb_build_object(
      'name', e.name,
      'date', e.date,
      'pricing_mode', coalesce(e.pricing_mode, 'voucher'),
      'share_percent', e.share_percent,
      'share_per_voucher', e.share_per_voucher,
      'sharing_amount', coalesce((select sum(t.amount) from public.transactions t
                                  where t.event_id = e.id and t.auto_source = 'sharing_profit'), 0),
      'sessions', coalesce(
        (select jsonb_agg(jsonb_build_object(
            'id', s->>'id',
            'no_voucher', coalesce((s->>'no_voucher')::boolean, false),
            'created_at', s->>'created_at') order by ord)
         from jsonb_array_elements(e.sessions) with ordinality as t(s, ord)),
        '[]'::jsonb)
    )
  end
  from public.financial_events e
  -- Slug cantik (sama dengan slug antrean), atau tautan lama 'nama-<token>' / token murni (>= 8 karakter).
  where p_token is not null and (
    e.queue_slug = p_token
    or (length(substring(p_token from '[^-]+$')) >= 8 and e.share_token = substring(p_token from '[^-]+$'))
  )
  limit 1;
$$;

grant execute on function public.get_live_event(text) to anon, authenticated;

-- Verifikasi: acara dengan share_token kosong harus mengembalikan {"disabled": true}
--   select public.get_live_event('<slug-acara>');
