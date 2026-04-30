/**
 * app/profile/page.tsx — Server Component: User Profile / Dashboard
 *
 * Fetches two data sets server-side:
 *   1. Auctions published by the current user (seller_id = user.id)
 *   2. Auctions the user WON: ended auctions where the user's highest bid
 *      equals the auction's current_price (the final winning amount).
 */

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import type { Auction } from "@/lib/types";
import ProfileClient from "./ProfileClient";

export default async function ProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth");

  // ── 1. My published auctions ──────────────────────────────────────────────
  const { data: myAuctions } = await supabase
    .from("auctions")
    .select("*, categories(name, icon)")
    .eq("seller_id", user.id)
    .order("created_at", { ascending: false });

  // ── 2. Won auctions ───────────────────────────────────────────────────────
  // Fetch all bids by this user on ended auctions, joined with auction details.
  // A bid is "winning" when its amount equals the auction's final current_price.
  const { data: myBids } = await supabase
    .from("bids")
    .select(
      "amount, auction_id, auctions!inner(id, title, description, image_url, start_price, current_price, end_time, status, seller_id, category_id, created_at, categories(name, icon))"
    )
    .eq("bidder_id", user.id)
    .eq("auctions.status", "ended");

  // Deduplicate per auction (user may have placed multiple bids) and keep only
  // the user's highest bid per auction, then keep only the winning ones.
  const bestBidByAuction = new Map<
    string,
    { amount: number; auction: Auction }
  >();
  for (const row of myBids ?? []) {
    const auctionData = row.auctions as unknown as Auction;
    const existing = bestBidByAuction.get(row.auction_id);
    if (!existing || row.amount > existing.amount) {
      bestBidByAuction.set(row.auction_id, {
        amount: row.amount,
        auction: auctionData,
      });
    }
  }

  const wonAuctions: Array<Auction & { winning_amount: number }> = [];
  for (const { amount, auction } of bestBidByAuction.values()) {
    if (amount === auction.current_price) {
      wonAuctions.push({ ...auction, winning_amount: amount });
    }
  }

  return (
    <ProfileClient
      myAuctions={(myAuctions as Auction[]) ?? []}
      wonAuctions={wonAuctions}
      userEmail={user.email ?? ""}
    />
  );
}
