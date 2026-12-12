// Akses data event photobox: CRUD di Supabase (`photobox_events`) dan pengambilan transaksi dari backend photobox.
import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/db';
import { fetchAllTransactions, mapLimit } from '@/lib/photobox';
import { eventDays } from '@/lib/photoboxEvents';

const TX_LIMIT = 1000; // batas fetchAllTransactions per cabang per hari

const fromRow = (r) => ({
  id: r.id,
  name: r.name,
  branchIds: (r.branch_ids || []).map(Number),
  startDate: r.start_date,
  endDate: r.end_date,
});

/** Semua event, terbaru dulu. */
export async function listEvents() {
  const rows = unwrap(await supabase.from('photobox_events').select('*').order('start_date', { ascending: false }));
  return (rows || []).map(fromRow);
}

/** Menyimpan event: insert bila tanpa `id`, update bila ada. Mengembalikan event tersimpan. */
export async function saveEvent(draft) {
  const payload = {
    name: draft.name.trim(),
    branch_ids: draft.branchIds,
    start_date: draft.startDate,
    end_date: draft.endDate,
  };
  const query = draft.id
    ? supabase.from('photobox_events').update(payload).eq('id', draft.id)
    : supabase.from('photobox_events').insert(payload);
  return fromRow(unwrap(await query.select().single()));
}

export async function deleteEvent(id) {
  unwrap(await supabase.from('photobox_events').delete().eq('id', id));
}

/**
 * Transaksi sebuah event dari backend photobox. `day` kosong = semua hari event.
 * Tiap baris diberi `_day` (tanggal) dan `_branchId`. `truncated` true bila satu cabang-hari mencapai batas 1.000 baris.
 */
export async function fetchEventTransactions({ event, day = null, signal }) {
  const days = day ? [day] : eventDays(event.startDate, event.endDate);
  const jobs = days.flatMap((d) => event.branchIds.map((branchId) => ({ day: d, branchId })));
  const parts = await mapLimit(jobs, 4, async ({ day: d, branchId }) => {
    const rows = await fetchAllTransactions({ date: d, branchInformationId: branchId, signal });
    return rows.map((r) => ({ ...r, _day: d, _branchId: branchId }));
  });
  return { rows: parts.flat(), truncated: parts.some((p) => p.length >= TX_LIMIT) };
}
