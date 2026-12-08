import { DIVISION_LIST } from '@/lib/catalog/divisions';
import type { Division, DivisionId } from '@/lib/catalog/types';
import { getReadyDb } from './bootstrap';

export interface DivisionRow {
  id: string;
  name: string;
  short: string;
  tagline: string;
  description: string;
  accent: string;
  process: string;
  lead_time_days: number;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

async function seedDivisionsIfEmpty() {
  const db = await getReadyDb();
  const { rows } = await db.query<{ c: number }>(`select count(*)::int as c from divisions`);
  if ((rows[0]?.c ?? 0) > 0) return;

  for (let i = 0; i < DIVISION_LIST.length; i++) {
    const d = DIVISION_LIST[i];
    await db.query(
      `insert into divisions (id, name, short, tagline, description, accent, process, lead_time_days, is_active, sort_order)
       values ($1, $2, $3, $4, $5, $6, $7, $8, true, $9)
       on conflict (id) do nothing`,
      [d.id, d.name, d.short, d.tagline, d.description, d.accent, d.process, d.leadTimeDays, i],
    );
  }
}

export async function listDivisions(includeInactive = false): Promise<DivisionRow[]> {
  await seedDivisionsIfEmpty();
  const db = await getReadyDb();
  const { rows } = await db.query<DivisionRow>(
    includeInactive
      ? `select * from divisions order by sort_order asc, name asc`
      : `select * from divisions where is_active = true order by sort_order asc, name asc`,
  );
  return rows;
}

export async function getDivisionById(id: string): Promise<DivisionRow | null> {
  await seedDivisionsIfEmpty();
  const db = await getReadyDb();
  const { rows } = await db.query<DivisionRow>(`select * from divisions where id = $1 limit 1`, [id]);
  return rows[0] ?? null;
}

export async function createDivision(input: {
  id: string;
  name: string;
  short: string;
  tagline?: string;
  description?: string;
  accent?: string;
  process?: string;
  lead_time_days?: number;
  is_active?: boolean;
  sort_order?: number;
}): Promise<DivisionRow> {
  await seedDivisionsIfEmpty();
  const db = await getReadyDb();
  const { rows } = await db.query<DivisionRow>(
    `insert into divisions (id, name, short, tagline, description, accent, process, lead_time_days, is_active, sort_order)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     returning *`,
    [
      input.id,
      input.name,
      input.short,
      input.tagline ?? '',
      input.description ?? '',
      input.accent ?? '#FF5C1A',
      input.process ?? '',
      input.lead_time_days ?? 3,
      input.is_active ?? true,
      input.sort_order ?? 0,
    ],
  );
  return rows[0];
}

export async function updateDivision(
  id: string,
  patch: Partial<{
    name: string;
    short: string;
    tagline: string;
    description: string;
    accent: string;
    process: string;
    lead_time_days: number;
    is_active: boolean;
    sort_order: number;
  }>,
): Promise<DivisionRow | null> {
  const existing = await getDivisionById(id);
  if (!existing) return null;

  const db = await getReadyDb();
  const { rows } = await db.query<DivisionRow>(
    `update divisions
        set name = $1,
            short = $2,
            tagline = $3,
            description = $4,
            accent = $5,
            process = $6,
            lead_time_days = $7,
            is_active = $8,
            sort_order = $9,
            updated_at = now()
      where id = $10
      returning *`,
    [
      patch.name ?? existing.name,
      patch.short ?? existing.short,
      patch.tagline ?? existing.tagline,
      patch.description ?? existing.description,
      patch.accent ?? existing.accent,
      patch.process ?? existing.process,
      patch.lead_time_days ?? existing.lead_time_days,
      patch.is_active ?? existing.is_active,
      patch.sort_order ?? existing.sort_order,
      id,
    ],
  );
  return rows[0] ?? null;
}

export async function deleteDivision(id: string): Promise<boolean> {
  await seedDivisionsIfEmpty();
  const db = await getReadyDb();
  const { rows } = await db.query<{ id: string }>(
    `delete from divisions where id = $1 returning id`,
    [id],
  );
  return Boolean(rows[0]);
}

export function divisionRowToDef(row: DivisionRow): Division {
  return {
    id: row.id as DivisionId,
    name: row.name,
    short: row.short,
    tagline: row.tagline,
    description: row.description,
    accent: row.accent,
    process: row.process,
    leadTimeDays: row.lead_time_days,
  };
}

export async function listDivisionDefs(includeInactive = false): Promise<Division[]> {
  const rows = await listDivisions(includeInactive);
  return rows.map(divisionRowToDef);
}

export async function getDivisionDef(id: string): Promise<Division | null> {
  const row = await getDivisionById(id);
  return row ? divisionRowToDef(row) : null;
}
