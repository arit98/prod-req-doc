'use client';

import { useEffect, useRef } from 'react';
import { drawDesign } from '@/lib/design/render';
import type { DesignDoc } from '@/lib/design/types';

/**
 * Live artwork preview.
 *
 * Uses the same canvas renderer as the studio and the proof PNG, so what the
 * customer approves here is pixel-identical to what the proof will show.
 * Geometry stays in millimetres — only `pxPerMm` changes with zoom.
 */
export function PreviewCanvas({
  doc,
  showGuides = true,
  maxWidth = 560,
  row = null,
  className = '',
}: {
  doc: DesignDoc;
  showGuides?: boolean;
  maxWidth?: number;
  row?: Record<string, string | number> | null;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    let cancelled = false;

    const paint = async () => {
      const available = host.clientWidth || maxWidth;
      const pxPerMm = Math.min(available / doc.widthMm, maxWidth / doc.widthMm, 6);
      const w = Math.max(1, Math.round(doc.widthMm * pxPerMm));
      const h = Math.max(1, Math.round(doc.heightMm * pxPerMm));

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      canvas.width = w;
      canvas.height = h;

      try {
        await drawDesign(ctx, doc, pxPerMm, { showGuides, row });
      } catch {
        /* a render failure should never break the page — the last frame stays */
      }
      if (cancelled) return;
    };

    void paint();

    const observer = new ResizeObserver(() => {
      if (!cancelled) void paint();
    });
    observer.observe(host);

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [doc, showGuides, maxWidth, row]);

  return (
    <div ref={hostRef} className={`flex items-center justify-center overflow-hidden ${className}`}>
      <canvas
        ref={canvasRef}
        className="max-w-full shadow-[0_2px_24px_rgba(0,0,0,0.45)]"
        style={{ imageRendering: 'auto' }}
        aria-label="Artwork preview"
      />
    </div>
  );
}
