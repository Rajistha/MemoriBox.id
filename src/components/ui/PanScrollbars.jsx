'use client';

import React, { useEffect, useRef, useState } from 'react';
import { PAN_PAD } from '@/lib/usePanZoom';

const MIN_THUMB = 28;

/**
 * Scrollbar tipis berbentuk kapsul untuk kanvas geser/zoom (usePanZoom). Muncul hanya pada sumbu yang
 * lembarnya lebih besar dari kanvas; thumb bisa diseret dan klik pada jalur memindahkan posisi.
 */
export default function PanScrollbars({ viewportRef, pan, scale, docWidth, docHeight, onPanTo }) {
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewportRef]);

  const contentW = docWidth * scale + PAN_PAD * 2;
  const contentH = docHeight * scale + PAN_PAD * 2;

  return (
    <>
      <Bar axis="x" view={size.w} content={contentW} pos={PAN_PAD - pan.x} onMove={(pos) => onPanTo(PAN_PAD - pos, null)} />
      <Bar axis="y" view={size.h} content={contentH} pos={PAN_PAD - pan.y} onMove={(pos) => onPanTo(null, PAN_PAD - pos)} />
    </>
  );
}

function Bar({ axis, view, content, pos, onMove }) {
  const trackRef = useRef(null);
  const drag = useRef(null);
  const horizontal = axis === 'x';

  const max = content - view;
  if (view <= 0 || max <= 1) return null;

  const trackLen = Math.max(0, view - 24); // sisakan ruang di sudut agar dua batang tidak bertabrakan
  const thumbLen = Math.min(trackLen, Math.max(MIN_THUMB, (trackLen * view) / content));
  const travel = Math.max(1, trackLen - thumbLen);
  const clamped = Math.min(max, Math.max(0, pos));
  const offset = (clamped / max) * travel;

  const point = (e) => (horizontal ? e.clientX : e.clientY);

  const onThumbDown = (e) => {
    e.stopPropagation(); // jangan memulai geser lembar
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { start: point(e), pos: clamped };
  };
  const onThumbMove = (e) => {
    if (!drag.current) return;
    e.stopPropagation();
    const delta = point(e) - drag.current.start;
    onMove(Math.min(max, Math.max(0, drag.current.pos + (delta * max) / travel)));
  };
  const onThumbUp = (e) => {
    drag.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  // Klik pada jalur: pusatkan thumb di titik klik.
  const onTrackDown = (e) => {
    if (e.target !== e.currentTarget) return;
    e.stopPropagation();
    const rect = trackRef.current.getBoundingClientRect();
    const rel = (point(e) - (horizontal ? rect.left : rect.top) - thumbLen / 2) / travel;
    onMove(Math.min(max, Math.max(0, rel * max)));
  };

  const trackClass = horizontal
    ? 'absolute left-2 bottom-1 h-2.5 rounded-full'
    : 'absolute top-2 right-1 w-2.5 rounded-full';
  const thumbClass = horizontal ? 'absolute top-0.5 h-1.5 rounded-full' : 'absolute left-0.5 w-1.5 rounded-full';

  return (
    <div
      ref={trackRef}
      onPointerDown={onTrackDown}
      className={`${trackClass} group bg-ink-900/5 hover:bg-ink-900/10 transition-colors cursor-default`}
      style={horizontal ? { width: trackLen } : { height: trackLen }}
      aria-hidden="true"
    >
      <div
        onPointerDown={onThumbDown}
        onPointerMove={onThumbMove}
        onPointerUp={onThumbUp}
        onPointerCancel={onThumbUp}
        className={`${thumbClass} bg-yellow-600/70 group-hover:bg-yellow-600 active:bg-yellow-700 transition-colors cursor-grab active:cursor-grabbing`}
        style={horizontal ? { width: thumbLen, left: offset } : { height: thumbLen, top: offset }}
      />
    </div>
  );
}
