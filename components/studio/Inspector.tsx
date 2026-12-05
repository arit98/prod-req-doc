'use client';

import { useState } from 'react';
import type { DesignDoc, DesignElement, EllipseElement, RectElement, TextElement } from '@/lib/design/types';
import { Button } from '@/components/ui/primitives';
import { PanelTitle } from '@/components/ui/primitives';

/**
 * Right-hand property panel for the studio.
 *
 * Edits either the whole document (nothing selected) or the selected element.
 * Every discrete edit goes through `onCommit` so the undo stack stays honest;
 * geometric drags are exempt because the canvas already snapshots the doc when
 * a gesture begins (see `CanvasStage`).
 */

export interface InspectorProps {
  doc: DesignDoc;
  element: DesignElement | null;
  tokens: string[];
  onChange: (el: DesignElement) => void;
  onCommit: () => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  /** Insert a `{{token}}` into the selected text element's copy. */
  onInsertToken?: (token: string) => void;
}

function Num({
  label,
  value,
  unit,
  step = 0.1,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="mono-label block text-paper/55">
        {label} {unit ? <span className="normal-case tracking-normal text-paper/35">({unit})</span> : null}
      </span>
      <input
        type="number"
        className="field mt-1.5 font-mono tabular-nums"
        value={Number.isFinite(value) ? value : 0}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const next = Number(e.target.value);
          if (Number.isFinite(next)) onChange(next);
        }}
      />
    </label>
  );
}

/** The geometry shared by every element kind (comes from the BaseElement). */
function GeometryFields({ el, onChange, onCommit }: { el: DesignElement; onChange: (el: DesignElement) => void; onCommit: () => void }) {
  const set = (patch: Partial<DesignElement>) => {
    onChange({ ...el, ...patch } as DesignElement);
    onCommit();
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Num label="X" unit="mm" value={el.x} onChange={(x) => set({ x })} />
        <Num label="Y" unit="mm" value={el.y} onChange={(y) => set({ y })} />
        <Num label="W" unit="mm" value={el.w} min={1} onChange={(w) => set({ w })} />
        <Num label="H" unit="mm" value={el.h} min={1} onChange={(h) => set({ h })} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mono-label block text-paper/55">Rotation (°)</span>
          <input
            type="number"
            className="field mt-1.5 font-mono tabular-nums"
            value={el.rotation ?? 0}
            step={5}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (Number.isFinite(n)) set({ rotation: n });
            }}
          />
        </label>
        <label className="block">
          <span className="mono-label block text-paper/55">Opacity</span>
          <input type="range" min={0} max={1} step={0.05} value={el.opacity ?? 1} onChange={(e) => set({ opacity: Number(e.target.value) })} className="mt-2 w-full accent-[var(--color-signal)]" />
          <span className="mt-1 block font-mono text-xs text-paper/40">{Math.round((el.opacity ?? 1) * 100)}%</span>
        </label>
      </div>
      <div className="flex justify-end">
        <button type="button" onClick={onCommit} className="mono-label text-paper/50 underline-offset-4 hover:underline">
          Commit
        </button>
      </div>
    </div>
  );
}

function TextFields({
  el,
  tokens,
  onChange,
  onCommit,
  onInsertToken,
}: {
  el: TextElement;
  tokens: string[];
  onChange: (el: DesignElement) => void;
  onCommit: () => void;
  onInsertToken?: (token: string) => void;
}) {
  const set = (patch: Partial<TextElement>) => {
    onChange({ ...el, ...patch });
    onCommit();
  };

  const [insertToken, setInsertToken] = useState('');

  return (
    <div className="space-y-4 border-t border-line pt-4">
      <div>
        <label className="mono-label block text-paper/55">Copy</label>
        <textarea
          className="field mt-1.5 min-h-20 resize-y font-mono text-xs leading-relaxed"
          value={el.text}
          placeholder="Rider name or {{number}}"
          onChange={(e) => {
            onChange({ ...el, text: e.target.value });
            onCommit();
          }}
        />
        <p className="mt-1.5 font-mono text-[0.65rem] text-paper/35">{"{{tokens}} are replaced with variable-data at production time"}</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mono-label block text-paper/55">Font</span>
          <select className="field mt-1.5" value={el.fontFamily} onChange={(e) => set({ fontFamily: e.target.value as TextElement['fontFamily'] })}>
            <option value="sans">Sans (Archivo)</option>
            <option value="serif">Serif (Times)</option>
            <option value="mono">Mono (Courier)</option>
          </select>
        </label>
        <label className="block">
          <span className="mono-label block text-paper/55">Weight</span>
          <select className="field mt-1.5" value={el.fontWeight} onChange={(e) => set({ fontWeight: e.target.value as TextElement['fontWeight'] })}>
            <option value="normal">Normal</option>
            <option value="bold">Bold</option>
          </select>
        </label>
        <label className="block">
          <span className="mono-label block text-paper/55">Style</span>
          <select className="field mt-1.5" value={el.fontStyle} onChange={(e) => set({ fontStyle: e.target.value as TextElement['fontStyle'] })}>
            <option value="normal">Normal</option>
            <option value="italic">Italic</option>
          </select>
        </label>
        <label className="block">
          <span className="mono-label block text-paper/55">Size (mm)</span>
          <input type="number" className="field mt-1.5 font-mono tabular-nums" value={el.fontSize} step={0.1} min={0.5} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) set({ fontSize: n }); }} />
        </label>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <label className="block">
          <span className="mono-label block text-paper/55">Line height</span>
          <input type="number" className="field mt-1.5 font-mono tabular-nums" value={el.lineHeight} step={0.05} min={0.8} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) set({ lineHeight: n }); }} />
        </label>
        <label className="block">
          <span className="mono-label block text-paper/55">Align</span>
          <select className="field mt-1.5" value={el.align} onChange={(e) => set({ align: e.target.value as TextElement['align'] })}>
            <option value="left">Left</option>
            <option value="center">Centre</option>
            <option value="right">Right</option>
          </select>
        </label>
        <label className="block">
          <span className="mono-label block text-paper/55">Valign</span>
          <select className="field mt-1.5" value={el.valign} onChange={(e) => set({ valign: e.target.value as TextElement['valign'] })}>
            <option value="top">Top</option>
            <option value="middle">Middle</option>
            <option value="bottom">Bottom</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mono-label block text-paper/55">Colour</span>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              type="color"
              value={/^#([0-9a-f]{6})$/i.test(el.color) ? el.color : '#111111'}
              onChange={(e) => set({ color: e.target.value })}
              className="h-9 w-12 shrink-0 border border-line bg-ink p-0"
              aria-label="Text colour"
            />
            <input type="text" className="field font-mono text-xs" value={el.color} onChange={(e) => set({ color: e.target.value })} />
          </div>
        </label>
        <label className="block">
          <span className="mono-label block text-paper/55">Merge field</span>
          <select className="field mt-1.5" value={el.mergeField ?? ''} onChange={(e) => set({ mergeField: e.target.value || undefined })}>
            <option value="">— no binding —</option>
            {tokens.map((token) => (
              <option key={token} value={token}>
                {token}
              </option>
            ))}
          </select>
        </label>
      </div>

      {tokens.length ? (
        <div className="flex items-end gap-2">
          <label className="block flex-1">
            <span className="mono-label block text-paper/55">Insert variable</span>
            <select className="field mt-1.5" value={insertToken} onChange={(e) => setInsertToken(e.target.value)}>
              <option value="">Choose token…</option>
              {tokens.map((token) => (
                <option key={token} value={token}>
                  {token}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="secondary"
            className="mb-0.5"
            disabled={!insertToken}
            onClick={() => {
              if (insertToken) onInsertToken?.(insertToken);
            }}
          >
            Insert
          </Button>
        </div>
      ) : null}

      <label className="flex items-center gap-2 text-sm text-paper/70">
        <input type="checkbox" checked={el.uppercase} onChange={(e) => set({ uppercase: e.target.checked })} className="accent-[var(--color-signal)]" />
        <span className="mono-label">Uppercase output</span>
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mono-label block text-paper/55">Font size (mm)</span>
          <input type="number" className="field mt-1.5 font-mono tabular-nums" value={el.fontSize} step={0.1} min={0.5} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) set({ fontSize: n }); }} />
        </label>
        <label className="block">
          <span className="mono-label block text-paper/55">Opacity</span>
          <input type="range" min={0} max={1} step={0.05} value={el.opacity ?? 1} onChange={(e) => set({ opacity: Number(e.target.value) })} className="mt-2 w-full accent-[var(--color-signal)]" />
          <span className="mt-1 block font-mono text-xs text-paper/40">{Math.round((el.opacity ?? 1) * 100)}%</span>
        </label>
      </div>
    </div>
  );
}

function ColourFields({
  el,
  onChange,
  onCommit,
  kind,
  extra,
}: {
  el: DesignElement;
  onChange: (el: DesignElement) => void;
  onCommit: () => void;
  kind: 'rect' | 'ellipse';
  extra: Record<string, number>;
}) {
  const base = kind === 'rect' ? (el as RectElement) : (el as EllipseElement);
  const radius = kind === 'rect' ? Number((base as RectElement).radius) || 0 : 0;
  const ellipseW = kind === 'ellipse' ? Number((base as EllipseElement).w) || 0 : 0;
  const set = (patch: Record<string, string | number>) => {
    onChange({ ...el, ...patch } as DesignElement);
    onCommit();
  };
  const setNum = (key: string, n: number) => {
    set({ [key]: n } as Record<string, string | number>);
  };

  return (
    <div className="space-y-3 border-t border-line pt-4">
      <div className="grid grid-cols-2 gap-3">
        <ColourInput label="Fill" value={base.fill} onChange={(v) => set({ fill: v })} />
        <ColourInput label="Stroke" value={base.stroke} onChange={(v) => set({ stroke: v })} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Num
          label="Stroke width (mm)"
          value={Number(base.strokeWidth) || 0}
          min={0}
          step={0.1}
          onChange={(n) => setNum('strokeWidth', n)}
        />
        {kind === 'rect' ? (
          <Num
            label="Corner radius (mm)"
            value={radius}
            min={0}
            step={0.5}
            onChange={(n) => setNum('radius', n)}
          />
        ) : (
          <Num
            label="Ellipse width (mm)"
            value={ellipseW}
            min={1}
            step={0.5}
            onChange={(n) => setNum('w', n)}
          />
        )}
      </div>
    </div>
  );
}

function ColourInput({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  return (
    <label className="block">
      <span className="mono-label block text-paper/55 capitalize">{label}</span>
      <div className="mt-1.5 flex items-center gap-2">
        <input
          type="color"
          value={/^#([0-9a-f]{6})$/i.test(value) ? value : '#111111'}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-12 shrink-0 border border-line bg-ink p-0"
          aria-label={`${label} colour`}
        />
        <input type="text" className="field font-mono text-xs" value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
    </label>
  );
}

function DocInspector({ doc, tokens }: { doc: DesignDoc; tokens: string[] }) {
  const printable = doc.zones.find((z) => z.kind === 'printable');

  return (
    <div className="space-y-5">
      <p className="mono-label text-paper/45">Select an element to edit geometry, copy and typography.</p>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <span className="mono-label block text-paper/55">Trim</span>
          <p className="mt-1.5 font-mono text-sm text-paper/70">
            {doc.widthMm} × {doc.heightMm} mm
          </p>
        </div>
        <div>
          <span className="mono-label block text-paper/55">Background</span>
          <p className="mt-1.5 font-mono text-sm text-paper/70">{doc.background}</p>
        </div>
      </div>

      <div className="space-y-2 border-t border-line pt-4">
        <div className="flex justify-between font-mono text-xs text-paper/60">
          <span>Printable area</span>
          <span className="tabular-nums">
            {(printable?.w ?? doc.widthMm).toFixed(1)} × {(printable?.h ?? doc.heightMm).toFixed(1)} mm
          </span>
        </div>
        <div className="flex justify-between font-mono text-xs text-paper/60">
          <span>Elements</span>
          <span className="tabular-nums">{doc.elements.length}</span>
        </div>
      </div>

      {tokens.length ? (
        <div className="space-y-2 border-t border-line pt-4">
          <span className="mono-label block text-paper/55">Merge tokens in use</span>
          <div className="flex flex-wrap gap-2">
            {tokens.map((token) => (
              <code key={token} className="border border-line bg-ink px-2 py-1 font-mono text-xs text-signal">
                {token}
              </code>
            ))}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-paper/45">Tokens come from variable data supplied at checkout.</p>
        </div>
      ) : null}
    </div>
  );
}

export function Inspector(props: InspectorProps) {
  const { doc, element, tokens, onChange, onCommit, onDelete, onDuplicate } = props;
  const selected = element;

  return (
    <div className="min-h-full">
      <PanelTitle>
        <span>{selected ? `${selected.kind === 'text' ? 'Text' : selected.kind} — inspector` : 'Artwork'}</span>
        <span className="font-mono normal-case tracking-normal">{doc.elements.length} elements</span>
      </PanelTitle>

      <div className="p-4">
        {selected ? (
          <ElementInspectorInner
            key={selected.id}
            element={selected}
            tokens={tokens}
            onChange={onChange}
            onCommit={onCommit}
            onDelete={onDelete}
            onDuplicate={onDuplicate}
          />
        ) : (
          <DocInspector doc={doc} tokens={tokens} />
        )}
      </div>
    </div>
  );
}

function ElementInspectorInner({ element, tokens, onChange, onCommit, onDelete, onDuplicate }: Omit<InspectorProps, 'doc'> & { element: DesignElement }) {
  const set = (patch: Partial<DesignElement>) => {
    onChange({ ...element, ...patch } as DesignElement);
    onCommit();
  };

  const textEl = element.kind === 'text' ? (element as TextElement) : null;
  const rectEl = element.kind === 'rect' ? (element as RectElement) : null;
  const ellipseEl = element.kind === 'ellipse' ? (element as EllipseElement) : null;

  return (
    <div className="space-y-4">
      <GeometryFields el={element} onChange={onChange} onCommit={onCommit} />

      {textEl ? <TextFields el={textEl} tokens={tokens} onChange={onChange} onCommit={onCommit} /> : null}

      {rectEl ? (
        <ColourFields el={element} onChange={onChange} onCommit={onCommit} kind="rect" extra={{ radius: rectEl.radius }} />
      ) : null}
      {ellipseEl ? (
        <ColourFields el={element} onChange={onChange} onCommit={onCommit} kind="ellipse" extra={{ strokeWidth: ellipseEl.strokeWidth }} />
      ) : null}

      <div className="border-t border-line pt-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onDuplicate(element.id)}
            className="mono-label flex-1 border border-line px-3 py-2 text-paper/60 transition-colors hover:border-paper/40 hover:text-paper"
          >
            Duplicate
          </button>
          <button
            type="button"
            onClick={() => onDelete(element.id)}
            className="mono-label flex-1 border border-danger/40 px-3 py-2 text-danger transition-colors hover:bg-danger/10"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
