import { z } from 'zod';
import { getSessionUser } from '@/lib/auth/session';
import { getReadyDb } from '@/lib/db/bootstrap';
import type { ArtifactRow, OrderItemRow, OrderRow, ProofRow, StatusEventRow } from '@/lib/db/types';
import { badRequest, forbidden, json, notFound, readJson, unauthorized, zodDetails } from '@/lib/http';
import { decideProof, getOrder, getOrderItems, OrderError, reorder } from '@/lib/orders/service';

type Ctx = { params: Promise<{ id: string }> };

/** Full order payload shared by the customer view and the admin console. */
async function loadOrder(orderId: string, viewer: { id: string; role: string }) {
  const db = await getReadyDb();
  const order = await getOrder(db, orderId);
  if (!order) return { db, error: notFound('Order not found.') };
  if (order.user_id !== viewer.id && viewer.role !== 'admin') {
    return { db, error: forbidden('That order belongs to another account.') };
  }

  const items = await getOrderItems(db, orderId);
  const proofs: Record<string, ProofRow[]> = {};
  for (const item of items) {
    const { rows } = await db.query<ProofRow>(
      `select * from proofs where order_item_id = $1 order by version desc`,
      [item.id],
    );
    proofs[item.id] = rows;
  }

  const { rows: events } = await db.query<StatusEventRow>(
    `select * from status_events where order_id = $1 order by created_at asc`,
    [orderId],
  );
  const { rows: artifacts } = await db.query<ArtifactRow>(
    `select id, order_id, order_item_id, kind, filename, mime_type, byte_size, encoding, checksum, created_at, '' as content
       from artifacts where order_id = $1 order by kind, created_at`,
    [orderId],
  );
  const { rows: customerRows } = await db.query<{
    id: string;
    email: string;
    full_name: string;
    company: string | null;
  }>(`select id, email, full_name, company from users where id = $1`, [order.user_id]);

  return { db, order, items, proofs, events, artifacts, customer: customerRows[0] ?? null, error: null };
}

export async function GET(_request: Request, { params }: Ctx) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;

  const loaded = await loadOrder(id, user);
  if (loaded.error) return loaded.error;

  return json({
    order: loaded.order,
    items: loaded.items,
    proofs: loaded.proofs,
    events: loaded.events,
    artifacts: loaded.artifacts,
    customer: loaded.customer,
    viewer: { id: user.id, role: user.role },
  });
}

const decisionSchema = z.object({
  action: z.enum(['approve', 'reject', 'resubmit', 'appeal']),
  note: z.string().trim().max(600).optional(),
});

/**
 * Customer proof decision.
 *
 * `approve` releases the order and generates the production file set;
 * `reject` leaves it queued for another revision; `resubmit` cuts a new proof
 * version from the current artwork.
 */
export async function POST(request: Request, { params }: Ctx) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;

  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = decisionSchema.safeParse(parsed.body);
  if (!body.success) return badRequest('Invalid proof decision.', zodDetails(body.error));

  const db = await getReadyDb();

  try {
    if (body.data.action === 'appeal') {
      const note = body.data.note?.trim();
      if (!note) return badRequest('Please enter an appeal message for the admin.');

      const { rows } = await db.query<{ id: string; status: string }>(
        `select id, status from orders where id = $1 and user_id = $2`,
        [id, user.id],
      );
      const order = rows[0];
      if (!order) return badRequest('Order not found.');
      if (order.status !== 'on_hold' && order.status !== 'cancelled') {
        return badRequest('Appeals are only available for on-hold or cancelled orders.');
      }

      await db.query(
        `update orders set status = 'awaiting_approval', updated_at = now() where id = $1`,
        [id],
      );
      await db.query(
        `insert into order_events (order_id, actor_id, from_status, to_status, note)
         values ($1, $2, $3, 'awaiting_approval', $4)`,
        [id, user.id, order.status, `Customer appeal: ${note}`],
      );
      return json({ orderId: id, status: 'awaiting_approval', action: 'appeal' });
    }

    if (body.data.action === 'resubmit') {
      const { rows } = await db.query<{ design_id: string | null; order_id: string }>(
        `select oi.design_id, oi.order_id from order_items oi
           join orders o on o.id = oi.order_id
          where oi.order_id = $1 and o.user_id = $2
          order by oi.created_at limit 1`,
        [id, user.id],
      );
      const item = rows[0];
      if (!item?.design_id) return badRequest('No editable artwork is attached to this order.');

      const { supersedeProofForDesign } = await import('@/lib/orders/service');
      const proofId = await supersedeProofForDesign(db, item.design_id);
      if (!proofId) return badRequest('There is no proof awaiting approval on this order.');
      return json({ proofId, action: 'resubmit' });
    }

    const result = await decideProof(db, id, user.id, {
      action: body.data.action,
      note: body.data.note ?? null,
    });
    return json({ ...result, action: body.data.action });
  } catch (err) {
    if (err instanceof OrderError) {
      return err.status === 403 ? forbidden(err.message) : badRequest(err.message);
    }
    console.error('[orders] proof decision failed:', err);
    return badRequest('Could not record that decision.');
  }
}

const reorderSchema = z.object({});

/** One-click reorder: copies the artwork and re-prices at today's rates. */
export async function PUT(request: Request, { params }: Ctx) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;

  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;
  reorderSchema.safeParse(parsed.body); // body is optional/ignored

  try {
    const created = await reorder(await getReadyDb(), id, user.id);
    return json(created, { status: 201 });
  } catch (err) {
    if (err instanceof OrderError) {
      return err.status === 403 ? forbidden(err.message) : badRequest(err.message);
    }
    console.error('[orders] reorder failed:', err);
    return badRequest('Could not create the reorder.');
  }
}

/** Type re-export so consumers can import the row shapes from one place. */
export type { OrderRow, OrderItemRow };
