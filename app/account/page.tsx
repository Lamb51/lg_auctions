import Link from "next/link";
import { redirect } from "next/navigation";
import { getUserAndProfile } from "@/lib/supabase/server";
import { money } from "@/lib/format";
import CardSetup from "@/components/CardSetup";
import ProfileForm from "@/components/ProfileForm";

export const dynamic = "force-dynamic";

const ORDER_LABEL: Record<string, string> = {
  pending: "Charging soon", processing: "Processing", requires_action: "Action needed",
  paid: "Paid", failed: "Payment failed", refunded: "Refunded", shipped: "Shipped",
};

export default async function Account({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const { supabase, user, profile } = await getUserAndProfile();
  if (!user || !profile) redirect("/login?next=/account");

  const { data: maxes } = await supabase.from("max_bids").select("lot_id, max_amount").eq("bidder_id", user.id);
  const lotIds = (maxes || []).map((m) => m.lot_id);
  const { data: lots } = lotIds.length
    ? await supabase.from("lots_public").select("id, lot_number, title, current_price, ends_at, status").in("id", lotIds)
    : { data: [] as { id: string; lot_number: number; title: string; current_price: number; ends_at: string; status: string }[] };
  const { data: rawOrders } = await supabase.from("orders").select("*").eq("buyer_id", user.id).order("created_at", { ascending: false });
  const orderLotIds = (rawOrders || []).map((o) => o.lot_id);
  const { data: orderLots } = orderLotIds.length
    ? await supabase.from("lots_public").select("id, title, lot_number").in("id", orderLotIds)
    : { data: [] as { id: string; title: string; lot_number: number }[] };
  const orders = (rawOrders || []).map((o) => ({ ...o, lots: orderLots?.find((l) => l.id === o.lot_id) }));

  const ready = profile.has_payment_method && profile.accepted_terms_at;
  const card = profile.card_last4 ? `${String(profile.card_brand || "card").toUpperCase()} ending ${profile.card_last4}` : null;

  return (
    <div className="ui">
      <h1 style={{ marginTop: 0, fontFamily: "Georgia, serif" }}>My account</h1>
      <p className="small">Signed in as {user.email}</p>
      {!ready && <div className="notice info">To bid: save your details and accept the terms, then add a card.</div>}
      {ready && next && <div className="notice ok">You&apos;re ready to bid. <Link href={next}>Return to the lot →</Link></div>}

      <div className="panel"><h2 style={{ marginTop: 0, fontFamily: "Georgia, serif" }}>Bidder details</h2><ProfileForm profile={profile} /></div>
      <div className="panel"><h2 style={{ marginTop: 0, fontFamily: "Georgia, serif" }}>Payment card</h2><CardSetup current={card} /></div>

      <div className="panel">
        <h2 style={{ marginTop: 0, fontFamily: "Georgia, serif" }}>Won lots</h2>
        {!orders?.length ? <p className="small">None yet.</p> : (
          <table>
            <thead><tr><th>Lot</th><th>Hammer</th><th>Premium</th><th>Tax</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>{orders.map((o) => (
              <tr key={o.id}>
                <td><Link href={`/lot/${o.lot_id}`}>Lot {o.lots?.lot_number}: {o.lots?.title}</Link></td>
                <td>{money(o.hammer_price)}</td><td>{money(o.buyers_premium)}</td><td>{money(o.sales_tax)}</td>
                <td><b>{money(o.total)}</b></td>
                <td>
                  {ORDER_LABEL[o.status] || o.status}
                  {(o.status === "requires_action" || o.status === "failed") && <> · <Link href={`/pay/${o.id}`}>Pay now</Link></>}
                  {o.tracking_number && <div className="small">Tracking: {o.tracking_number}</div>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>

      <div className="panel">
        <h2 style={{ marginTop: 0, fontFamily: "Georgia, serif" }}>My bids</h2>
        {!lots?.length ? <p className="small">No bids yet.</p> : (
          <table>
            <thead><tr><th>Lot</th><th>Current</th><th>Your max</th><th>Ends</th></tr></thead>
            <tbody>{lots.map((l) => (
              <tr key={l.id}>
                <td><Link href={`/lot/${l.id}`}>Lot {l.lot_number}: {l.title}</Link></td>
                <td>{money(l.current_price)}</td>
                <td>{money(maxes?.find((m) => m.lot_id === l.id)?.max_amount)}</td>
                <td className="small">{l.status === "live" ? new Date(l.ends_at).toLocaleString() : l.status}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}
