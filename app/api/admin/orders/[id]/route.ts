import { z } from 'zod';
import { getSessionUser } from '@/lib/auth/session';
import { getReadyDb } from '@/lib/db/bootstrap';
import type { OrderRow } from '@/lib/db/types';
import { badRequest, forbidden, json, notFound, readJson, unauthorized, zodDetails } from '@/lib/http';
import { generateArtifacts, OrderError, transitionOrder } from '@/lib/orders/service';

type Ctx = { params: Promise<{ id: string }> };

async function requireAdmin(): Promise<
  { user: { id: string; role: string }; error?: undefined } | { user?: undefined; error: Response }
> {
  const user = await getSessionUser();
  if (!user) return { error: unauthorized() };
  if (user.role !== 'admin') return { error: forbidden('Admin access required.') };
  return { user };
}

const schema = z.object({
  status: z.enum([
    'awaiting_approval',
    'approved',
    'queued',
    'in_production',
    'finishing',
    'quality_check',
    'ready_to_ship',
    'shipped',
    'completed',
    'on_hold',
    'cancelled',
  ]),
  note: z.string().trim().max(600).optional(),
});

/** Move an order through the production pipeline. */
export async function POST(request: Request, { params }: Ctx) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const { id } = await params;

  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = schema.safeParse(parsed.body);
  if (!body.success) return badRequest('Invalid status.', zodDetails(body.error));

  try {
    const order = await transitionOrder(
      await getReadyDb(),
      id,
      body.data.status,
      { id: guard.user.id, role: 'admin' },
      body.data.note ?? null,
    );
    return json({ order });
  } catch (err) {
    if (err instanceof OrderError) {
      return err.status === 404 ? notFound(err.message) : badRequest(err.message);
    }
    console.error('[admin] transition failed:', err);
    return badRequest('Could not update the order.');
  }
}

/** Re-generate the production file set for an order. */
export async function PUT(_request: Request, { params }: Ctx) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const { id } = await params;

  try {
    await generateArtifacts(await getReadyDb(), id, guard.user.id);
    return json({ ok: true });
  } catch (err) {
    if (err instanceof OrderError) return notFound(err.message);
    console.error('[admin] regenerate failed:', err);
    return badRequest('Could not regenerate the files.');
  }
}

/** Read a single order as an admin (used by the console detail panel). */
export async function GET(_request: Request, { params }: Ctx) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const { id } = await params;

  const db = await getReadyDb();
  const { rows } = await db.query<OrderRow>(`select * from orders where id = $1`, [id]);
  if (!rows[0]) return notFound('Order not found.');
  return json({ order: rows[0] });
}
