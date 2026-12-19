import { supabaseAdmin } from "@/lib/supabase/admin";
import { stripe, toCents } from "@/lib/stripe";
import { sendEmail, siteUrl, siteName } from "@/lib/email";
import { money } from "@/lib/format";

type Order = { id: string; lot_id: string; buyer_id: string; total: number; hammer_price: number; buyers_premium: number; sales_tax: number };

// Charges the winner's saved card for one order. Safe to call more than once (idempotency key).
export async function chargeOrder(order: Order) {
  const admin = supabaseAdmin();
  const [{ data: buyer }, { data: lot }] = await Promise.all([
    admin.from("profiles").select("email, full_name, stripe_customer_id, payment_method_id").eq("id", order.buyer_id).single(),
    admin.from("lots").select("title, lot_number").eq("id", order.lot_id).single(),
  ]);
  const title = lot ? `Lot ${lot.lot_number}: ${lot.title}` : "Auction lot";
  await admin.from("orders").update({ status: "processing" }).eq("id", order.id);

  const summary = `<p>Hammer price: ${money(order.hammer_price)}<br/>Buyer's premium: ${money(order.buyers_premium)}<br/>Sales tax: ${money(order.sales_tax)}<br/><b>Total: ${money(order.total)}</b></p>`;

  try {
    if (!buyer?.stripe_customer_id || !buyer?.payment_method_id) throw Object.assign(new Error("No card on file"), { code: "no_card" });
    const pi = await stripe().paymentIntents.create(
      {
        amount: toCents(order.total),
        currency: "usd",
        customer: buyer.stripe_customer_id,
        payment_method: buyer.payment_method_id,
        off_session: true,
        confirm: true,
        description: title,
        metadata: { order_id: order.id, lot_id: order.lot_id },
      },
      { idempotencyKey: `order-${order.id}-offsession` }
    );
    await admin.from("orders").update({
      status: pi.status === "succeeded" ? "paid" : "processing",
      stripe_payment_intent_id: pi.id,
      paid_at: pi.status === "succeeded" ? new Date().toISOString() : null,
    }).eq("id", order.id);
    await sendEmail(buyer.email, `You won ${title}`,
      `<p>Congratulations — you won <b>${title}</b>. Your card has been charged.</p>${summary}
       <p>We'll be in touch about shipping or pickup.</p><p>— ${siteName()}</p>`);
    await sendEmail(process.env.ADMIN_EMAIL, `SOLD & PAID: ${title} — ${money(order.total)}`,
      `<p>${buyer.full_name || buyer.email} won ${title}.</p>${summary}`);
  } catch (e: unknown) {
    const err = e as { code?: string; message?: string; payment_intent?: { id: string }; raw?: { payment_intent?: { id: string } } };
    const needsAction = err.code === "authentication_required";
    await admin.from("orders").update({
      status: needsAction ? "requires_action" : "failed",
      stripe_payment_intent_id: err.payment_intent?.id ?? err.raw?.payment_intent?.id ?? null,
      failure_message: err.message?.slice(0, 500) ?? "Payment failed",
    }).eq("id", order.id);
    await sendEmail(buyer?.email, `Action needed: payment for ${title}`,
      `<p>You won <b>${title}</b>, but we couldn't charge your card${needsAction ? " because your bank needs you to confirm the payment" : ""}.</p>${summary}
       <p><a href="${siteUrl()}/pay/${order.id}">Complete payment here</a></p><p>— ${siteName()}</p>`);
    await sendEmail(process.env.ADMIN_EMAIL, `PAYMENT ${needsAction ? "NEEDS ACTION" : "FAILED"}: ${title}`,
      `<p>${buyer?.full_name || buyer?.email}: ${err.message}</p>${summary}`);
  }
}
