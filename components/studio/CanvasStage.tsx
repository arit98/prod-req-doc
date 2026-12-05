'use client';

import { useCallback, useEffect, useRef } from 'react';
import { drawDesign } from '@/lib/design/render';
import { constrainElement } from '@/lib/design/constraints';
import type { DesignDoc, DesignElement } from '@/lib/design/types';

/**
 * Interactive stage: renders the artwork with the shared canvas renderer and
 * layers DOM hit-targets on top for selection, dragging and resizing.
 *
 * Every geometry change runs through `constrainElement`, so it is physically
 * impossible for an element to end up outside the printable area or sitting on
 * a no-print zone — the constraint is enforced during the gesture, not
 * validated afterwards.
 */

export type Handle = 'nw' | 'ne' | 'sw' | 'se';

export interface CanvasStageProps {
  doc: DesignDoc;
  pxPerMm: number;
  showGuides: boolean;
  selectedId: string | null;
  /** Variable-data row used to resolve {{tokens}} while previewing. */
  row?: Record<string, string | number> | null;
  onSelect: (id: string | null) => void;
  /** Called once when a gesture starts — snapshot for undo. */
  onGestureStart: () => void;
  /** Live element update during a gesture. */
  onElementChange: (el: DesignElement) => void;
  /** Called when the pointer is released. */
  onGestureEnd: () => void;
}

const HANDLE_SIZE = 9; // px

/**
 * Resize keeps the corner *opposite* the handle pinned, so the anchor is
 * stashed in document space when the gesture begins.
 */
type Gesture =
  | {
      kind: 'move' | 'rotate';
      pointerId: number;
      startClient: { x: number; y: number };
      original: DesignElement;
      /** Rotate only: pointer angle (deg) when the gesture started. */
      startAngle?: number;
    }
  | {
      kind: 'resize';
      pointerId: number;
      startClient: { x: number; y: number };
      original: DesignElement;
      handle: Handle;
      anchorDoc: { x: number; y: number };
    };

export function CanvasStage({
  doc,
  pxPerMm,
  showGuides,
  selectedId,
  row = null,
  onSelect,
  onGestureStart,
  onElementChange,
  onGestureEnd,
}: CanvasStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gestureRef = useRef<Gesture | null>(null);

  /* ------------------------------ painting ----------------------------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    const paint = async () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      try {
        await drawDesign(ctx, doc, pxPerMm, { showGuides: false, row });
      } catch {
        /* keep the last good frame if a draw fails */
      }
      void cancelled;
    };

    void paint();
    return () => {
      cancelled = true;
    };
  }, [doc, pxPerMm, row]);

  /* --------------------------- coordinate helper ----------------------- */
  const toStageMm = useCallback(
    (clientX: number, clientY: number) => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return { x: (clientX - rect.left) / pxPerMm, y: (clientY - rect.top) / pxPerMm };
    },
    [pxPerMm],
  );

  const centreOf = (el: DesignElement) => ({ x: el.x + el.w / 2, y: el.y + el.h / 2 });

  /** Rotates a doc-space vector into the element's unrotated local frame. */
  const toLocal = (dx: number, dy: number, rotationDeg: number) => {
    const rad = (-rotationDeg * Math.PI) / 180;
    return { x: dx * Math.cos(rad) - dy * Math.sin(rad), y: dx * Math.sin(rad) + dy * Math.cos(rad) };
  };

  /* ------------------------------ gestures ----------------------------- */
  function beginGesture(
    event: React.PointerEvent,
    kind: 'move' | 'resize' | 'rotate',
    el: DesignElement,
    handle?: Handle,
  ) {
    event.stopPropagation();
    event.preventDefault();
    onSelect(el.id);

    // Locked elements are selectable but immovable — the padlock in the
    // layers panel is a hard guarantee, not a UI hint.
    if (el.locked) return;

    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    onGestureStart();
    const pointer = toStageMm(event.clientX, event.clientY);

    if (kind === 'resize' && handle) {
      const centre = centreOf(el);
      const rad = ((el.rotation ?? 0) * Math.PI) / 180;
      // Anchor is the corner *opposite* the handle, in doc space.
      const signX = handle === 'nw' || handle === 'sw' ? 1 : -1;
      const signY = handle === 'nw' || handle === 'ne' ? 1 : -1;
      const anchorLocal = { x: (signX * el.w) / 2, y: (signY * el.h) / 2 };
      gestureRef.current = {
        kind: 'resize',
        handle,
        pointerId: event.pointerId,
        startClient: { x: event.clientX, y: event.clientY },
        original: el,
        anchorDoc: {
          x: centre.x + anchorLocal.x * Math.cos(rad) - anchorLocal.y * Math.sin(rad),
          y: centre.y + anchorLocal.x * Math.sin(rad) + anchorLocal.y * Math.cos(rad),
        },
      };
      return;
    }

    if (kind === 'rotate') {
      const centre = centreOf(el);
      const angle = Math.atan2(pointer.y - centre.y, pointer.x - centre.x);
      gestureRef.current = {
        kind: 'rotate',
        pointerId: event.pointerId,
        startClient: { x: event.clientX, y: event.clientY },
        original: el,
        startAngle: (angle * 180) / Math.PI,
      };
      return;
    }

    gestureRef.current = {
      kind: 'move',
      pointerId: event.pointerId,
      startClient: { x: event.clientX, y: event.clientY },
      original: el,
    };
  }

  function moveGesture(event: React.PointerEvent) {
    const gesture = gestureRef.current;
    if (!gesture || event.pointerId !== gesture.pointerId) return;

    const original = gesture.original;
    const dxMm = (event.clientX - gesture.startClient.x) / pxPerMm;
    const dyMm = (event.clientY - gesture.startClient.y) / pxPerMm;

    if (gesture.kind === 'move') {
      const next: DesignElement = {
        ...original,
        x: Math.round((original.x + dxMm) * 100) / 100,
        y: Math.round((original.y + dyMm) * 100) / 100,
      };
      onElementChange(constrainElement(next, doc));
      return;
    }

    if (gesture.kind === 'rotate') {
      const centre = centreOf(original);
      const pointer = toStageMm(event.clientX, event.clientY);
      const angle = (Math.atan2(pointer.y - centre.y, pointer.x - centre.x) * 180) / Math.PI;
      let rotation = angle - (gesture.startAngle ?? 0) + (original.rotation ?? 0);
      if (event.shiftKey) rotation = Math.round(rotation / 15) * 15;
      rotation = (((Math.round(rotation * 10) / 10) % 360) + 360) % 360;
      onElementChange(constrainElement({ ...original, rotation }, doc));
      return;
    }

    // resize — pointer lands in the element's unrotated local frame.
    if (gesture.kind !== 'resize') return;
    const { anchorDoc, handle } = gesture;
    const pointer = toStageMm(event.clientX, event.clientY);
    const local = toLocal(pointer.x - anchorDoc.x, pointer.y - anchorDoc.y, original.rotation ?? 0);

    const wantW = handle === 'nw' || handle === 'sw' ? -local.x : local.x;
    const wantH = handle === 'nw' || handle === 'ne' ? -local.y : local.y;
    const w = Math.max(2, Math.round(wantW * 100) / 100);
    const h = Math.max(2, Math.round(wantH * 100) / 100);

    // Keep the anchor corner fixed: recompute the centre from the new size.
    const rad = ((original.rotation ?? 0) * Math.PI) / 180;
    const signX = handle === 'nw' || handle === 'sw' ? 1 : -1;
    const signY = handle === 'nw' || handle === 'ne' ? 1 : -1;
    const newAnchorLocal = { x: (signX * w) / 2, y: (signY * h) / 2 };
    const centre = {
      x: anchorDoc.x - (newAnchorLocal.x * Math.cos(rad) - newAnchorLocal.y * Math.sin(rad)),
      y: anchorDoc.y - (newAnchorLocal.x * Math.sin(rad) + newAnchorLocal.y * Math.cos(rad)),
    };

    const next: DesignElement = {
      ...original,
      w,
      h,
      x: Math.round((centre.x - w / 2) * 100) / 100,
      y: Math.round((centre.y - h / 2) * 100) / 100,
    };
    onElementChange(constrainElement(next, doc));
  }

  function endGesture(event: React.PointerEvent) {
    const gesture = gestureRef.current;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    gestureRef.current = null;
    onGestureEnd();
  }

  /* ------------------------------- render ------------------------------ */
  const stageW = doc.widthMm * pxPerMm;
  const stageH = doc.heightMm * pxPerMm;
  const selected = doc.elements.find((el) => el.id === selectedId) ?? null;
  const printable = doc.zones.find((z) => z.kind === 'printable');
  const exclusions = doc.zones.filter((z) => z.kind === 'exclusion');

  return (
    <div className="relative select-none" style={{ width: stageW, height: stageH }}>
      <div
        ref={stageRef}
        className="absolute inset-0 overflow-hidden bg-white shadow-[0_4px_40px_rgba(0,0,0,0.5)]"
        onPointerDown={() => onSelect(null)}
      >
        <canvas ref={canvasRef} width={stageW} height={stageH} className="block" />
      </div>

      {/* Zone overlays — guides only, never exported. */}
      {showGuides ? (
        <div className="pointer-events-none absolute inset-0">
          <div
            className="absolute border-2 border-dashed border-[#00beff]"
            style={{
              left: (printable?.x ?? 0) * pxPerMm,
              top: (printable?.y ?? 0) * pxPerMm,
              width: (printable?.w ?? doc.widthMm) * pxPerMm,
              height: (printable?.h ?? doc.heightMm) * pxPerMm,
            }}
          />
          {exclusions.map((zone) => (
            <div
              key={zone.id}
              className="absolute border border-[#ff0000] bg-[#ff00001f]"
              style={{
                left: zone.x * pxPerMm,
                top: zone.y * pxPerMm,
                width: zone.w * pxPerMm,
                height: zone.h * pxPerMm,
              }}
            />
          ))}
          <div className="absolute inset-0 border border-black/40" />
        </div>
      ) : null}

      {/* Element hit-targets. */}
      {doc.elements.map((el) => {
        const isSelected = el.id === selectedId;
        return (
          <div
            key={el.id}
            role="button"
            tabIndex={-1}
            aria-label={`Select ${el.kind}`}
            onPointerDown={(e) => beginGesture(e, 'move', el)}
            onPointerMove={moveGesture}
            onPointerUp={endGesture}
            onPointerCancel={endGesture}
            className={`absolute ${el.locked ? 'cursor-default' : 'cursor-move'}`}
            style={{
              left: el.x * pxPerMm,
              top: el.y * pxPerMm,
              width: Math.max(1, el.w * pxPerMm),
              height: Math.max(1, el.h * pxPerMm),
              transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
              boxShadow: isSelected ? '0 0 0 1.5px #ff5c1a' : 'none',
              outline: isSelected ? 'none' : '1px dashed rgba(11,11,12,0.25)',
              touchAction: 'none',
            }}
          />
        );
      })}

      {/* Selection chrome: resize + rotate handles (locked art stays read-only). */}
      {selected && !selected.locked ? (
        <SelectionChrome
          el={selected}
          pxPerMm={pxPerMm}
          onBegin={beginGesture}
          onMove={moveGesture}
          onEnd={endGesture}
        />
      ) : null}
    </div>
  );
}

function SelectionChrome({
  el,
  pxPerMm,
  onBegin,
  onMove,
  onEnd,
}: {
  el: DesignElement;
  pxPerMm: number;
  onBegin: (e: React.PointerEvent, kind: 'move' | 'resize' | 'rotate', el: DesignElement, handle?: Handle) => void;
  onMove: (e: React.PointerEvent) => void;
  onEnd: (e: React.PointerEvent) => void;
}) {
  const cx = (el.x + el.w / 2) * pxPerMm;
  const cy = (el.y + el.h / 2) * pxPerMm;
  const rad = ((el.rotation ?? 0) * Math.PI) / 180;
  // Rotate-handle sits 7 mm above the top edge, in the element's own frame.
  const localY = -(el.h / 2 + 7) * pxPerMm;
  const hx = cx - localY * Math.sin(rad) * -1;
  const hy = cy + localY * Math.cos(rad);

  const corners: { handle: Handle; left: number; top: number; cursor: string }[] = [
    { handle: 'nw', left: 0, top: 0, cursor: 'nwse-resize' },
    { handle: 'ne', left: el.w * pxPerMm, top: 0, cursor: 'nesw-resize' },
    { handle: 'sw', left: 0, top: el.h * pxPerMm, cursor: 'nesw-resize' },
    { handle: 'se', left: el.w * pxPerMm, top: el.h * pxPerMm, cursor: 'nwse-resize' },
  ];

  return (
    <div
      className="pointer-events-none absolute"
      style={{
        left: el.x * pxPerMm,
        top: el.y * pxPerMm,
        width: el.w * pxPerMm,
        height: el.h * pxPerMm,
        transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
      }}
    >
      {corners.map((corner) => (
        <span
          key={corner.handle}
          onPointerDown={(e) => onBegin(e, 'resize', el, corner.handle)}
          onPointerMove={onMove}
          onPointerUp={onEnd}
          onPointerCancel={onEnd}
          className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 border border-ink bg-signal"
          style={{
            left: corner.left,
            top: corner.top,
            width: HANDLE_SIZE,
            height: HANDLE_SIZE,
            cursor: corner.cursor,
            touchAction: 'none',
          }}
        />
      ))}

      {/* Rotation stem + handle. */}
      <span
        aria-hidden
        className="absolute left-1/2 w-px bg-signal/70"
        style={{ top: -7 * pxPerMm, height: 7 * pxPerMm }}
      />
      <span
        role="button"
        aria-label="Rotate element"
        onPointerDown={(e) => onBegin(e, 'rotate', el)}
        onPointerMove={onMove}
        onPointerUp={onEnd}
        onPointerCancel={onEnd}
        className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-ink bg-signal"
        style={{
          left: hx - el.x * pxPerMm,
          top: hy - el.y * pxPerMm,
          width: HANDLE_SIZE + 3,
          height: HANDLE_SIZE + 3,
          cursor: 'grab',
          touchAction: 'none',
        }}
      />
    </div>
  );
}
