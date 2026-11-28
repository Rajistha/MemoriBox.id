import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { RESERVED_SLUGS } from '@/lib/reservedSlugs';

export const dynamic = 'force-dynamic';

const RESERVED = new Set(RESERVED_SLUGS);

export default async function ShortRedirect({ params }) {
  const { slug } = await params;

  if (RESERVED.has(slug)) {
    notFound();
  }

  // Catat klik dan ambil tujuan lewat RPC atomik. redirect() dipanggil di luar try/catch
  // karena redirect bekerja dengan melempar galat khusus yang tidak boleh tertangkap.
  let destination = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc('track_short_click', { p_slug: slug });
    destination = data || null;
  } catch (err) {
    console.warn('Shortlink lookup error:', err?.message);
  }

  if (destination) redirect(destination);
  notFound();
}
