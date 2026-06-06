/**
 * components/Navbar.tsx — Server Component navigation bar.
 * Reads the current auth session server-side to conditionally render
 * the logout button or login link.
 */

import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { Gavel, Plus, Bell, User, Image as ImageIcon } from "lucide-react";
import LogoutButton from "./LogoutButton";

export default async function Navbar() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <nav className="bg-brand-primary shadow-md sticky top-0 z-50">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2 text-white font-bold text-xl">
          <Gavel className="w-5 h-5 text-brand-secondary" />
          AuctionFlow
        </Link>

        {/* Links */}
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="text-white/80 hover:text-white text-sm transition-colors"
          >
            الرئيسية
          </Link>
          <Link
            href="/auctions"
            className="text-white/80 hover:text-white text-sm transition-colors"
          >
            المزادات
          </Link>
          <Link
            href="/gallery"
            className="text-white/80 hover:text-white text-sm transition-colors flex items-center gap-1"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            معرض الصور
          </Link>

          {user && (
            <>
              <Link
                href="/profile"
                className="text-white/80 hover:text-white text-sm transition-colors flex items-center gap-1"
              >
                <User className="w-3.5 h-3.5" />
                ملفي
              </Link>
              <Link
                href="/subscriptions"
                className="text-white/80 hover:text-white text-sm transition-colors flex items-center gap-1"
              >
                <Bell className="w-3.5 h-3.5" />
                اشتراكاتي
              </Link>
              <Link
                href="/auctions/create"
                className="hidden sm:flex items-center gap-1.5 bg-brand-secondary text-brand-primary hover:bg-brand-secondary/80 text-sm px-3 py-1.5 rounded-lg transition-colors font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                إنشاء مزاد
              </Link>
            </>
          )}

          {user ? (
            <div className="flex items-center gap-4">
              <span className="text-white/60 text-sm hidden lg:block truncate max-w-[160px]">
                {user.email}
              </span>
              <LogoutButton />
            </div>
          ) : (
            <Link
              href="/auth"
              className="bg-white text-brand-primary hover:bg-brand-secondary text-sm px-4 py-2 rounded-lg transition-colors font-semibold"
            >
              تسجيل الدخول
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
