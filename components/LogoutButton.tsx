"use client";

import { signOut } from "@/app/actions/auth";
import { LogOut } from "lucide-react";

export default function LogoutButton() {
  return (
    <form action={signOut}>
      <button
        type="submit"
        className="flex items-center gap-1.5 text-white/80 hover:text-white transition-colors text-sm"
      >
        <LogOut className="w-4 h-4" />
        تسجيل الخروج
      </button>
    </form>
  );
}
