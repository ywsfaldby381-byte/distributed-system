/*
 * ============================================================================
 * app/api/p2p-dfs/list/route.ts — P2P DFS Directory Service API
 *
 * DISTRIBUTED SYSTEMS REQUIREMENT 10: Distributed File System (DFS)
 *
 * This API route acts as the DIRECTORY SERVICE (Lecture 10, Slide 14).
 * It reads the contents of both local virtual peer node directories
 * (node_alpha and node_beta) and returns a merged, deduplicated listing
 * of all files, demonstrating:
 *
 *   • NAME RESOLUTION — converting logical file names (GUIDs) to their
 *     physical paths (Lecture 10, Slide 14).
 *   • DIRECTORY LOOKUP — querying all entries in the DFS directory.
 *   • REPLICATED DIRECTORY SERVICE — scanning both nodes so that files
 *     present only in node_beta (due to node_alpha deletion/failure) are
 *     still discoverable (Lecture 10, Slide 10).
 *   • ACCESS TRANSPARENCY — the same API returns unified results regardless
 *     of which physical node(s) hold each file.
 *
 * Architecture:
 *   Client ──GET──→ /api/p2p-dfs/list (Directory Service)
 *                   ├── fs.readdirSync(node_alpha/)
 *                   ├── fs.readdirSync(node_beta/)
 *                   ├── Merge unique filenames via Set
 *                   └── Returns [{ name, ufid, created_at }, ...]
 * ============================================================================
 */

import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const NODE_ALPHA = path.join(process.cwd(), "public", "p2p_nodes", "node_alpha");
const NODE_BETA  = path.join(process.cwd(), "public", "p2p_nodes", "node_beta");

/**
 * Reads a virtual node directory and returns a Map of filename → Dirent
 * for all regular files, excluding system/hidden files.
 */
function readNodeFiles(
  nodePath: string
): Map<string, fs.Dirent> {
  const map = new Map<string, fs.Dirent>();
  if (!fs.existsSync(nodePath)) return map;

  const entries = fs.readdirSync(nodePath, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isFile() && !entry.name.startsWith(".") && entry.name.endsWith(".png")) {
      // If a file exists in both nodes, the first one (alpha) wins for stat resolution
      if (!map.has(entry.name)) {
        map.set(entry.name, entry);
      }
    }
  }
  return map;
}

export async function GET() {
  try {
    // DISTRIBUTED SYSTEMS REQUIREMENT 10: Replicated Directory Service
    // (Lecture 10, Slide 10). Scanning both nodes to resolve logical names
    // even in the face of node failures. If a file was deleted from
    // node_alpha but still exists in node_beta, the Directory Service still
    // returns it, and the client-side onError fallback recovers it from Beta.
    const alphaFiles = readNodeFiles(NODE_ALPHA);
    const betaFiles  = readNodeFiles(NODE_BETA);

    // ── Merge unique filenames from both nodes ────────────────────────
    // Using a Set ensures deduplication — identical GUIDs produce identical
    // filenames, so they naturally collapse to a single entry regardless of
    // how many replicas exist.
    const allNames = new Set<string>([...alphaFiles.keys(), ...betaFiles.keys()]);

    // ── Resolve stats for each unique file ────────────────────────────
    // Prefer node_alpha's stat if available (it's the primary), otherwise
    // fall back to node_beta's stat. This ensures we always have timestamps.
    const files = Array.from(allNames)
      .map((name) => {
        const guid = name.replace(/\.png$/, "");

        // Resolve from whichever node has the file
        const sourcePath = alphaFiles.has(name)
          ? path.join(NODE_ALPHA, name)
          : path.join(NODE_BETA, name);

        let stat: fs.Stats;
        try {
          stat = fs.statSync(sourcePath);
        } catch {
          // File disappeared between readdir and stat — skip it
          return null;
        }

        return {
          name,
          // Truncated SHA-256 hash as the UFID (Unique File Identifier)
          // Lecture 10, Slide 13: UFIDs are internal identifiers used by
          // the Flat File Service to locate blocks on storage nodes.
          ufid: guid.slice(0, 16) + "...",
          guid,
          created_at: stat.birthtime.toISOString(),
          _sortKey: stat.mtimeMs,
        };
      })
      .filter(Boolean as unknown as <T>(x: T | null) => x is T)
      .sort((a, b) => b._sortKey - a._sortKey) // newest first
      .map(({ _sortKey, ...rest }) => rest); // strip internal sort key

    return NextResponse.json({ files, count: files.length });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[P2P DFS Directory Service Error]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
