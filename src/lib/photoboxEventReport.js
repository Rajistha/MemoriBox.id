// Laporan PDF event photobox (A4): kop, ringkasan, rincian per hari, per cabang, dan seluruh transaksi.
// Memakai jsPDF + autoTable langsung (teks tajam, tabel terpotong rapi antarhalaman, header tabel diulang).
// Tanpa impor `@/` agar bisa dijalankan di Node untuk uji cepat; logo dan profil bisnis diberikan pemanggil.
import { reportBreakdown, paperOf } from './photoboxEvents.js';

const INK = [28, 23, 0];
const INK_SOFT = [122, 115, 87];
const YELLOW = [255, 196, 0];
const YELLOW_SOFT = [255, 251, 235];
const LINE = [232, 226, 204];
const ZEBRA = [251, 249, 242];
const GREEN = [22, 130, 74];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const dayText = (ymd) => {
  const [y, m, d] = String(ymd).split('-');
  return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`;
};
const rp = (n) => `Rp ${String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
const STATUS = { SUCCESS: 'Berhasil', PENDING: 'Menunggu', EXPIRED: 'Kedaluwarsa', CANCELED: 'Dibatalkan', FAILURE: 'Gagal' };
const TYPE = { PHOTO_BOX: 'Foto', ADDITIONAL_PRINT: 'Cetak tambahan' };
const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'event';

/**
 * @param {object} o
 * @param {{name:string,startDate:string,endDate:string,branchIds:number[]}} o.event
 * @param {string[]} o.branchNames   nama cabang event, urut sama dengan event.branchIds
 * @param {string[]} o.days          semua tanggal event
 * @param {string}   o.day           tanggal terpilih ('' = semua hari)
 * @param {object[]} o.rows          transaksi (dengan _day, _branchId)
 * @param {object}   o.printPrices   { [branchId]: harga cetak }
 * @param {boolean}  o.truncated     data satu cabang-hari mencapai batas 1.000
 * @param {object}   o.company       { name, address, phoneDisplay, whatsapp, email }
 * @param {string}   o.logo          data URL gambar logo (opsional)
 * @param {boolean}  [o.save=true]   false = kembalikan objek jsPDF tanpa mengunduh
 */
export async function buildEventReportPdf({ event, branchNames, days, day, rows, printPrices, truncated, company = {}, logo, save = true }) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;
  const CW = W - M * 2;
  const shownDays = day ? [day] : days;
  const data = reportBreakdown(rows, shownDays, printPrices);
  const t = data.total;
  const printedAt = new Date().toLocaleString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  // ---- Kop ----
  doc.setFillColor(...YELLOW);
  doc.rect(0, 0, W, 5, 'F');
  let logoW = 0;
  if (logo) {
    try {
      const props = doc.getImageProperties(logo);
      const h = 13;
      logoW = (props.width / props.height) * h;
      doc.addImage(logo, 'PNG', M, 11, logoW, h);
    } catch {
      logoW = 0;
    }
  }
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold').setFontSize(11);
  doc.text(company.name || 'MemoriBox', W - M, 15, { align: 'right' });
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...INK_SOFT);
  const contact = [company.phoneDisplay || (company.whatsapp ? `+${company.whatsapp}` : ''), company.email].filter(Boolean).join('  |  ');
  const headLines = [company.address, contact].filter(Boolean);
  headLines.forEach((l, i) => doc.text(l, W - M, 19.5 + i * 4, { align: 'right', maxWidth: CW - logoW - 6 }));

  // ---- Judul ----
  let y = 36;
  doc.setDrawColor(...LINE).setLineWidth(0.3).line(M, y - 5, W - M, y - 5);
  doc.setFont('helvetica', 'bold').setFontSize(8).setTextColor(...INK_SOFT);
  doc.text('LAPORAN EVENT PHOTOBOX', M, y);
  y += 8;
  doc.setFontSize(20).setTextColor(...INK);
  const titleLines = doc.splitTextToSize(event.name, CW);
  doc.text(titleLines, M, y);
  y += titleLines.length * 8.5 + 1;

  // ---- Info event ----
  const period = event.startDate === event.endDate ? dayText(event.startDate) : `${dayText(event.startDate)} - ${dayText(event.endDate)}`;
  const info = [
    ['PERIODE', period],
    ['CAKUPAN LAPORAN', day ? dayText(day) : `Semua hari (${days.length} hari)`],
    ['CABANG', branchNames.join(', ') || '-'],
    ['DICETAK', printedAt],
  ];
  const colW = CW / 2 - 3;
  info.forEach(([label, value], i) => {
    const x = M + (i % 2) * (colW + 6);
    const yy = y + Math.floor(i / 2) * 13;
    doc.setFont('helvetica', 'bold').setFontSize(7).setTextColor(...INK_SOFT).text(label, x, yy);
    doc.setFont('helvetica', 'normal').setFontSize(9.5).setTextColor(...INK);
    doc.text(doc.splitTextToSize(value, colW).slice(0, 2), x, yy + 4.5);
  });
  y += 29;

  // ---- Kartu ringkasan ----
  const cards = [
    ['PENDAPATAN', rp(t.revenue), `${t.count} transaksi berhasil`],
    ['SESI FOTO', String(t.photoCount), 'transaksi foto'],
    ['CETAK TAMBAHAN', `${t.printSheets} lembar`, `${t.printCount} transaksi`],
    ['KERTAS TERPAKAI', `${t.paper} lembar`, 'foto + cetak tambahan'],
  ];
  const gap = 3;
  const cardW = (CW - gap * (cards.length - 1)) / cards.length;
  cards.forEach(([label, value, hint], i) => {
    const x = M + i * (cardW + gap);
    const highlight = i === cards.length - 1;
    doc.setFillColor(...(highlight ? YELLOW : YELLOW_SOFT)).setDrawColor(...(highlight ? YELLOW : LINE)).setLineWidth(0.3);
    doc.roundedRect(x, y, cardW, 24, 2.5, 2.5, 'FD');
    doc.setFont('helvetica', 'bold').setFontSize(6.5).setTextColor(...(highlight ? INK : INK_SOFT)).text(label, x + 4, y + 6);
    let size = 13;
    doc.setFontSize(size);
    while (doc.getTextWidth(value) > cardW - 8 && size > 8) {
      size -= 0.5;
      doc.setFontSize(size);
    }
    doc.setTextColor(...INK).text(value, x + 4, y + 14.5);
    doc.setFont('helvetica', 'normal').setFontSize(7).setTextColor(...(highlight ? INK : INK_SOFT)).text(hint, x + 4, y + 20);
  });
  y += 24 + 8;

  const section = (title, sub) => {
    if (y > H - 50) {
      doc.addPage();
      y = 18;
    }
    doc.setFillColor(...YELLOW).rect(M, y - 4, 1.6, 6, 'F');
    doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...INK).text(title, M + 4, y);
    if (sub) doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...INK_SOFT).text(sub, M + 4, y + 4.2);
    y += sub ? 8 : 5;
  };

  const baseStyle = {
    theme: 'plain',
    margin: { left: M, right: M, bottom: 16 },
    styles: { font: 'helvetica', fontSize: 8.5, textColor: INK, cellPadding: { top: 2.2, bottom: 2.2, left: 2.5, right: 2.5 }, lineColor: LINE, lineWidth: { bottom: 0.2 } },
    headStyles: { fillColor: INK, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.5, lineWidth: 0 },
    alternateRowStyles: { fillColor: ZEBRA },
  };
  const totalRow = (cells) => cells.map((c) => ({ content: c, styles: { fontStyle: 'bold', fillColor: YELLOW_SOFT } }));
  const right = { halign: 'right' };

  // ---- Per hari ----
  if (shownDays.length > 1) {
    section('Rincian per hari');
    autoTable(doc, {
      ...baseStyle,
      startY: y,
      head: [['Tanggal', 'Transaksi', 'Foto', 'Cetak tambahan', 'Kertas (lembar)', 'Pendapatan']],
      body: [
        ...data.perDay.map((d) => [dayText(d.day), d.count, d.photoCount, `${d.printSheets} lembar`, d.paper, rp(d.revenue)]),
        totalRow(['Total', t.count, t.photoCount, `${t.printSheets} lembar`, t.paper, rp(t.revenue)]),
      ],
      columnStyles: { 1: right, 2: right, 3: right, 4: right, 5: right },
      didParseCell: (h) => {
        if (h.section === 'head' && h.column.index >= 1) h.cell.styles.halign = 'right';
      },
    });
    y = doc.lastAutoTable.finalY + 10;
  }

  // ---- Per cabang ----
  if (data.perBranch.length) {
    section('Rincian per cabang');
    autoTable(doc, {
      ...baseStyle,
      startY: y,
      head: [['Cabang', 'Transaksi', 'Foto', 'Cetak tambahan', 'Kertas (lembar)', 'Pendapatan']],
      body: [
        ...data.perBranch.map((b) => [b.name, b.count, b.photoCount, `${b.printSheets} lembar`, b.paper, rp(b.revenue)]),
        totalRow(['Total', t.count, t.photoCount, `${t.printSheets} lembar`, t.paper, rp(t.revenue)]),
      ],
      columnStyles: { 1: right, 2: right, 3: right, 4: right, 5: right },
      didParseCell: (h) => {
        if (h.section === 'head' && h.column.index >= 1) h.cell.styles.halign = 'right';
      },
    });
    y = doc.lastAutoTable.finalY + 10;
  }

  // ---- Seluruh transaksi ----
  section('Daftar transaksi', `${rows.length} transaksi${t.unpaid ? `, ${t.unpaid} belum lunas (tidak dihitung)` : ''}`);
  if (rows.length === 0) {
    doc.setFont('helvetica', 'italic').setFontSize(9).setTextColor(...INK_SOFT).text('Belum ada transaksi pada cakupan laporan ini.', M, y + 2);
    y += 8;
  } else {
    autoTable(doc, {
      ...baseStyle,
      startY: y,
      head: [['No', 'Waktu', 'Pesanan', 'Cabang', 'Jenis', 'Status', 'Lembar', 'Harga']],
      body: rows.map((r, i) => [
        i + 1,
        String(r.createdAt || r._day || ''),
        r.orderNumber,
        r.branchInformationName,
        TYPE[r.type] || r.type,
        STATUS[r.paymentStatus] || r.paymentStatus,
        paperOf(r, printPrices),
        rp(r.price),
      ]),
      styles: { ...baseStyle.styles, fontSize: 7.5, cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 } },
      columnStyles: { 0: { cellWidth: 9, halign: 'right' }, 1: { cellWidth: 27 }, 6: right, 7: right },
      didParseCell: (h) => {
        if (h.section === 'head' && (h.column.index === 6 || h.column.index === 7)) h.cell.styles.halign = 'right';
        if (h.section !== 'body') return;
        const ok = rows[h.row.index]?.paymentStatus === 'SUCCESS';
        if (h.column.index === 5) h.cell.styles.textColor = ok ? GREEN : INK_SOFT;
        if (!ok && h.column.index !== 5) h.cell.styles.textColor = INK_SOFT;
      },
    });
    y = doc.lastAutoTable.finalY + 8;
  }

  // ---- Catatan ----
  const notes = [
    'Hanya transaksi berstatus Berhasil yang dihitung dalam pendapatan dan kertas.',
    'Foto dihitung 1 lembar per transaksi. Cetak tambahan = harga transaksi dibagi harga cetak cabang (API tidak mengirim jumlah cetak), jadi bisa meleset bila harga cetak pernah diubah.',
  ];
  if (truncated) notes.push('PERHATIAN: data satu cabang pada satu hari mencapai batas 1.000 transaksi; angka bisa kurang.');
  const noteLines = notes.flatMap((n) => doc.splitTextToSize(`- ${n}`, CW));
  if (y + noteLines.length * 3.8 + 6 > H - 16) {
    doc.addPage();
    y = 18;
  }
  doc.setFont('helvetica', 'bold').setFontSize(7.5).setTextColor(...INK_SOFT).text('CATATAN', M, y);
  doc.setFont('helvetica', 'normal').setFontSize(7.5);
  doc.text(noteLines, M, y + 4.2);

  // ---- Footer tiap halaman ----
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(...LINE).setLineWidth(0.3).line(M, H - 11, W - M, H - 11);
    doc.setFont('helvetica', 'normal').setFontSize(7).setTextColor(...INK_SOFT);
    doc.text(`${company.name || 'MemoriBox'}  |  Laporan Event: ${event.name}`, M, H - 7, { maxWidth: CW - 30 });
    doc.text(`Halaman ${p} dari ${pages}`, W - M, H - 7, { align: 'right' });
  }

  const filename = `Laporan-Event-${slug(event.name)}-${day || 'semua-hari'}.pdf`;
  if (save) doc.save(filename);
  return { doc, filename };
}
