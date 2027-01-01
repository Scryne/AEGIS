"use client";

// Sayfa başlığının zemini: turuncu ışıma ve üst üste binen iki iz (parmak izi gibi iki kayıt).
// Yalnız süs; veri taşımaz. Boyut değişince bir kez çizilir, animasyon yoktur.

import { useEffect, useRef } from "react";

function ciz(canvas: HTMLCanvasElement, yukseklik: number) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const g = canvas.getContext("2d");
  if (!g || w === 0 || h === 0) return;
  const oran = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = w * oran;
  canvas.height = h * oran;
  g.scale(oran, oran);

  // Dar ekranda metin dokunun tam üstüne düşer; orada iz iyice kısılır.
  const guc = w < 640 ? 0.35 : 1;

  const y0 = h * yukseklik;
  const isik = g.createRadialGradient(w * 0.8, y0, 0, w * 0.8, y0, w * 0.42);
  isik.addColorStop(0, `rgba(232,72,12,${0.5 * guc})`);
  isik.addColorStop(0.5, `rgba(140,40,10,${0.26 * guc})`);
  isik.addColorStop(1, "rgba(20,17,14,0)");
  g.fillStyle = isik;
  g.fillRect(0, 0, w, h);

  g.lineWidth = 1;
  for (const [merkez, faz] of [
    [0.72, 0],
    [0.86, 2.1],
  ]) {
    for (let i = 1; i < 34; i++) {
      g.beginPath();
      for (let a = 0; a <= 6.3; a += 0.05) {
        const r = i * 11 * (1 + 0.1 * Math.sin(3 * a + faz) + 0.06 * Math.sin(5 * a - faz));
        const x = w * merkez + Math.cos(a) * r;
        const y = y0 + Math.sin(a) * r * 0.8;
        if (a === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.strokeStyle = `rgba(255,190,150,${0.26 * guc * (1 - i / 34)})`;
      g.stroke();
    }
  }

  const perde = g.createLinearGradient(0, 0, w * 0.75, 0);
  perde.addColorStop(0, "rgba(20,17,14,1)");
  perde.addColorStop(0.55, "rgba(20,17,14,.8)");
  perde.addColorStop(1, "rgba(20,17,14,0)");
  g.fillStyle = perde;
  g.fillRect(0, 0, w, h);
}

/** `yukseklik`: ışımanın merkezi, üstten oran. */
export function Doku({ yukseklik = 0.45 }: { yukseklik?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gozcu = new ResizeObserver(() => ciz(canvas, yukseklik));
    gozcu.observe(canvas);
    return () => gozcu.disconnect();
  }, [yukseklik]);
  return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 -z-10 size-full" />;
}
