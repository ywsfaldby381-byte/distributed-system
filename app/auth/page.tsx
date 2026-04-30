"use client";

import { useState, useTransition } from "react";
import { signIn, signUp } from "@/app/actions/auth";
import { Gavel, Mail, Lock, User, AlertCircle } from "lucide-react";

export default function AuthPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      const result = isLogin ? await signIn(formData) : await signUp(formData);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#eef2f8] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Gavel className="w-8 h-8 text-brand-primary" />
            <span className="text-2xl font-bold text-brand-primary">AuctionFlow</span>
          </div>
          <p className="text-slate-500">
            {isLogin ? "مرحباً بعودتك" : "أنشئ حسابك للبدء بالمزايدة"}
          </p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl border border-brand-secondary shadow-md p-8">
          <h2 className="text-xl font-semibold text-brand-primary mb-6">
            {isLogin ? "تسجيل الدخول" : "إنشاء حساب"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isLogin && (
              <div>
                <label className="block text-sm text-slate-600 mb-1.5">
                  الاسم الكامل
                </label>
                <div className="relative">
                  <User className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    name="full_name"
                    type="text"
                    placeholder="اسمك الكامل"
                    className="w-full bg-white text-slate-800 rounded-lg pr-10 pl-4 py-2.5 border border-brand-secondary focus:border-brand-primary focus:outline-none placeholder:text-slate-400"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm text-slate-600 mb-1.5">
                البريد الإلكتروني
              </label>
              <div className="relative">
                <Mail className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="you@example.com"
                  className="w-full bg-white text-slate-800 rounded-lg pr-10 pl-4 py-2.5 border border-brand-secondary focus:border-brand-primary focus:outline-none placeholder:text-slate-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm text-slate-600 mb-1.5">
                كلمة المرور
              </label>
              <div className="relative">
                <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  name="password"
                  type="password"
                  required
                  minLength={6}
                  placeholder="••••••••"
                  className="w-full bg-white text-slate-800 rounded-lg pr-10 pl-4 py-2.5 border border-brand-secondary focus:border-brand-primary focus:outline-none placeholder:text-slate-400"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 text-red-600 bg-red-50 border border-red-200 rounded-lg p-3 text-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isPending}
              className="w-full bg-brand-primary hover:bg-brand-primary/90 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-lg transition-colors mt-2"
            >
              {isPending
                ? "جارٍ التحميل..."
                : isLogin
                ? "تسجيل الدخول"
                : "إنشاء حساب"}
            </button>
          </form>

          <p className="text-center text-slate-500 text-sm mt-6">
            {isLogin ? "ليس لديك حساب؟" : "لديك حساب بالفعل؟"}{" "}
            <button
              onClick={() => {
                setIsLogin(!isLogin);
                setError(null);
              }}
              className="text-brand-primary hover:text-brand-primary/80 font-medium transition-colors"
            >
              {isLogin ? "إنشاء حساب" : "تسجيل الدخول"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
