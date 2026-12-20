import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe";

// Creates a Stripe customer (if needed) and a SetupIntent so the bidder can save a card.
export async function POST() {
  try {
    return await handle();
  } catch (e) {
    console.error("setup-intent failed", e);
    return NextResponse.json({ error: `Stripe error: ${(e as Error).message}` }, { status: 500 });
  }
}

async function handle() {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const admin = supabaseAdmin();
  const { data: prof } = await admin.from("profiles").select("*").eq("id", user.id).single();
  let customerId = prof?.stripe_customer_id as string | null;
  if (!customerId) {
    const c = await stripe().customers.create({
      email: user.email,
      name: prof?.full_name || undefined,
      metadata: { user_id: user.id },
    });
    customerId = c.id;
    await admin.from("profiles").update({ stripe_customer_id: customerId }).eq("id", user.id);
  }
  const si = await stripe().setupIntents.create({
    customer: customerId,
    usage: "off_session",
    allowed_payment_method_types: ["card"],
    metadata: { user_id: user.id },
  });
  return NextResponse.json({ clientSecret: si.client_secret });
}
