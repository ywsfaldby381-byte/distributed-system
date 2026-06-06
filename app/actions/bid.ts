"use server";

/**
 * app/actions/bid.ts — Server Action for placing bids with Rate Limiting.
 *
 * DISTRIBUTED SYSTEMS REQUIREMENT 9: SECURITY
 *
 * This Server Action wraps the `place_bid` RPC with an additional security
 * layer: RATE LIMITING. The client no longer calls `supabase.rpc()` directly;
 * instead, the call flows through this trusted server node, which enforces
 * access control before forwarding to the database.
 *
 * Attack Surface Mitigated:
 *   • DENIAL OF SERVICE (DoS) — Lecture 9, Slide 3
 *     A malicious or misbehaving client could flood the system with rapid
 *     bid requests, overwhelming the database server. Rate limiting ensures
 *     no single user can place more than 5 bids in a 10-second window.
 *
 * Architecture:
 *   Client (browser) ──Server Action──> Server (Node.js) ──RPC──> PostgreSQL
 *   The server node acts as a trusted gatekeeper, applying rate limiting
 *   before the request reaches the database. This is a classic pattern in
 *   distributed systems: push security logic to a perimeter node.
 */

import { createClient } from "@/lib/supabase/server";
import type { PlaceBidResult } from "@/lib/types";

// ─── In-memory rate limiting state ──────────────────────────────────────────
// Map<userId, timestamp[]> — timestamps of recent bid attempts per user.
// This lives in the server process memory (one instance per Node.js process).
// For production, use Redis or similar distributed cache; for this academic
// demonstration, an in-memory Map suffices.
const bidRateMap = new Map<string, number[]>();

const RATE_LIMIT_WINDOW_MS = 10_000; // 10 seconds
const RATE_LIMIT_MAX_BIDS = 5;       // max 5 bids per window

/**
 * Cleans up expired timestamps and returns the count of recent bids.
 */
function getRecentBidCount(userId: string): number {
  const now = Date.now();
  const timestamps = bidRateMap.get(userId) ?? [];
  const recent = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  bidRateMap.set(userId, recent);
  return recent.length;
}

/**
 * Records a new bid timestamp for the user.
 */
function recordBidAttempt(userId: string): void {
  const timestamps = bidRateMap.get(userId) ?? [];
  timestamps.push(Date.now());
  bidRateMap.set(userId, timestamps);
}

// ─── Server Action ──────────────────────────────────────────────────────────

export async function placeBid(
  auctionId: string,
  amount: number
): Promise<PlaceBidResult & { rateLimited?: boolean; retryAfterMs?: number }> {
  // 1. Authenticate via Supabase session cookie (server-side)
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "You must be logged in to place a bid." };
  }

  // ───────────────────────────────────────────────────────────────────────────
  // DISTRIBUTED SYSTEMS REQUIREMENT 9: Mitigating Denial of Service (DoS)
  // attacks via Rate Limiting (Lecture 9, Slide 3).
  //
  // Check how many bids this user has placed in the last 10 seconds.
  // If they exceed the threshold, block the request before it reaches
  // the database — preventing resource exhaustion at the data tier.
  // ───────────────────────────────────────────────────────────────────────────
  const recentCount = getRecentBidCount(user.id);

  if (recentCount >= RATE_LIMIT_MAX_BIDS) {
    return {
      success: false,
      error: "Rate Limit Exceeded. Please wait before placing another bid.",
      rateLimited: true,
      retryAfterMs: RATE_LIMIT_WINDOW_MS,
    };
  }

  // 2. Record this attempt before forwarding (approximate — race-tolerant)
  recordBidAttempt(user.id);

  // 3. Forward the bid to the database via the place_bid RPC
  const { data, error: rpcError } = await supabase.rpc("place_bid", {
    p_auction_id: auctionId,
    p_bidder_id: user.id,
    p_amount: amount,
  });

  if (rpcError) {
    return { success: false, error: rpcError.message };
  }

  return data as PlaceBidResult;
}
