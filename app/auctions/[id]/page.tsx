/**
 * app/auctions/[id]/page.tsx — Server Component container for a single auction.
 *
 * Distributed Systems note:
 *   Fetches initial state server-side (avoiding an extra client round-trip),
 *   then hands off to AuctionClient which subscribes to the Realtime broker
 *   for live updates via the Publish-Subscribe pattern.
 */

import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import AuctionClient from "./AuctionClient";
import type { Auction, Bid } from "@/lib/types";

interface PageProps {
  // Next.js 15: params is a Promise
  params: Promise<{ id: string }>;
}

export default async function AuctionPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();

  // Parallel fetch: auction details + current user session
  const [auctionResult, userResult] = await Promise.all([
    supabase
      .from("auctions")
      .select("*, profiles(full_name)")
      .eq("id", id)
      .single(),
    supabase.auth.getUser(),
  ]);

  if (auctionResult.error || !auctionResult.data) notFound();

  // Fetch the most recent bids for initial render
  const { data: bids } = await supabase
    .from("bids")
    .select("*, profiles(full_name)")
    .eq("auction_id", id)
    .order("amount", { ascending: false })
    .limit(20);

  return (
    <AuctionClient
      auction={auctionResult.data as Auction}
      initialBids={(bids ?? []) as Bid[]}
      currentUserId={userResult.data.user?.id ?? null}
    />
  );
}
