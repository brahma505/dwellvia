import "server-only";
import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { escapeHtml, sendMail } from "@/lib/mail";
import { formatCents } from "@/lib/money";
import * as ledger from "@/modules/ledger";
import * as balanceLinks from "@/modules/balance-links";
import type { Json } from "@/lib/database.types";

// F2 + webhook ingress + Connect onboarding (ARCHITECTURE.md §6–7). Stripe types stay inside this module;
// the ledger only ever sees domain PaymentEvents.
//
// Without a Stripe key (and never in production) payments run through a local test gateway that
// produces the same PaymentEvents, so every journey can be tested end to end on one machine.

export class PaymentsError extends Error {}

let stripeClient: Stripe | null | undefined;
function stripe(): Stripe | null {
  if (stripeClient === undefined) {
    const key = env().STRIPE_SECRET_KEY;
    stripeClient = key ? new Stripe(key) : null;
  }
  return stripeClient;
}

export type GatewayMode = "stripe" | "test";

export function gatewayMode(): GatewayMode {
  if (stripe()) return "stripe";
  if (process.env.NODE_ENV === "production" && process.env.DWELLVIA_ALLOW_TEST_GATEWAY !== "1") {
    throw new PaymentsError("No Stripe key is set, and the test gateway is off in production.");
  }
  return "test";
}

// ---------------------------------------------------------------- Checkout

/** Starts a payment of exactly what's payable now (balance − pending, D6 PAY). Returns where to send the owner. */
export async function startCheckout(unitId: string): Promise<{ redirectTo: string }> {
  const admin = createAdminClient();
  const { data: unit } = await admin.from("units")
    .select("id, label, hoa_id, hoas(name, stripe_account_id, charges_enabled)").eq("id", unitId).single();
  if (!unit?.hoas) throw new PaymentsError("unit not found");
  const amount = ledger.payableCents(await ledger.balance(unitId));
  if (amount <= 0) throw new PaymentsError("Nothing is due right now.");

  if (gatewayMode() === "test") return { redirectTo: "/b/test-checkout" };

  if (!unit.hoas.stripe_account_id || !unit.hoas.charges_enabled) {
    throw new PaymentsError("Online payment isn't set up for this HOA yet. Your treasurer has been told.");
  }
  const base = env().APP_URL;
  const session = await stripe()!.checkout.sessions.create({
    mode: "payment",
    allowed_payment_method_types: ["card", "us_bank_account"],
    line_items: [{
      quantity: 1,
      price_data: { currency: "usd", unit_amount: amount, product_data: { name: `${unit.hoas.name} dues, Lot ${unit.label}` } },
    }],
    payment_intent_data: { metadata: { hoa_id: unit.hoa_id, unit_id: unit.id } },
    metadata: { hoa_id: unit.hoa_id, unit_id: unit.id },
    success_url: `${base}/b?paid=1`,
    cancel_url: `${base}/b`,
  }, {
    stripeAccount: unit.hoas.stripe_account_id,
    // A double-click within the same minute reuses one session instead of creating two.
    idempotencyKey: `checkout-${unit.id}-${amount}-${Math.floor(Date.now() / 60000)}`,
  });
  if (!session.url) throw new PaymentsError("Stripe did not return a checkout page.");
  return { redirectTo: session.url };
}

// ---------------------------------------------------------------- Applying payment events

export async function applyPaymentEvent(e: ledger.PaymentEvent) {
  const r = await ledger.recordPaymentEvent(e);
  if (r.applied && (e.status === "failed" || e.status === "disputed")) {
    const kind = e.status === "failed" ? "payment_failed" : "dispute";
    // A plain insert: the unique index is partial (one *open* item per payment), which upsert can't target.
    const { error } = await createAdminClient().from("exceptions").insert({
      hoa_id: e.hoaId, kind, ref_id: r.paymentId,
      summary: `${formatCents(e.amountCents)} payment ${e.status === "failed" ? "returned or failed" : "disputed"}${e.failureReason ? `: ${e.failureReason}` : ""}`,
    });
    // 23505: already open. Anything else is logged loudly but doesn't stop the owner and treasurer emails below:
    // the payment is already recorded, so a retried webhook would not get another chance to send them.
    if (error && error.code !== "23505") {
      console.error(JSON.stringify({ msg: "could not open exception", hoa_id: e.hoaId, payment_id: r.paymentId, error: error.message }));
    }
    await notifyReturned(e, r.paymentId);
  }
  console.info(JSON.stringify({ msg: "payment event", hoa_id: e.hoaId, unit_id: e.unitId, pi: e.paymentIntentId, status: e.status, applied: r.applied }));
  return r;
}

/** ACH-1: the owner and the treasurer hear the same day that a payment came back. */
async function notifyReturned(e: ledger.PaymentEvent, paymentId: string) {
  const admin = createAdminClient();
  const [{ data: unit }, { data: own }] = await Promise.all([
    admin.from("units").select("label, hoas(name)").eq("id", e.unitId).single(),
    admin.from("unit_ownerships").select("owner_id, owners(email)").eq("unit_id", e.unitId).is("end_date", null).maybeSingle(),
  ]);
  const hoaName = unit?.hoas?.name ?? "Your HOA";
  const lot = unit?.label ?? "";
  const reason = e.failureReason ? ` The bank's reason: "${e.failureReason}".` : "";
  const appUrl = env().APP_URL;

  if (own?.owners?.email) {
    const subject = `${hoaName}: your payment was returned`;
    const { messageId } = await sendMail({
      to: own.owners.email,
      subject,
      text: `Your bank sent back your ${formatCents(e.amountCents)} payment for Lot ${lot}.${reason} The amount is due again. No fee has been added for the returned payment.\n\nA separate email has a new link to pay by card or a different bank account. Questions? Reply to this email.`,
      html: `<p><strong>Your bank returned your payment</strong></p><p>Your bank sent back your ${formatCents(e.amountCents)} payment for Lot ${escapeHtml(lot)}.${escapeHtml(reason)} The amount is due again. No fee has been added for the returned payment.</p><p>A separate email has a new link to pay by card or a different bank account. Questions? Reply to this email.</p>`,
    });
    await admin.from("notices").upsert({
      hoa_id: e.hoaId, unit_id: e.unitId, owner_id: own.owner_id, kind: "payment_failed", cycle_key: paymentId, step: 0,
      to_email: own.owners.email, subject, provider_message_id: messageId, status: "sent", sent_at: new Date().toISOString(),
    }, { onConflict: "hoa_id,unit_id,kind,cycle_key,step", ignoreDuplicates: true });
    await balanceLinks.sendLink(e.hoaId, e.unitId);
  }

  const { data: treasurer } = await admin.from("memberships").select("user_id")
    .eq("hoa_id", e.hoaId).eq("role", "treasurer").is("revoked_at", null).maybeSingle();
  if (treasurer) {
    const { data: u } = await admin.auth.admin.getUserById(treasurer.user_id);
    if (u.user?.email) {
      const link = `${appUrl}/hoa/${e.hoaId}`;
      await sendMail({
        to: u.user.email,
        subject: `${hoaName}: a payment for Lot ${lot} was returned`,
        text: `The ${formatCents(e.amountCents)} payment for Lot ${lot} was returned.${reason} The ledger has been updated and the owner has been told.\n\n${link}`,
        html: `<p>The ${formatCents(e.amountCents)} payment for Lot ${escapeHtml(lot)} was returned.${escapeHtml(reason)} The ledger has been updated and the owner has been told.</p><p><a href="${escapeHtml(link)}">Open Dwellvia</a></p>`,
      });
    }
  }
}

// ---------------------------------------------------------------- Stripe webhook ingress

/** Verifies the signature on the raw body, records the event once, applies it. Unknown types are stored and ignored. */
export async function handleStripeWebhook(rawBody: string, signature: string | null): Promise<{ status: number; body: string }> {
  const s = stripe();
  const secret = env().STRIPE_WEBHOOK_SECRET;
  if (!s || !secret) return { status: 404, body: "not configured" };
  let event: Stripe.Event;
  try {
    event = s.webhooks.constructEvent(rawBody, signature ?? "", secret);
  } catch {
    console.warn(JSON.stringify({ msg: "stripe webhook signature rejected" }));
    return { status: 400, body: "bad signature" };
  }
  const admin = createAdminClient();
  const { error: insErr } = await admin.from("stripe_events").insert({
    id: event.id, account_id: event.account ?? null, type: event.type, payload: event as unknown as NonNullable<Json>,
  });
  if (insErr?.code === "23505") {
    const { data: prior } = await admin.from("stripe_events").select("processed_at").eq("id", event.id).single();
    if (prior?.processed_at) return { status: 200, body: "duplicate" };
  } else if (insErr) {
    return { status: 500, body: "could not record event" };
  }
  try {
    await applyStripeEvent(event);
    await admin.from("stripe_events").update({ processed_at: new Date().toISOString(), error: null }).eq("id", event.id);
    return { status: 200, body: "ok" };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await admin.from("stripe_events").update({ error: message }).eq("id", event.id);
    console.error(JSON.stringify({ msg: "stripe event failed", id: event.id, type: event.type, error: message }));
    return { status: 500, body: "failed" };
  }
}

/** The HOA whose connected account sent this event, checked against the metadata so one account can't post to another HOA. */
async function hoaForAccount(accountId: string | undefined, claimedHoaId: string | undefined) {
  if (!accountId) return null;
  const { data } = await createAdminClient().from("hoas").select("id").eq("stripe_account_id", accountId).maybeSingle();
  if (!data || (claimedHoaId && claimedHoaId !== data.id)) return null;
  return data.id;
}

async function applyStripeEvent(event: Stripe.Event) {
  const admin = createAdminClient();
  switch (event.type) {
    case "account.updated": {
      const acct = event.data.object;
      await admin.from("hoas").update({ charges_enabled: acct.charges_enabled }).eq("stripe_account_id", acct.id);
      return;
    }
    case "payment_intent.processing":
    case "payment_intent.succeeded":
    case "payment_intent.payment_failed": {
      const pi = event.data.object;
      const hoaId = await hoaForAccount(event.account, pi.metadata.hoa_id);
      if (!hoaId || !pi.metadata.unit_id) return; // not one of ours
      const status = event.type === "payment_intent.processing" ? "processing"
        : event.type === "payment_intent.succeeded" ? "succeeded" : "failed";
      // Only bank payments pass through "processing"; the ledger keeps the method of an existing payment.
      await applyPaymentEvent({
        hoaId, unitId: pi.metadata.unit_id, paymentIntentId: pi.id,
        method: status === "processing" ? "ach" : "card",
        amountCents: pi.amount, status, failureReason: pi.last_payment_error?.message ?? undefined,
      });
      return;
    }
    case "charge.dispute.created":
    case "charge.dispute.closed": {
      const dispute = event.data.object;
      const piId = typeof dispute.payment_intent === "string" ? dispute.payment_intent : dispute.payment_intent?.id;
      if (!piId) return;
      const { data: pay } = await admin.from("payments").select("hoa_id, unit_id, method, amount_cents")
        .eq("stripe_payment_intent_id", piId).maybeSingle();
      if (!pay?.unit_id || !(await hoaForAccount(event.account, pay.hoa_id))) return;
      if (event.type === "charge.dispute.closed" && dispute.status !== "won") return;
      await applyPaymentEvent({
        hoaId: pay.hoa_id, unitId: pay.unit_id, paymentIntentId: piId,
        method: pay.method === "ach" ? "ach" : "card", amountCents: pay.amount_cents,
        status: event.type === "charge.dispute.created" ? "disputed" : "dispute_won",
        failureReason: event.type === "charge.dispute.created" ? dispute.reason : undefined,
      });
      return;
    }
    default:
      return; // stored, not used
  }
}

// ---------------------------------------------------------------- Connect onboarding

export function stripeConfigured(): boolean {
  return stripe() !== null;
}

export async function createOnboardingLink(hoaId: string): Promise<string> {
  const s = stripe();
  if (!s) throw new PaymentsError("Add a Stripe test-mode key to connect a Stripe account.");
  const admin = createAdminClient();
  const { data: hoa } = await admin.from("hoas").select("stripe_account_id").eq("id", hoaId).single();
  let accountId = hoa?.stripe_account_id ?? null;
  if (!accountId) {
    // The HOA is the merchant of record: its account pays Stripe's fees and owns refunds and disputes (PAY-1).
    const account = await s.accounts.create({
      controller: { fees: { payer: "account" }, losses: { payments: "stripe" }, stripe_dashboard: { type: "full" } },
      metadata: { hoa_id: hoaId },
    });
    accountId = account.id;
    await admin.from("hoas").update({ stripe_account_id: accountId }).eq("id", hoaId);
  }
  const base = env().APP_URL;
  const link = await s.accountLinks.create({
    account: accountId, type: "account_onboarding",
    return_url: `${base}/hoa/${hoaId}/settings`,
    refresh_url: `${base}/hoa/${hoaId}/settings`,
  });
  return link.url;
}

export async function refreshAccountStatus(hoaId: string) {
  const s = stripe();
  const admin = createAdminClient();
  const { data: hoa } = await admin.from("hoas").select("stripe_account_id, charges_enabled").eq("id", hoaId).single();
  if (!s || !hoa?.stripe_account_id) return { connected: false, chargesEnabled: hoa?.charges_enabled ?? false };
  const account = await s.accounts.retrieve(hoa.stripe_account_id);
  await admin.from("hoas").update({ charges_enabled: account.charges_enabled }).eq("id", hoaId);
  return { connected: true, chargesEnabled: account.charges_enabled };
}

// ---------------------------------------------------------------- Local test gateway (no Stripe key, never production)

/** Simulates what Stripe would send, through the same ledger path as real webhooks. */
export async function payWithTestGateway(hoaId: string, unitId: string, method: "card" | "ach") {
  if (gatewayMode() !== "test") throw new PaymentsError("The test gateway is off.");
  const amount = ledger.payableCents(await ledger.balance(unitId));
  if (amount <= 0) throw new PaymentsError("Nothing is due right now.");
  return applyPaymentEvent({
    hoaId, unitId, paymentIntentId: `pi_test_${randomUUID().replaceAll("-", "")}`, amountCents: amount,
    method, status: method === "card" ? "succeeded" : "processing",
  });
}

/** Finishes this unit's test bank payments: the bank clears them, or returns them. */
export async function settleTestBankPayments(unitId: string, outcome: "clear" | "return") {
  if (gatewayMode() !== "test") throw new PaymentsError("The test gateway is off.");
  const { data: pays } = await createAdminClient().from("payments")
    .select("hoa_id, stripe_payment_intent_id, amount_cents").eq("unit_id", unitId).eq("status", "processing")
    .like("stripe_payment_intent_id", "pi_test_%");
  for (const p of pays ?? []) {
    await applyPaymentEvent({
      hoaId: p.hoa_id, unitId, paymentIntentId: p.stripe_payment_intent_id!, method: "ach", amountCents: p.amount_cents,
      status: outcome === "clear" ? "succeeded" : "failed", failureReason: outcome === "return" ? "account closed" : undefined,
    });
  }
  return (pays ?? []).length;
}
