import { MEMORIBOX_LOGO_BASE64 } from '@/assets/logoBase64';

/**
 * Desain voucher 7 x 4 cm (horizontal) yang digambar lewat Canvas 2D di client.
 * Satu desain dipakai bersama oleh JPEG dummy (satu voucher) dan PDF cetak (grid A4), jadi tampilannya selalu sama.
 *
 * Konsep "film strip photobooth": panel kuning miring dengan nilai potongan besar di kiri, panel gelap
 * bergerigi lubang film di kanan dengan kotak kode kuning tepat di tengah kartu.
 * Warna memakai nilai RGB token design.md (yellow-500, yellow-100, yellow-800, ink-900).
 */
export const CARD_W = 70; // mm
export const CARD_H = 40; // mm

const YELLOW_500 = [255, 196, 0];
const YELLOW_100 = [255, 243, 199];
const YELLOW_800 = [122, 92, 0];
const INK_900 = [28, 23, 0];
const WHITE = [255, 255, 255];
const LOGO_RATIO = 1024 / 481; // lebar : tinggi berkas logo

const PT = 0.3528; // 1 pt = 0,3528 mm
const FALLBACK_SANS = 'Arial, Helvetica, sans-serif';
const MONO = 'Consolas, Menlo, "Courier New", monospace';
let SANS = FALLBACK_SANS; // diganti font situs (Plus Jakarta Sans) oleh loadVoucherFonts bila tersedia
const EDGE_TOP = 40; // x tepi miring panel kuning di y = 0
const EDGE_BOTTOM = 32; // x tepi miring panel kuning di y = CARD_H

const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const edgeX = (y) => EDGE_TOP + ((EDGE_BOTTOM - EDGE_TOP) * y) / CARD_H;

/** Teks nilai potongan yang aman untuk font bawaan (tanpa spasi non-pecah). */
export const voucherValueText = (promo) => {
  const n = Number(promo.value);
  if (promo.type === 'POTONGAN_PERSENTASE') return `${n}%`;
  return `Rp${n.toLocaleString('id-ID').replace(/ /g, '')}`;
};

const LOGO_TEXT_START = 493; // piksel x awal tulisan "MemoriBox.id" pada berkas logo (maskot berakhir di x 482)

/**
 * Mengubah warna tulisan logo menjadi putih (maskot kuning tetap) agar terbaca di latar gelap tanpa plat putih.
 * Hanya piksel di sisi kanan maskot yang diubah; alpha dipertahankan sehingga tepi tetap halus.
 */
const toLightLogo = (img) => {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height);
  for (let y = 0; y < c.height; y += 1) {
    for (let x = LOGO_TEXT_START; x < c.width; x += 1) {
      const i = (y * c.width + x) * 4;
      data.data[i] = 255;
      data.data[i + 1] = 255;
      data.data[i + 2] = 255;
    }
  }
  g.putImageData(data, 0, 0);
  return c;
};

let fontsPromise = null;
/**
 * Memastikan font heading situs (Plus Jakarta Sans dari next/font) siap dipakai di canvas.
 * Nama keluarga font dibaca dari variabel CSS --font-plus-jakarta; bila gagal, memakai Arial.
 */
const loadVoucherFonts = () => {
  if (!fontsPromise) {
    fontsPromise = (async () => {
      try {
        const family = getComputedStyle(document.documentElement).getPropertyValue('--font-plus-jakarta').trim();
        if (!family) return;
        await Promise.all([700, 800].map((w) => document.fonts.load(`${w} 20px ${family}`, 'Rp0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz')));
        SANS = `${family}, ${FALLBACK_SANS}`;
      } catch {
        SANS = FALLBACK_SANS;
      }
    })();
  }
  return fontsPromise;
};

let logoPromise = null;
/** Memuat logo Base64 sekali saja (bebas tainting canvas karena berupa data URI). */
export const loadVoucherLogo = () => {
  if (!logoPromise) {
    logoPromise = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(toLightLogo(img));
      img.onerror = () => {
        logoPromise = null;
        reject(new Error('Gagal memuat logo.'));
      };
      img.src = MEMORIBOX_LOGO_BASE64;
    });
  }
  return logoPromise;
};

/**
 * Menggambar satu voucher ke canvas yang sudah berukuran CARD_W*scale x CARD_H*scale.
 * Seluruh koordinat dalam mm; teks digambar dengan font piksel penuh agar tidak dibulatkan browser.
 */
function drawVoucher(ctx, scale, promo, codeText, expiryLabel, logo) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  const setFont = (pt, family = SANS, spacingMm = 0) => {
    ctx.font = `800 ${pt * PT * scale}px ${family}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacingMm * scale}px`;
  };
  const width = (text) => ctx.measureText(text).width / scale;
  const fit = (text, maxMm, startPt, minPt, family = SANS, spacingMm = 0) => {
    let pt = startPt;
    setFont(pt, family, spacingMm);
    while (width(text) > maxMm && pt > minPt) {
      pt -= 0.5;
      setFont(pt, family, spacingMm);
    }
    return pt;
  };
  const clamp = (text, maxMm) => {
    if (width(text) <= maxMm) return text;
    let t = text;
    while (t.length > 1 && width(`${t}...`) > maxMm) t = t.slice(0, -1);
    return `${t.trimEnd()}...`;
  };
  const text = (str, x, y, align = 'left', baseline = 'alphabetic') => {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(str, x * scale, y * scale);
    ctx.restore();
  };
  const star = (cx, cy, r) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const rad = i % 2 === 0 ? r : r * 0.28;
      const ang = (Math.PI / 4) * i - Math.PI / 2;
      ctx.lineTo(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
    }
    ctx.closePath();
    ctx.fill();
  };

  // Latar gelap seluruh kartu.
  ctx.fillStyle = rgb(INK_900);
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Panel kuning dengan tepi miring.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(EDGE_TOP, 0);
  ctx.lineTo(EDGE_BOTTOM, CARD_H);
  ctx.lineTo(0, CARD_H);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = rgb(YELLOW_500);
  ctx.fillRect(0, 0, EDGE_TOP, CARD_H);
  // Lingkaran lembut dan pola titik halftone sebagai tekstur.
  ctx.fillStyle = rgb(WHITE, 0.16);
  ctx.beginPath();
  ctx.arc(2, 2, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = rgb(YELLOW_800, 0.16);
  for (let gy = 1.2; gy < CARD_H; gy += 2) {
    for (let gx = 1.2; gx < EDGE_TOP; gx += 2) {
      const fade = Math.max(0, (gx / EDGE_TOP + gy / CARD_H - 0.7) * 1.6);
      if (fade <= 0.02) continue;
      ctx.beginPath();
      ctx.arc(gx, gy, 0.5 * Math.min(1, fade), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Garis kuning tipis sejajar tepi miring (efek berlapis).
  ctx.strokeStyle = rgb(YELLOW_500);
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  ctx.moveTo(EDGE_TOP + 1.8, 0);
  ctx.lineTo(EDGE_BOTTOM + 1.8, CARD_H);
  ctx.stroke();

  // ---- Panel kiri ----
  const lx = 4;
  const leftMax = 27;

  // Pita "VOUCHER DISKON".
  fit('VOUCHER DISKON', leftMax - 4, 4.6, 3.5, SANS, 0.35);
  const pillW = width('VOUCHER DISKON') + 4;
  ctx.fillStyle = rgb(INK_900);
  ctx.beginPath();
  ctx.roundRect(lx, 4.5, pillW, 4.4, 2.2);
  ctx.fill();
  ctx.fillStyle = rgb(YELLOW_500);
  text('VOUCHER DISKON', lx + 2, 7.55);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  // Nilai potongan: "Rp" kecil + angka besar, atau angka besar + "%".
  const n = Number(promo.value);
  const isPercent = promo.type === 'POTONGAN_PERSENTASE';
  const mainText = isPercent ? String(n) : n.toLocaleString('id-ID').replace(/ /g, '');
  const smallText = isPercent ? '%' : 'Rp';
  let mainPt = 30;
  const measureValue = () => {
    setFont(mainPt * (isPercent ? 0.62 : 0.4));
    const sw = width(smallText) + 0.8;
    setFont(mainPt);
    return { sw, mw: width(mainText) };
  };
  let m = measureValue();
  while (m.sw + m.mw > leftMax && mainPt > 12) {
    mainPt -= 1;
    m = measureValue();
  }
  const baseY = 23.7;
  ctx.fillStyle = rgb(INK_900);
  if (isPercent) {
    setFont(mainPt);
    text(mainText, lx, baseY);
    setFont(mainPt * 0.62);
    text(smallText, lx + m.mw + 0.8, baseY);
  } else {
    setFont(mainPt * 0.4);
    text(smallText, lx, baseY - mainPt * PT * 0.42);
    setFont(mainPt);
    text(mainText, lx + m.sw, baseY);
  }

  // Pita nama kegiatan di bawah.
  const nameText = String(promo.name || '').toUpperCase();
  const bannerW = 25;
  ctx.fillStyle = rgb(INK_900);
  ctx.beginPath();
  ctx.roundRect(lx, 29.5, bannerW, 6.2, 1.2);
  ctx.fill();
  fit(nameText, bannerW - 3, 6.2, 4);
  ctx.fillStyle = rgb(YELLOW_500);
  text(clamp(nameText, bannerW - 3), lx + bannerW / 2, 29.5 + 3.1, 'center', 'middle');

  // Kilau bintang kecil.
  ctx.fillStyle = rgb(WHITE, 0.9);
  star(edgeX(15) - 4.2, 15, 1.7);

  // ---- Panel kanan (gelap) ----
  const rx = 43;
  const rw = CARD_W - rx - 3;
  const rcx = rx + rw / 2;

  // Lubang film di atas dan bawah.
  ctx.fillStyle = rgb(WHITE, 0.22);
  for (let hx = rx + 0.4; hx + 1.8 <= CARD_W - 2; hx += 3.2) {
    ctx.beginPath();
    ctx.roundRect(hx, 1.4, 1.8, 1.2, 0.3);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(hx, CARD_H - 2.6, 1.8, 1.2, 0.3);
    ctx.fill();
  }

  // Logo langsung di atas latar gelap (tulisan logo sudah diputihkan oleh toLightLogo).
  const logoH = 6.2;
  const logoW = logoH * LOGO_RATIO;
  ctx.drawImage(logo, rcx - logoW / 2, 4.6, logoW, logoH);

  // Kotak kode kuning, tepat di tengah tinggi kartu.
  const boxH = 8.4;
  const boxY = CARD_H / 2 - boxH / 2 + 1;
  setFont(4.6, SANS, 0.35);
  ctx.fillStyle = rgb(YELLOW_500);
  text('KODE VOUCHER', rcx, boxY - 2.2, 'center');
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.beginPath();
  ctx.roundRect(rx, boxY, rw, boxH, 1.6);
  ctx.fillStyle = rgb(YELLOW_500);
  ctx.fill();
  ctx.strokeStyle = rgb(INK_900);
  ctx.lineWidth = 0.22;
  ctx.setLineDash([0.9, 0.7]);
  ctx.beginPath();
  ctx.roundRect(rx + 0.7, boxY + 0.7, rw - 1.4, boxH - 1.4, 1.1);
  ctx.stroke();
  ctx.setLineDash([]);
  fit(codeText, rw - 3.4, 10, 5, MONO);
  ctx.fillStyle = rgb(INK_900);
  text(codeText, rcx, boxY + boxH / 2, 'center', 'middle');

  // Masa berlaku.
  setFont(4.4, SANS, 0.35);
  ctx.fillStyle = rgb(YELLOW_100, 0.7);
  text('BERLAKU SAMPAI', rcx, 30.2, 'center');
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  fit(expiryLabel, rw, 7, 5);
  ctx.fillStyle = rgb(WHITE);
  text(clamp(expiryLabel, rw), rcx, 34.4, 'center');
}

/**
 * Menggambar satu voucher ke canvas baru.
 * @param {number} scale piksel per mm (24 untuk JPEG ±610 dpi, 12 untuk PDF ±305 dpi)
 */
export async function renderVoucherCanvas(promo, codeText, expiryLabel, scale = 24) {
  const [logo] = await Promise.all([loadVoucherLogo(), loadVoucherFonts()]);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(CARD_W * scale);
  canvas.height = Math.round(CARD_H * scale);
  drawVoucher(canvas.getContext('2d'), scale, promo, codeText, expiryLabel, logo);
  return canvas;
}

/**
 * Membuat berkas JPEG satu voucher.
 * @param {object} promo kampanye voucher (name, type, value)
 * @param {string} codeText teks pada kotak kode, mis. "PN26 x MemoriBox.id"
 * @param {string} expiryLabel teks masa berlaku
 * @returns {Promise<Blob>}
 */
export async function buildVoucherJpeg(promo, codeText, expiryLabel) {
  const canvas = await renderVoucherCanvas(promo, codeText, expiryLabel, 24);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Gagal membuat gambar.'))), 'image/jpeg', 0.95);
  });
}
