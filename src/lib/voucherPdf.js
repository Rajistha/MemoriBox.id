import { CARD_W, CARD_H, renderVoucherCanvas } from '@/lib/voucherImage';

/**
 * Pembuat PDF cetak voucher ukuran 7 x 4 cm (horizontal), dikompilasi di client menjadi PDF A4 lanskap.
 * Tiap halaman memuat grid 4 x 5 kartu (20 voucher) dengan garis potong putus-putus.
 * Desain kartu digambar oleh voucherImage.js (satu desain bersama JPEG dummy), lalu disematkan sebagai gambar
 * beresolusi sekitar 305 dpi pada tiap posisi grid.
 */
const PAGE_W = 297;
const PAGE_H = 210;
const COLS = 4;
const ROWS = 5;
const GAP = 0; // jarak antar voucher (mm); 0 = rapat, dipotong lewat garis potong bersama
const MARGIN_X = (PAGE_W - (COLS * CARD_W + (COLS - 1) * GAP)) / 2; // 8,5 mm
const MARGIN_Y = (PAGE_H - (ROWS * CARD_H + (ROWS - 1) * GAP)) / 2; // 5 mm
const PDF_SCALE = 12; // piksel per mm
const INK_500 = [112, 105, 85];

/** Garis potong putus-putus mengelilingi tiap kartu. */
const drawCutGuide = (doc, x, y) => {
  doc.setDrawColor(...INK_500);
  doc.setLineWidth(0.1);
  doc.setLineDashPattern([1, 1], 0);
  doc.rect(x, y, CARD_W, CARD_H, 'S');
  doc.setLineDashPattern([], 0);
};

/**
 * Membuat PDF desain voucher dan mengembalikannya sebagai Blob.
 * @param {object} promo kampanye voucher (name, type, value)
 * @param {string[]} codes daftar kode yang dicetak
 * @param {string} expiryLabel teks masa berlaku, mis. "31 Des 2026" atau "Tanpa batas"
 */
export async function buildVoucherPdf(promo, codes, expiryLabel) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const perPage = COLS * ROWS;

  for (let i = 0; i < codes.length; i += 1) {
    const slot = i % perPage;
    if (i > 0 && slot === 0) doc.addPage();
    const x = MARGIN_X + (slot % COLS) * (CARD_W + GAP);
    const y = MARGIN_Y + Math.floor(slot / COLS) * (CARD_H + GAP);
    const canvas = await renderVoucherCanvas(promo, codes[i], expiryLabel, PDF_SCALE);
    doc.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', x, y, CARD_W, CARD_H);
    drawCutGuide(doc, x, y);
    // Beri jeda singkat agar tab tidak membeku saat membuat ratusan kartu.
    if (i % 10 === 9) await new Promise((resolve) => setTimeout(resolve, 0));
  }

  return doc.output('blob');
}
