"use client";

/*
 * ============================================================================
 * app/gallery/page.tsx — Directory Viewer (P2P DFS Directory Service)
 *
 * DISTRIBUTED SYSTEMS REQUIREMENT 10: Distributed File System (DFS)
 *
 * This page demonstrates the DIRECTORY SERVICE concept from Lecture 10,
 * Slide 14 ("Obtain UFIDs from directories").
 *
 * In a Distributed File System:
 *   • Clients do NOT interact with the Flat File Service directly.
 *   • They query a DIRECTORY SERVICE to resolve human-readable file names
 *     into Unique File Identifiers (UFIDs) — the internal object IDs.
 *   • The resolved UFID is then passed to the Flat File Service to read the
 *     actual file data.
 *
 * Mapping to our implementation:
 *   • DIRECTORY SERVICE  → /api/p2p-dfs/list
 *     (reads the virtual node_alpha directory and returns file metadata)
 *   • FLAT FILE SERVICE  → /p2p_nodes/node_alpha/<GUID>.png
 *     (the static file served directly from the public directory)
 *   • UFID               → Truncated SHA-256 hash identifying each file.
 *
 * FAULT TOLERANCE (Lecture 10, Slide 10):
 *   If an image fails to load from node_alpha, the card automatically
 *   falls back to the replica on node_beta, masking the failure.
 * ============================================================================
 */

import { useEffect, useState, useCallback } from "react";
import { ImageIcon, FolderOpen, Calendar, HardDrive, ExternalLink } from "lucide-react";
import Link from "next/link";

// ─── Types ──────────────────────────────────────────────────────────────

interface GalleryFile {
  name: string;
  ufid: string;
  guid: string;
  created_at: string;
}

// ─── Fault-Tolerant Image Card ──────────────────────────────────────────
// DISTRIBUTED SYSTEMS: Failure Masking & Fault Tolerance (Lecture 10, Slide 10).
// Falls back from node_alpha → node_beta → placeholder.
function GalleryImage({ file, onLoad }: { file: GalleryFile; onLoad: () => void }) {
  const [src, setSrc] = useState(`/p2p_nodes/node_alpha/${file.name}`);
  const [failed, setFailed] = useState(false);

  const handleError = useCallback(() => {
    setSrc((prev) => {
      if (prev.includes("node_alpha")) {
        return `/p2p_nodes/node_beta/${file.name}`;
      }
      setFailed(true);
      onLoad();
      return prev;
    });
  }, [file.name, onLoad]);

  if (failed) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-brand-secondary/10">
        <ImageIcon className="w-8 h-8 text-slate-300" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={file.name}
      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
      loading="lazy"
      onError={handleError}
      onLoad={onLoad}
    />
  );
}

// ─── Gallery Page ───────────────────────────────────────────────────────

export default function GalleryPage() {
  const [files, setFiles] = useState<GalleryFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadedImages, setLoadedImages] = useState(0);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);

      try {
        const res = await fetch("/api/p2p-dfs/list");
        if (!res.ok) {
          throw new Error(`Directory Service returned ${res.status}`);
        }
        const data = await res.json();
        setFiles(data.files ?? []);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        setError(message);
        console.error("[DFS Gallery] Directory Service error:", message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleImageLoad = useCallback(() => {
    setLoadedImages((prev) => prev + 1);
  }, []);

  return (
    <div className="min-h-screen bg-[#eef2f8] py-10">
      <div className="container mx-auto px-4 max-w-6xl">
        {/* ── Header ──────────────────────────────── */}
        <div className="flex items-center gap-2.5 mb-2">
          <HardDrive className="w-6 h-6 text-brand-primary" />
          <h1 className="text-2xl font-bold text-brand-primary">
            Directory Viewer — P2P DFS Gallery
          </h1>
        </div>
        <p className="text-slate-500 text-sm mb-1">
          This page queries the <strong>Directory Service</strong> (
          <code className="text-brand-primary bg-brand-primary/10 px-1 rounded">
            /api/p2p-dfs/list
          </code>
          ) to list all files in the local P2P virtual node and serves them
          from the <strong>Flat File Service</strong> (
          <code className="text-brand-primary bg-brand-primary/10 px-1 rounded">
            /p2p_nodes/node_alpha/
          </code>
          ).
        </p>
        <p className="text-slate-400 text-xs mb-8">
          Files are replicated across node_alpha and node_beta for fault tolerance.
          Images automatically fall back to the replica if the primary node fails.
        </p>

        {/* ── Content ────────────────────────────── */}
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="bg-white rounded-xl border border-brand-secondary shadow-sm overflow-hidden animate-pulse"
              >
                <div className="h-44 bg-brand-secondary/30" />
                <div className="p-3 space-y-2">
                  <div className="h-3 bg-brand-secondary/30 rounded w-3/4" />
                  <div className="h-2.5 bg-brand-secondary/20 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="bg-red-400/10 text-red-500 border border-red-400/20 rounded-xl p-6 text-center">
            <p className="font-medium">Failed to query Directory Service</p>
            <p className="text-sm mt-1">{error}</p>
          </div>
        ) : files.length === 0 ? (
          <div className="bg-white rounded-xl border border-brand-secondary shadow-sm p-12 text-center">
            <FolderOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h2 className="text-slate-500 font-medium text-lg mb-1">
              Directory is empty
            </h2>
            <p className="text-slate-400 text-sm max-w-md mx-auto">
              No images found in the{" "}
              <code className="text-brand-primary bg-brand-primary/10 px-1 rounded">
                node_alpha
              </code>{" "}
              directory. Upload an auction image to see it appear here.
            </p>
            <Link
              href="/auctions/create"
              className="inline-block mt-4 bg-brand-primary hover:bg-brand-primary/90 text-white px-5 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm"
            >
              Create Auction
            </Link>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between text-sm text-slate-400 mb-4">
              <span>
                {files.length} file{files.length !== 1 ? "s" : ""} found in
                the directory
              </span>
              <span className="text-xs">
                {loadedImages}/{files.length} loaded
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {files.map((file) => (
                <div
                  key={file.guid}
                  className="bg-white rounded-xl border border-brand-secondary shadow-sm overflow-hidden group hover:shadow-md transition-shadow"
                >
                  {/* Image */}
                  <a
                    href={`/p2p_nodes/node_alpha/${file.name}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block relative h-44 overflow-hidden bg-brand-secondary/10"
                  >
                    <GalleryImage file={file} onLoad={handleImageLoad} />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors flex items-center justify-center">
                      <ExternalLink className="w-6 h-6 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow-md" />
                    </div>
                  </a>

                  {/* Metadata */}
                  <div className="p-3 space-y-1.5">
                    {/* Name (logical path) */}
                    <div className="text-xs text-slate-700 font-medium truncate leading-tight">
                      <span className="text-slate-400">GUID: </span>
                      <code className="text-[10px]">{file.guid.slice(0, 16)}...</code>
                    </div>

                    {/* UFID */}
                    <div className="text-[11px] text-slate-400 truncate leading-tight">
                      <span className="text-slate-400">UFID: </span>
                      <code className="text-[10px]">{file.ufid}</code>
                    </div>

                    {/* Created */}
                    <div className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Calendar className="w-3 h-3 flex-shrink-0" />
                      {file.created_at ? new Date(file.created_at).toLocaleDateString() : "—"}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
