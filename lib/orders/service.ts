/**
 * Order lifecycle: creation, proofing, artifact generation and the production
 * pipeline transition table.
 *
 * All of it is server-side and re-derives pricing from the catalogue, so a
 * tampered client payload can never change what gets charged.
 */

import { getProduct } from '../catalog/products';
import type { DivisionId, ProductDef } from '../catalog/types';
import type { ProductRow } from '../db/types';

async function resolveProductFromDb(db: Db, slug: string): Promise<ProductDef | undefined> {
  const staticProduct = getProduct(slug);
  if (staticProduct) return staticProduct;

  const { rows } = await db.query<ProductRow>(
    `select * from products where (id = $1 or slug = $1) and is_active = true limit 1`,
    [slug],
  );
  const row = rows[0];
  if (!row) return undefined;

  const def = (row.definition && typeof row.definition === 'object' ? row.definition : {}) as Partial<ProductDef>;
  const sizing = (row.sizing && typeof row.sizing === 'object' ? row.sizing : {}) as Partial<ProductDef['sizing']>;
  const pricing = (row.pricing && typeof row.pricing === 'object' ? row.pricing : {}) as Partial<ProductDef['pricing']>;

  return {
    ...def,
    id: row.id,
    slug: row.slug,
    division: row.division as DivisionId,
    name: row.name,
    tagline: row.tagline ?? '',
    description: row.description ?? '',
    highlights: Array.isArray(row.highlights) ? row.highlights : [],
    designable: def.designable ?? false,
    leadTimeDays: def.leadTimeDays ?? 3,
    sizing: {
      mode: sizing.mode ?? 'fixed',
      defaultW: sizing.defaultW ?? 100,
      defaultH: sizing.defaultH ?? 100,
      ...sizing,
    },
    params: Array.isArray(row.params) ? (row.params as ProductDef['params']) : [],
    pricing: {
      setupCents: pricing.setupCents ?? 0,
      baseUnitCents: pricing.baseUnitCents ?? 100,
      volumeTiers:
        Array.isArray(pricing.volumeTiers) && pricing.volumeTiers.length > 0
          ? pricing.volumeTiers
          : [{ minQty: 1, discountPct: 0, label: '1+' }],
      shippingClass: pricing.shippingClass ?? 'courier',
      ...pricing,
    },
  };
}
import { resolveProduct } from '../catalog/resolve';
import type { Config } from '../catalog/types';
import { createDefaultDoc } from '../design/defaults';
import type { DesignDoc } from '../design/types';
import { buildManifest, buildMergeCsv } from '../export/merge';
import { buildPrintPdfBase64 } from '../export/pdf';
import { quoteOrderTotals, quoteProduct } from '../pricing/engine';
import type { Db } from '../db/client';
import type {
  ArtifactKind,
  DesignRow,
  MergeRow,
  OrderItemRow,
  OrderRow,
  OrderStatus,
  ProofRow,
  PublicUser,
} from '../db/types';
import { sha256Hex } from '../utils/hash';

/* -------------------------------------------------------------------------- */
/* Pipeline                                                                   */
/* -------------------------------------------------------------------------- */

/** Allowed forward (and recovery) moves. Anything else is rejected. */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  awaiting_approval: ['approved', 'on_hold', 'cancelled'],
  approved: ['queued', 'on_hold', 'cancelled'],
  queued: ['in_production', 'on_hold', 'cancelled'],
  in_production: ['finishing', 'on_hold', 'cancelled'],
  finishing: ['quality_check', 'on_hold'],
  quality_check: ['ready_to_ship', 'in_production', 'on_hold'],
  ready_to_ship: ['shipped', 'on_hold'],
  shipped: ['completed'],
  completed: [],
  on_hold: ['awaiting_approval', 'queued', 'in_production', 'cancelled'],
  cancelled: [],
};

/** Human labels + chip colours for every status, shared by both consoles. */
export const STATUS_META: Record<OrderStatus, { label: string; tone: string; hint: string }> = {
  awaiting_approval: { label: 'Awaiting proof', tone: 'bg-warn/15 text-warn border-warn/40', hint: 'Customer must approve the proof' },
  approved: { label: 'Approved', tone: 'bg-ok/15 text-ok border-ok/40', hint: 'Released, waiting to be queued' },
  queued: { label: 'Queued', tone: 'bg-race/15 text-race border-race/40', hint: 'On the press schedule' },
  in_production: { label: 'In production', tone: 'bg-signal/15 text-signal border-signal/40', hint: 'On press / cutting' },
  finishing: { label: 'Finishing', tone: 'bg-violet/15 text-violet border-violet/40', hint: 'Trim, drill, laminate, assemble' },
  quality_check: { label: 'Quality check', tone: 'bg-trophies/15 text-trophies border-trophies/40', hint: 'Measured against the proof' },
  ready_to_ship: { label: 'Ready to ship', tone: 'bg-ok/15 text-ok border-ok/40', hint: 'Packed and labelled' },
  shipped: { label: 'Shipped', tone: 'bg-race/15 text-race border-race/40', hint: 'With the courier' },
  completed: { label: 'Completed', tone: 'bg-paper/10 text-paper/70 border-line', hint: 'Delivered and closed' },
  on_hold: { label: 'On hold', tone: 'bg-danger/15 text-danger border-danger/40', hint: 'Blocked — see notes' },
  cancelled: { label: 'Cancelled', tone: 'bg-paper/5 text-paper/40 border-line', hint: 'No longer being produced' },
};

/** Column order for the production kanban. */
export const PIPELINE_COLUMNS: OrderStatus[] = [
  'awaiting_approval',
  'approved',
  'queued',
  'in_production',
  'finishing',
  'quality_check',
  'ready_to_ship',
  'shipped',
];

export class OrderError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function getOrder(db: Db, orderId: string): Promise<OrderRow | null> {
  const { rows } = await db.query<OrderRow>(`select * from orders where id = $1`, [orderId]);
  return rows[0] ?? null;
}

export async function getOrderItems(db: Db, orderId: string): Promise<OrderItemRow[]> {
  const { rows } = await db.query<OrderItemRow>(
    `select * from order_items where order_id = $1 order by created_at`,
    [orderId],
  );
  return rows;
}

export async function getActiveProof(db: Db, itemId: string): Promise<ProofRow | null> {
  const { rows } = await db.query<ProofRow>(
    `select * from proofs where order_item_id = $1 order by version desc limit 1`,
    [itemId],
  );
  return rows[0] ?? null;
}

/* -------------------------------------------------------------------------- */
/* Creation                                                                   */
/* -------------------------------------------------------------------------- */

export interface CreateOrderInput {
  userId: string;
  designId: string;
  shipping: Record<string, string>;
  customerNote?: string | null;
  /** Reused by reorder: an already-approved proof snapshot. */
  preapproved?: { doc: DesignDoc; version: number } | null;
}

export interface CreatedOrder {
  orderId: string;
  orderNumber: string;
  proofId: string | null;
}

/**
 * Prices the design against the live catalogue, writes the order, the line
 * item and the first proof version in one transaction.
 */
export async function createOrderFromDesign(db: Db, input: CreateOrderInput): Promise<CreatedOrder> {
  const { rows: designRows } = await db.query<DesignRow>(
    `select * from designs where id = $1 and user_id = $2`,
    [input.designId, input.userId],
  );
  const design = designRows[0];
  if (!design) throw new OrderError('Design not found.', 404);

  const doc = design.doc as DesignDoc;
  const product = await resolveProductFromDb(db, doc.meta.productSlug);
  if (!product) throw new OrderError('That product is no longer available.', 410);

  const raw = (doc.meta.config ?? {}) as Record<string, unknown>;
  const resolved = resolveProduct(product, { ...raw, preset: doc.meta.preset, width: doc.widthMm, height: doc.heightMm });
  if (resolved.errors.length) throw new OrderError(resolved.errors.join(' '), 400);

  const quantity = Number(resolved.config.quantity ?? 1);
  const quote = quoteProduct(product, resolved.config, resolved.size, quantity);
  if (quote.errors.length) throw new OrderError(quote.errors.join(' '), 400);

  const totals = quoteOrderTotals([
    {
      lineCents: quote.lineCents,
      listLineCents: quote.listLineCents,
      shippingClass: product.pricing.shippingClass,
    },
  ]);

  return db.transaction(async (tx) => {
    const { rows: seqRows } = await tx.query<{ n: number }>(`select nextval('order_number_seq') as n`);
    const orderNumber = `DH-${new Date().getFullYear()}-${seqRows[0].n}`;
    const preapproved = input.preapproved;

    const { rows: orderRows } = await tx.query<{ id: string }>(
      `insert into orders
         (order_number, user_id, status, currency, shipping, customer_note,
          subtotal_cents, discount_cents, shipping_cents, tax_cents, total_cents, quantity,
          placed_at, approved_at, created_at, updated_at)
       values ($1,$2,$3,'INR',$4,$5,$6,$7,$8,$9,$10,$11, now(), $12, now(), now())
       returning id`,
      [
        orderNumber,
        input.userId,
        preapproved ? 'approved' : 'awaiting_approval',
        input.shipping,
        input.customerNote ?? null,
        totals.subtotalCents,
        totals.discountCents,
        totals.shippingCents,
        totals.taxCents,
        totals.totalCents,
        quote.quantity,
        preapproved ? new Date().toISOString() : null,
      ],
    );
    const orderId = orderRows[0].id;

    const { rows: itemRows } = await tx.query<{ id: string }>(
      `insert into order_items
         (order_id, product_slug, division, product_name, config, width_mm, height_mm,
          quantity, list_unit_price_cents, unit_price_cents, discount_pct, line_total_cents,
          design_id, created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, now()) returning id`,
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
        design.id,
      ],
    );
    const itemId = itemRows[0].id;

    const { rows: proofRows } = await tx.query<{ id: string }>(
      `insert into proofs (order_item_id, design_id, version, doc, status, note, created_by, created_at, decided_at, decided_by)
       values ($1,$2,$3,$4,$5,$6,$7, now(), $8, $9) returning id`,
      [
        itemId,
        design.id,
        preapproved?.version ?? 1,
        preapproved?.doc ?? doc,
        preapproved ? 'approved' : 'pending',
        preapproved ? 'Re-ordered artwork previously approved by the customer' : null,
        input.userId,
        preapproved ? new Date().toISOString() : null,
        preapproved ? input.userId : null,
      ],
    );
    const proofId = proofRows[0].id;
    await tx.query(`update order_items set active_proof_id = $1 where id = $2`, [proofId, itemId]);

    await tx.query(
      `insert into status_events (order_id, from_status, to_status, actor_id, actor_role, note, created_at)
       values ($1,null,$2,$3,$4,$5, now())`,
      [
        orderId,
        preapproved ? 'approved' : 'awaiting_approval',
        input.userId,
        'customer',
        preapproved ? 'Reorder — previously approved artwork' : 'Order placed, proof submitted for approval',
      ],
    );

    if (preapproved) {
      await generateArtifacts(tx, orderId, input.userId);
    }

    return { orderId, orderNumber, proofId };
  });
}

/* -------------------------------------------------------------------------- */
/* Artifacts                                                                  */
/* -------------------------------------------------------------------------- */

async function insertArtifact(
  db: Db,
  input: {
    orderId: string;
    orderItemId: string | null;
    kind: ArtifactKind;
    filename: string;
    mime: string;
    content: string;
    encoding: 'utf8' | 'base64';
  },
): Promise<string> {
  const byteSize =
    input.encoding === 'base64'
      ? Math.floor((input.content.length * 3) / 4)
      : Buffer.byteLength(input.content, 'utf8');

  await db.query(
    `insert into artifacts (order_id, order_item_id, kind, filename, mime_type, byte_size, content, encoding, checksum, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9, now())`,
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
    ],
  );
  return input.filename;
}

/**
 * Produces the production file set for an order: print PDF, CSV merge (when
 * the product has variable data) and the JSON job manifest.
 */
export async function generateArtifacts(db: Db, orderId: string, actorId: string | null): Promise<void> {
  const order = await getOrder(db, orderId);
  if (!order) throw new OrderError('Order not found.', 404);

  const items = await getOrderItems(db, orderId);
  const { rows: userRows } = await db.query<Pick<PublicUser, 'full_name' | 'email' | 'company'>>(
    `select full_name, email, company from users where id = $1`,
    [order.user_id],
  );
  const customer = userRows[0];
  if (!customer) throw new OrderError('Customer record missing.', 500);

  // Regenerating replaces the previous set — never leave stale files behind.
  await db.query(`delete from artifacts where order_id = $1`, [orderId]);

  const filenames: string[] = [];
  const itemDetails: (OrderItemRow & { proofVersion: number | null; proofStatus: string })[] = [];

  for (const item of items) {
    const proof = item.active_proof_id
      ? (await db.query<ProofRow>(`select * from proofs where id = $1`, [item.active_proof_id])).rows[0]
      : await getActiveProof(db, item.id);

    itemDetails.push({
      ...item,
      proofVersion: proof?.version ?? null,
      proofStatus: proof?.status ?? 'n/a',
    });

    if (!proof) continue;
    const doc = proof.doc as DesignDoc;

    filenames.push(
      await insertArtifact(db, {
        orderId,
        orderItemId: item.id,
        kind: 'print_pdf',
        filename: `${order.order_number}-${item.product_slug}-v${proof.version}.pdf`,
        mime: 'application/pdf',
        content: await buildPrintPdfBase64(doc, { title: `${item.product_name} ${order.order_number}` }),
        encoding: 'base64',
      }),
    );

    const product = getProduct(item.product_slug);
    const rows = item.merge_rows as MergeRow[] | null;
    if (product?.mergeFields?.length && rows?.length) {
      filenames.push(
        await insertArtifact(db, {
          orderId,
          orderItemId: item.id,
          kind: 'merge_csv',
          filename: `${order.order_number}-${item.product_slug}-merge.csv`,
          mime: 'text/csv',
          content: buildMergeCsv(product.mergeFields, rows),
          encoding: 'utf8',
        }),
      );
    }
  }

  const manifest = buildManifest({ order, items: itemDetails, customer, filenames });
  filenames.push(
    await insertArtifact(db, {
      orderId,
      orderItemId: null,
      kind: 'manifest_json',
      filename: `${order.order_number}-job-manifest.json`,
      mime: 'application/json',
      content: JSON.stringify(manifest, null, 2),
      encoding: 'utf8',
    }),
  );

  void actorId;
}

/* -------------------------------------------------------------------------- */
/* Proofing                                                                   */
/* -------------------------------------------------------------------------- */

export interface ProofDecision {
  action: 'approve' | 'reject';
  note?: string | null;
}

/**
 * Records the customer's proof decision. Approval releases the order to the
 * production queue *and* generates the print files; rejection leaves it in
 * `awaiting_approval` for another revision.
 */
export async function decideProof(
  db: Db,
  orderId: string,
  userId: string,
  decision: ProofDecision,
): Promise<{ proofId: string; version: number }> {
  const order = await getOrder(db, orderId);
  if (!order) throw new OrderError('Order not found.', 404);
  if (order.user_id !== userId) throw new OrderError('This order belongs to another account.', 403);
  if (order.status !== 'awaiting_approval') {
    throw new OrderError(`This order is already ${STATUS_META[order.status].label.toLowerCase()}.`, 409);
  }

  const items = await getOrderItems(db, orderId);
  const item = items[0];
  if (!item?.active_proof_id) throw new OrderError('No proof is waiting on this order.', 404);

  const { rows } = await db.query<ProofRow>(`select * from proofs where id = $1`, [item.active_proof_id]);
  const proof = rows[0];
  if (!proof) throw new OrderError('Proof not found.', 404);
  if (proof.status !== 'pending') throw new OrderError('That proof has already been decided.', 409);

  await db.query(
    `update proofs set status = $1, note = $2, decided_at = now(), decided_by = $3 where id = $4`,
    [decision.action === 'approve' ? 'approved' : 'rejected', decision.note ?? null, userId, proof.id],
  );

  if (decision.action === 'reject') {
    await db.query(
      `insert into status_events (order_id, from_status, to_status, actor_id, actor_role, note, created_at)
       values ($1,$2,$2,$3,'customer',$4, now())`,
      [orderId, order.status, userId, decision.note ? `Proof rejected — ${decision.note}` : 'Proof rejected'],
    );
    return { proofId: proof.id, version: proof.version };
  }

  await db.transaction(async (tx) => {
    await tx.query(`update orders set status = 'approved', approved_at = now(), updated_at = now() where id = $1`, [orderId]);
    await tx.query(
      `insert into status_events (order_id, from_status, to_status, actor_id, actor_role, note, created_at)
       values ($1,$2,'approved',$3,'customer','Proof approved — released to production', now())`,
      [orderId, order.status, userId],
    );
    await generateArtifacts(tx, orderId, userId);
  });

  return { proofId: proof.id, version: proof.version };
}

/**
 * Customer edits a design that already has a proof in flight → a NEW proof
 * version is created and the approval gate re-opens.
 */
export async function supersedeProofForDesign(db: Db, designId: string): Promise<string | null> {
  const { rows: items } = await db.query<{ id: string; order_id: string }>(
    `select oi.id, oi.order_id from order_items oi
       join orders o on o.id = oi.order_id
      where oi.design_id = $1 and o.status = 'awaiting_approval'
      order by oi.created_at desc limit 1`,
    [designId],
  );
  const item = items[0];
  if (!item) return null;

  const { rows: designRows } = await db.query<DesignRow>(`select * from designs where id = $1`, [designId]);
  const doc = designRows[0]?.doc as DesignDoc | undefined;
  if (!doc) return null;

  const { rows: versionRows } = await db.query<{ v: number | null }>(
    `select max(version) as v from proofs where order_item_id = $1`,
    [item.id],
  );
  const nextVersion = (versionRows[0].v ?? 0) + 1;

  const { rows: proofRows } = await db.query<{ id: string }>(
    `insert into proofs (order_item_id, design_id, version, doc, status, note, created_at)
     values ($1,$2,$3,$4,'pending',$5, now()) returning id`,
    [item.id, designId, nextVersion, doc, 'Revision submitted by customer'],
  );
  const proofId = proofRows[0].id;

  await db.query(`update order_items set active_proof_id = $1 where id = $2`, [proofId, item.id]);
  await db.query(
    `insert into status_events (order_id, from_status, to_status, actor_id, actor_role, note, created_at)
     values ($1,'awaiting_approval','awaiting_approval',NULL,'customer',$2, now())`,
    [item.order_id, `Proof v${nextVersion} submitted for approval`],
  );
  return proofId;
}

/* -------------------------------------------------------------------------- */
/* Transitions                                                                */
/* -------------------------------------------------------------------------- */

export async function transitionOrder(
  db: Db,
  orderId: string,
  to: OrderStatus,
  actor: { id: string | null; role: string },
  note?: string | null,
): Promise<OrderRow> {
  const order = await getOrder(db, orderId);
  if (!order) throw new OrderError('Order not found.', 404);

  const allowed = TRANSITIONS[order.status] ?? [];
  if (!allowed.includes(to)) {
    throw new OrderError(
      `Cannot move from “${STATUS_META[order.status].label}” to “${STATUS_META[to].label}”.`,
      409,
    );
  }

  // Hard gate: nothing reaches the press without a signed-off proof.
  if (to === 'approved' || to === 'queued' || to === 'in_production') {
    const items = await getOrderItems(db, orderId);
    for (const item of items) {
      const proof = item.active_proof_id
        ? (await db.query<ProofRow>(`select status from proofs where id = $1`, [item.active_proof_id])).rows[0]
        : null;
      if (!proof || proof.status !== 'approved') {
        throw new OrderError(
          'Blocked: every line needs an approved proof before production can start.',
          409,
        );
      }
    }
  }

  const stamps: Partial<Record<OrderStatus, string>> = {
    approved: 'approved_at',
    shipped: 'shipped_at',
    completed: 'completed_at',
  };
  const stamp = stamps[to];

  await db.transaction(async (tx) => {
    await tx.query(
      `update orders set status = $1, updated_at = now()${stamp ? `, ${stamp} = now()` : ''} where id = $2`,
      [to, orderId],
    );
    await tx.query(
      `insert into status_events (order_id, from_status, to_status, actor_id, actor_role, note, created_at)
       values ($1,$2,$3,$4,$5,$6, now())`,
      [orderId, order.status, to, actor.id, actor.role, note ?? null],
    );
  });

  return (await getOrder(db, orderId))!;
}

/** Creates a fresh design + proof by copying a previous order's artwork. */
export async function reorder(db: Db, sourceOrderId: string, userId: string): Promise<CreatedOrder> {
  const source = await getOrder(db, sourceOrderId);
  if (!source) throw new OrderError('Original order not found.', 404);
  if (source.user_id !== userId) throw new OrderError('That order belongs to another account.', 403);
  if (source.status === 'cancelled') throw new OrderError('That order was cancelled.', 409);

  const items = await getOrderItems(db, sourceOrderId);
  const item = items[0];
  if (!item) throw new OrderError('Original order has no lines.', 409);

  const { rows: designRows } = await db.query<DesignRow>(`select * from designs where id = $1`, [
    item.design_id ?? '',
  ]);
  const sourceDesign = designRows[0];
  if (!sourceDesign) throw new OrderError('Original artwork is no longer available.', 410);

  const doc = sourceDesign.doc as DesignDoc;
  const product = await resolveProductFromDb(db, doc.meta.productSlug);
  if (!product) throw new OrderError('That product is no longer available.', 410);

  // Copy the artwork so editing the reorder cannot mutate the historical one.
  const { rows: newDesignRows } = await db.query<{ id: string }>(
    `insert into designs (user_id, name, product_slug, doc, created_at, updated_at)
     values ($1,$2,$3,$4, now(), now()) returning id`,
    [userId, `${sourceDesign.name} (reorder)`, sourceDesign.product_slug, doc],
  );

  // Previously approved artwork skips the gate: identical art, already signed off.
  const sourceProof = item.active_proof_id
    ? (await db.query<ProofRow>(`select * from proofs where id = $1`, [item.active_proof_id])).rows[0]
    : null;
  const preapproved =
    sourceProof?.status === 'approved' ? { doc: sourceProof.doc as DesignDoc, version: sourceProof.version } : null;

  return createOrderFromDesign(db, {
    userId,
    designId: newDesignRows[0].id,
    shipping: (source.shipping as unknown as Record<string, string>) ?? {},
    customerNote: `Reorder of ${source.order_number}`,
    preapproved,
  });
}

/** Writes a brand-new design (used by the configurator → studio hand-off). */
export async function createDesign(
  db: Db,
  input: { userId: string; name: string; productSlug: string; doc: DesignDoc },
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into designs (user_id, name, product_slug, doc, created_at, updated_at)
     values ($1,$2,$3,$4, now(), now()) returning id`,
    [input.userId, input.name, input.productSlug, input.doc],
  );
  return rows[0].id;
}

/** Convenience used by the configurator preview endpoint. */
export function previewDocFor(
  productSlug: string,
  size: { w: number; h: number },
  config: Config,
): DesignDoc | null {
  const product = getProduct(productSlug);
  if (!product) return null;
  return createDefaultDoc(product, size, config);
}
