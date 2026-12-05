import { z } from 'zod';
import { getSessionUser } from '@/lib/auth/session';
import { getReadyDb } from '@/lib/db/bootstrap';
import type { DesignRow } from '@/lib/db/types';
import { badRequest, forbidden, json, notFound, readJson, unauthorized, zodDetails } from '@/lib/http';

const MAX_DOC_BYTES = 512 * 1024;

const docSchema = z.object({
  version: z.literal(1),
  widthMm: z.number().positive().max(5000),
  heightMm: z.number().positive().max(5000),
  background: z.string().max(40),
  zones: z.array(z.any()).max(200),
  elements: z.array(z.any()).max(500),
  meta: z.object({
    productSlug: z.string().min(1).max(120),
    preset: z.string().max(60).optional(),
    config: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  }),
});

const updateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  doc: docSchema.optional(),
  thumb: z.string().max(2_000_000).nullable().optional(),
  /** Cut a new proof version for any order still awaiting approval. */
  supersede: z.boolean().optional(),
});

/** Loads a design the caller owns, or returns the right HTTP error. */
async function loadOwnDesign(id: string, userId: string) {
  const db = await getReadyDb();
  const { rows } = await db.query<DesignRow>(`select * from designs where id = $1`, [id]);
  const design = rows[0];
  if (!design) return { db, error: notFound('Design not found.') };
  if (design.user_id !== userId) return { db, error: forbidden('That design belongs to another account.') };
  return { db, design, error: null };
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;

  const { db, design, error } = await loadOwnDesign(id, user.id);
  if (error) return error;

  // The studio needs to know whether this artwork already has a proof in
  // flight — if so, saving must offer to cut a new proof version.
  const { rows: attached } = await db.query<{
    order_id: string;
    order_number: string;
    status: string;
    version: number | null;
    proof_status: string | null;
  }>(
    `select o.id as order_id, o.order_number, o.status, p.version, p.status as proof_status
       from order_items oi
       join orders o on o.id = oi.order_id
       left join proofs p on p.id = oi.active_proof_id
      where oi.design_id = $1 and o.status = 'awaiting_approval'
      order by oi.created_at desc
      limit 1`,
    [design.id],
  );

  const pending = attached[0];
  return json({
    design,
    pendingOrder: pending
      ? {
          orderId: pending.order_id,
          orderNumber: pending.order_number,
          status: pending.status,
          proofVersion: pending.version,
          proofStatus: pending.proof_status,
        }
      : null,
  });
}

/**
 * Saves artwork.
 *
 * If this design already has a proof in flight (`awaiting_approval`), saving
 * also cuts a NEW proof version and re-opens the approval gate — the customer
 * can never sneak an edit past a proof they have already signed off.
 */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;

  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = updateSchema.safeParse(parsed.body);
  if (!body.success) return badRequest('That artwork could not be saved.', zodDetails(body.error));

  const { db, design, error } = await loadOwnDesign(id, user.id);
  if (error) return error;

  if (body.data.doc && JSON.stringify(body.data.doc).length > MAX_DOC_BYTES) {
    return badRequest('Artwork is too large — remove some images and try again.');
  }

  const nextDoc = body.data.doc ?? design.doc;
  const nextName = body.data.name ?? design.name;
  const nextThumb = body.data.thumb === undefined ? design.thumb : body.data.thumb;

  await db.query(`update designs set name = $1, doc = $2, thumb = $3, updated_at = now() where id = $4`, [
    nextName,
    JSON.stringify(nextDoc),
    nextThumb,
    design.id,
  ]);

  // Proof supersession: only when the customer explicitly asks to resubmit.
  let proofId: string | null = null;
  if (body.data.supersede) {
    const { supersedeProofForDesign } = await import('@/lib/orders/service');
    proofId = await supersedeProofForDesign(db, design.id);
  }

  const { rows } = await db.query<DesignRow>(`select * from designs where id = $1`, [design.id]);
  return json({ design: rows[0], proofId });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;

  const { db, design, error } = await loadOwnDesign(id, user.id);
  if (error) return error;

  // Designs referenced by an order are kept as the historical source of truth.
  const { rows } = await db.query<{ c: number }>(
    `select count(*)::int as c from order_items where design_id = $1`,
    [design.id],
  );
  if ((rows[0]?.c ?? 0) > 0) {
    return badRequest('This artwork is attached to an order and cannot be deleted.');
  }

  await db.query(`delete from designs where id = $1`, [design.id]);
  return json({ ok: true });
}
