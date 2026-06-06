/**
 * lib/supabase/service.ts
 *
 * Server-side Supabase client using the SERVICE_ROLE_KEY.
 * This client BYPASSES all Row Level Security policies — it acts with
 * full administrative privileges on the database.
 *
 * Distributed Systems note:
 *   The service role key is a SHARED SECRET stored only in server-side
 *   environment variables. It is NEVER exposed to the browser. This
 *   follows the principle of least privilege: the browser talks to
 *   Supabase through the anon key + RLS, while trusted server processes
 *   (Route Handlers, Server Actions) may use the service role key for
 *   privileged operations like audit logging.
 *
 * Security:
 *   • Only import and use this client in server-only code (Route
 *     Handlers, Server Actions, Server Components).
 *   • Never expose the SERVICE_ROLE_KEY to the client bundle.
 */

import { createServerClient } from "@supabase/ssr";

/**
 * Returns a Supabase client with service_role privileges.
 * Use this for admin operations such as audit logging, migrations,
 * or reading data that should not be publicly accessible.
 *
 * WARNING: This client bypasses RLS. Use sparingly and carefully.
 */
export function createServiceClient() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => [],
        setAll: () => {},
      },
    }
  );
}
