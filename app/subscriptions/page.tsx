"use client";

/**
 * app/subscriptions/page.tsx — Topic Subscription Management Page
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * DISTRIBUTED SYSTEMS: Topic-Based Publish-Subscribe (Indirect Communication)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * This page implements the subscribe(f) and unsubscribe(f) operations from
 * the Pub-Sub communication model:
 *
 *   subscribe(topic)   → INSERT a row into `user_subscriptions`
 *                        User registers interest in a named topic (category).
 *                        The Supabase Realtime broker will now route INSERT
 *                        events on `auctions` WHERE category_id = topic to
 *                        this subscriber.
 *
 *   unsubscribe(topic) → DELETE the row from `user_subscriptions`
 *                        User deregisters from the topic. The broker stops
 *                        routing events for that category to this client.
 *
 * Key Pub-Sub properties demonstrated here:
 *   • SPACE UNCOUPLING  — subscribers and publishers don't know each other.
 *   • TIME UNCOUPLING   — subscriptions persist across sessions in the DB.
 *   • SELECTIVE DELIVERY — only subscribed topics generate notifications.
 *
 * The broker (Supabase Realtime) reads the category_id filter registered in
 * GlobalNotificationListener and routes events accordingly.
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { Bell, BellOff, ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { Category } from "@/lib/types";
import Link from "next/link";

export default function SubscriptionsPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [subscribedIds, setSubscribedIds] = useState<Set<string>>(new Set());
  const [toggling, setToggling] = useState<Set<string>>(new Set());
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const supabase = useRef(createClient()).current;

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setLoading(false);
        return;
      }
      setUserId(user.id);

      const [{ data: cats }, { data: subs }] = await Promise.all([
        supabase.from("categories").select("*").order("name"),
        supabase
          .from("user_subscriptions")
          .select("category_id")
          .eq("user_id", user.id),
      ]);

      setCategories((cats as Category[]) ?? []);
      setSubscribedIds(new Set((subs ?? []).map((s) => s.category_id)));
      setLoading(false);
    }
    load();
  }, [supabase]);

  /**
   * DISTRIBUTED SYSTEMS: subscribe(topic) / unsubscribe(topic)
   *
   * Toggling a category modifies the `user_subscriptions` table.
   * The GlobalNotificationListener reads this table on mount to build
   * per-topic Realtime channels — achieving event routing by interest.
   */
  async function toggle(categoryId: string) {
    if (!userId) return;
    setToggling((prev) => new Set([...prev, categoryId]));

    const isSubscribed = subscribedIds.has(categoryId);

    if (isSubscribed) {
      // unsubscribe(topic) — remove interest registration
      const { error } = await supabase
        .from("user_subscriptions")
        .delete()
        .eq("user_id", userId)
        .eq("category_id", categoryId);

      if (error) {
        toast.error("فشل إلغاء الاشتراك");
      } else {
        setSubscribedIds((prev) => {
          const next = new Set(prev);
          next.delete(categoryId);
          return next;
        });
        toast.info("تم إلغاء الاشتراك من الفئة");
      }
    } else {
      // subscribe(topic) — register interest
      const { error } = await supabase
        .from("user_subscriptions")
        .insert({ user_id: userId, category_id: categoryId });

      if (error) {
        toast.error("فشل الاشتراك");
      } else {
        setSubscribedIds((prev) => new Set([...prev, categoryId]));
        toast.success("✅ تم الاشتراك! ستصلك إشعارات المزادات الجديدة في هذه الفئة");
      }
    }

    setToggling((prev) => {
      const next = new Set(prev);
      next.delete(categoryId);
      return next;
    });
  }

  return (
    <div className="min-h-screen bg-[#eef2f8] py-10">
      <div className="container mx-auto px-4 max-w-2xl">
        {/* Back */}
        <Link
          href="/auctions"
          className="inline-flex items-center gap-1.5 text-brand-primary/60 hover:text-brand-primary text-sm mb-6 transition-colors"
        >
          <ArrowRight className="w-4 h-4" />
          العودة إلى المزادات
        </Link>

        <div className="bg-white rounded-xl border border-brand-secondary shadow-md p-7">
          {/* Header */}
          <div className="flex items-center gap-3 mb-2">
            <div className="bg-brand-primary/10 p-2 rounded-lg">
              <Bell className="w-5 h-5 text-brand-primary" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-brand-primary">
                إدارة الاشتراكات
              </h1>
              <p className="text-slate-500 text-sm">
                اشترك في الفئات التي تهمك لتلقّي إشعارات المزادات الجديدة
              </p>
            </div>
          </div>

          {/* Academic note badge */}
          <div className="bg-brand-primary/5 border border-brand-primary/15 rounded-lg px-4 py-3 mb-6 text-xs text-brand-primary/80 font-mono leading-relaxed">
            <span className="font-bold">Pub-Sub (Topic-Based):</span> كل فئة تمثّل
            {" "}<em>Topic</em>. تفعيل الاشتراك = <code>subscribe(topic)</code>،
            {" "}إلغاؤه = <code>unsubscribe(topic)</code>. الوسيط (Supabase Realtime)
            {" "}يوجّه الأحداث فقط للمشتركين في الفئة المحدّدة.
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin ml-2" />
              جارٍ التحميل...
            </div>
          ) : !userId ? (
            <div className="text-center py-12">
              <Bell className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-500 mb-4">
                يجب تسجيل الدخول لإدارة الاشتراكات
              </p>
              <Link
                href="/auth"
                className="inline-block bg-brand-primary hover:bg-brand-primary/90 text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-colors"
              >
                تسجيل الدخول
              </Link>
            </div>
          ) : categories.length === 0 ? (
            <p className="text-center text-slate-400 py-10">
              لا توجد فئات متاحة
            </p>
          ) : (
            <ul className="divide-y divide-brand-secondary/50">
              {categories.map((cat) => {
                const subscribed = subscribedIds.has(cat.id);
                const loading = toggling.has(cat.id);
                return (
                  <li
                    key={cat.id}
                    className="flex items-center justify-between py-4"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{cat.icon}</span>
                      <div>
                        <p className="font-medium text-slate-800">{cat.name}</p>
                        <p className="text-xs text-slate-400">
                          {subscribed
                            ? "مشترك — ستصلك إشعارات المزادات الجديدة"
                            : "غير مشترك"}
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => toggle(cat.id)}
                      disabled={loading}
                      className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border transition-all disabled:opacity-60 disabled:cursor-not-allowed ${
                        subscribed
                          ? "bg-red-50 text-red-600 border-red-200 hover:bg-red-100"
                          : "bg-brand-primary/10 text-brand-primary border-brand-primary/30 hover:bg-brand-primary hover:text-white"
                      }`}
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : subscribed ? (
                        <BellOff className="w-4 h-4" />
                      ) : (
                        <Bell className="w-4 h-4" />
                      )}
                      {loading
                        ? "..."
                        : subscribed
                        ? "إلغاء الاشتراك"
                        : "اشتراك"}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {userId && subscribedIds.size > 0 && (
            <div className="mt-6 pt-4 border-t border-brand-secondary/40 text-xs text-slate-400 text-center">
              مشترك في {subscribedIds.size} فئة
              {subscribedIds.size === 1 ? "" : ""}
              — ستصلك إشعارات فورية عبر الوسيط
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
