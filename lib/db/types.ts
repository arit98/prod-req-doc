/**
 * Row types mirroring `lib/db/schema.ts`.
 *
 * These are the raw database shapes. Higher-level domain types (catalogue
 * definitions, design documents, price quotes) live next to their feature
 * code in `lib/catalog`, `lib/design` and `lib/pricing`.
 */

export type UserRole = 'customer' | 'admin';

export type OrderStatus =
  | 'awaiting_approval'
  | 'approved'
  | 'queued'
  | 'in_production'
  | 'finishing'
  | 'quality_check'
  | 'ready_to_ship'
  | 'shipped'
  | 'completed'
  | 'on_hold'
  | 'cancelled';

export type ProofStatus = 'pending' | 'approved' | 'rejected';

export type ArtifactKind = 'print_pdf' | 'merge_csv' | 'manifest_json';

export interface ProductRow {
  id: string;
  slug: string;
  division: string;
  name: string;
  tagline: string;
  description: string;
  highlights: string[];
  sizing: unknown;
  params: unknown;
  pricing: unknown;
  definition: unknown;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  company: string | null;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  email_verified: boolean;
  created_at: string;
  last_login_at: string | null;
}

/** UserRow without the password hash — safe to send to the client. */
export type PublicUser = Omit<UserRow, 'password_hash'>;

export interface SessionRow {
  id: string;
  user_id: string;
  token_hash: string;
  user_agent: string | null;
  expires_at: string;
  created_at: string;
}

export interface DesignRow {
  id: string;
  user_id: string;
  name: string;
  product_slug: string;
  doc: unknown;
  thumb: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderRow {
  id: string;
  order_number: string;
  user_id: string;
  status: OrderStatus;
  currency: string;
  subtotal_cents: number;
  discount_cents: number;
  shipping_cents: number;
  tax_cents: number;
  total_cents: number;
  quantity: number;
  shipping: ShippingAddress | null;
  customer_note: string | null;
  placed_at: string | null;
  approved_at: string | null;
  shipped_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ShippingAddress {
  name: string;
  line1: string;
  line2?: string;
  city: string;
  postcode: string;
  country: string;
}

export interface OrderItemRow {
  id: string;
  order_id: string;
  product_slug: string;
  division: string;
  product_name: string;
  config: Record<string, unknown>;
  width_mm: number;
  height_mm: number;
  quantity: number;
  list_unit_price_cents: number;
  unit_price_cents: number;
  discount_pct: number;
  line_total_cents: number;
  design_id: string | null;
  active_proof_id: string | null;
  merge_rows: MergeRow[] | null;
  created_at: string;
}

export type MergeRow = Record<string, string | number>;

export interface ProofRow {
  id: string;
  order_item_id: string;
  design_id: string | null;
  version: number;
  doc: unknown;
  preview_png: string | null;
  status: ProofStatus;
  note: string | null;
  created_by: string | null;
  created_at: string;
  decided_at: string | null;
  decided_by: string | null;
}

export interface ArtifactRow {
  id: string;
  order_id: string;
  order_item_id: string | null;
  kind: ArtifactKind;
  filename: string;
  mime_type: string;
  byte_size: number;
  content: string;
  encoding: 'utf8' | 'base64';
  checksum: string | null;
  created_at: string;
}

export interface StatusEventRow {
  id: string;
  order_id: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  actor_id: string | null;
  actor_role: string;
  note: string | null;
  created_at: string;
}

/**
 * An order as the customer sees it: the authoritative money columns plus the
 * first line item's product name / division for display purposes.
 */
export type CustomerOrderRow = OrderRow & { product_name: string | null; division: string | null; proof_version: number | null; proof_status: string | null };

/** An order enriched with the customer who placed it, for the admin board. */
export type AdminOrderRow = OrderRow & {
  full_name: string;
  email: string;
  company: string | null;
  proof_version: number | null;
  proof_status: string | null;
  artifact_count: number;
  product_name: string | null;
};
