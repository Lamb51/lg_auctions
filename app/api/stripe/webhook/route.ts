import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// Stripe -> Developers -> Webhooks -> add endpoint https://your-domain.com/api/stripe/webhook
// Events: payment_intent.succeeded, payment_intent.payment_failed, charge.refunded
export async function POST(req: Request) {
  const body = await req.text();
  const sig = req.headers.get("stripe-signature") || "";
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch (e) {
    return NextResponse.json({ error: `Bad signature: ${(e as Error).message}` }, { status: 400 });
  }
  const admin = supabaseAdmin();

  if (event.type === "payment_intent.succeeded") {
    const pi = event.data.object as Stripe.PaymentIntent;
    if (pi.metadata?.order_id) {
      await admin.from("orders").update({ status: "paid", paid_at: new Date().toISOString(), stripe_payment_intent_id: pi.id, failure_message: null })
        .eq("id", pi.metadata.order_id).neq("status", "shipped");
    }
  } else if (event.type === "payment_intent.payment_failed") {
    const pi = event.data.object as Stripe.PaymentIntent;
    if (pi.metadata?.order_id) {
      await admin.from("orders").update({ status: "failed", failure_message: pi.last_payment_error?.message ?? "Payment failed" })
        .eq("id", pi.metadata.order_id).in("status", ["pending", "processing", "requires_action"]);
    }
  } else if (event.type === "charge.refunded") {
    const ch = event.data.object as Stripe.Charge;
    if (ch.refunded && typeof ch.payment_intent === "string") {
      await admin.from("orders").update({ status: "refunded" }).eq("stripe_payment_intent_id", ch.payment_intent);
    }
  }
  return NextResponse.json({ received: true });
}
