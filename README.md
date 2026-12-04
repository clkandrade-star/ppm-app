# PPM Final Quality & Item Tracking (ISBA 3720 – Group 4)

Next.js web app on the consolidated PPM schema (Supabase/PostgreSQL, `ppm` schema).

**MVP workflow:** Production order → create a unit barcode → complete its routing steps in order → record inspections (Pass/Fail + defect code) → unit is *ready to ship* only if every required inspection passed. A failed inspection puts the unit **on hold**.

## Screens
| Screen | Path | What it does |
|---|---|---|
| Production orders | `/` | Lists orders with customer, item, routing revision, units created/complete. Search + status filter. |
| Order detail | `/orders/[id]` | Order details, unit list, **Create unit** (INSERT `production_item`). |
| Track a unit | `/track?barcode=…` | Routing steps with status; **Complete step N** (INSERT `operation_activity`, `inspection`, `inspection_defect`). |

## Business rules (enforced on the server, in `app/actions.js`)
1. Units created for an order cannot exceed `production_order.quantity_planned`.
2. Barcode is required, 3–50 letters/numbers/hyphens, and unique.
3. No units can be added to a Completed order.
4. Routing steps must be completed in `sequence_no` order (no skipping).
5. Steps with `requires_inspection = true` need a **Quality Inspector** and a Pass/Fail result.
6. A Fail result requires a defect code; a Pass cannot have one.
7. A failed inspection puts the unit on hold: no further steps (including packaging) until rework is authorized.
8. Order status: Planned → **In Progress** when the first unit is created → **Completed** when every planned unit finishes every step.

## Setup
1. Supabase SQL Editor: if not already loaded, run `sql/ppm_schema.sql`, then `sql/ppm_group4_data.sql`. Then run **`sql/app_seed.sql`** (adds employees + defect codes).
2. Copy `.env.example` to `.env.local` and paste your Supabase **Transaction pooler** connection string (Connect → Transaction pooler, port 6543) with your password.
3. `npm install` then `npm run dev` → http://localhost:3000

## Deploy to Vercel
1. Push this folder to a GitHub repo (`.env.local` is git-ignored, so the password is never pushed).
2. vercel.com → Add New → Project → import the repo (framework: Next.js, defaults).
3. Before deploying, open **Environment Variables** and add `DATABASE_URL` = your pooler string.
4. Deploy. Your URL is `https://<project>.vercel.app`.

## Security
The database connection lives only in server code (`lib/db.js` imports `server-only`). The browser never gets the connection string, and no Supabase key is sent to the client.

## Demo helpers
- `sql/demo_checks.sql`: queries to run in DBeaver to show the rows the app created.
- `sql/reset_shop_floor.sql`: clears units/activities/inspections and resets order statuses, so you can rerun the demo.
