"use client";

/*
 * ============================================================================
 * AuctionClient.tsx — Client Component for real-time auction interaction.
 *
 * DISTRIBUTED SYSTEMS CONCEPTS IMPLEMENTED:
 *
 * 1. REMOTE PROCEDURE CALL (RPC) — Task 3
 *    The `place_bid` function is a PostgreSQL stored procedure invoked
 *    remotely via `supabase.rpc(...)`. The bidding logic (validation,
 *    atomicity, locking) runs on the remote database server node, not
 *    on the client. This is a classic RPC pattern where the caller
 *    treats the remote function as if it were local.
 *
 * 2. PUBLISH-SUBSCRIBE / INDIRECT COMMUNICATION — Task 4
 *    Supabase Realtime acts as an EVENT BROKER (middleware):
 *    • Publishers  : Any client that inserts a bid row triggers a DB event.
 *    • Broker      : Supabase Realtime receives the PostgreSQL WAL change
 *                    and broadcasts it over WebSocket (TCP) connections.
 *    • Subscribers : All connected clients on this channel receive the event
 *                    WITHOUT polling — true push-based indirect communication.
 *    This decouples producers and consumers in both time and space, a core
 *    property of the Pub-Sub paradigm in Distributed Systems.
 *
 * 3. WEB SERVICES — Task 7 (Requirement 7)
 *    When the seller clicks "End Auction & Process Payment", this component
 *    makes an HTTP POST to our REST Web Service endpoint (/api/notify-winner).
 *    The Web Service simulates an external third-party provider (email / payment)
 *    and demonstrates Loose Coupling, Interoperability, and Service Orientation.
 *    The auction client does NOT embed notification logic — it delegates to the
 *    service via a standard HTTP + JSON contract.
 * ============================================================================
 */

import { useEffect, useState, useRef, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Clock,
  TrendingUp,
  Users,
  AlertCircle,
  CheckCircle2,
  Wifi,
  WifiOff,
  ArrowRight,
  Gavel,
  Ban,
  Loader2,
  Globe,
  Eye,
  Pencil,
  CalendarClock,
  MessageSquare,
} from "lucide-react";
import P2PChat from "@/components/P2PChat";
import { placeBid } from "@/app/actions/bid";
import { toast } from "sonner";
import type { Auction, Bid, PlaceBidResult } from "@/lib/types";
import Link from "next/link";

// ─── SHA-256 Validation Helper ──────────────────────────────────────────
// A valid SHA-256 hash is a 64-character hexadecimal string. This is the
// format of the GUID used in our P2P DFS for content-based file addressing
// (Lecture 8, Slide 34).
const SHA256_REGEX = /^[a-f0-9]{64}$/;

/**
 * Builds a virtual peer node path for a SHA-256 GUID.
 * DISTRIBUTED SYSTEMS (Lecture 10, Slide 13 — Flat File Service):
 *   The SHA-256 hash acts as the Unique File Identifier (UFID). The client
 *   resolves it to a physical path via the Directory Service (our naming
 *   convention: /p2p_nodes/node_<name>/<GUID>.png).
 */
function buildNodePath(imageUrl: string, node: "node_alpha" | "node_beta"): string {
  return `/p2p_nodes/${node}/${imageUrl}.png`;
}

/**
 * Determines the initial image source URL.
 * If the stored image_url is a valid SHA-256 hash (GUID), construct the
 * path to the node_alpha replica. Otherwise treat as a direct URL.
 */
function resolveImageUrl(imageUrl: string | null): string | null {
  if (!imageUrl) return null;
  if (SHA256_REGEX.test(imageUrl)) {
    return buildNodePath(imageUrl, "node_alpha");
  }
  return imageUrl;
}

interface Props {
  auction: Auction;
  initialBids: Bid[];
  currentUserId: string | null;
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

function formatTimeLeft(endTime: string): string {
  const diff = new Date(endTime).getTime() - Date.now();
  if (diff <= 0) return "منتهٍ";
  const d = Math.floor(diff / 86_400_000);
  const h = Math.floor((diff % 86_400_000) / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1_000);
  if (d > 0) return `${d}ي ${h}س ${m}د`;
  if (h > 0) return `${h}س ${m}د ${s}ث`;
  return `${m}د ${s}ث`;
}

export default function AuctionClient({
  auction,
  initialBids,
  currentUserId,
}: Props) {
  const [currentPrice, setCurrentPrice] = useState(auction.current_price);
  const [bids, setBids] = useState<Bid[]>(initialBids);
  // Ref so the auction-close handler can read the latest bids without stale closure
  const bidsRef = useRef<Bid[]>(initialBids);
  const [bidAmount, setBidAmount] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // DISTRIBUTED SYSTEMS: Failure Masking & Fault Tolerance (Lecture 10, Slide 10).
  // If node_alpha fails to serve the image, we fall back to the replica on node_beta.
  // If both replicas fail, we show a placeholder. This masks individual node failures
  // from the user, providing transparent fault tolerance.
  const [imageSrc, setImageSrc] = useState<string | null>(() => resolveImageUrl(auction.image_url));

  const handleImageError = () => {
    if (!auction.image_url) return;
    if (SHA256_REGEX.test(auction.image_url)) {
      setImageSrc((prev) => {
        if (prev?.includes("node_alpha")) {
          return buildNodePath(auction.image_url!, "node_beta");
        }
        return null;
      });
    } else {
      setImageSrc(null);
    }
  };
  // Initialize empty to avoid SSR/client Date.now() mismatch; populated on mount
  const [timeLeft, setTimeLeft] = useState("");
  // DISTRIBUTED SYSTEMS: Track whether the WebSocket channel is connected
  const [isConnected, setIsConnected] = useState(false);
  // DISTRIBUTED SYSTEMS: Real-Time Presence — count of concurrent viewers
  const [viewersCount, setViewersCount] = useState(1);
  // Local mirror of auction status so the UI reacts immediately when seller ends it
  const [auctionStatus, setAuctionStatus] = useState<string>(auction.status);
  // DISTRIBUTED SYSTEMS REQ 7: Web Service call state
  const [isEndingAuction, setIsEndingAuction] = useState(false);
  const [webServiceResult, setWebServiceResult] = useState<{
    success: boolean;
    message: string;
    transactionId?: string;
  } | null>(null);
  const [newEndTime, setNewEndTime] = useState("");
  const [isExtending, setIsExtending] = useState(false);
  const [extendMsg, setExtendMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Create the Supabase browser client once for the lifetime of this component
  const supabase = useRef(createClient()).current;

  const isAuctionActive =
    auctionStatus === "active" && new Date(auction.end_time) > new Date();
  const isSeller = currentUserId === auction.seller_id;

  // ─── Countdown timer ───────────────────────────────────────────────────────
  // Set initial value on mount (not SSR) to avoid hydration mismatch with Date.now()
  useEffect(() => {
    setTimeLeft(formatTimeLeft(auction.end_time));
    const interval = setInterval(
      () => setTimeLeft(formatTimeLeft(auction.end_time)),
      1_000
    );
    return () => clearInterval(interval);
  }, [auction.end_time]);

  // Keep bidsRef current so auction-close handler reads fresh data (no stale closure)
  useEffect(() => {
    bidsRef.current = bids;
  }, [bids]);

  // ─── DISTRIBUTED SYSTEMS REQUIREMENT 7: Web Service — End Auction ──────────
  //
  // When the seller clicks "End Auction & Process Payment":
  //   Step 1: Update `auctions.status` to 'closed' via Supabase client.
  //   Step 2: Call our REST Web Service at /api/notify-winner via HTTP POST.
  //           This service simulates an external payment/notification provider.
  //           Loose Coupling: the auction UI and notification logic are separate.
  //   Step 3: Display the Web Service response as a notification.
  // ───────────────────────────────────────────────────────────────────────────
  const handleEndAuction = useCallback(async () => {
    if (!isSeller || !currentUserId) return;
    setIsEndingAuction(true);
    setWebServiceResult(null);

    // Step 1: Persist status change to the database
    const { error: updateError } = await supabase
      .from("auctions")
      .update({ status: "ended" })
      .eq("id", auction.id)
      .eq("seller_id", currentUserId);

    if (updateError) {
      setWebServiceResult({ success: false, message: updateError.message });
      setIsEndingAuction(false);
      return;
    }

    // Optimistically update local status so the UI reflects the change immediately
    setAuctionStatus("ended");

    // Step 2: Call the external Web Service via HTTP POST (REST)
    // DISTRIBUTED SYSTEMS REQUIREMENT 7: This fetch is the Web Service invocation.
    // The service is language-agnostic and communicates via HTTP + JSON,
    // demonstrating Interoperability and Loose Coupling.
    const highestBid = bids[0];
    try {
      const response = await fetch("/api/notify-winner", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // DISTRIBUTED SYSTEMS REQ 9: Shared Secret — authenticate with the
          // Web Service using the pre-shared API key (mitigates Masquerading).
          "x-api-key": "my_super_secret_key_123",
        },
        body: JSON.stringify({
          auctionId: auction.id,
          winnerId: highestBid?.bidder_id ?? "none",
          amount: currentPrice,
          itemTitle: auction.title,
        }),
      });
      const result = await response.json();
      // Step 3: Display the Web Service response
      setWebServiceResult(result);
    } catch {
      setWebServiceResult({
        success: false,
        message: "Web Service unreachable. The auction was closed locally.",
      });
    } finally {
      setIsEndingAuction(false);
    }
  }, [
    auction.id,
    auction.title,
    bids,
    currentPrice,
    currentUserId,
    isSeller,
    supabase,
  ]);

  // ─── DISTRIBUTED SYSTEMS REQUIREMENT: Publish-Subscribe via Realtime ───────
  //
  // This useEffect establishes a WebSocket (TCP) channel to Supabase Realtime.
  // The channel subscribes to INSERT events on the `bids` table filtered to
  // this specific auction (content-based filtering — a Pub-Sub feature).
  //
  // Communication is INDIRECT:
  //   • The bidding client does NOT send updates to this client directly.
  //   • All messages pass through the Supabase Realtime broker.
  //   • This component reacts to events without knowing who published them.
  //
  // This fulfils "Indirect Communication — Event-Based Middleware" as defined
  // in the Distributed Systems course.
  // ───────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    const channel = supabase
      .channel(`auction-room-${auction.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT", // Subscribe only to new bids (not updates/deletes)
          schema: "public",
          table: "bids",
          // Content-based filter: only receive events for THIS auction
          filter: `auction_id=eq.${auction.id}`,
        },
        (payload) => {
          // BROKER DELIVERY: event pushed over WebSocket → update local state
          const newBid = payload.new as Bid;
          setCurrentPrice(newBid.amount);
          setBids((prev) => {
            // Avoid duplicate events (Realtime can occasionally re-deliver)
            if (prev.some((b) => b.id === newBid.id)) return prev;
            return [newBid, ...prev];
          });
          // TOAST: notify all subscribers of the new bid via sonner
          toast.success(`🔥 تم تقديم مزايدة جديدة: ${formatCurrency(newBid.amount)}`);
        }
      )
      .subscribe((status) => {
        // Track WebSocket handshake / connection state
        setIsConnected(status === "SUBSCRIBED");
      });

    // Cleanup: remove channel subscription when component unmounts.
    // This prevents memory leaks and dangling WebSocket connections.
    return () => {
      supabase.removeChannel(channel);
    };
  }, [auction.id, supabase]);

  // ─── DISTRIBUTED SYSTEMS: Real-Time Presence ───────────────────────────────
  //
  // Supabase Realtime Presence lets each client broadcast a small state object
  // ("I am here") to all other subscribers on the same channel. The broker
  // maintains a Conflict-free Replicated Data Type (CRDT) state map that
  // merges presence entries from all connected peers.
  //
  // This demonstrates SHARED STATE distribution across nodes without a
  // central polling server — a key distributed systems property.
  // ───────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    const presenceChannel = supabase.channel(`presence-auction-${auction.id}`);

    presenceChannel
      .on("presence", { event: "sync" }, () => {
        // Count unique keys in the presence state map (one per client)
        const state = presenceChannel.presenceState();
        setViewersCount(Math.max(1, Object.keys(state).length));
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          // Broadcast this client's presence to the channel
          await presenceChannel.track({
            user_id: currentUserId ?? `anon-${Date.now()}`,
            online_at: new Date().toISOString(),
          });
        }
      });

    return () => {
      supabase.removeChannel(presenceChannel);
    };
  }, [auction.id, currentUserId, supabase]);

  // ─── DISTRIBUTED SYSTEMS: Real-Time Auction Status Updates ─────────────────
  //
  // Subscribes to UPDATE events on this specific auction row. When the seller
  // ends the auction, the Supabase Realtime broker pushes the status change to
  // ALL connected viewers simultaneously — demonstrating broadcast delivery in
  // the Pub-Sub paradigm. No page refresh or polling is needed.
  //
  // The winner (highest bidder) receives a personalised victory toast;
  // all other viewers see an informational "auction ended" notice.
  // ───────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    const auctionChannel = supabase
      .channel(`auction-closed-${auction.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "auctions",
          filter: `id=eq.${auction.id}`,
        },
        (payload) => {
          const updated = payload.new as { status: string };
          if (updated.status !== "active") {
            // Functional update lets us read previous status atomically
            setAuctionStatus((prev) => {
              if (prev === "active") {
                const winner = bidsRef.current[0];
                if (!isSeller) {
                  if (winner?.bidder_id === currentUserId) {
                    toast.success("🎉 لقد فزت بهذا المزاد!", {
                      description: `فازت مزايدتك بقيمة ${formatCurrency(winner.amount)}. تهانينا!`,
                      duration: 15000,
                    });
                  } else {
                    toast.info("🔨 انتهى هذا المزاد.", { duration: 6000 });
                  }
                }
              }
              return updated.status;
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(auctionChannel);
    };
  }, [auction.id, currentUserId, isSeller, supabase]);

  // ─── DISTRIBUTED SYSTEMS REQUIREMENT: Remote Procedure Call (RPC) ─────────
  //
  // `supabase.rpc('place_bid', {...})` is a Remote Procedure Call:
  //   • The `place_bid` logic runs atomically on the PostgreSQL server node.
  //   • It uses SELECT ... FOR UPDATE (distributed locking) to prevent
  //     race conditions under concurrent bids from multiple clients.
  //   • The client simply calls the function and awaits the result, treating
  //     the remote server as a transparent extension of the local execution.
  //
  // This fulfils "Remote Invocation — RPC" from the Distributed Systems course.
  // ───────────────────────────────────────────────────────────────────────────
  const handleBid = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!currentUserId) return;

      setError(null);
      setSuccess(null);

      const amount = parseFloat(bidAmount);
      if (isNaN(amount) || amount <= currentPrice) {
        setError(`Bid must be greater than ${formatCurrency(currentPrice)}.`);
        return;
      }

      setIsSubmitting(true);

      // DISTRIBUTED SYSTEMS REQ 9: Rate Limiting — bids now flow through a
      // Server Action that enforces rate limiting before reaching the database.
      const result = await placeBid(auction.id, amount);

      setIsSubmitting(false);

      if (!result.success) {
        setError(result.error ?? "Bid failed. Please try again.");
      } else {
        setSuccess(
          `تم تقديم مزايدتك بقيمة ${formatCurrency(amount)} بنجاح! سيقوم وسيط Realtime بتحديث جميع العملاء المتصلين.`
        );
        setBidAmount("");
        // Note: currentPrice will also update automatically via the
        // Pub-Sub channel above when the INSERT event is broadcast.
      }
    },
    [auction.id, bidAmount, currentPrice, currentUserId]
  );

  return (
    <div className="min-h-screen bg-[#eef2f8] py-10">
      <div className="container mx-auto px-4 max-w-5xl">
        {/* Back link */}
        <Link
          href="/auctions"
          className="inline-flex items-center gap-1.5 text-brand-primary/60 hover:text-brand-primary text-sm mb-6 transition-colors"
        >
          <ArrowRight className="w-4 h-4" />
          العودة إلى المزادات
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* ── LEFT: Auction details + bid form ─────────────────────────── */}
          <div className="lg:col-span-2 space-y-5">
            {/* Auction info card */}
            <div className="bg-white rounded-xl border border-brand-secondary shadow-sm overflow-hidden">
              {/* Full-width auction image */}
              {imageSrc ? (
                <img
                  src={imageSrc}
                  alt={auction.title}
                  onError={handleImageError}
                  className="w-full h-56 object-cover"
                />
              ) : null}

              <div className="p-6">
                <div className="flex items-start justify-between gap-4 mb-2">
                  <h1 className="text-2xl font-bold text-brand-primary leading-tight">
                    {auction.title}
                  </h1>
                  <span
                    className={`flex-shrink-0 text-xs px-2.5 py-1 rounded-full border font-medium ${
                      isAuctionActive
                        ? "bg-green-500/20 text-green-400 border-green-500/30"
                        : "bg-slate-600/30 text-slate-400 border-slate-600/40"
                    }`}
                  >
                    {isAuctionActive ? "مباشر" : auctionStatus === "ended" ? "منتهٍِ" : "مغلق"}
                  </span>
                </div>

                {/* Real-Time Presence badge */}
                <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-4">
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    <span className="font-semibold text-brand-primary">{viewersCount}</span>
                    {" "}{viewersCount === 1 ? "شخص" : "أشخاص"} يشاهدون هذا المزاد الآن
                  </span>
                </div>

                {auction.description && (
                  <p className="text-slate-500 mb-5 leading-relaxed">
                    {auction.description}
                  </p>
                )}

                {/* Price + timer grid */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-brand-secondary/20 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-slate-500 text-sm mb-1.5">
                      <TrendingUp className="w-4 h-4" />
                      السعر الحالي
                    </div>
                    <div className="text-3xl font-bold text-brand-primary tabular-nums">
                      {formatCurrency(currentPrice)}
                    </div>
                    <div className="text-slate-400 text-xs mt-1">
                      بدأ بـ {formatCurrency(auction.start_price)}
                    </div>
                  </div>

                  <div className="bg-brand-secondary/20 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-slate-500 text-sm mb-1.5">
                      <Clock className="w-4 h-4" />
                      الوقت المتبقي
                    </div>
                    <div
                      className={`text-3xl font-bold tabular-nums ${
                        timeLeft === "منتهٍ" ? "text-red-500" : "text-brand-primary"
                      }`}
                    >
                      {timeLeft}
                    </div>
                    <div className="text-slate-400 text-xs mt-1">
                      ينتهي {new Date(auction.end_time).toLocaleString("ar-SA")}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ── DISTRIBUTED SYSTEMS REQ 7: Seller Web Service panel ────── */}
            {isSeller && (
              <div className="bg-white rounded-xl border border-brand-primary/30 shadow-sm p-6">
                <div className="flex items-center gap-2 mb-3">
                  <Globe className="w-5 h-5 text-brand-primary" />
                  <h2 className="text-brand-primary font-semibold">تحكم البائع</h2>
                  <span className="text-xs bg-brand-primary/10 text-brand-primary border border-brand-primary/20 px-2 py-0.5 rounded-full mr-auto">
                    خدمة ويب
                  </span>
                </div>
                <p className="text-slate-500 text-sm mb-4">
                  سيؤدي إغلاق المزاد إلى استدعاء خدمة ويب خارجية (REST API)
                  لمعالجة الدفع وإشعار الفائز.
                </p>

                {/* Web Service response notification */}
                {webServiceResult && (
                  <div
                    className={`flex items-start gap-2 rounded-lg p-3 text-sm mb-4 border ${
                      webServiceResult.success
                        ? "bg-green-400/10 text-green-400 border-green-400/20"
                        : "bg-red-400/10 text-red-400 border-red-400/20"
                    }`}
                  >
                    {webServiceResult.success ? (
                      <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div>{webServiceResult.message}</div>
                      {webServiceResult.transactionId && (
                        <div className="text-xs opacity-70 mt-1 font-mono">
                          Ref: {webServiceResult.transactionId}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <button
                  onClick={handleEndAuction}
                  disabled={isEndingAuction || !isAuctionActive}
                  className="w-full flex items-center justify-center gap-2 bg-brand-primary hover:bg-brand-primary/90 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-lg transition-colors shadow-sm"
                >
                  {isEndingAuction ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      جارٍ استدعاء خدمة الويب...
                    </>
                  ) : !isAuctionActive ? (
                    <>
                      <Ban className="w-4 h-4" />
                      المزاد مغلق بالفعل
                    </>
                  ) : (
                    <>
                      <Globe className="w-4 h-4" />
                      إنهاء المزاد ومعالجة الدفع
                    </>
                  )}
                </button>
              </div>
            )}

            {/* ── Seller: Edit Panel (replaces bid form) ────────────────────── */}
            {isSeller && isAuctionActive && (
              <div className="bg-white rounded-xl border border-brand-secondary shadow-sm p-6">
                <div className="flex items-center gap-2 mb-4">
                  <Pencil className="w-5 h-5 text-brand-primary" />
                  <h2 className="text-brand-primary font-semibold">تعديل المزاد</h2>
                </div>
                <p className="text-slate-400 text-xs mb-4">
                  بوصفك صاحب المزاد لا يمكنك المزايدة عليه، لكن يمكنك تمديد مدته.
                </p>
                <div className="space-y-3">
                  <div>
                    <label className="text-slate-600 text-sm block mb-1.5 flex items-center gap-1.5">
                      <CalendarClock className="w-4 h-4" />
                      تمديد تاريخ انتهاء المزاد
                    </label>
                    <input
                      type="datetime-local"
                      value={newEndTime}
                      onChange={(e) => setNewEndTime(e.target.value)}
                      min={new Date(Date.now() + 60_000).toISOString().slice(0, 16)}
                      className="w-full bg-white text-slate-800 rounded-lg px-4 py-2.5 border border-brand-secondary focus:border-brand-primary focus:outline-none"
                    />
                  </div>

                  {extendMsg && (
                    <div
                      className={`flex items-start gap-2 rounded-lg p-3 text-sm border ${
                        extendMsg.ok
                          ? "bg-green-400/10 text-green-600 border-green-400/20"
                          : "bg-red-400/10 text-red-500 border-red-400/20"
                      }`}
                    >
                      {extendMsg.ok ? (
                        <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      )}
                      {extendMsg.text}
                    </div>
                  )}

                  <button
                    disabled={!newEndTime || isExtending}
                    onClick={async () => {
                      if (!newEndTime || !currentUserId) return;
                      const chosen = new Date(newEndTime);
                      if (chosen <= new Date(auction.end_time)) {
                        setExtendMsg({ ok: false, text: "يجب اختيار تاريخ أحدث من التاريخ الحالي" });
                        return;
                      }
                      setIsExtending(true);
                      setExtendMsg(null);
                      const { error } = await supabase
                        .from("auctions")
                        .update({ end_time: chosen.toISOString() })
                        .eq("id", auction.id)
                        .eq("seller_id", currentUserId);
                      if (error) {
                        setExtendMsg({ ok: false, text: error.message });
                      } else {
                        setExtendMsg({ ok: true, text: "تم تمديد مدة المزاد بنجاح" });
                        setNewEndTime("");
                      }
                      setIsExtending(false);
                    }}
                    className="w-full flex items-center justify-center gap-2 bg-brand-primary hover:bg-brand-primary/90 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-lg transition-colors shadow-sm"
                  >
                    {isExtending ? (
                      <><Loader2 className="w-4 h-4 animate-spin" /> جارٍ الحفظ...</>
                    ) : (
                      <><CalendarClock className="w-4 h-4" /> تمديد مدة المزاد</>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Bid form — hidden for the seller */}
            {currentUserId && !isSeller ? (
              isAuctionActive ? (
                <div className="bg-white rounded-xl border border-brand-secondary shadow-sm p-6">
                  <div className="flex items-center gap-2 mb-4">
                    <Gavel className="w-5 h-5 text-brand-primary" />
                    <h2 className="text-brand-primary font-semibold">قدّم مزايدة</h2>
                  </div>

                  <form onSubmit={handleBid} className="space-y-3">
                    <div>
                      <label className="text-slate-600 text-sm block mb-1.5">
                        مزايدتك (يجب أن تتجاوز{" "}
                        <span className="text-brand-primary font-medium">
                          {formatCurrency(currentPrice)}
                        </span>
                        )
                      </label>
                      <input
                        type="number"
                        value={bidAmount}
                        onChange={(e) => setBidAmount(e.target.value)}
                        step="0.01"
                        min={currentPrice + 0.01}
                        placeholder={`مثال: ${(currentPrice + 10).toFixed(2)}`}
                        required
                        className="w-full bg-white text-slate-800 rounded-lg px-4 py-2.5 border border-brand-secondary focus:border-brand-primary focus:outline-none placeholder:text-slate-400"
                      />
                    </div>

                    {error && (
                      <div className="flex items-start gap-2 text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg p-3 text-sm">
                        <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                        {error}
                      </div>
                    )}
                    {success && (
                      <div className="flex items-start gap-2 text-green-400 bg-green-400/10 border border-green-400/20 rounded-lg p-3 text-sm">
                        <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                        {success}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full bg-brand-primary hover:bg-brand-primary/90 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-lg transition-colors shadow-sm"
                    >
                      {isSubmitting ? "جارٍ تقديم المزايدة..." : "تقديم المزايدة"}
                    </button>
                  </form>
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-brand-secondary p-6 text-center text-slate-500">
                  انتهى هذا المزاد. لا يمكن تقديم مزايدات أخرى.
                </div>
              )
            ) : !currentUserId ? (
              <div className="bg-white rounded-xl border border-brand-secondary shadow-sm p-6 text-center">
                <p className="text-slate-500 mb-4">
                  يجب تسجيل الدخول لتقديم مزايدة.
                </p>
                <Link
                  href="/auth"
                  className="inline-block bg-brand-primary hover:bg-brand-primary/90 text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-colors shadow-sm"
                >
                  تسجيل الدخول / إنشاء حساب
                </Link>
              </div>
            ) : null}
          </div>

          {/* ── RIGHT: Connection status + bid history ───────────────────── */}
          <div className="space-y-4">
            {/* Pub-Sub connection indicator
                DISTRIBUTED SYSTEMS: Shows live WebSocket (TCP) connection status.
                When SUBSCRIBED, this client is registered as a subscriber on the
                Supabase Realtime broker and will receive pushed events. */}
            <div
              className={`flex items-center gap-2.5 text-sm px-4 py-2.5 rounded-xl border ${
                isConnected
                  ? "bg-green-500/10 text-green-700 border-green-500/30"
                  : "bg-brand-secondary/20 text-slate-500 border-brand-secondary/50"
              }`}
            >
              {isConnected ? (
                <Wifi className="w-4 h-4" />
              ) : (
                <WifiOff className="w-4 h-4" />
              )}
              <div>
                <div className="font-medium">
                  {isConnected ? "النشر/الاشتراك نشط" : "جارٍ الاتصال..."}
                </div>
                <div className="text-xs opacity-70">
                  {isConnected
                    ? "قناة WebSocket مفتوحة"
                    : "جارٍ إنشاء اتصال TCP"}
                </div>
              </div>
            </div>

            {/* Bid history */}
            <div className="bg-white rounded-xl border border-brand-secondary shadow-sm p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2 text-brand-primary font-semibold">
                  <Users className="w-4 h-4 text-brand-primary" />
                  سجل المزايدات
                </div>
                <span className="text-slate-400 text-xs">{bids.length} مزايدة</span>
              </div>

              {bids.length === 0 ? (
                <p className="text-slate-400 text-sm text-center py-6">
                  لا توجد مزايدات بعد. كن الأول!
                </p>
              ) : (
                <ul className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {bids.map((bid, i) => (
                    <li
                      key={bid.id}
                      className={`flex items-center justify-between p-3 rounded-lg text-sm transition-all ${
                        i === 0
                          ? "bg-brand-primary/10 border border-brand-primary/20"
                          : "bg-brand-secondary/20"
                      }`}
                    >
                      <div className="min-w-0">
                        <div
                          className={`font-medium truncate ${
                            i === 0 ? "text-brand-primary" : "text-slate-700"
                          }`}
                        >
                          {/* DISTRIBUTED SYSTEMS REQUIREMENT: Enforcing "Anonymity" (Lecture 8, Slide 24). Users can participate without revealing their identity to others. */}
                          {bid.bidder_id === currentUserId ? "أنت" : "مزايد مجهول"}
                        </div>
                        <div className="text-slate-400 text-xs">
                          {new Date(bid.created_at).toLocaleTimeString("ar-SA")}
                        </div>
                      </div>
                      <span
                        className={`font-bold flex-shrink-0 ml-3 ${
                            i === 0 ? "text-brand-primary" : "text-slate-500"
                          }`}
                      >
                        {formatCurrency(bid.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* ── DISTRIBUTED SYSTEMS REQUIREMENT 8: Group Communication (Pub/Sub) ── */}
        {currentUserId && (
          <div className="mt-8">
            <div className="flex items-center gap-2 mb-3">
              <MessageSquare className="w-5 h-5 text-brand-primary" />
              <h2 className="text-brand-primary font-semibold">
                Live Auction Room Chat
              </h2>
              <span className="text-xs bg-brand-primary/10 text-brand-primary border border-brand-primary/20 px-2 py-0.5 rounded-full">
                Pub/Sub
              </span>
            </div>
            <P2PChat auctionId={auction.id} userId={currentUserId} />
          </div>
        )}
      </div>
    </div>
  );
}


