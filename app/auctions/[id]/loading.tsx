/**
 * app/auctions/[id]/loading.tsx — Next.js App Router loading UI.
 * Renders while the server fetches auction data and the initial bid list,
 * giving users instant visual feedback instead of a blank screen.
 */

export default function AuctionDetailLoading() {
  return (
    <div className="min-h-screen bg-[#eef2f8] py-10">
      <div className="container mx-auto px-4 max-w-5xl">
        {/* Back link placeholder */}
        <div className="h-4 w-32 bg-brand-secondary/40 rounded animate-pulse mb-6" />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* ── LEFT column ─────────────────────────────────────────────── */}
          <div className="lg:col-span-2 space-y-5">
            {/* Auction info card */}
            <div className="bg-white rounded-xl border border-brand-secondary shadow-sm p-6 space-y-4">
              {/* Image */}
              <div className="h-56 bg-brand-secondary/30 rounded-xl animate-pulse" />
              {/* Title */}
              <div className="h-7 w-2/3 bg-brand-secondary/40 rounded-lg animate-pulse" />
              {/* Description */}
              <div className="space-y-2">
                <div className="h-4 bg-brand-secondary/30 rounded animate-pulse" />
                <div className="h-4 w-4/5 bg-brand-secondary/20 rounded animate-pulse" />
              </div>
              {/* Price + timer grid */}
              <div className="grid grid-cols-2 gap-4 pt-2">
                <div className="bg-brand-secondary/20 rounded-xl p-4 space-y-2">
                  <div className="h-3.5 w-24 bg-brand-secondary/40 rounded animate-pulse" />
                  <div className="h-8 w-32 bg-brand-secondary/50 rounded animate-pulse" />
                  <div className="h-3 w-20 bg-brand-secondary/30 rounded animate-pulse" />
                </div>
                <div className="bg-brand-secondary/20 rounded-xl p-4 space-y-2">
                  <div className="h-3.5 w-28 bg-brand-secondary/40 rounded animate-pulse" />
                  <div className="h-8 w-24 bg-brand-secondary/50 rounded animate-pulse" />
                  <div className="h-3 w-32 bg-brand-secondary/30 rounded animate-pulse" />
                </div>
              </div>
            </div>

            {/* Bid form skeleton */}
            <div className="bg-white rounded-xl border border-brand-secondary shadow-sm p-6 space-y-4">
              <div className="h-5 w-24 bg-brand-secondary/40 rounded animate-pulse" />
              <div className="h-10 bg-brand-secondary/20 rounded-lg animate-pulse" />
              <div className="h-10 bg-brand-secondary/40 rounded-lg animate-pulse" />
            </div>
          </div>

          {/* ── RIGHT column ────────────────────────────────────────────── */}
          <div className="space-y-4">
            {/* Connection status */}
            <div className="h-16 bg-white rounded-xl border border-brand-secondary animate-pulse" />

            {/* Bid history */}
            <div className="bg-white rounded-xl border border-brand-secondary shadow-sm p-5 space-y-3">
              <div className="h-5 w-24 bg-brand-secondary/40 rounded animate-pulse" />
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between p-3 rounded-lg bg-brand-secondary/20">
                  <div className="space-y-1.5">
                    <div className="h-4 w-24 bg-brand-secondary/40 rounded animate-pulse" />
                    <div className="h-3 w-16 bg-brand-secondary/30 rounded animate-pulse" />
                  </div>
                  <div className="h-5 w-16 bg-brand-secondary/40 rounded animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
