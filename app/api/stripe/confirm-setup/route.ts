import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe";

// Called after the card form succeeds: verify with Stripe and save the card as default.
export async function POST(req: Request) {
  const { setupIntentId } = await req.json().catch(() => ({}));
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !setupIntentId) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const admin = supabaseAdmin();
  const { data: prof } = await admin.from("profiles").select("stripe_customer_id").eq("id", user.id).single();
  const si = await stripe().setupIntents.retrieve(setupIntentId, { expand: ["payment_method"] });
  if (si.status !== "succeeded" || si.customer !== prof?.stripe_customer_id) {
    return NextResponse.json({ error: "Card setup not completed." }, { status: 400 });
  }
  const pm = si.payment_method as { id: string; card?: { brand?: string; last4?: string } } | null;
  if (!pm) return NextResponse.json({ error: "No card found." }, { status: 400 });

  await stripe().customers.update(prof!.stripe_customer_id!, {
    invoice_settings: { default_payment_method: pm.id },
  });
  await admin.from("profiles").update({
    payment_method_id: pm.id,
    has_payment_method: true,
    card_brand: pm.card?.brand ?? null,
    card_last4: pm.card?.last4 ?? null,
  }).eq("id", user.id);

  return NextResponse.json({ ok: true, brand: pm.card?.brand, last4: pm.card?.last4 });
}
