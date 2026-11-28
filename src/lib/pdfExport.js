/**
 * Ekspor lembar A4 (#printable-document) menjadi PDF multi-halaman di client, tanpa dialog cetak.
 * Dipakai bersama oleh Invoice dan Bagi Hasil. html2canvas-pro dan jsPDF dimuat lazy.
 */
export const A4_WIDTH = 794;

export async function exportSheetToPdf(filename) {
  const node = document.getElementById('printable-document');
  if (!node) throw new Error('Lembar dokumen tidak ditemukan');

  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas-pro'),
    import('jspdf'),
  ]);

  const canvas = await html2canvas(node, {
    scale: 2,
    useCORS: true,
    allowTaint: false,
    backgroundColor: '#ffffff',
    logging: false,
    windowWidth: A4_WIDTH,
    onclone: (clonedDoc) => {
      const el = clonedDoc.getElementById('printable-document');
      if (el) {
        el.style.transform = 'none';
        el.style.boxShadow = 'none';
        el.style.border = 'none';
        // Kanvas pratinjau dapat digeser/di-zoom dan memotong isinya; di klon, semua pembungkus dinetralkan agar capture selalu utuh.
        for (let p = el.parentElement; p && p !== clonedDoc.body; p = p.parentElement) {
          p.style.transform = 'none';
          p.style.overflow = 'visible';
          p.style.maxHeight = 'none';
          if (p.style.position === 'absolute') {
            p.style.left = '0px';
            p.style.top = '0px';
          }
        }
      }
    },
  });

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const slicePx = Math.round((canvas.width * pageH) / pageW);
  const pages = Math.max(1, Math.ceil((canvas.height - 4) / slicePx));

  for (let p = 0; p < pages; p++) {
    const sy = p * slicePx;
    const sh = Math.min(slicePx, canvas.height - sy);
    const slice = document.createElement('canvas');
    slice.width = canvas.width;
    slice.height = sh;
    const ctx = slice.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, slice.width, slice.height);
    ctx.drawImage(canvas, 0, sy, canvas.width, sh, 0, 0, canvas.width, sh);
    if (p > 0) pdf.addPage();
    pdf.addImage(slice.toDataURL('image/jpeg', 0.98), 'JPEG', 0, 0, pageW, (sh * pageW) / canvas.width, undefined, 'FAST');
  }

  pdf.save(filename);
}
