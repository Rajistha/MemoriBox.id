'use client';

import { useState, useRef, useEffect, useCallback } from 'react';

const PAD = 16; // jarak lembar dari tepi kanvas saat mode pas layar
const KEEP = 64; // bagian lembar yang minimal tetap terlihat saat digeser
export const PAN_PAD = PAD;

/**
 * Geser (seret 1 jari / mouse), pinch 2 jari, dan Ctrl+roda untuk lembar pratinjau.
 * - `scale` dikendalikan induk; hook memanggil `onScale(next)` saat zoom berubah (induk beralih ke mode kustom).
 * - `fit` true: lembar diposisikan di tengah otomatis dan geseran pengguna diabaikan.
 * Mengembalikan `pan`, `bind` (props untuk kanvas), `zoomTo(next)` (berpusat di tengah kanvas), dan `resetPan()`.
 */
export default function usePanZoom({ viewportRef, scale, onScale, fit, viewportWidth, docWidth, docHeight, min = 0.3, max = 2 }) {
  const [userPan, setUserPan] = useState(null);
  const centered = { x: (viewportWidth - docWidth * scale) / 2, y: PAD };
  const pan = fit || !userPan ? centered : userPan;

  const live = useRef({ pan, scale }); // nilai terbaru untuk handler gestur
  useEffect(() => {
    live.current = { pan, scale };
  });

  const pointers = useRef(new Map());
  const gesture = useRef(null);

  const clamp = useCallback(
    (p, s) => {
      const el = viewportRef.current;
      if (!el) return p;
      const w = docWidth * s;
      const h = docHeight * s;
      return {
        x: Math.min(el.clientWidth - KEEP, Math.max(KEEP - w, p.x)),
        y: Math.min(el.clientHeight - KEEP, Math.max(KEEP - h, p.y)),
      };
    },
    [viewportRef, docWidth, docHeight],
  );

  const zoomAt = useCallback(
    (next, ax, ay) => {
      const target = Math.min(max, Math.max(min, Number(next.toFixed(3))));
      const cur = live.current;
      const ratio = target / cur.scale;
      const nextPan = { x: ax - (ax - cur.pan.x) * ratio, y: ay - (ay - cur.pan.y) * ratio };
      live.current = { pan: nextPan, scale: target };
      setUserPan(clamp(nextPan, target));
      onScale(target);
    },
    [clamp, onScale, min, max],
  );

  const zoomTo = useCallback(
    (next) => {
      const el = viewportRef.current;
      zoomAt(next, (el?.clientWidth || 0) / 2, (el?.clientHeight || 0) / 2);
    },
    [viewportRef, zoomAt],
  );

  const resetPan = useCallback(() => setUserPan(null), []);

  /** Pindah ke posisi lembar tertentu (dipakai scrollbar kustom); sumbu yang null tidak diubah. */
  const panTo = useCallback(
    (x, y) => {
      const cur = live.current;
      const next = { x: x ?? cur.pan.x, y: y ?? cur.pan.y };
      live.current = { pan: next, scale: cur.scale };
      setUserPan(clamp(next, cur.scale));
      onScale(cur.scale);
    },
    [clamp, onScale],
  );

  const startGesture = () => {
    const pts = [...pointers.current.values()];
    if (pts.length >= 2) {
      const [a, b] = pts;
      gesture.current = { type: 'pinch', dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, scale: live.current.scale };
    } else if (pts.length === 1) {
      gesture.current = { type: 'pan' };
    } else {
      gesture.current = null;
    }
  };

  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    startGesture();
  };

  const onPointerMove = (e) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev || !gesture.current) return;
    const next = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, next);
    const rect = e.currentTarget.getBoundingClientRect();

    if (gesture.current.type === 'pinch' && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      zoomAt(gesture.current.scale * (dist / gesture.current.dist), (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top);
    } else if (gesture.current.type === 'pan') {
      const cur = live.current;
      const nextPan = { x: cur.pan.x + (next.x - prev.x), y: cur.pan.y + (next.y - prev.y) };
      live.current = { pan: nextPan, scale: cur.scale };
      setUserPan(clamp(nextPan, cur.scale));
      if (fit) onScale(cur.scale); // geseran pertama keluar dari mode pas layar
    }
  };

  const onPointerEnd = (e) => {
    pointers.current.delete(e.pointerId);
    startGesture();
  };

  // Ctrl/⌘ + roda (juga pinch di trackpad) untuk zoom; roda biasa menggeser bila lembar lebih tinggi dari kanvas.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      const rect = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        zoomAt(live.current.scale * Math.exp(-e.deltaY * 0.01), e.clientX - rect.left, e.clientY - rect.top);
        return;
      }
      const cur = live.current;
      const overflowY = docHeight * cur.scale + PAD * 2 > el.clientHeight + 1;
      if (!overflowY && !e.shiftKey) return; // biarkan halaman bergulir
      e.preventDefault();
      const nextPan = { x: cur.pan.x - (e.shiftKey ? e.deltaY : e.deltaX), y: cur.pan.y - (e.shiftKey ? 0 : e.deltaY) };
      live.current = { pan: nextPan, scale: cur.scale };
      setUserPan(clamp(nextPan, cur.scale));
      onScale(cur.scale);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [viewportRef, zoomAt, clamp, onScale, docHeight]);

  const bind = {
    onPointerDown,
    onPointerMove,
    onPointerUp: onPointerEnd,
    onPointerCancel: onPointerEnd,
    style: { touchAction: 'none' },
  };

  // Dibulatkan ke piksel utuh: posisi pecahan membuat teks lembar tampak buram.
  return { pan: { x: Math.round(pan.x), y: Math.round(pan.y) }, bind, zoomTo, resetPan, panTo };
}
