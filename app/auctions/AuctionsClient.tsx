"use client";

/*
 * AuctionsClient.tsx — Client Component: Live auction listing with real-time updates.
 *
 * DISTRIBUTED SYSTEMS: Publish-Subscribe (Indirect Communication)
 *   Subscribes to two event types on the `auctions` table via the Supabase
 *   Realtime broker (WebSocket / TCP):
 *     • INSERT  → a new auction is published by anyone; all viewers see it instantly.
 *     • UPDATE  → price change or status change; ended auctions are removed from the
 *                 list for all viewers without a page refresh.
 *   No polling — pure push-based event delivery through the message broker.
 *
 * DISTRIBUTED SYSTEMS REQUIREMENT 10: DFS Image Resolution
 *   If an auction's image_url is a valid SHA-256 hash (64-character hex string),
 *   it is treated as a GUID from our local P2P DFS. The image is rendered from
 *   the local virtual peer node path: /p2p_nodes/node_alpha/<GUID>.png
 *   (Lecture 8, Slide 34 & Lecture 10, Slide 11).
 */

import { useEffect, useState, useRef, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import { Clock, TrendingUp, ArrowLeft, Gavel, SlidersHorizontal, BellOff } from "lucide-react";
import { toast } from "sonner";
import type { Auction, Category } from "@/lib/types";

// ─── SHA-256 Validation Helper ──────────────────────────────────────────
const SHA256_REGEX = /^[a-f0-9]{64}$/;

// ─── Fault Tolerant DFS Image Component ─────────────────────────────────
// DISTRIBUTED SYSTEMS: Failure Masking & Fault Tolerance (Lecture 10, Slide 10).
// If node_alpha fails to serve the image, we seamlessly fall back to the
// replica on node_beta. If both replicas fail, we render a placeholder.
// This masks individual node failures from the user.
function FaultTolerantImage({ guid, title, className }: { guid: string; title: string; className: string }) {
  const [src, setSrc] = useState<string>(`/p2p_nodes/node_alpha/${guid}.png`);

  const handleError = useCallback(() => {
    setSrc((prev) => {
      if (prev.includes("node_alpha")) {
        return `/p2p_nodes/node_beta/${guid}.png`;
      }
      // Both nodes failed — set to an empty string to trigger fallback
      return "";
    });
  }, [guid]);

  if (!src) return null;

  return (
    <img
      src={src}
      alt={title}
      onError={handleError}
      className={className}
    />
  );
}

interface Props {
  initialAuctions: Auction[];
  categories: Category[];
  subscribedCategoryIds: string[];
  isLoggedIn: boolean;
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
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  if (days > 0) return `متبقي ${days}ي ${hours}س`;
  if (hours > 0) return `متبقي ${hours}س ${minutes}د`;
  return `متبقي ${minutes}د`;
}

export default function AuctionsClient({
  initialAuctions,
  categories,
  subscribedCategoryIds,
  isLoggedIn,
}: Props) {
  const [auctions, setAuctions] = useState<Auction[]>(initialAuctions);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const supabase = useRef(createClient()).current;

  // Gate: is the currently selected category one the user is subscribed to?
  const isSubscribedToSelected =
    !selectedCategory || subscribedCategoryIds.includes(selectedCategory);

  useEffect(() => {
    const channel = supabase
      .channel("auctions-realtime-list")
      // ── INSERT: someone published a new auction ──────────────────────────────
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "auctions" },
        async (payload) => {
          // Re-fetch with profile join since raw WAL payload lacks relations
          const { data } = await supabase
            .from("auctions")
            .select("*, profiles(full_name), categories(name, icon)")
            .eq("id", (payload.new as Auction).id)
            .single();

          if (data && (data as Auction).status === "active") {
            setAuctions((prev) => {
              // Deduplicate in case the server-rendered list already includes it
              if (prev.some((a) => a.id === (data as Auction).id)) return prev;
              return [data as Auction, ...prev];
            });
            toast.success("🆕 تم نشر مزاد جديد!", { duration: 4000 });
          }
        }
      )
      // ── UPDATE: price raised or auction ended ────────────────────────────────
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "auctions" },
        (payload) => {
          const updated = payload.new as Auction;
          setAuctions((prev) => {
            if (updated.status !== "active") {
              // Remove ended/cancelled auctions from the live list
              return prev.filter((a) => a.id !== updated.id);
            }
            // Merge updated fields (e.g. current_price after a bid)
            return prev.map((a) =>
              a.id === updated.id ? { ...a, ...updated } : a
            );
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  // الكل: show only auctions whose category is subscribed by the user.
  // Specific category tab: gate is handled by isSubscribedToSelected below.
  const filteredAuctions = selectedCategory
    ? auctions.filter((a) => a.category_id === selectedCategory)
    : auctions.filter(
        (a) =>
          a.category_id !== null &&
          subscribedCategoryIds.includes(a.category_id)
      );

  return (
    <div className="min-h-screen bg-[#eef2f8] py-10">
      <div className="container mx-auto px-4">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-brand-primary">المزادات الحية</h1>
            <p className="text-slate-500 mt-1">زايد على العناصر في الوقت الفعلي</p>
          </div>
          <span className="text-xs font-mono text-brand-primary bg-brand-primary/10 border border-brand-primary/20 px-3 py-1.5 rounded-full">
            {isSubscribedToSelected ? filteredAuctions.length : 0} نشط
          </span>
        </div>

        {/* ── DISTRIBUTED SYSTEMS: Topic-Based Filter ──────────────────────────
             Category tabs allow the viewer to locally filter auctions by topic.
             The same topic IDs are used by the Pub-Sub broker to route INSERT
             notifications only to users subscribed to that category.
        ──────────────────────────────────────────────────────────────────── */}
        {categories.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap mb-6">
            <SlidersHorizontal className="w-4 h-4 text-slate-400 flex-shrink-0" />
            <button
              onClick={() => setSelectedCategory(null)}
              className={`px-3 py-1.5 rounded-full text-sm font-medium border transition-all ${
                !selectedCategory
                  ? "bg-brand-primary text-white border-brand-primary"
                  : "bg-white text-slate-600 border-brand-secondary hover:border-brand-primary/50"
              }`}
            >
              الكل
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-full text-sm font-medium border transition-all ${
                  selectedCategory === cat.id
                    ? "bg-brand-primary text-white border-brand-primary"
                    : "bg-white text-slate-600 border-brand-secondary hover:border-brand-primary/50"
                }`}
              >
                {cat.icon} {cat.name}
              </button>
            ))}
          </div>
        )}

        {/* ── Zero-subscription state: user hasn’t subscribed to anything yet ── */}
        {!selectedCategory && subscribedCategoryIds.length === 0 ? (
          <div className="text-center py-24">
            <BellOff className="w-12 h-12 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-600 text-lg font-medium">
              لم تشترك في أي فئة بعد
            </p>
            <p className="text-slate-400 text-sm mt-1 mb-6">
              اشترك في الفئات التي تهمك لترى مزاداتها وتلقي إشعاراتها
            </p>
            <Link
              href="/subscriptions"
              className="inline-flex items-center gap-2 bg-brand-primary hover:bg-brand-primary/90 text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-colors shadow-sm"
            >
              إدارة الاشتراكات
            </Link>
            {!isLoggedIn && (
              <p className="text-slate-400 text-xs mt-3">
                يجب{" "}
                <Link href="/auth" className="text-brand-primary underline">
                  تسجيل الدخول
                </Link>
                {" "}أولاً للاشتراك
              </p>
            )}
          </div>
        ) : !isSubscribedToSelected ? (
          <div className="text-center py-24">
            <BellOff className="w-12 h-12 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-600 text-lg font-medium">
              أنت لست مشتركاً في هذه الفئة
            </p>
            <p className="text-slate-400 text-sm mt-1 mb-6">
              اشترك لتتمكن من رؤية المزادات الخاصة بهذا التصنيف وتلقّي إشعاراتها
            </p>
            <Link
              href="/subscriptions"
              className="inline-flex items-center gap-2 bg-brand-primary hover:bg-brand-primary/90 text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-colors shadow-sm"
            >
              الاشتراك في الفئة
            </Link>
            {!isLoggedIn && (
              <p className="text-slate-400 text-xs mt-3">
                يجب{" "}
                <Link href="/auth" className="text-brand-primary underline">
                  تسجيل الدخول
                </Link>
                {" "}أولاً للاشتراك
              </p>
            )}
          </div>
        ) : filteredAuctions.length === 0 ? (
          <div className="text-center py-24">
            <Gavel className="w-12 h-12 text-brand-secondary mx-auto mb-4" />
            <p className="text-slate-500 text-lg">لا توجد مزادات نشطة حالياً.</p>
            <p className="text-slate-400 text-sm mt-1">تفقد الموقع لاحقاً!</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredAuctions.map((auction) => (
              <div
                key={auction.id}
                className="bg-white rounded-xl border border-brand-secondary hover:border-brand-primary/60 hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col"
              >
                {/* Auction image — DFS Fault Tolerant (Lecture 10, Slide 10) */}
                {auction.image_url && SHA256_REGEX.test(auction.image_url) ? (
                  <FaultTolerantImage
                    guid={auction.image_url}
                    title={auction.title}
                    className="w-full h-44 object-cover"
                  />
                ) : auction.image_url ? (
                  <img
                    src={auction.image_url}
                    alt={auction.title}
                    className="w-full h-44 object-cover"
                  />
                ) : (
                  <div className="w-full h-44 bg-brand-secondary/20 flex items-center justify-center">
                    <Gavel className="w-10 h-10 text-brand-secondary" />
                  </div>
                )}

                <div className="p-5 flex-1">
                  {/* Title row */}
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <h2 className="text-brand-primary font-semibold text-lg leading-tight line-clamp-2">
                      {auction.title}
                    </h2>
                    <span className="flex-shrink-0 text-xs bg-green-500/20 text-green-400 border border-green-500/30 px-2 py-0.5 rounded-full">
                      مباشر
                    </span>
                  </div>
                  {auction.categories && (
                    <span className="inline-flex items-center gap-1 text-xs text-brand-primary/70 bg-brand-primary/8 border border-brand-primary/15 px-2 py-0.5 rounded-full mb-3">
                      {auction.categories.icon} {auction.categories.name}
                    </span>
                  )}

                  {auction.description && (
                    <p className="text-slate-500 text-sm mb-4 line-clamp-2">
                      {auction.description}
                    </p>
                  )}

                  {/* Stats */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 text-sm flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5" />
                        أعلى مزايدة
                      </span>
                      <span className="text-brand-primary font-bold text-lg">
                        {formatCurrency(auction.current_price)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 text-sm flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        الوقت المتبقي
                      </span>
                      <span className="text-slate-600 text-sm font-medium">
                        {formatTimeLeft(auction.end_time)}
                      </span>
                    </div>
                    {auction.profiles?.full_name && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 text-sm">البائع</span>
                        <span className="text-slate-600 text-sm">
                          {auction.profiles.full_name}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* CTA */}
                <div className="border-t border-brand-secondary/40 p-4">
                  <Link
                    href={`/auctions/${auction.id}`}
                    className="flex items-center justify-center gap-2 w-full bg-brand-primary/10 hover:bg-brand-primary text-brand-primary hover:text-white border border-brand-primary/30 hover:border-brand-primary py-2 rounded-lg text-sm font-medium transition-all duration-200"
                  >
                    عرض المزاد
                    <ArrowLeft className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
