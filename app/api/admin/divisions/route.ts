import { z } from 'zod';
import { getSessionUser } from '@/lib/auth/session';
import {
  createDivision,
  deleteDivision,
  getDivisionById,
  listDivisions,
  updateDivision,
} from '@/lib/db/divisions';
import { badRequest, conflict, forbidden, json, notFound, readJson, unauthorized, zodDetails } from '@/lib/http';

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) return { error: unauthorized() };
  if (user.role !== 'admin') return { error: forbidden('Admin access required.') };
  return { user };
}

const createSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1, 'ID is required.')
    .max(64)
    .regex(/^[a-z0-9-]+$/, 'ID must contain only lowercase letters, numbers, and hyphens.'),
  name: z.string().trim().min(1, 'Name is required.').max(120),
  short: z.string().trim().min(1, 'Short label is required.').max(60),
  tagline: z.string().trim().max(300).optional(),
  description: z.string().trim().max(2000).optional(),
  accent: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Accent must be a 6-digit hex color (e.g. #FF5C1A).')
    .optional(),
  process: z.string().trim().max(300).optional(),
  lead_time_days: z.number().int().min(1).max(90).optional(),
  is_active: z.boolean().optional(),
  sort_order: z.number().int().optional(),
});

const patchSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(120).optional(),
  short: z.string().trim().min(1).max(60).optional(),
  tagline: z.string().trim().max(300).optional(),
  description: z.string().trim().max(2000).optional(),
  accent: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Accent must be a 6-digit hex color (e.g. #FF5C1A).')
    .optional(),
  process: z.string().trim().max(300).optional(),
  lead_time_days: z.number().int().min(1).max(90).optional(),
  is_active: z.boolean().optional(),
  sort_order: z.number().int().optional(),
});

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const divisions = await listDivisions(true);
  return json({ divisions });
}

export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = createSchema.safeParse(parsed.body);
  if (!body.success) return badRequest('Invalid division details.', zodDetails(body.error));

  const existing = await getDivisionById(body.data.id);
  if (existing) return conflict('A division with that ID already exists.');

  const division = await createDivision(body.data);
  return json({ division }, { status: 201 });
}

export async function PATCH(request: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const parsed = await readJson<unknown>(request);
  if ('response' in parsed) return parsed.response;

  const body = patchSchema.safeParse(parsed.body);
  if (!body.success) return badRequest('Invalid division update.', zodDetails(body.error));

  const { id, ...patch } = body.data;
  const division = await updateDivision(id, patch);
  if (!division) return notFound('Division not found.');

  return json({ division });
}

export async function DELETE(request: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const url = new URL(request.url);
  const queryId = url.searchParams.get('id')?.trim();
  let id = queryId;

  if (!id) {
    const parsed = await readJson<{ id?: string }>(request);
    if ('response' in parsed) return parsed.response;
    id = parsed.body?.id?.trim();
  }

  if (!id) return badRequest('Division ID is required.');

  const ok = await deleteDivision(id);
  if (!ok) return notFound('Division not found.');

  return json({ ok: true });
}
