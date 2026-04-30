/**
 * app/auctions/page.tsx — Server Component: Auctions listing page.
 *
 * Distributed Systems note:
 *   Initial data is fetched server-side (SSR) on the Next.js node for fast
 *   first paint and SEO. The rendered HTML is sent to the client, then
 *   AuctionsClient hydrates and opens a Realtime WebSocket channel so all
 *   subsequent auction INSERT/UPDATE events are pushed without polling.
 */

import { createClient } from "@/lib/supabase/server";
import type { Auction, Category } from "@/lib/types";
import AuctionsClient from "./AuctionsClient";

export default async function AuctionsPage() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  const [{ data: auctions }, { data: categories }, { data: subs }] =
    await Promise.all([
      supabase
        .from("auctions")
        .select("*, profiles(full_name), categories(name, icon)")
        .eq("status", "active")
        .order("created_at", { ascending: false }),
      supabase
        .from("categories")
        .select("*")
        .order("name"),
      user
        ? supabase
            .from("user_subscriptions")
            .select("category_id")
            .eq("user_id", user.id)
        : Promise.resolve({ data: [] }),
    ]);

  const subscribedCategoryIds = (subs ?? []).map(
    (s: { category_id: string }) => s.category_id
  );

  return (
    <AuctionsClient
      initialAuctions={(auctions as Auction[]) ?? []}
      categories={(categories as Category[]) ?? []}
      subscribedCategoryIds={subscribedCategoryIds}
      isLoggedIn={!!user}
    />
  );
}
