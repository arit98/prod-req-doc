/**
 * Canonical database schema — single source of truth.
 *
 * The same DDL runs against:
 *   • PGlite (embedded Postgres/WASM) for zero-config local development, and
 *   • Supabase / any hosted PostgreSQL 14+ in production (set DATABASE_URL).
 *
 * Design notes
 * ------------
 * • Money is stored as INTEGER MINOR UNITS (pence/cents). Never floats — this
 *   keeps order totals byte-exact and makes reconciliation trivial.
 * • Statuses are TEXT + CHECK constraints rather than ENUM types. Adding a
 *   status is then a one-line code change plus a constraint swap, with no
 *   `ALTER TYPE` migration locking the table.
 * • The product catalogue is code-driven (parameter-driven sizing) and is
 *   SNAPSHOTTED onto each order item at purchase time, so historical orders
 *   never change price or shape when the catalogue evolves.
 * • `updated_at` is maintained by application code (not triggers) so the DDL
 *   behaves identically on PGlite and hosted Postgres.
 */

export const SCHEMA_SQL = /* sql */ `
-- NOTE: no extensions are required. gen_random_uuid() is built into PostgreSQL
-- 13+ (and PGlite is built on a modern Postgres), so the former pgcrypto call
-- is unnecessary - and PGlite cannot install native extensions at all.

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------
create table if not exists users (
  id             uuid primary key default gen_random_uuid(),
  email          text not null unique,
  password_hash  text not null,              -- scrypt: "scrypt$N$r$p$salt$hash"
  full_name      text not null,
  company        text,
  phone          text,
  role           text not null default 'customer'
                   check (role in ('customer','admin')),
  is_active      boolean not null default true,
  email_verified boolean not null default false,
  created_at     timestamptz not null default now(),
  last_login_at  timestamptz
);

create table if not exists email_verification_tokens (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  token_hash  text not null unique,          -- sha256 of the verification token
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create index if not exists email_verification_user_idx on email_verification_tokens(user_id);

create table if not exists password_reset_tokens (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  token_hash  text not null unique,          -- sha256 of the reset token
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create index if not exists password_reset_user_idx on password_reset_tokens(user_id);

create table if not exists divisions (
  id             text primary key,
  name           text not null,
  short          text not null,
  tagline        text not null default '',
  description    text not null default '',
  accent         text not null default '#FF5C1A',
  process        text not null default '',
  lead_time_days integer not null default 3,
  is_active      boolean not null default true,
  sort_order     integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  token_hash  text not null unique,          -- sha256 of the cookie value
  user_agent  text,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create index if not exists sessions_user_idx    on sessions(user_id);
create index if not exists sessions_expiry_idx  on sessions(expires_at);

-- ---------------------------------------------------------------------------
-- Designs (saved artwork) — the editable source of truth for proofs
-- ---------------------------------------------------------------------------
create table if not exists designs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users(id) on delete cascade,
  name         text not null,
  product_slug text not null,                -- catalogue reference (code-driven)
  doc          jsonb not null,               -- DesignDoc: zones + elements, all in mm
  thumb        text,                         -- data-URL preview for the account grid
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists designs_user_idx on designs(user_id, updated_at desc);

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
create sequence if not exists order_number_seq start 1001;

create table if not exists orders (
  id                uuid primary key default gen_random_uuid(),
  order_number      text not null unique,
  user_id           uuid not null references users(id) on delete cascade,
  status            text not null default 'awaiting_approval'
                      check (status in (
                        'awaiting_approval','approved','queued','in_production',
                        'finishing','quality_check','ready_to_ship','shipped',
                        'completed','on_hold','cancelled'
                      )),
  currency          text not null default 'INR',
  subtotal_cents    integer not null default 0,
  discount_cents    integer not null default 0,
  shipping_cents    integer not null default 0,
  tax_cents         integer not null default 0,
  total_cents       integer not null default 0,
  quantity          integer not null default 0,   -- sum of item quantities
  shipping          jsonb,                        -- {name,line1,line2,city,postcode,country}
  customer_note     text,
  placed_at         timestamptz,
  approved_at       timestamptz,
  shipped_at        timestamptz,
  completed_at      timestamptz,
  payment_id        text,                         -- Razorpay payment ID
  payment_signature text,                         -- Razorpay signature (for audit)
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists orders_user_idx    on orders(user_id, created_at desc);
create index if not exists orders_status_idx  on orders(status, created_at);

create table if not exists order_items (
  id                   uuid primary key default gen_random_uuid(),
  order_id             uuid not null references orders(id) on delete cascade,
  product_slug         text not null,
  division             text not null,             -- labels | race-numbers | mtb-boards | ...
  product_name         text not null,             -- catalogue snapshot
  config               jsonb not null,            -- resolved parameter values
  width_mm             double precision not null,
  height_mm            double precision not null,
  quantity             integer not null check (quantity > 0),
  list_unit_price_cents integer not null,         -- before volume discount
  unit_price_cents     integer not null,          -- after volume discount
  discount_pct         double precision not null default 0,
  line_total_cents     integer not null,
  design_id            uuid references designs(id) on delete set null,
  active_proof_id      uuid,                      -- FK added after proofs exists
  merge_rows           jsonb,                     -- variable-data rows for CSV merge
  created_at           timestamptz not null default now()
);
create index if not exists order_items_order_idx on order_items(order_id);

-- ---------------------------------------------------------------------------
-- Proofing — versioned, with a hard approval gate
-- ---------------------------------------------------------------------------
create table if not exists proofs (
  id            uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references order_items(id) on delete cascade,
  design_id     uuid references designs(id) on delete set null,
  version       integer not null,
  doc           jsonb not null,               -- frozen snapshot of the artwork
  preview_png   text,                         -- base64 PNG proof image
  status        text not null default 'pending'
                  check (status in ('pending','approved','rejected')),
  note          text,                         -- customer / prepress comment
  created_by    uuid references users(id) on delete set null,
  created_at    timestamptz not null default now(),
  decided_at    timestamptz,
  decided_by    uuid references users(id) on delete set null,
  unique (order_item_id, version)
);
create index if not exists proofs_item_idx   on proofs(order_item_id, version desc);
create index if not exists proofs_status_idx on proofs(status);

alter table order_items
  add constraint order_items_active_proof_fk
  foreign key (active_proof_id) references proofs(id) on delete set null;

-- ---------------------------------------------------------------------------
-- Production files — generated per order, downloadable from the admin console
-- ---------------------------------------------------------------------------
create table if not exists artifacts (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references orders(id) on delete cascade,
  order_item_id uuid references order_items(id) on delete cascade,
  kind          text not null
                  check (kind in ('print_pdf','merge_csv','manifest_json')),
  filename      text not null,
  mime_type     text not null,
  byte_size     integer not null default 0,
  content       text not null,                -- PDF -> base64, CSV/JSON -> utf-8 text
  encoding      text not null default 'utf8' check (encoding in ('utf8','base64')),
  checksum      text,                         -- sha256, for prepress verification
  created_at    timestamptz not null default now()
);
create index if not exists artifacts_order_idx on artifacts(order_id, kind);

-- ---------------------------------------------------------------------------
-- Audit trail for the production pipeline
-- ---------------------------------------------------------------------------
create table if not exists status_events (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references orders(id) on delete cascade,
  from_status text,
  to_status  text not null,
  actor_id   uuid references users(id) on delete set null,
  actor_role text not null default 'system',
  note       text,
  created_at timestamptz not null default now()
);
create index if not exists status_events_order_idx on status_events(order_id, created_at);

-- ---------------------------------------------------------------------------
-- Dynamic product catalogue
-- ---------------------------------------------------------------------------
create table if not exists products (
  id          text primary key,
  slug        text not null unique,
  division    text not null,
  name        text not null,
  tagline     text not null default '',
  description text not null default '',
  highlights  jsonb not null default '[]'::jsonb,
  sizing      jsonb not null default '{}'::jsonb,
  params      jsonb not null default '[]'::jsonb,
  pricing     jsonb not null default '{}'::jsonb,
  definition  jsonb not null default '{}'::jsonb,
  is_active   boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists products_division_idx on products(division, is_active, sort_order);
create index if not exists products_slug_idx on products(slug);
`;

/** Number of statements — used by the bootstrap to report applied schema. */
export const SCHEMA_STATEMENT_COUNT = SCHEMA_SQL.split(';').length;
