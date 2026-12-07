/**
 * Demo data.
 *
 * Runs once, on an empty database, so a fresh clone opens with a believable
 * store: two accounts, eight orders spread across the whole pipeline, approved
 * proofs and real generated print files.
 */

import { hashPassword } from '../auth/password';
import { createDefaultDoc } from '../design/defaults';
import type { DesignDoc } from '../design/types';
import { buildManifest, buildMergeCsv } from '../export/merge';
import { buildPrintPdfBase64 } from '../export/pdf';
import { getProduct, PRODUCTS } from '../catalog/products';
import { resolveProduct } from '../catalog/resolve';
import { quoteOrderTotals, quoteProduct } from '../pricing/engine';
import { sha256Hex } from '../utils/hash';
import type { Db } from './client';
import type { MergeRow, OrderStatus } from './types';

const YEAR = new Date().getFullYear();

/** Canonical happy-path ordering used to build a believable audit trail. */
const FLOW: OrderStatus[] = [
  'awaiting_approval',
  'approved',
  'queued',
  'in_production',
  'finishing',
  'quality_check',
  'ready_to_ship',
  'shipped',
  'completed',
];

function pathTo(status: OrderStatus): OrderStatus[] {
  if (status === 'on_hold') return ['awaiting_approval', 'on_hold'];
  if (status === 'cancelled') return ['awaiting_approval', 'cancelled'];
  const index = FLOW.indexOf(status);
  return index === -1 ? ['awaiting_approval'] : FLOW.slice(0, index + 1);
}

const RIDER_NAMES = ['A. Rivera', 'J. Okonkwo', 'S. Bhatt', 'M. Lindqvist', 'K. O’Neill', 'T. Moreau'];
const AWARD_NAMES = ['S. Bhatt', 'M. Lindqvist', 'K. O’Neill', 'T. Moreau', 'A. Rivera'];

function sampleRows(
  fields: { key: string; label: string; example: string }[] | undefined,
  count: number,
): MergeRow[] | null {
  if (!fields?.length || count <= 0) return null;
  return Array.from({ length: count }, (_, i) => {
    const row: MergeRow = {};
    for (const field of fields) {
      switch (field.key) {
        case 'number':
          row[field.key] = String(101 + i);
          break;
        case 'name':
        case 'rider':
          row[field.key] = RIDER_NAMES[i % RIDER_NAMES.length];
          break;
        case 'recipient':
          row[field.key] = AWARD_NAMES[i % AWARD_NAMES.length];
          break;
        case 'club':
          row[field.key] = ['Peak CC', 'Ridgeline Racing', 'North Wheelers'][i % 3];
          break;
        case 'date':
          row[field.key] = `${12 + i} April ${YEAR}`;
          break;
        default:
          row[field.key] = /^\d+$/.test(field.example)
            ? String(Number(field.example) + i)
            : field.example;
      }
    }
    return row;
  });
}

async function insertArtifact(
  db: Db,
  input: {
    orderId: string;
    orderItemId: string | null;
    kind: 'print_pdf' | 'merge_csv' | 'manifest_json';
    filename: string;
    mime: string;
    content: string;
    encoding: 'utf8' | 'base64';
    createdAt: string;
  },
): Promise<string> {
  const byteSize =
    input.encoding === 'base64'
      ? Math.floor((input.content.length * 3) / 4)
      : Buffer.byteLength(input.content, 'utf8');

  await db.query(
    `insert into artifacts (order_id, order_item_id, kind, filename, mime_type, byte_size, content, encoding, checksum, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      input.orderId,
      input.orderItemId,
      input.kind,
      input.filename,
      input.mime,
      byteSize,
      input.content,
      input.encoding,
      sha256Hex(input.content),
      input.createdAt,
    ],
  );
  return input.filename;
}

interface SeedOrderSpec {
  userId: string;
  adminId: string;
  status: OrderStatus;
  slug: string;
  config: Record<string, unknown>;
  quantity: number;
  daysAgo: number;
  note?: string;
  mergeRowCount?: number;
}

async function seedOrder(db: Db, spec: SeedOrderSpec): Promise<string> {
  const product = getProduct(spec.slug);
  if (!product) throw new Error(`seed: unknown product ${spec.slug}`);

  const resolved = resolveProduct(product, spec.config);
  const quote = quoteProduct(product, resolved.config, resolved.size, spec.quantity);
  const createdAt = new Date(Date.now() - spec.daysAgo * 86_400_000).toISOString();
  const decidedAt = new Date(Date.now() - (spec.daysAgo - 0.4) * 86_400_000).toISOString();

  const { rows: seqRows } = await db.query<{ n: number }>(`select nextval('order_number_seq') as n`);
  const orderNumber = `DH-${YEAR}-${seqRows[0].n}`;
  const path = pathTo(spec.status);
  const approved = path.includes('approved') && spec.status !== 'awaiting_approval';

  const shipping =
    product.pricing.shippingClass === 'freight'
      ? { name: 'Ridgeline Race Team', line1: 'Unit 4 Foundry Yard', city: 'Sheffield', postcode: 'S3 8EN', country: 'UK' }
      : { name: 'Alex Rivera', line1: '12 Hathersage Road', line2: 'Flat 3', city: 'Manchester', postcode: 'M13 0EU', country: 'UK' };

  const { rows: orderRows } = await db.query<{ id: string }>(
    `insert into orders (order_number, user_id, status, currency, shipping, customer_note, placed_at, created_at, updated_at)
     values ($1,$2,$3,'INR',$4,$5,$6,$6,$6) returning id`,
    [orderNumber, spec.userId, spec.status, shipping, spec.note ?? null, createdAt],
  );
  const orderId = orderRows[0].id;

  // --- Design ------------------------------------------------------------
  let designId: string | null = null;
  let doc: DesignDoc | null = null;
  if (product.designable) {
    doc = createDefaultDoc(product, resolved.size, resolved.config);
    const { rows } = await db.query<{ id: string }>(
      `insert into designs (user_id, name, product_slug, doc, created_at, updated_at)
       values ($1,$2,$3,$4,$5,$5) returning id`,
      [spec.userId, `${product.name} · ${orderNumber}`, product.slug, doc, createdAt],
    );
    designId = rows[0].id;
  }

  // --- Line item ---------------------------------------------------------
  const mergeRows = sampleRows(product.mergeFields, spec.mergeRowCount ?? 0);
  const { rows: itemRows } = await db.query<{ id: string }>(
    `insert into order_items
       (order_id, product_slug, division, product_name, config, width_mm, height_mm,
        quantity, list_unit_price_cents, unit_price_cents, discount_pct, line_total_cents,
        design_id, merge_rows, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`,
    [
      orderId,
      product.slug,
      product.division,
      product.name,
      resolved.config,
      resolved.size.w,
      resolved.size.h,
      quote.quantity,
      quote.listUnitCents,
      quote.unitCents,
      quote.discountPct,
      quote.lineCents,
      designId,
      mergeRows,
      createdAt,
    ],
  );
  const itemId = itemRows[0].id;

  // --- Proof -------------------------------------------------------------
  let proofId: string | null = null;
  let proofStatus: 'pending' | 'approved' = 'pending';
  if (doc) {
    proofStatus = approved ? 'approved' : 'pending';
    const { rows } = await db.query<{ id: string }>(
      `insert into proofs (order_item_id, design_id, version, doc, status, note, created_by, created_at, decided_at, decided_by)
       values ($1,$2,1,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [
        itemId,
        designId,
        doc,
        proofStatus,
        approved ? 'Artwork approved by customer' : null,
        spec.userId,
        createdAt,
        approved ? decidedAt : null,
        approved ? spec.userId : null,
      ],
    );
    proofId = rows[0].id;
    if (approved) {
      await db.query(`update order_items set active_proof_id = $1 where id = $2`, [proofId, itemId]);
      await db.query(`update orders set approved_at = $1 where id = $2`, [decidedAt, orderId]);
    }
  }

  // --- Totals ------------------------------------------------------------
  const totals = quoteOrderTotals([
    { lineCents: quote.lineCents, listLineCents: quote.listLineCents, shippingClass: product.pricing.shippingClass },
  ]);
  await db.query(
    `update orders set subtotal_cents=$1, discount_cents=$2, shipping_cents=$3, tax_cents=$4,
            total_cents=$5, quantity=$6 where id=$7`,
    [
      totals.subtotalCents,
      totals.discountCents,
      totals.shippingCents,
      totals.taxCents,
      totals.totalCents,
      quote.quantity,
      orderId,
    ],
  );

  // --- Artifacts (only once the customer has signed the proof off) --------
  if (approved && doc) {
    const pdf = await buildPrintPdfBase64(doc, { title: `${product.name} ${orderNumber}` });
    const filenames: string[] = [];
    filenames.push(
      await insertArtifact(db, {
        orderId,
        orderItemId: itemId,
        kind: 'print_pdf',
        filename: `${orderNumber}-${product.slug}.pdf`,
        mime: 'application/pdf',
        content: pdf,
        encoding: 'base64',
        createdAt: decidedAt,
      }),
    );

    if (mergeRows?.length && product.mergeFields?.length) {
      filenames.push(
        await insertArtifact(db, {
          orderId,
          orderItemId: itemId,
          kind: 'merge_csv',
          filename: `${orderNumber}-${product.slug}-merge.csv`,
          mime: 'text/csv',
          content: buildMergeCsv(product.mergeFields, mergeRows),
          encoding: 'utf8',
          createdAt: decidedAt,
        }),
      );
    }

    const { rows: customerRows } = await db.query<{ full_name: string; email: string; company: string | null }>(
      `select full_name, email, company from users where id = $1`,
      [spec.userId],
    );

    const manifest = buildManifest({
      order: {
        id: orderId,
        order_number: orderNumber,
        user_id: spec.userId,
        status: spec.status,
        currency: 'INR',
        subtotal_cents: totals.subtotalCents,
        discount_cents: totals.discountCents,
        shipping_cents: totals.shippingCents,
        tax_cents: totals.taxCents,
        total_cents: totals.totalCents,
        quantity: quote.quantity,
        shipping,
        customer_note: spec.note ?? null,
        placed_at: createdAt,
        approved_at: approved ? decidedAt : null,
        shipped_at: null,
        completed_at: null,
        created_at: createdAt,
        updated_at: createdAt,
      },
      items: [
        {
          id: itemId,
          order_id: orderId,
          product_slug: product.slug,
          division: product.division,
          product_name: product.name,
          config: resolved.config,
          width_mm: resolved.size.w,
          height_mm: resolved.size.h,
          quantity: quote.quantity,
          list_unit_price_cents: quote.listUnitCents,
          unit_price_cents: quote.unitCents,
          discount_pct: quote.discountPct,
          line_total_cents: quote.lineCents,
          design_id: designId,
          active_proof_id: proofId,
          merge_rows: mergeRows,
          created_at: createdAt,
          proofVersion: 1,
          proofStatus,
        },
      ],
      customer: customerRows[0],
      filenames,
    });

    await insertArtifact(db, {
      orderId,
      orderItemId: null,
      kind: 'manifest_json',
      filename: `${orderNumber}-job-manifest.json`,
      mime: 'application/json',
      content: JSON.stringify(manifest, null, 2),
      encoding: 'utf8',
      createdAt: decidedAt,
    });
  }

  // --- Audit trail -------------------------------------------------------
  const actors: Record<string, string | null> = {
    awaiting_approval: spec.userId,
    approved: spec.userId,
  };
  let from: OrderStatus | null = null;
  for (const to of path) {
    const isApproval = to === 'approved';
    await db.query(
      `insert into status_events (order_id, from_status, to_status, actor_id, actor_role, note, created_at)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [
        orderId,
        from,
        to,
        actors[to] ?? (path.indexOf(to) === 0 ? spec.userId : spec.adminId),
        to === 'awaiting_approval' ? 'customer' : isApproval ? 'customer' : 'admin',
        to === 'awaiting_approval'
          ? 'Proof submitted for approval'
          : isApproval
            ? 'Proof approved — released to production'
            : null,
        createdAt,
      ],
    );
    from = to;
  }

  return orderNumber;
}

export async function seedProductsIfEmpty(db: Db): Promise<void> {
  const { rows } = await db.query<{ c: number }>(`select count(*)::int as c from products`);
  if (rows[0].c > 0) return;

  for (let i = 0; i < PRODUCTS.length; i++) {
    const p = PRODUCTS[i];
    await db.query(
      `insert into products (id, slug, division, name, tagline, description, highlights, sizing, params, pricing, definition, is_active, sort_order)
       values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb,true,$12)
       on conflict (id) do nothing`,
      [
        p.id,
        p.slug,
        p.division,
        p.name,
        p.tagline,
        p.description,
        JSON.stringify(p.highlights),
        JSON.stringify(p.sizing),
        JSON.stringify(p.params),
        JSON.stringify(p.pricing),
        JSON.stringify(p),
        i,
      ],
    );
  }
}

export async function seedIfEmpty(db: Db): Promise<void> {
  await seedProductsIfEmpty(db);
  const { rows } = await db.query<{ c: number }>(`select count(*)::int as c from users`);
  if (rows[0].c > 0) return;

  console.log('[db] seeding demo data …');
  const started = Date.now();

  const customerPassword = await hashPassword('demo1234');
  const adminPassword = await hashPassword('admin1234');

  const { rows: customerRows } = await db.query<{ id: string }>(
    `insert into users (email, password_hash, full_name, company, phone, role, created_at, last_login_at)
     values ($1,$2,$3,$4,$5,'customer', now() - interval '90 days', now() - interval '2 days')
     returning id`,
    ['demo@digitalheroes.test', customerPassword, 'Alex Rivera', 'Rivera Racing', '+44 7700 900123'],
  );
  const { rows: adminRows } = await db.query<{ id: string }>(
    `insert into users (email, password_hash, full_name, company, role, created_at, last_login_at)
     values ($1,$2,$3,$4,'admin', now() - interval '180 days', now()) returning id`,
    ['admin@digitalheroes.test', adminPassword, 'Press Room Admin', 'Digital Heroes'],
  );
  const { rows: secondRows } = await db.query<{ id: string }>(
    `insert into users (email, password_hash, full_name, company, role, created_at)
     values ($1,$2,$3,$4,'customer', now() - interval '21 days') returning id`,
    ['ops@ridgerace.test', await hashPassword('ridgerace1'), 'Priya Shah', 'Ridgeline Racing'],
  );

  const customerId = customerRows[0].id;
  const adminId = adminRows[0].id;
  const secondId = secondRows[0].id;

  const orders: SeedOrderSpec[] = [
    {
      userId: customerId,
      adminId,
      status: 'awaiting_approval',
      slug: 'die-cut-labels',
      config: { stock: 'poly', finish: 'matt', quantity: 250 },
      quantity: 250,
      daysAgo: 1,
      mergeRowCount: 3,
      note: 'Please proof the corner radius before we run the roll.',
    },
    {
      userId: customerId,
      adminId,
      status: 'approved',
      slug: 'coroplast-race-numbers',
      config: { preset: 'a4', material: 'coro5', grommets: 'four', quantity: 60 },
      quantity: 60,
      daysAgo: 2,
      mergeRowCount: 5,
    },
    {
      userId: customerId,
      adminId,
      status: 'queued',
      slug: 'self-inking-stamps',
      config: { preset: 's69x28', ink: 'blue', quantity: 5 },
      quantity: 5,
      daysAgo: 3,
      mergeRowCount: 2,
    },
    {
      userId: customerId,
      adminId,
      status: 'in_production',
      slug: 'mtb-number-plates',
      config: { preset: 'std', material: 'foamex3', holes: 'four', quantity: 25 },
      quantity: 25,
      daysAgo: 4,
      mergeRowCount: 4,
      note: 'Series round 2 — drill pattern as configured.',
    },
    {
      userId: customerId,
      adminId,
      status: 'quality_check',
      slug: 'engraved-trophies',
      config: { preset: 't150', finish: 'gold', quantity: 3 },
      quantity: 3,
      daysAgo: 6,
      mergeRowCount: 3,
    },
    {
      userId: customerId,
      adminId,
      status: 'shipped',
      slug: 'laser-cut-signs',
      config: { preset: 'ls200', material: 'acr3', fixings: 'standoff', quantity: 5 },
      quantity: 5,
      daysAgo: 11,
      mergeRowCount: 2,
    },
    {
      userId: customerId,
      adminId,
      status: 'completed',
      slug: 'barcode-labels',
      config: { preset: 'l50x25', stock: 'poly', supply: 'sheet', quantity: 500 },
      quantity: 500,
      daysAgo: 26,
      mergeRowCount: 6,
    },
    {
      userId: customerId,
      adminId,
      status: 'on_hold',
      slug: 'laser-cut-coasters',
      config: { preset: 'c100s', material: 'ply3', quantity: 24 },
      quantity: 24,
      daysAgo: 8,
      note: 'Holding pending customer artwork sign-off on the felt backing.',
      mergeRowCount: 2,
    },
    {
      userId: secondId,
      adminId,
      status: 'ready_to_ship',
      slug: 'vinyl-race-decals',
      config: { preset: 'd100x100', vinyl: 'reflective', quantity: 10 },
      quantity: 10,
      daysAgo: 5,
      mergeRowCount: 4,
    },
    {
      userId: secondId,
      adminId,
      status: 'in_production',
      slug: 'acrylic-awards',
      config: { preset: 'a150', stand: 'wood', quantity: 3 },
      quantity: 3,
      daysAgo: 7,
      mergeRowCount: 3,
    },
  ];

  for (const order of orders) {
    await seedOrder(db, order);
  }

  // --- Saved designs (one-click "edit again") ----------------------------
  const saved: { slug: string; name: string; config: Record<string, unknown> }[] = [
    { slug: 'coroplast-race-numbers', name: 'Club series — A4 number plate', config: { preset: 'a3', grommets: 'four' } },
    { slug: 'die-cut-labels', name: 'Workshop service labels', config: { preset: 'p100x50', stock: 'vinyl' } },
  ];
  for (const item of saved) {
    const product = getProduct(item.slug)!;
    const resolved = resolveProduct(product, item.config);
    const doc = createDefaultDoc(product, resolved.size, resolved.config);
    await db.query(
      `insert into designs (user_id, name, product_slug, doc, created_at, updated_at)
       values ($1,$2,$3,$4, now() - interval '5 days', now() - interval '1 day')`,
      [customerId, item.name, item.slug, doc],
    );
  }

  console.log(`[db] seeded ${orders.length} orders in ${Date.now() - started}ms`);
  console.log('[db] customer: demo@digitalheroes.test / demo1234');
  console.log('[db] admin:    admin@digitalheroes.test / admin1234');
}
