import { Gavel, Clock, TrendingUp, Users } from "lucide-react";

export default function Home() {
  return (
    <main className="min-h-screen bg-[#eef2f8]">
      <div className="container mx-auto px-4 py-16">
        {/* Header */}
        <div className="text-center mb-16">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Gavel className="w-12 h-12 text-brand-primary" />
            <h1 className="text-5xl font-bold text-brand-primary">AuctionFlow</h1>
          </div>
          <p className="text-xl text-slate-600 max-w-2xl mx-auto">
            منصة مزادات إلكترونية فورية مبنية بـ Next.js &amp; Supabase
          </p>
          <p className="text-sm text-brand-primary/70 mt-2 font-mono">
            الأنظمة الموزعة — الاستدعاء عن بُعد · البث الفوري · RPC
          </p>
        </div>

        {/* Feature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl mx-auto">
          <div className="bg-white rounded-xl p-6 border border-brand-secondary shadow-sm">
            <Clock className="w-8 h-8 text-brand-primary mb-3" />
            <h3 className="text-brand-primary font-semibold text-lg mb-2">المزايدة الفورية</h3>
            <p className="text-slate-500 text-sm">
              يبث Supabase Realtime تحديثات المزايدات الحية فوراً لجميع العملاء المتصلين.
            </p>
          </div>
          <div className="bg-white rounded-xl p-6 border border-brand-secondary shadow-sm">
            <TrendingUp className="w-8 h-8 text-brand-primary mb-3" />
            <h3 className="text-brand-primary font-semibold text-lg mb-2">مزايدات ذرية عبر RPC</h3>
            <p className="text-slate-500 text-sm">
              يضمن إجراء <code className="text-brand-primary/80">place_bid</code> PostgreSQL
              تقديم مزايدات ذرية ومتسقة — نمط أساسي في الأنظمة الموزعة.
            </p>
          </div>
          <div className="bg-white rounded-xl p-6 border border-brand-secondary shadow-sm">
            <Users className="w-8 h-8 text-brand-primary mb-3" />
            <h3 className="text-brand-primary font-semibold text-lg mb-2">توثيق آمن</h3>
            <p className="text-slate-500 text-sm">
              تفرض سياسات أمان مستوى الصف (RLS) تحكم الوصول على مستوى قاعدة البيانات.
            </p>
          </div>
        </div>

        {/* CTA */}
        <div className="text-center mt-16">
          <a
            href="/auctions"
            className="inline-flex items-center gap-2 bg-brand-primary hover:bg-brand-primary/90 text-white font-semibold px-8 py-3 rounded-full transition-colors duration-200 shadow-md"
          >
            <Gavel className="w-5 h-5" />
            تصفح المزادات
          </a>
        </div>
      </div>
    </main>
  );
}
