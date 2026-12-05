import { z } from 'zod';
import { getSessionUser } from '@/lib/auth/session';
import { getReadyDb } from '@/lib/db/bootstrap';
import type { DesignRow } from '@/lib/db/types';
import { badRequest, json, readJson, unauthorized, zodDetails } from '@/lib/http';

/** Design documents are capped so a runaway client cannot fill the table. */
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

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  productSlug: z.string().min(1).max(120),
  doc: docSchema,
  thumb: z.string().max(2_000_000).optional(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const db = await getReadyDb();
  const { rows } = await db.query<DesignRow>(
    `select * from designs where user_id = $1 order by updated_at desc limit 200`,
    [user.id],
  );
  return json({ designs: rows });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = createSchema.safeParse(parsed.body);
  if (!body.success) return badRequest('That design could not be saved.', zodDetails(body.error));

  const { name, productSlug, doc, thumb } = body.data;
  if (JSON.stringify(doc).length > MAX_DOC_BYTES) {
    return badRequest('Artwork is too large — remove some images and try again.');
  }

  const db = await getReadyDb();
  const { rows } = await db.query<DesignRow>(
    `insert into designs (user_id, name, product_slug, doc, thumb, created_at, updated_at)
     values ($1,$2,$3,$4,$5, now(), now()) returning *`,
    [user.id, name, productSlug, JSON.stringify(doc), thumb ?? null],
  );
  return json({ design: rows[0] }, { status: 201 });
}
