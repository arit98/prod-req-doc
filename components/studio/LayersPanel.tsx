'use client';

import type { DesignDoc, DesignElement } from '@/lib/design/types';
import { PanelTitle } from '@/components/ui/primitives';
import type { InspectorProps } from './Inspector';

/**
 * Left rail: add new elements, then browse the layers list.
 *
 * Layers are listed top-most-first (reverse document order) because that is
 * the order the press renders them in — later elements sit on top.
 */
export interface LayersPanelProps extends Pick<InspectorProps, 'doc'> {
  selectedId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onMoveLayer: (id: string, dir: -1 | 1) => void;
  onAddElement: (el: DesignElement) => void;
  onAddImage: () => void;
}

const KIND_LABEL: Record<DesignElement['kind'], string> = {
  text: 'Text',
  image: 'Image',
  rect: 'Rect',
  ellipse: 'Ellipse',
};

export function LayersPanel({ doc, selectedId, onSelect, onDelete, onDuplicate, onMoveLayer, onAddElement, onAddImage }: LayersPanelProps) {
  const printable = doc.zones.find((z) => z.kind === 'printable');

  const add = (kind: DesignElement['kind']) => {
    const centre = printable ?? { x: 0, y: 0, w: doc.widthMm, h: doc.heightMm };
    const base = {
      id: `el-${Math.random().toString(36).slice(2, 10)}`,
      x: centre.x + centre.w / 2 - 5,
      y: centre.y + centre.h / 2 - 5,
      w: 10,
      h: 10,
      rotation: 0,
      opacity: 1,
      locked: false,
    };
    const el: DesignElement =
      kind === 'text'
        ? ({
            ...base,
            kind: 'text',
            text: '{{number}}',
            fontFamily: 'sans',
            fontWeight: 'bold',
            fontStyle: 'normal',
            fontSize: 5,
            lineHeight: 1.1,
            align: 'center',
            valign: 'middle',
            color: '#111111',
            uppercase: false,
          } as DesignElement)
        : kind === 'rect'
          ? ({
              ...base,
              kind: 'rect',
              fill: '#111111',
              stroke: 'transparent',
              strokeWidth: 0,
              radius: 0,
            } as DesignElement)
          : ({
              ...base,
              kind: 'ellipse',
              fill: '#111111',
              stroke: 'transparent',
              strokeWidth: 0,
            } as DesignElement);
    onAddElement(el);
  };

  return (
    <aside className="border-r border-line bg-ink-2 lg:w-56 lg:shrink-0">
      <PanelTitle>
        <span>Add</span>
        <span className="font-mono normal-case tracking-normal">layers</span>
      </PanelTitle>
      <div className="flex flex-wrap gap-2 border-b border-line p-3">
        <button type="button" onClick={() => add('text')} className="mono-label flex-1 border border-line px-2 py-1.5 text-paper/60 transition-colors hover:border-paper/40 hover:text-paper">
          Text
        </button>
        <button type="button" onClick={() => add('rect')} className="mono-label flex-1 border border-line px-2 py-1.5 text-paper/60 transition-colors hover:border-paper/40 hover:text-paper">
          Rect
        </button>
        <button type="button" onClick={() => add('ellipse')} className="mono-label flex-1 border border-line px-2 py-1.5 text-paper/60 transition-colors hover:border-paper/40 hover:text-paper">
          Ellipse
        </button>
        <button type="button" onClick={onAddImage} className="mono-label flex-1 border border-line px-2 py-1.5 text-paper/60 transition-colors hover:border-paper/40 hover:text-paper">
          Image
        </button>
      </div>

      <ul className="max-h-[60vh] overflow-auto lg:max-h-none lg:flex-1">
        {doc.elements.length ? (
          [...doc.elements].reverse().map((el) => (
            <li
              key={el.id}
              className={`group flex items-center gap-2 border-b border-line-soft px-3 py-2 transition-colors ${
                el.id === selectedId ? 'bg-signal/5' : 'hover:bg-ink-3/50'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelect(el.id)}
                className="min-w-0 flex-1 text-left"
                aria-label={`Select ${KIND_LABEL[el.kind]}`}
              >
                <span className="mono-label block truncate text-paper/70">{KIND_LABEL[el.kind].toLowerCase()}</span>
                {el.kind === 'text' ? (
                  <span className="mt-0.5 block truncate font-mono text-[0.65rem] text-paper/40">{el.text.slice(0, 18) || '—'}</span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => onMoveLayer(el.id, -1)}
                className="mono-label px-1 text-paper/40 hover:text-paper"
                aria-label={`Move ${KIND_LABEL[el.kind]} up`}
              >
                ↑
              </button>
              <button
                type="button"
                onClick={() => onMoveLayer(el.id, 1)}
                className="mono-label px-1 text-paper/40 hover:text-paper"
                aria-label={`Move ${KIND_LABEL[el.kind]} down`}
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() => onDuplicate(el.id)}
                className="mono-label px-1 text-paper/40 hover:text-paper"
                aria-label={`Duplicate ${KIND_LABEL[el.kind]}`}
              >
                ⧉
              </button>
              <button
                type="button"
                onClick={() => onDelete(el.id)}
                className="mono-label px-1 text-paper/40 hover:text-danger"
                aria-label={`Delete ${KIND_LABEL[el.kind]}`}
              >
                ✕
              </button>
            </li>
          ))
        ) : (
          <li className="px-3 py-6 text-center font-mono text-xs text-paper/35">No artwork yet — add an element.</li>
        )}
      </ul>
    </aside>
  );
}
