/**
 * app/api/notify-winner/route.ts
 *
 * =============================================================================
 * DISTRIBUTED SYSTEMS REQUIREMENT 7: Web Services implementation
 * =============================================================================
 *
 * This Next.js Route Handler acts as an EXTERNAL WEB SERVICE endpoint that
 * simulates integration with third-party services (e.g. an email notification
 * provider like SendGrid, or a payment processor like Stripe).
 *
 * Web Services paradigm characteristics demonstrated here:
 *
 *  1. INTEROPERABILITY — The service is language-agnostic. Any client that can
 *     speak HTTP and parse JSON (Python, Java, mobile apps, etc.) can call it.
 *     This is the core promise of Web Services over tightly-coupled RPC stubs.
 *
 *  2. LOOSE COUPLING — The auction UI does not embed notification/payment logic.
 *     It delegates to this service via a standard HTTP POST. The two systems can
 *     evolve independently; swapping SendGrid for Mailgun only requires updating
 *     this service, not the auction client.
 *
 *  3. STANDARDISED PROTOCOL — HTTP/1.1 + JSON payload (analogous to SOAP over
 *     HTTP + XML in classic Web Services). The request/response contract is
 *     explicit and self-describing.
 *
 *  4. SERVICE ORIENTATION — The endpoint exposes a single, well-defined
 *     operation ("notify winner and process payment") as a discoverable network
 *     resource, following the Service-Oriented Architecture (SOA) principle.
 *
 * In a production system this route would:
 *  - Call SendGrid/SES to email the winner and seller.
 *  - Create a Stripe PaymentIntent for the winning amount.
 *  - Persist an audit record to the database.
 *
 * =============================================================================
 * DISTRIBUTED SYSTEMS REQUIREMENT 9: SECURITY
 *
 * This endpoint now implements:
 *
 *  A) SHARED SECRETS (CRYPTOGRAPHY) — Lecture 9, Slide 46
 *     Every incoming request must present a valid `x-api-key` header matching
 *     `INTERNAL_API_SECRET`. This mitigates MASQUERADING and EAVESDROPPING
 *     attacks by ensuring only authorised callers can invoke the service.
 *
 *  B) AUDIT LOGGING — Mitigates TAMPERING
 *     Failed authentication attempts are logged to `security_audit_logs`,
 *     providing an immutable trace for retroactive attack analysis.
 * =============================================================================
 */

import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";

// DISTRIBUTED SYSTEMS: Typed contract for the Web Service request payload.
// In SOAP-based Web Services this would be described by a WSDL; here we use
// TypeScript interfaces and JSON Schema as the service descriptor.
interface NotifyWinnerRequest {
  auctionId: string;
  winnerId: string;
  amount: number;
  itemTitle: string;
}

interface NotifyWinnerResponse {
  success: boolean;
  message: string;
  transactionId?: string;
  processedAt?: string;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  // DISTRIBUTED SYSTEMS: Parse the standardised JSON payload (the "message" in
  // the Web Services message-passing model).
  let body: NotifyWinnerRequest;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const { auctionId, winnerId, amount, itemTitle } = body;

  // Validate required fields
  if (!auctionId || !winnerId || amount == null || !itemTitle) {
    return NextResponse.json(
      {
        success: false,
        message: "Missing required fields: auctionId, winnerId, amount, itemTitle.",
      },
      { status: 422 }
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // DISTRIBUTED SYSTEMS REQUIREMENT 9: Mitigating Masquerading attacks using
  // Shared Secrets (Lecture 9, Slide 46).
  //
  // Every incoming request must present the correct `x-api-key` header.
  // The shared secret is known only to authorised callers and the server.
  // Without it, an attacker cannot masquerade as a legitimate client even if
  // they discover the endpoint URL.
  //
  // Failed attempts are recorded in the immutable audit log for retroactive
  // attack analysis (mitigating TAMPERING).
  // ───────────────────────────────────────────────────────────────────────────
  const apiKey = request.headers.get("x-api-key");

  if (!apiKey || apiKey !== process.env.INTERNAL_API_SECRET) {
    // Create a service-role client to bypass RLS when writing the audit log
    const supabase = createServiceClient();

    await supabase.from("security_audit_logs").insert({
      action: "web_service_auth_failure",
      ip_address: request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip") ?? "unknown",
      status: "denied",
    });

    return NextResponse.json(
      { success: false, message: "Unauthorized. Invalid or missing API key." },
      { status: 401 }
    );
  }

  // DISTRIBUTED SYSTEMS: Simulate network latency to an external Web Service
  // node (e.g. Stripe API, SendGrid API). In reality, this await would be
  // an HTTP call to a third-party REST/SOAP endpoint.
  await new Promise((res) => setTimeout(res, 1500));

  // Simulate generating a unique transaction reference (as a payment gateway
  // would return a charge ID or an email provider would return a message ID).
  const transactionId = `TXN-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase()}`;

  // DISTRIBUTED SYSTEMS: Return a standardised JSON response — the "reply
  // message" in the request-reply Web Service interaction pattern.
  const response: NotifyWinnerResponse = {
    success: true,
    message: `Winner successfully notified and payment of $${amount.toFixed(2)} for "${itemTitle}" processed via External Web Service.`,
    transactionId,
    processedAt: new Date().toISOString(),
  };

  return NextResponse.json(response, { status: 200 });
}
