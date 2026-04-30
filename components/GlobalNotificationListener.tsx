"use client";

/**
 * components/GlobalNotificationListener.tsx
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * DISTRIBUTED SYSTEMS: Topic-Based Publish-Subscribe (Indirect Communication)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * This component implements the SUBSCRIBER role in the Pub-Sub model.
 * It is mounted globally (inside app/layout.tsx) so it is always active
 * while the user is authenticated — regardless of which page they are on.
 *
 * ARCHITECTURE NOTE — Client-Side Topic Routing:
 * ───────────────────────────────────────────────
 * Supabase Realtime's postgres_changes column-level filters
 * (e.g. `category_id=eq.<uuid>`) only function reliably when the table has
 * REPLICA IDENTITY FULL. Without it, the WAL filter is skipped server-side
 * and no events are delivered to filtered channels.
 *
 * Solution: open ONE unfiltered channel that receives ALL auction INSERTs,
 * then route events to the correct subscriber client-side using a Map built
 * from the user's `user_subscriptions` rows. This preserves all Pub-Sub
 * semantics at the application layer:
 *
 * HOW IT WORKS (Topic-Based Routing at the Application Layer):
 * ─────────────────────────────────────────────────────────────
 * 1. On mount, fetch the user's subscribed category IDs + category metadata.
 *    Build a Map<category_id → { name, icon }> for O(1) lookup.
 *
 * 2. Open a SINGLE Supabase Realtime channel subscribed to ALL INSERT events
 *    on the `auctions` table (no server-side filter).
 *
 * 3. In the event callback, read `payload.new.category_id` and look it up in
 *    the Map — this is the CLIENT-SIDE TOPIC ROUTING step.
 *    If the category_id is NOT in the Map, the event is silently discarded.
 *    If it IS in the Map, a toast notification is shown.
 *
 * 4. Skip self-notifications: if the new auction was created by the current
 *    user (seller_id === user.id), no toast is shown.
 *
 * 5. On unmount, remove the channel to prevent memory leaks.
 *
 * Key Pub-Sub properties preserved:
 *   • SPACE UNCOUPLING   — subscriber has no reference to any publisher.
 *   • TIME UNCOUPLING    — subscriptions persist in DB across sessions.
 *   • SELECTIVE DELIVERY — only auctions in subscribed categories produce
 *                          a notification for this subscriber.
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

type SubRow = {
  category_id: string;
  categories: { name: string; icon: string } | null;
};

export default function GlobalNotificationListener() {
  const supabase = useRef(createClient()).current;

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function setup() {
      // ── STEP 1: Identify the authenticated subscriber ─────────────────────
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      // ── STEP 2: Load the user's topic subscriptions into a lookup Map ──────
      //    Each row = subscribe(topic) previously called on /subscriptions page.
      const { data: subs, error } = await supabase
        .from("user_subscriptions")
        .select("category_id, categories(name, icon)")
        .eq("user_id", user.id);

      if (error || !subs?.length) return;

      // Build O(1) lookup: category_id → { name, icon }
      const topicMap = new Map<string, { name: string; icon: string }>();
      for (const row of subs as unknown as SubRow[]) {
        if (row.categories) topicMap.set(row.category_id, row.categories);
      }

      // ── STEP 3: ONE channel — all auction INSERTs, no server-side filter ───
      //    Server-side column filters require REPLICA IDENTITY FULL; we route
      //    client-side instead, which is semantically equivalent.
      channel = supabase
        .channel(`global-auction-notify-${user.id}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "auctions" },
          // ── STEP 4: Client-side topic routing ──────────────────────────────
          //    Discard events for unsubscribed categories and self-published
          //    auctions. Notify only when the topic matches the interest Map.
          (payload) => {
            const row = payload.new as {
              category_id?: string;
              title?: string;
              seller_id?: string;
            };

            // Skip if no category or if the current user is the seller
            if (!row.category_id) return;
            if (row.seller_id === user.id) return;

            // Client-side topic filter: is this category in the user's Map?
            const cat = topicMap.get(row.category_id);
            if (!cat) return; // not subscribed → discard silently

            // ── STEP 5: Event delivery ──────────────────────────────────────
            toast.success(
              `${cat.icon} مزاد جديد في فئة "${cat.name}"`,
              { description: row.title ?? "", duration: 8000 }
            );
          }
        )
        .subscribe();
    }

    setup();

    // ── STEP 6: Cleanup ───────────────────────────────────────────────────────
    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, [supabase]);

  return null;
}
