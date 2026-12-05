# Database schema — Digital Heroes

Single source of truth: `lib/db/schema.ts` (`SCHEMA_SQL`). The same SQL runs on
embedded PGlite (local) and hosted Postgres (Supabase).

## ER summary

```
users ──< sessions >── orders ──< order_items >── designs
                                │
                                └─── proofs >── artifacts (print_pdf, merge_csv, manifest_json)
```

- `users` — one row per account (`customer` | `admin`), `is_active` gate.
- `sessions` — app-managed sessions; token stored as SHA-256 hash only.
- `designs` — customer artwork (`doc` JSONB = DesignDoc with zones + elements).
- `orders` — transactional order header; money columns are integer minor units (GBP pence).
- `order_items` — one line per order (the product snapshot: config, size, prices, design_id, merge_rows).
- `proofs` — versioned proof per order item (`doc` snapshot = frozen proof artwork).
- `artifacts` — generated production files (print PDF / merge CSV / job manifest).
- `status_events` — append-only state history for orders and proofs.

## Tables

### `users`

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid pk | |
| email | text unique | |
| password_hash | text | scrypt, includes salt |
| full_name | text | |
| company | text nullable | |
| phone | text nullable | |
| role | text check in ('customer','admin') | |
| is_active | boolean | suspension gate (sessions revoked) |
| created_at / last_login_at | timestamptz | |

### `sessions`

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid pk | |
| user_id | uuid fk → users | |
| token_hash | text | SHA-256 of the random token — never the token itself |
| user_agent | text nullable | |
| expires_at | timestamptz | |
| created_at | timestamptz | |

### `designs`

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid pk | |
| user_id | uuid fk → users | |
| name | text | |
| product_slug | text | catalogue slug snapshot |
| doc | jsonb | DesignDoc (version, width/height mm, background, zones, elements, meta.config) |
| thumb | text nullable | base64 PNG preview |

### `orders`

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid pk | |
| order_number | text unique | `DH-{year}-{nextval('order_number_seq')}` |
| user_id | uuid fk → users | |
| status | text check | pipeline status |
| currency | text | `'GBP'` |
| subtotal_cents / discount_cents / shipping_cents / tax_cents / total_cents | int | integer minor units; VAT applied to goods+shipping |
| quantity | int | ordered units |
| shipping | jsonb | delivery address |
| customer_note | text nullable | |
| placed_at / approved_at / shipped_at / completed_at | timestamptz nullable | lifecycle stamps |
| created_at / updated_at | timestamptz | |

### `order_items`

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid pk | |
| order_id | uuid fk → orders | |
| product_slug / division / product_name | text | catalogue snapshot |
| config | jsonb | resolved parameter set (setup, material, …) |
| width_mm / height_mm | int | chosen size |
| quantity | int | units |
| list_unit_price_cents / unit_price_cents / discount_pct / line_total_cents | int | pricing snapshot |
| design_id | uuid nullable fk → designs | artwork source |
| active_proof_id | uuid nullable fk → proofs | proof in flight |
| merge_rows | jsonb nullable | variable-data rows for the CSV merge |

### `proofs`

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid pk | |
| order_item_id | uuid fk → order_items | |
| design_id | uuid nullable | artwork source |
| version | int | starts at 1, increments on supersede |
| doc | jsonb | frozen proof artwork snapshot |
| status | text check | `pending` \| `approved` \| `rejected` |
| note | text nullable | customer-facing revision note |
| created_by / decided_at / decided_by | … | audit trail |

### `artifacts`

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid pk | |
| order_id / order_item_id | uuid fk | parent |
| kind | text check | `print_pdf` \| `merge_csv` \| `manifest_json` |
| filename / mime_type / byte_size / encoding / checksum | … | content stored (base64 for binary) |
| created_at | timestamptz | |

### `status_events`

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid pk | |
| order_id | uuid fk → orders | |
| from_status / to_status | text | nullable origin |
| actor_id / actor_role | … | who moved it |
| note | text nullable | |

## Ordering / identifiers

- Order numbers: `DH-{year}-{nextval('order_number_seq')}` (sequence starts at 1001 in seed → e.g. `DH-2026-1001`).
- Design element ids: `<prefix>-<counter>-<rand>`.

## Status lifecycle

`TRANSITIONS` in `lib/orders/service.ts` is the authoritative machine:

```
awaiting_approval → approved → queued → in_production → finishing → quality_check
                ↘ (on_hold / cancelled from any open state)
```

- **Proof gate**: nothing may move to `approved` / `queued` / `in_production`
  without every line item's active proof being `approved`.
- Proof versions: first proof created with the order (`v1`, status `pending`);
  a customer edit of an order's design (via studio save + `supersede`) cuts a new
  version and re-opens the gate.

## Pricing model (summary)

- Money is integer minor units (GBP pence) end-to-end.
- Unit price scales with chosen area: `baseUnitCents × (areaCm² / referenceAreaCm²)`, floored at `minUnitCents`.
- Options multiply / surcharge per unit and add one-off setup.
- Volume tiers discount the per-unit price (`STANDARD_TIERS` / per-product overrides).
- VAT (default 20%) applies to goods + shipping at order level.

Full detail: `lib/pricing/engine.ts`, `lib/catalog/*`, `lib/design/*`.
