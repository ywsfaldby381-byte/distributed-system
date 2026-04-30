/**
 * lib/supabase/client.ts
 *
 * Browser-side Supabase client for use in Client Components ("use client").
 *
 * Distributed Systems note:
 *   This client communicates with Supabase over HTTPS (REST + WebSocket).
 *   It uses only the ANON key, which is safe to expose publicly.
 *   Row Level Security (RLS) policies on the database enforce what this
 *   client can read/write, preventing unauthorized distributed access.
 */

import { createBrowserClient } from "@supabase/ssr";

/**
 * Returns a Supabase client configured for the browser environment.
 * Call this inside Client Components or browser-only hooks.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
