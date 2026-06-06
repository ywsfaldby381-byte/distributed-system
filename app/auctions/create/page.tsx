"use client";

/**
 * app/auctions/create/page.tsx — Create Auction page.
 *
 * Authenticated users fill in auction details and submit a form that
 * inserts a new row into the `auctions` table via the Supabase browser
 * client, then redirects to the new auction's detail page.
 *
 * =============================================================================
 * DISTRIBUTED SYSTEMS REQUIREMENT 10: Distributed File System (DFS)
 *
 * This page demonstrates a LOCAL Peer-to-Peer Distributed File System (DFS)
 * emulator for auction images. It replaces the external Pinata/IPFS/Supabase
 * Storage dependency with an entirely local solution:
 *
 *   1. P2P DFS UPLOAD API (Local)
 *      The image is sent to `/api/p2p-dfs/upload` which:
 *        a) Generates a real SHA-256 hash (cryptographic GUID) of the file
 *           buffer using Node.js native `crypto` (Lecture 8, Slide 34).
 *        b) Creates two virtual "Peer Node" directories:
 *           `public/p2p_nodes/node_alpha/` and `public/p2p_nodes/node_beta/`.
 *        c) Replicates the image file as `<GUID>.png` in BOTH directories
 *           for fault tolerance (Lecture 8, Slide 31 & Lecture 10, Slide 9).
 *
 *   2. CRYPTOGRAPHIC GUID (Lecture 8, Slide 34)
 *      The SHA-256 hash serves as the file's Globally Unique Identifier.
 *      Because the hash is content-derived, identical files produce identical
 *      GUIDs, enabling automatic deduplication. Any tampering with the file
 *      would produce a completely different hash, providing integrity
 *      verification.
 *
 *   3. REPLICATION (Lecture 8, Slide 31 & Lecture 10, Slide 9)
 *      Writing to both virtual P2P nodes ensures availability even if one
 *      peer fails. In a real P2P DFS, the replication factor determines
 *      resilience; here we demonstrate factor = 2 (one copy per node).
 *
 * Architecture:
 *   Client ──(upload file)──→ /api/p2p-dfs/upload ──→ SHA-256 Hash (GUID)
 *                              ├── node_alpha/<GUID>.png  (Replica 1)
 *                              └── node_beta/<GUID>.png   (Replica 2)
 *
 * Benefits demonstrated:
 *   • CONTENT-ADDRESSABLE STORAGE — identifier derived from content
 *   • FAULT TOLERANCE — data survives individual node failure
 *   • NO EXTERNAL DEPENDENCIES — everything runs locally
 * =============================================================================
 */

import { useState, useTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Gavel,
  ArrowRight,
  AlertCircle,
  DollarSign,
  Clock,
  FileText,
  Tag,
  ImageIcon,
  ChevronDown,
} from "lucide-react";
import type { Category } from "@/lib/types";
import Link from "next/link";

export default function CreateAuctionPage() {
  const router = useRouter();
  const supabase = createClient();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startPrice, setStartPrice] = useState("");
  const [endTime, setEndTime] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    supabase
      .from("categories")
      .select("*")
      .order("name")
      .then(({ data }) => {
        if (data) setCategories(data as Category[]);
      });
  }, []);

  function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setImageFile(file);
    if (file) {
      setImagePreview(URL.createObjectURL(file));
    } else {
      setImagePreview(null);
    }
  }

  // Minimum end time = 5 minutes from now
  const minEndTime = new Date(Date.now() + 5 * 60 * 1000)
    .toISOString()
    .slice(0, 16);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setError("يجب تسجيل الدخول لإنشاء مزاد.");
        return;
      }

      const price = parseFloat(startPrice);
      if (isNaN(price) || price < 0) {
        setError("يجب أن يكون السعر الابتدائي رقماً موجباً صحيحاً.");
        return;
      }

      // ── DISTRIBUTED SYSTEMS REQUIREMENT 10: P2P DFS Operations ──────
      //
      // Instead of uploading to an external service (Pinata/Supabase Storage),
      // we send the image file to our local P2P DFS API route which:
      //
      // 1. Reads the file buffer and generates a SHA-256 cryptographic GUID
      //    (Lecture 8, Slide 34).
      // 2. Saves the file as `<GUID>.png` in both virtual peer node directories
      //    (node_alpha and node_beta) for replication and fault tolerance
      //    (Lecture 8, Slide 31 & Lecture 10, Slide 9).
      // 3. Returns the GUID which we store in the database as the image
      //    identifier. The client later resolves this to a local path via
      //    `/p2p_nodes/node_alpha/<GUID>.png`.
      // ───────────────────────────────────────────────────────────────
      let imageUrl: string | null = null;
      if (imageFile) {
        const formData = new FormData();
        formData.append("file", imageFile);
        const res = await fetch("/api/p2p-dfs/upload", {
          method: "POST",
          body: formData,
        });
        const result = await res.json();
        if (!res.ok || !result.success) {
          setError(`فشل رفع الصورة: ${result.error || "خطأ غير معروف"}`);
          return;
        }
        // Store the SHA-256 GUID in the image_url column
        imageUrl = result.guid;
      }

      const { data, error: insertError } = await supabase
        .from("auctions")
        .insert({
          title: title.trim(),
          description: description.trim() || null,
          image_url: imageUrl,
          start_price: price,
          current_price: price,
          end_time: new Date(endTime).toISOString(),
          status: "active",
          seller_id: user.id,
          category_id: categoryId || null,
        })
        .select("id")
        .single();

      if (insertError) {
        setError(insertError.message);
        return;
      }

      router.push(`/auctions/${data.id}`);
    });
  }

  return (
    <div className="min-h-screen bg-[#eef2f8] py-10">
      <div className="container mx-auto px-4 max-w-xl">
        {/* Back */}
        <Link
          href="/auctions"
          className="inline-flex items-center gap-1.5 text-brand-primary/60 hover:text-brand-primary text-sm mb-6 transition-colors"
        >
          <ArrowRight className="w-4 h-4" />
          العودة إلى المزادات
        </Link>

        <div className="bg-white rounded-xl border border-brand-secondary shadow-md p-7">
          <div className="flex items-center gap-2.5 mb-6">
            <div className="bg-brand-primary/10 p-2 rounded-lg">
              <Gavel className="w-5 h-5 text-brand-primary" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-brand-primary">إنشاء مزاد</h1>
              <p className="text-slate-500 text-sm">أضف عنصراً جديداً للمزايدة</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Category */}
            <div>
              <label className="block text-sm text-slate-600 mb-1.5">
                الفئة <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <ChevronDown className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  required
                  className="w-full bg-white text-slate-800 rounded-lg pr-4 pl-9 py-2.5 border border-brand-secondary focus:border-brand-primary focus:outline-none appearance-none"
                >
                  <option value="">— اختر الفئة —</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.icon} {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Title */}
            <div>
              <label className="block text-sm text-slate-600 mb-1.5">
                عنوان العنصر <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Tag className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: غيتار كلاسيكي أصيل"
                  maxLength={120}
                  className="w-full bg-white text-slate-800 rounded-lg pr-10 pl-4 py-2.5 border border-brand-secondary focus:border-brand-primary focus:outline-none placeholder:text-slate-400"
                />
              </div>
            </div>

            {/* Image Upload */}
            <div>
              <label className="block text-sm text-slate-600 mb-1.5">
                صورة المزاد <span className="text-slate-400">(اختياري)</span>
              </label>
              <div
                className="relative border-2 border-dashed border-brand-secondary rounded-xl overflow-hidden cursor-pointer hover:border-brand-primary/60 transition-colors"
                onClick={() => document.getElementById("auction-image")?.click()}
              >
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt="Preview"
                    className="w-full h-44 object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center gap-2 py-8 text-slate-400">
                    <ImageIcon className="w-8 h-8" />
                    <span className="text-sm">انقر لرفع صورة</span>
                    <span className="text-xs">JPEG، PNG، WebP — الحد الأقصى 5 ميجا</span>
                  </div>
                )}
                <input
                  id="auction-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={handleImageChange}
                />
              </div>
              {imagePreview && (
                <button
                  type="button"
                  onClick={() => { setImageFile(null); setImagePreview(null); }}
                  className="text-xs text-red-500 hover:text-red-700 mt-1.5 transition-colors"
                >
                  حذف الصورة
                </button>
              )}
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm text-slate-600 mb-1.5">
                الوصف
              </label>
              <div className="relative">
                <FileText className="absolute right-3 top-3 w-4 h-4 text-slate-400" />
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="صف العنصر وحالته وأي تفاصيل ذات صلة..."
                  rows={4}
                  maxLength={1000}
                  className="w-full bg-white text-slate-800 rounded-lg pr-10 pl-4 py-2.5 border border-brand-secondary focus:border-brand-primary focus:outline-none placeholder:text-slate-400 resize-none"
                />
              </div>
              <p className="text-slate-400 text-xs mt-1 text-left">
                {description.length}/1000
              </p>
            </div>

            {/* Start Price */}
            <div>
              <label className="block text-sm text-slate-600 mb-1.5">
                السعر الابتدائي (دولار) <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <DollarSign className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={startPrice}
                  onChange={(e) => setStartPrice(e.target.value)}
                  placeholder="1.00"
                  className="w-full bg-white text-slate-800 rounded-lg pr-10 pl-4 py-2.5 border border-brand-secondary focus:border-brand-primary focus:outline-none placeholder:text-slate-400"
                />
              </div>
            </div>

            {/* End Time */}
            <div>
              <label className="block text-sm text-slate-600 mb-1.5">
                وقت انتهاء المزاد <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Clock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="datetime-local"
                  required
                  min={minEndTime}
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full bg-white text-slate-800 rounded-lg pr-10 pl-4 py-2.5 border border-brand-secondary focus:border-brand-primary focus:outline-none"
                />
              </div>
            </div>

            {/* Error */}
            {error && (
              <div className="flex items-start gap-2 text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg p-3 text-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isPending}
              className="w-full bg-brand-primary hover:bg-brand-primary/90 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              {isPending ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  جارٍ إنشاء المزاد...
                </>
              ) : (
                <>
                  <Gavel className="w-4 h-4" />
                  إطلاق المزاد
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
