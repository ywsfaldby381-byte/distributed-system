"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Gavel,
  Trophy,
  User,
  ArrowRight,
  Clock,
  TrendingUp,
  Plus,
  PackageOpen,
} from "lucide-react";
import type { Auction } from "@/lib/types";

type WonAuction = Auction & { winning_amount: number };

interface Props {
  myAuctions: Auction[];
  wonAuctions: WonAuction[];
  userEmail: string;
}

type Tab = "published" | "won";

function formatCurrency(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

function statusLabel(status: string) {
  if (status === "active") return { text: "نشط", cls: "bg-green-500/20 text-green-600 border-green-500/30" };
  if (status === "ended") return { text: "منتهٍ", cls: "bg-slate-200 text-slate-500 border-slate-300" };
  return { text: "ملغى", cls: "bg-red-100 text-red-500 border-red-200" };
}

function AuctionCard({ auction, badge }: { auction: Auction; badge?: React.ReactNode }) {
  const st = statusLabel(auction.status);
  return (
    <div className="bg-white rounded-xl border border-brand-secondary hover:border-brand-primary/50 hover:shadow-md transition-all overflow-hidden flex flex-col">
      {auction.image_url ? (
        <img src={auction.image_url} alt={auction.title} className="w-full h-36 object-cover" />
      ) : (
        <div className="w-full h-36 bg-brand-secondary/20 flex items-center justify-center">
          <Gavel className="w-8 h-8 text-brand-secondary" />
        </div>
      )}

      <div className="p-4 flex-1 flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-brand-primary font-semibold leading-tight line-clamp-2">{auction.title}</h3>
          <span className={`flex-shrink-0 text-xs px-2 py-0.5 rounded-full border ${st.cls}`}>{st.text}</span>
        </div>

        {auction.categories && (
          <span className="text-xs text-brand-primary/60">
            {auction.categories.icon} {auction.categories.name}
          </span>
        )}

        <div className="flex items-center justify-between text-sm mt-auto pt-2 border-t border-brand-secondary/40">
          <span className="text-slate-500 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" />
            {formatCurrency(auction.current_price)}
          </span>
          <span className="text-slate-400 flex items-center gap-1 text-xs">
            <Clock className="w-3 h-3" />
            {new Date(auction.end_time).toLocaleDateString("ar-SA")}
          </span>
        </div>

        {badge}
      </div>

      <div className="border-t border-brand-secondary/40 p-3">
        <Link
          href={`/auctions/${auction.id}`}
          className="flex items-center justify-center gap-1.5 w-full bg-brand-primary/8 hover:bg-brand-primary hover:text-white text-brand-primary border border-brand-primary/25 hover:border-brand-primary py-2 rounded-lg text-sm font-medium transition-all"
        >
          عرض المزاد
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}

export default function ProfileClient({ myAuctions, wonAuctions, userEmail }: Props) {
  const [tab, setTab] = useState<Tab>("published");

  const tabs: { id: Tab; label: string; icon: React.ReactNode; count: number }[] = [
    {
      id: "published",
      label: "مزاداتي المنشورة",
      icon: <Gavel className="w-4 h-4" />,
      count: myAuctions.length,
    },
    {
      id: "won",
      label: "مزاداتي الفائزة",
      icon: <Trophy className="w-4 h-4" />,
      count: wonAuctions.length,
    },
  ];

  return (
    <div className="min-h-screen bg-[#eef2f8] py-10">
      <div className="container mx-auto px-4 max-w-5xl">

        {/* Profile header */}
        <div className="bg-white rounded-xl border border-brand-secondary shadow-sm p-6 mb-6 flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-brand-primary/10 flex items-center justify-center flex-shrink-0">
            <User className="w-6 h-6 text-brand-primary" />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-brand-primary text-lg truncate">{userEmail}</p>
            <p className="text-slate-400 text-sm">
              {myAuctions.length} مزاد منشور &nbsp;·&nbsp; {wonAuctions.length} مزاد فائز
            </p>
          </div>
          <Link
            href="/auctions/create"
            className="mr-auto flex items-center gap-1.5 bg-brand-primary hover:bg-brand-primary/90 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors flex-shrink-0"
          >
            <Plus className="w-4 h-4" />
            مزاد جديد
          </Link>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium border transition-all ${
                tab === t.id
                  ? "bg-brand-primary text-white border-brand-primary shadow-sm"
                  : "bg-white text-slate-600 border-brand-secondary hover:border-brand-primary/40"
              }`}
            >
              {t.icon}
              {t.label}
              <span
                className={`text-xs px-1.5 py-0.5 rounded-full ${
                  tab === t.id ? "bg-white/20 text-white" : "bg-brand-secondary text-brand-primary"
                }`}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>

        {/* ── Tab: Published auctions ───────────────────────────────────── */}
        {tab === "published" && (
          myAuctions.length === 0 ? (
            <div className="text-center py-20">
              <PackageOpen className="w-12 h-12 text-slate-300 mx-auto mb-4" />
              <p className="text-slate-500 text-lg">لم تنشر أي مزاد بعد</p>
              <Link
                href="/auctions/create"
                className="inline-flex items-center gap-2 mt-4 bg-brand-primary hover:bg-brand-primary/90 text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-colors"
              >
                <Plus className="w-4 h-4" />
                أنشئ أول مزاد
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {myAuctions.map((a) => (
                <AuctionCard key={a.id} auction={a} />
              ))}
            </div>
          )
        )}

        {/* ── Tab: Won auctions ─────────────────────────────────────────── */}
        {tab === "won" && (
          wonAuctions.length === 0 ? (
            <div className="text-center py-20">
              <Trophy className="w-12 h-12 text-slate-300 mx-auto mb-4" />
              <p className="text-slate-500 text-lg">لم تفز بأي مزاد بعد</p>
              <p className="text-slate-400 text-sm mt-1">شارك في المزادات لتظهر هنا مزاداتك الفائزة</p>
              <Link
                href="/auctions"
                className="inline-flex items-center gap-2 mt-4 bg-brand-primary hover:bg-brand-primary/90 text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-colors"
              >
                تصفح المزادات
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {wonAuctions.map((a) => (
                <AuctionCard
                  key={a.id}
                  auction={a}
                  badge={
                    <div className="flex items-center gap-1.5 bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-1.5 text-sm text-yellow-700 font-medium">
                      <Trophy className="w-4 h-4 text-yellow-500" />
                      فزت بـ {formatCurrency(a.winning_amount)}
                    </div>
                  }
                />
              ))}
            </div>
          )
        )}

      </div>
    </div>
  );
}
