/*
 * ============================================================================
 * app/api/p2p-dfs/upload/route.ts — Local P2P DFS Upload API Route
 *
 * DISTRIBUTED SYSTEMS REQUIREMENT 10: Distributed File System (DFS)
 *
 * This API route emulates a Peer-to-Peer Distributed File System entirely
 * locally, replacing the external Pinata/IPFS dependency. It demonstrates
 * core DFS concepts from Lecture 8 & 10:
 *
 * ── VIRTUAL PEER NODES (Lecture 8, Slide 31) ──
 *    Two local directories (node_alpha, node_beta) simulate independent
 *    physical peer nodes in a P2P DFS network. In a real deployment these
 *    would be separate machines in different failure domains.
 *
 * ── CRYPTOGRAPHIC GUID (Lecture 8, Slide 34) ──
 *    The file buffer is hashed using SHA-256 (via Node.js native `crypto`
 *    module). The resulting 64-character hex string serves as the file's
 *    Globally Unique Identifier (GUID). This ensures:
 *      • Content-addressable storage — the identifier is derived from the
 *        content itself, guaranteeing uniqueness and integrity.
 *      • Tamper evidence — any modification to the file produces a
 *        completely different GUID.
 *
 * ── REPLICATION FOR FAULT TOLERANCE (Lecture 8, Slide 31 & Lecture 10, Slide 9) ──
 *    The file is saved as <GUID>.png in BOTH node_alpha/ and node_beta/.
 *    In a P2P DFS, replication across multiple peers provides:
 *      • Availability — if one peer goes offline, the file is still
 *        accessible from the other peer.
 *      • Fault tolerance — data survives individual node failures.
 *      • Load distribution — read requests can be served by any replica.
 *
 * ── ARCHITECTURE ──
 *    Client ─(upload file)──→ DFS API ──→ SHA-256 ──→ Replicate to node_alpha,
 *                                                              node_beta
 *                                         ↓
 *                                    Return GUID
 *
 * ── FILE SYSTEM LAYOUT ──
 *    public/
 *      p2p_nodes/
 *        node_alpha/        ← Virtual Peer Node Alpha
 *          <GUID>.png
 *        node_beta/          ← Virtual Peer Node Beta
 *          <GUID>.png
 * ============================================================================
 */

import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import fs from "fs";
import path from "path";

// ─── Virtual Peer Node Directories ───────────────────────────────────────
// Each directory represents an independent peer node in the P2P DFS network.
// In production, these would correspond to separate physical machines.
const NODE_ALPHA = path.join(process.cwd(), "public", "p2p_nodes", "node_alpha");
const NODE_BETA = path.join(process.cwd(), "public", "p2p_nodes", "node_beta");

/**
 * Ensures that the virtual peer node directories exist.
 * This is analogous to provisioning storage on new peer machines joining
 * the P2P DFS network (Lecture 10 — Flat File Service initialization).
 */
function ensureDirectories() {
  fs.mkdirSync(NODE_ALPHA, { recursive: true });
  fs.mkdirSync(NODE_BETA, { recursive: true });
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { error: "No file provided" },
        { status: 400 }
      );
    }

    // Read the uploaded file into a buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // ──────────────────────────────────────────────────────────────────────
    // DISTRIBUTED SYSTEMS: Cryptographic GUID (Lecture 8, Slide 34)
    //
    // SHA-256 is a one-way cryptographic hash function. Using it as a GUID
    // means:
    //   1. Content-based addressing — identical files produce identical GUIDs,
    //      enabling deduplication.
    //   2. Integrity verification — clients can re-hash the downloaded file
    //      to confirm it matches the requested GUID (tamper detection).
    //   3. Deterministic naming — no central naming authority is needed,
    //      which is essential for P2P systems where nodes join and leave.
    // ──────────────────────────────────────────────────────────────────────
    const guid = crypto.createHash("sha256").update(buffer).digest("hex");
    const filename = `${guid}.png`;

    // Ensure virtual peer node directories exist
    ensureDirectories();

    // ──────────────────────────────────────────────────────────────────────
    // DISTRIBUTED SYSTEMS: Replication for Fault Tolerance
    // (Lecture 8, Slide 31 & Lecture 10, Slide 9)
    //
    // Writing the same file to both virtual P2P nodes ensures that even if
    // one node fails (e.g., node_beta is "offline"), the file remains
    // accessible from the other node (node_alpha). In a real P2P DFS, the
    // replication factor determines how many copies exist across the network.
    //
    // This is the WRITE operation in the DFS lifecycle:
    //   Client → DFS API → SHA-256 hash → Flat File Service
    //                                     ├── node_alpha/<GUID>.png (Replica 1)
    //                                     └── node_beta/<GUID>.png  (Replica 2)
    // ──────────────────────────────────────────────────────────────────────
    const alphaPath = path.join(NODE_ALPHA, filename);
    const betaPath = path.join(NODE_BETA, filename);

    fs.writeFileSync(alphaPath, buffer);
    fs.writeFileSync(betaPath, buffer);

    console.log(
      `[P2P DFS] File replicated successfully. GUID: ${guid}`
    );
    console.log(
      `[P2P DFS]  ├─ Node Alpha: ${alphaPath}`
    );
    console.log(
      `[P2P DFS]  └─ Node Beta:  ${betaPath}`
    );

    return NextResponse.json({
      success: true,
      guid,
      message:
        "File uploaded and replicated across P2P DFS nodes (Alpha & Beta).",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[P2P DFS Upload Error]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
