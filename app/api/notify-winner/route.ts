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
 * =============================================================================
 */

import { NextRequest, NextResponse } from "next/server";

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
