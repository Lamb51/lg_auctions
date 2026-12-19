import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stripe, toCents } from "@/lib/stripe";

// Gives the buyer a PaymentIntent to complete payment in the browser (e.g. bank verification).
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const admin = supabaseAdmin();
  const { data: order } = await admin.from("orders").select("*").eq("id", id).single();
  if (!order || order.buyer_id !== user.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (order.status === "paid" || order.status === "shipped") return NextResponse.json({ paid: true });

  if (order.stripe_payment_intent_id) {
    const pi = await stripe().paymentIntents.retrieve(order.stripe_payment_intent_id);
    if (pi.status === "succeeded") {
      await admin.from("orders").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", id);
      return NextResponse.json({ paid: true });
    }
    if (["requires_action", "requires_payment_method", "requires_confirmation"].includes(pi.status)) {
      return NextResponse.json({ clientSecret: pi.client_secret, total: order.total });
    }
  }
  const { data: buyer } = await admin.from("profiles").select("stripe_customer_id").eq("id", user.id).single();
  const pi = await stripe().paymentIntents.create({
    amount: toCents(order.total),
    currency: "usd",
    customer: buyer?.stripe_customer_id || undefined,
    allowed_payment_method_types: ["card"],
    metadata: { order_id: order.id, lot_id: order.lot_id },
  });
  await admin.from("orders").update({ stripe_payment_intent_id: pi.id, status: "requires_action" }).eq("id", id);
  return NextResponse.json({ clientSecret: pi.client_secret, total: order.total });
}
