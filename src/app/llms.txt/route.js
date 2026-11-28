import { getPackages, getSiteProfile, getOfflineLocations } from '@/lib/publicData';
import { siteUrl } from '@/lib/domains';
import { formatRupiah, startFrom } from '@/lib/pricelistDefaults';
import { waUrl } from '@/lib/siteProfile';

// Ringkasan situs untuk asisten AI dan mesin pencari berbasis AI (format llms.txt, lihat llmstxt.org).
// Isinya dibangun dari data yang sama dengan situs (profil, paket, lokasi dari admin), jadi selalu mutakhir.
export const revalidate = 3600;

export async function GET() {
  const [profile, packages, locations] = await Promise.all([getSiteProfile(), getPackages(), getOfflineLocations()]);
  const base = siteUrl('');
  const lines = [];

  lines.push('# MemoriBox');
  lines.push('');
  lines.push(
    `> MemoriBox menyewakan photobooth dan photobox untuk pernikahan, wisuda, dan acara perusahaan${profile.area ? ` di ${profile.area}` : ''}. Foto dicetak langsung di lokasi, salinan digitalnya dikirim lewat QR, dan antrean tamu dikelola secara digital.`,
  );
  lines.push('');

  if ((profile.services || []).length > 0) {
    lines.push('## Layanan');
    profile.services.forEach((s) => s.title && lines.push(`- ${s.title}${s.desc ? `: ${s.desc}` : ''}`));
    lines.push('');
  }

  if (packages.length > 0) {
    lines.push('## Paket sewa');
    packages.forEach((p) => {
      lines.push(`- [${p.label}](${base}/paket/${p.id}): ${p.tagline ? `${p.tagline}. ` : ''}Mulai dari ${formatRupiah(startFrom(p))}.`);
    });
    lines.push('');
  }

  if (locations.length > 0) {
    lines.push('## Lokasi photobooth tetap');
    locations.forEach((l) => {
      lines.push(`- [${l.title}](${base}/lokasi/${l.slug})${l.city ? `, ${l.city}` : ''}${l.address ? `. ${l.address}` : ''}`);
    });
    lines.push('');
  }

  lines.push('## Halaman penting');
  lines.push(`- [Beranda](${base}/)`);
  lines.push(`- [Cek jadwal dan ketersediaan tanggal](${base}/jadwal)`);
  lines.push(`- [Galeri hasil foto](${base}/galeri)`);
  lines.push(`- [Kalkulator paket](${base}/kalkulator)`);
  lines.push('');

  if ((profile.faqs || []).length > 0) {
    lines.push('## Pertanyaan umum');
    profile.faqs.forEach((f) => {
      lines.push(`- ${f.q}`);
      lines.push(`  ${f.a}`);
    });
    lines.push('');
  }

  const wa = waUrl(profile);
  const contact = [
    profile.address && `Alamat: ${profile.address}`,
    wa && `WhatsApp: ${wa}`,
    profile.email && `Email: ${profile.email}`,
    profile.instagram && `Instagram: https://instagram.com/${profile.instagram}`,
    profile.tiktok && `TikTok: https://tiktok.com/@${profile.tiktok}`,
  ].filter(Boolean);
  if (contact.length > 0) {
    lines.push('## Kontak');
    contact.forEach((c) => lines.push(`- ${c}`));
    lines.push('');
  }

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
