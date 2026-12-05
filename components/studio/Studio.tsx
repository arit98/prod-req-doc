'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CanvasStage, type Handle } from '@/components/studio/CanvasStage';
import { Inspector, type InspectorProps } from '@/components/studio/Inspector';
import { LayersPanel } from '@/components/studio/LayersPanel';
import { Button } from '@/components/ui/primitives';
import { buildPrintPdfBase64 } from '@/lib/export/pdf';
import { getProduct } from '@/lib/catalog/products';
import { renderProofPng } from '@/lib/design/render';
import { usedMergeFields, type DesignDoc, type DesignElement } from '@/lib/design/types';
import type { DesignRow, PublicUser } from '@/lib/db/types';

/**
 * In-browser designer — the third pillar of the platform.
 *
 * The studio owns the whole authoring loop in one component:
 *   load design → edit with constrained canvas → save → proof-gate → export
 *
 * History, saving, downloads and the right-hand inspector are all orchestrated
 * here so the canvas, the layers list and the inspector can never drift apart.
 */

const BASE_PX_PER_MM = 96 / 25.4;

export function Studio({ designId }: { designId: string }) {
  const router = useRouter();
  const [design, setDesign] = useState<DesignRow | null>(null);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [doc, setDoc] = useState<DesignDoc | null>(null);
  const [name, setName] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [past, setPast] = useState<DesignDoc[]>([]);
  const [future, setFuture] = useState<DesignDoc[]>([]);
  const [saveState, setSaveState] = useState<'loading' | 'saved' | 'dirty' | 'saving' | 'error'>('loading');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pendingOrder, setPendingOrder] = useState<{ orderId: string; orderNumber: string; status: string; proofVersion: number; proofStatus: string } | null>(null);
  const [showGuides, setShowGuides] = useState(true);
  const [pxPerMm, setPxPerMm] = useState(BASE_PX_PER_MM);
  const [previewRow, setPreviewRow] = useState<Record<string, string> | null>(null);
  const [insertToken, setInsertToken] = useState('');
  const [saving, setSaving] = useState(false);
  const [ordering, setOrdering] = useState(false);

  const docRef = useRef<DesignDoc | null>(null);
  docRef.current = doc;
  const savedJsonRef = useRef<string>('{}');

  const stageOuterRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /* ------------------------------ load design --------------------------- */
  useEffect(() => {
    let cancelled = false;
    async function load() {
      const meRes = await fetch('/api/auth/me');
      const meData = (await meRes.json().catch(() => ({}))) as { user?: PublicUser };
      if (cancelled) return;
      if (!meRes.ok || !meData.user) {
        router.replace(`/login?next=${encodeURIComponent(`/studio/${designId}`)}`);
        return;
      }
      setUser(meData.user);
      const res = await fetch(`/api/designs/${designId}`);
      const data = (await res.json().catch(() => ({}))) as { design?: DesignRow; pendingOrder?: unknown };
      if (!res.ok || !data.design) {
        router.replace('/account/designs');
        return;
      }
      const designDoc = data.design.doc as DesignDoc;
      if (cancelled) return;
      setDesign(data.design);
      setDoc(designDoc);
      setName(data.design.name);
      docRef.current = designDoc;
      savedJsonRef.current = JSON.stringify(designDoc);
      setPendingOrder((data.pendingOrder as { orderId: string; orderNumber: string; status: string; proofVersion: number; proofStatus: string }) ?? null);
      setSaveState('saved');
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [designId, router]);

  /* ------------------------------ derived doc -------------------------- */
  const tokens = useMemo(() => (doc ? usedMergeFields(doc) : []), [doc]);
  const product = useMemo(() => (doc ? getProduct(String(doc.meta?.productSlug ?? '')) : null), [doc]);
  const usedTokens = useMemo(() => tokens, [tokens]);

  const selected = useMemo(() => doc?.elements.find((el) => el.id === selectedId) ?? null, [doc, selectedId]);

  const sampleRow = useMemo(() => {
    const row: Record<string, string> = {};
    for (const token of tokens) {
      row[token] = product?.mergeFields?.find((f) => f.key === token)?.example ?? token.toUpperCase();
    }
    return tokens.length ? row : null;
  }, [tokens, product]);

  /* -------------------------------- history ----------------------------- */
  const pushHistory = useCallback(() => {
    const current = docRef.current;
    if (!current) return;
    setPast((p) => [...p.slice(-49), current]);
    setFuture([]);
  }, []);

  const undo = useCallback(() => {
    setPast((p) => {
      const next = [...p];
      const previous = next.pop();
      if (!previous) return p;
      setFuture((f) => [docRef.current as DesignDoc, ...f]);
      setDoc(previous);
      return next;
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((f) => {
      const [next, ...rest] = f;
      if (!next) return f;
      setPast((p) => [...p.slice(-49), docRef.current as DesignDoc]);
      setDoc(next);
      setFuture(rest);
      return rest;
    });
  }, []);

  /* ------------------------------ mutations ----------------------------- */
  const updateElement = useCallback((next: DesignElement) => {
    const current = docRef.current;
    if (!current) return;
    setDoc({ ...current, elements: current.elements.map((e) => (e.id === next.id ? next : e)) });
  }, []);

  const commitElement = useCallback(
    (el: DesignElement) => {
      pushHistory();
      updateElement(el);
    },
    [pushHistory, updateElement],
  );

  const deleteElement = useCallback(
    (id: string) => {
      const current = docRef.current;
      if (!current) return;
      pushHistory();
      setDoc({ ...current, elements: current.elements.filter((e) => e.id !== id) });
      if (selectedId === id) setSelectedId(null);
    },
    [pushHistory, selectedId],
  );

  const duplicateElement = useCallback(
    (id: string) => {
      const current = docRef.current;
      const source = current?.elements.find((e) => e.id === id);
      if (!current || !source) return;
      pushHistory();
      const copy: DesignElement = { ...source, id: `el-${Math.random().toString(36).slice(2, 10)}`, x: source.x + 2, y: source.y + 2 } as DesignElement;
      const idx = current.elements.findIndex((e) => e.id === id);
      const elements = [...current.elements];
      elements.splice(idx + 1, 0, copy);
      setDoc({ ...current, elements });
    },
    [pushHistory],
  );

  const moveLayer = useCallback(
    (id: string, dir: -1 | 1) => {
      const current = docRef.current;
      if (!current) return;
      const idx = current.elements.findIndex((e) => e.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= current.elements.length) return;
      pushHistory();
      const elements = [...current.elements];
      [elements[idx], elements[target]] = [elements[target], elements[idx]];
      setDoc({ ...current, elements });
    },
    [pushHistory],
  );

  const addElement = useCallback(
    (el: DesignElement) => {
      const current = docRef.current;
      if (!current) return;
      pushHistory();
      setDoc({ ...current, elements: [...current.elements, el] });
      setSelectedId(el.id);
    },
    [pushHistory],
  );

  const patchDoc = useCallback(
    (patch: Partial<DesignDoc>) => {
      const current = docRef.current;
      if (!current) return;
      pushHistory();
      setDoc({ ...current, ...patch });
    },
    [pushHistory],
  );

  /* ------------------------------ save flow ----------------------------- */
  const save = useCallback(
    async (opts: { supersede?: boolean } = {}) => {
      const current = docRef.current;
      if (!current || !design) return;
      setSaving(true);
      setSaveError(null);
      try {
        const res = await fetch(`/api/designs/${design.id}`, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name, doc: current, supersede: opts.supersede ?? false }),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          setSaveState('error');
          setSaveError(data.error ?? 'Could not save the artwork.');
          return false;
        }
        setDesign((d) => (d ? { ...d, doc: current, name, updated_at: new Date().toISOString() } : d));
        savedJsonRef.current = JSON.stringify(current);
        setSaveState('saved');
        if (opts.supersede && pendingOrder) {
          setPendingOrder((p) => (p ? { ...p, proofVersion: (p.proofVersion ?? 0) + 1, proofStatus: 'pending' } : p));
        }
        return true;
      } catch {
        setSaveState('error');
        setSaveError('Network error — the artwork is still in your browser.');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [design, name, pendingOrder],
  );

  const saveAndResubmit = useCallback(async () => {
    const ok = await save({ supersede: true });
    return ok;
  }, [save]);

  /* ------------------------------ downloads ----------------------------- */
  const downloadPng = useCallback(async () => {
    const current = docRef.current;
    if (!current) return;
    const dataUrl = await renderProofPng(current, { row: previewRow, showGuides: false });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `digital-heroes-proof-${current.widthMm}x${current.heightMm}mm.png`;
    a.click();
  }, [previewRow]);

  const downloadPdf = useCallback(async () => {
    const current = docRef.current;
    if (!current) return;
    const base64 = await buildPrintPdfBase64(current, { title: `Digital Heroes ${designId}` });
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `digital-heroes-${current.widthMm}x${current.heightMm}mm.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }, [designId]);

  /* ------------------------------ add image ----------------------------- */
  const addImage = useCallback(
    async (file: File) => {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) return resolve(String(reader.result));
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.85));
          };
          img.onerror = () => reject(new Error('Image failed to load.'));
          img.src = String(reader.result);
        };
        reader.onerror = () => reject(new Error('Could not read that file.'));
        reader.readAsDataURL(file);
      });

      const current = docRef.current;
      const printable = current?.zones.find((z) => z.kind === 'printable') ?? { x: 0, y: 0, w: current?.widthMm ?? 100, h: current?.heightMm ?? 100 };
      const el: DesignElement = {
        id: `el-${Math.random().toString(36).slice(2, 10)}`,
        kind: 'image',
        x: printable.x + printable.w / 2 - 5,
        y: printable.y + printable.h / 2 - 5,
        w: 10,
        h: 10,
        rotation: 0,
        opacity: 1,
        locked: false,
        src: dataUrl,
        fit: 'contain',
      };
      addElement(el);
    },
    [addElement],
  );

  /* ---------------------------- keyboard ------------------------------- */
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      const mod = e.metaKey || e.ctrlKey;

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void save();
        return;
      }
      if (typing) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedId) {
          e.preventDefault();
          deleteElement(selectedId);
        }
        return;
      }
      if (e.key === 'Escape') {
        setSelectedId(null);
        return;
      }
      if (e.key.startsWith('Arrow') && selectedId) {
        e.preventDefault();
        const current = docRef.current;
        const el = current?.elements.find((x) => x.id === selectedId);
        if (!current || !el) return;
        const step = e.shiftKey ? 5 : 1;
        const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : -1;
        pushHistory();
        const next = { ...el, x: Math.round((el.x + dir * step) * 100) / 100, y: Math.round((el.y + dir * step) * 100) / 100 } as DesignElement;
        updateElement(next);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleteElement, redo, save, selectedId, undo, updateElement, pushHistory]);

  /* -------------------------------- render ------------------------------ */
  const inspectorProps: InspectorProps = {
    doc: doc as DesignDoc,
    element: selected,
    tokens: usedTokens,
    onChange: updateElement,
    onCommit: () => {
      const current = docRef.current;
      if (current) pushHistory();
    },
    onDelete: deleteElement,
    onDuplicate: duplicateElement,
  };

  if (saveState === 'loading' || !doc) {
    return <div className="flex min-h-screen items-center justify-center bg-ink font-mono text-xs text-paper/50">Loading artwork…</div>;
  }

  const elementById = (id: string): DesignElement | null => doc?.elements.find((e) => e.id === id) ?? null;

  return (
    <div className="flex min-h-screen flex-col bg-ink">
      {/* ------------------------------- top bar ---------------------------- */}
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-ink-2 px-3 sm:px-4">
        <Button variant="ghost" className="!px-2 !py-1" onClick={() => router.push(pendingOrder ? `/account/orders/${pendingOrder.orderId}` : '/account/designs')} aria-label="Back">
          ←
        </Button>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Design name"
          className="field max-w-[16rem] px-2 py-1.5 font-mono text-xs sm:max-w-xs"
        />
        <span className="mono-label hidden text-paper/40 md:inline">/ {String(doc.meta?.productSlug ?? '')}</span>

        <div className="ml-auto flex items-center gap-2">
          {pendingOrder ? (
            <span className="mono-label hidden border border-warn/40 bg-warn/10 px-2 py-1 text-warn lg:inline" title={pendingOrder.orderNumber}>
              proof v{pendingOrder.proofVersion} · {pendingOrder.proofStatus}
            </span>
          ) : null}

          <button
            type="button"
            onClick={() => void save()}
            disabled={saveState === 'saving'}
            className="mono-label border border-line px-3 py-1.5 text-paper/70 transition-colors hover:border-paper/40 hover:text-paper disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saveState === 'saving' ? 'Saving…' : saveState === 'dirty' ? 'Unsaved changes' : saveState === 'error' ? 'Save failed' : 'Save'}
          </button>
          <Button
            onClick={() => void saveAndResubmit()}
            disabled={saveState === 'saving' || saveState === 'error'}
            title={pendingOrder ? 'Cut a new proof version and re-open the approval gate' : 'Save the artwork and cut a first proof version'}
            className="!px-3 !py-1.5"
          >
            {saveState === 'saving' ? 'Saving…' : pendingOrder ? 'Save & resubmit proof' : 'Save & new proof'}
          </Button>

          <button type="button" onClick={() => setShowGuides((v) => !v)} className="mono-label border border-line px-2 py-1.5 text-paper/60 transition-colors hover:border-paper/40 hover:text-paper">
            {showGuides ? 'Hide zones' : 'Show zones'}
          </button>

          <button type="button" onClick={undo} disabled={!past.length} className="mono-label border border-line px-2 py-1.5 text-paper/60 transition-colors hover:border-paper/40 hover:text-paper disabled:cursor-not-allowed disabled:opacity-30" aria-label="Undo">
            ↶
          </button>
          <button type="button" onClick={redo} disabled={!future.length} className="mono-label border border-line px-2 py-1.5 text-paper/60 transition-colors hover:border-paper/40 hover:text-paper disabled:cursor-not-allowed disabled:opacity-30" aria-label="Redo">
            ↷
          </button>

          <select
            aria-label="Zoom"
            value={Math.round(pxPerMm / (BASE_PX_PER_MM) * 100)}
            onChange={(e) => setPxPerMm(Number(e.target.value) / 100 * BASE_PX_PER_MM)}
            className="field w-20 px-2 py-1.5 font-mono text-xs"
          >
            <option value="50">50%</option>
            <option value="75">75%</option>
            <option value="100">100%</option>
            <option value="150">150%</option>
            <option value="200">200%</option>
          </select>

          <button type="button" onClick={() => void downloadPng()} className="mono-label border border-line px-2 py-1.5 text-paper/60 transition-colors hover:border-paper/40 hover:text-paper" title="Download proof PNG">
            PNG
          </button>
          <button type="button" onClick={() => void downloadPdf()} className="mono-label border border-line px-2 py-1.5 text-paper/60 transition-colors hover:border-paper/40 hover:text-paper" title="Download production PDF">
            PDF
          </button>

          <Button
            disabled={ordering}
            onClick={async () => {
              setOrdering(true);
              try {
                const ok = await save();
                if (!ok) return;
                router.push(`/checkout?design=${designId}`);
              } finally {
                setOrdering(false);
              }
            }}
            className="!px-3 !py-1.5"
          >
            {ordering ? 'Saving…' : 'Order proof →'}
          </Button>
        </div>
      </header>

      {saveError ? <div className="border-b border-danger/40 bg-danger/10 px-4 py-2 font-mono text-xs text-danger">{saveError}</div> : null}

      {/* ------------------------------ workspace --------------------------- */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <LayersPanel
          doc={doc}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onDelete={deleteElement}
          onDuplicate={duplicateElement}
          onMoveLayer={moveLayer}
          onAddElement={addElement}
          onAddImage={() => fileInputRef.current?.click()}
        />

        <main ref={stageOuterRef} className="grid-paper relative min-h-[60vh] flex-1 overflow-auto p-6 lg:min-h-0 lg:flex-[1_1_auto]">
          <div className="mx-auto" style={{ width: doc.widthMm * pxPerMm, height: doc.heightMm * pxPerMm }}>
            <CanvasStage
              doc={doc}
              pxPerMm={pxPerMm}
              showGuides={showGuides}
              selectedId={selectedId}
              row={sampleRow}
              onSelect={setSelectedId}
              onGestureStart={pushHistory}
              onElementChange={updateElement}
              onGestureEnd={() => setSaveState((s) => (s === 'saved' ? 'saved' : 'dirty'))}
            />
          </div>
        </main>

        <aside className="border-l border-line bg-ink-2 lg:w-72 lg:shrink-0">
          <Inspector
            doc={doc}
            element={selected}
            tokens={usedTokens}
            onChange={updateElement}
            onCommit={() => {
              const current = docRef.current;
              if (current) pushHistory();
            }}
            onDelete={deleteElement}
            onDuplicate={duplicateElement}
            onInsertToken={(token) => {
              const current = docRef.current;
              const el = current?.elements.find((e) => e.id === selectedId);
              if (!current || !el || el.kind !== 'text') return;
              pushHistory();
              updateElement({ ...el, text: `${el.text}${el.text.endsWith(' ') || el.text === '' ? '' : ' '}${token}` });
            }}
          />
        </aside>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (file) void addImage(file);
          e.target.value = '';
        }}
      />
    </div>
  );
}
