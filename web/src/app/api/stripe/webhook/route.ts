import { handleStripeWebhook } from "@/modules/payments";

// Stripe Connect webhook. The signature is checked against the raw body, so read it as text and never parse first.
export async function POST(request: Request) {
  const raw = await request.text();
  const { status, body } = await handleStripeWebhook(raw, request.headers.get("stripe-signature"));
  return new Response(body, { status, headers: { "Content-Type": "text/plain" } });
}
