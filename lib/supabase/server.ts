/**
 * lib/supabase/server.ts
 *
 * Server-side Supabase client for use in Server Components, Route Handlers,
 * Server Actions, and Middleware.
 *
 * Distributed Systems note:
 *   This client runs exclusively on the server node. It reads cookies to
 *   rehydrate the user's auth session, enabling secure server-side rendering
 *   while respecting RLS policies. The SERVICE_ROLE_KEY is never sent to the
 *   client — it stays within the trusted server boundary of the distributed
 *   system, preventing privilege escalation from untrusted nodes.
 */

import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Returns a Supabase client configured for the server environment.
 * Must be called inside an async Server Component, Route Handler, or
 * Server Action where the Next.js `cookies()` API is available.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }: { name: string; value: string; options: CookieOptions }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // setAll is called from a Server Component where cookies cannot be
            // mutated. This is safe to ignore if you have a middleware that
            // refreshes the session before it expires.
          }
        },
      },
    }
  );
}
