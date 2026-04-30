# CHANGELOG  Real-Time Online Auction System

## [v0.1.0]  2026-04-28  (Initial Setup)

### Project Info
| Key | Value |
|-----|-------|
| Course | Distributed Systems |
| Stack | Next.js 15  TypeScript  Tailwind CSS  Supabase |
| Supabase Project ID | `nbevtjytwbkiipijmqll` |
| Auth Status | Logged in via Supabase CLI (`npx supabase login`) |

---

## Changes Made

### 1. Next.js Project Initialization
- Manually bootstrapped Next.js 15 (App Router, TypeScript, Tailwind CSS).
- `create-next-app` could not be used directly because the folder name `YOUSEF` contains uppercase letters which npm rejects as a package name  project was initialized manually instead with `name: "auction-system"` in `package.json`.
- Installed all dependencies via `npm install`.
- Patched **CVE-2025-66478** by upgrading Next.js to `latest` via `npm install next@latest`.

**Files created:**
- `package.json`  project name `auction-system`, all deps listed
- `tsconfig.json`  strict TypeScript, path alias `@/*`
- `next.config.ts`
- `tailwind.config.ts`
- `postcss.config.mjs`
- `eslint.config.mjs`  extends `next/core-web-vitals` + `next/typescript`
- `.gitignore`
- `app/globals.css`  Tailwind base/components/utilities
- `app/layout.tsx`  root layout with Inter font and metadata
- `app/page.tsx`  landing page with auction feature cards (lucide-react icons)

---

### 2. Supabase CLI Setup
- `supabase` binary was not on PATH  used `npx supabase` instead.
- Ran `npx supabase init --force` which regenerated `supabase/config.toml` with the official full template (major_version updated to 17, per_worker edge runtime, etc.).
- Logged in via `npx supabase login`  token created successfully for `cli_DESKTOP-2M4JV5V`.

**Files created:**
- `supabase/config.toml`  project_id `YOUSEF`, db major_version `17`
- `supabase/seed.sql`  placeholder seed file (commented-out sample data)
- `supabase/functions/.gitkeep`  empty directory placeholder for Edge Functions

---

### 3. Database Schema Migration
**File:** `supabase/migrations/00001_initial_schema.sql`

#### Tables
| Table | Key Columns |
|-------|-------------|
| `profiles` | `id` (FK  `auth.users`), `full_name`, `avatar_url`, `created_at` |
| `auctions` | `id`, `title`, `description`, `start_price`, `current_price`, `end_time`, `status`, `seller_id` (FK  `profiles`) |
| `bids` | `id`, `auction_id` (FK  `auctions`), `bidder_id` (FK  `profiles`), `amount`, `created_at` |

#### Trigger
- `on_auth_user_created`  auto-inserts a row into `profiles` when a new user registers via Supabase Auth.

#### Row Level Security (RLS)
| Table | Policy |
|-------|--------|
| `profiles` | Public SELECT  owner-only UPDATE |
| `auctions` | Public SELECT  `auth.uid() = seller_id` INSERT/UPDATE |
| `bids` | Public SELECT  `auth.uid() = bidder_id` INSERT |

#### RPC: `place_bid` (Remote Procedure Call)
- Parameters: `p_auction_id UUID`, `p_bidder_id UUID`, `p_amount NUMERIC`
- Uses `SELECT ... FOR UPDATE` (row-level lock) to prevent race conditions under concurrent distributed clients.
- Validates: auction exists  status is `active`  not expired  amount > `current_price`.
- On success: inserts into `bids`, updates `auctions.current_price`, returns JSON `{ success, bid_id, new_price }`.
- On failure: returns JSON `{ success: false, error: "..." }` without throwing.
- Fulfils the **Remote Invocation** requirement of the Distributed Systems course.

---

### 4. Supabase Client Utilities
**File:** `lib/supabase/client.ts`
- Browser-side client using `createBrowserClient` from `@supabase/ssr`.
- Uses `NEXT_PUBLIC_SUPABASE_ANON_KEY` only  safe to expose publicly.
- For use in `"use client"` components.

**File:** `lib/supabase/server.ts`
- Server-side async client using `createServerClient` from `@supabase/ssr`.
- Reads/writes cookies via Next.js `cookies()` API to rehydrate auth sessions.
- `SUPABASE_SERVICE_ROLE_KEY` never reaches the client  stays in the trusted server boundary.
- `CookieOptions` imported explicitly from `@supabase/ssr` to satisfy TypeScript strict mode.

---

### 5. Environment Variables
**File:** `.env.local` (git-ignored)

| Variable | Purpose |
|----------|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | Public API URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anon JWT |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only privileged JWT |
| `DATABASE_URL` | Direct PostgreSQL connection string |
| `SUPABASE_PROJECT_ID` | `nbevtjytwbkiipijmqll` |
| `SUPABASE_DB_PASSWORD` | DB password |

---

## Current Project State

| Area | Status |
|------|--------|
| Next.js scaffold | Done |
| Dependencies installed | Done (`npm install`) |
| Next.js CVE-2025-66478 | Patched (upgraded to latest) |
| `.env.local` | Done |
| Supabase CLI | Installed & logged in |
| `supabase/config.toml` | Done (via `npx supabase init --force`) |
| Database migration file | Done (not yet pushed) |
| Supabase client utilities | Done |
| Schema pushed to remote DB | **Pending** |
| Dev server tested | **Pending** |

---

## Next Steps

```bash
# 1. Link CLI to your remote Supabase project
npx supabase link --project-ref nbevtjytwbkiipijmqll

# 2. Push the migration to the remote database
npx supabase db push

# 3. Start the development server
npm run dev
```
