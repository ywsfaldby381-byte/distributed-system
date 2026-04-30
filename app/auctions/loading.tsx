/**
 * app/auctions/loading.tsx — Next.js App Router loading UI.
 * Renders a skeleton grid while AuctionsPage fetches server-side data,
 * preventing a white flash between navigation and content paint.
 */

export default function AuctionsLoading() {
  return (
    <div className="min-h-screen bg-[#eef2f8] py-10">
      <div className="container mx-auto px-4">
        {/* Header skeleton */}
        <div className="mb-8 flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-8 w-40 bg-brand-secondary/50 rounded-lg animate-pulse" />
            <div className="h-4 w-48 bg-brand-secondary/30 rounded-md animate-pulse" />
          </div>
          <div className="h-7 w-20 bg-brand-secondary/40 rounded-full animate-pulse" />
        </div>

        {/* Card skeleton grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="bg-white rounded-xl border border-brand-secondary overflow-hidden flex flex-col"
            >
              {/* Image placeholder */}
              <div className="h-44 bg-brand-secondary/30 animate-pulse" />

              <div className="p-5 flex-1 space-y-3">
                {/* Title */}
                <div className="h-5 bg-brand-secondary/40 rounded animate-pulse w-3/4" />
                {/* Description */}
                <div className="space-y-1.5">
                  <div className="h-3.5 bg-brand-secondary/30 rounded animate-pulse" />
                  <div className="h-3.5 bg-brand-secondary/20 rounded animate-pulse w-5/6" />
                </div>
                {/* Stats */}
                <div className="space-y-2 pt-1">
                  <div className="flex justify-between">
                    <div className="h-4 w-24 bg-brand-secondary/30 rounded animate-pulse" />
                    <div className="h-4 w-16 bg-brand-secondary/40 rounded animate-pulse" />
                  </div>
                  <div className="flex justify-between">
                    <div className="h-4 w-20 bg-brand-secondary/30 rounded animate-pulse" />
                    <div className="h-4 w-20 bg-brand-secondary/30 rounded animate-pulse" />
                  </div>
                </div>
              </div>

              {/* CTA button placeholder */}
              <div className="border-t border-brand-secondary/40 p-4">
                <div className="h-9 bg-brand-secondary/30 rounded-lg animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
