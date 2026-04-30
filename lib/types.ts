/**
 * lib/types.ts — Shared TypeScript types for the Auction System.
 * Keeping types in one place ensures consistency between Server Components,
 * Client Components, and Server Actions across the distributed presentation layer.
 */

export type Profile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
};

/**
 * DISTRIBUTED SYSTEMS: Topic in the Topic-Based Pub-Sub model.
 * Categories act as named channels (topics). Publishers (sellers) tag auctions
 * with a topic; subscribers register interest per topic via user_subscriptions.
 */
export type Category = {
  id: string;
  name: string;
  slug: string;
  icon: string;
};

/**
 * DISTRIBUTED SYSTEMS: Subscription record.
 * Represents subscribe(topic) in the Pub-Sub model — user registers interest
 * in a named topic (category). The broker (Supabase Realtime) routes INSERT
 * events on the `auctions` table ONLY to subscribers of the matching category.
 */
export type UserSubscription = {
  user_id: string;
  category_id: string;
  created_at: string;
  categories?: Category | null;
};

export type Auction = {
  id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  start_price: number;
  current_price: number;
  end_time: string;
  status: "active" | "ended" | "cancelled";
  seller_id: string;
  category_id: string | null;
  created_at: string;
  profiles?: Pick<Profile, "full_name"> | null;
  categories?: Pick<Category, "name" | "icon"> | null;
};

export type Bid = {
  id: string;
  auction_id: string;
  bidder_id: string;
  amount: number;
  created_at: string;
  profiles?: Pick<Profile, "full_name"> | null;
};

/**
 * Response shape returned by the `place_bid` PostgreSQL RPC.
 * Distributed Systems note: this is the contract between the remote
 * procedure and the client caller.
 */
export type PlaceBidResult = {
  success: boolean;
  bid_id?: string;
  new_price?: number;
  error?: string;
};
