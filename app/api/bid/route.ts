import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { sendEmail, siteUrl, siteName } from "@/lib/email";
import { money } from "@/lib/format";

// GET /api/bid?lot=ID  -> is the signed-in user leading, and what is their max
export async function GET(req: Request) {
  const lotId = new URL(req.url).searchParams.get("lot");
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !lotId) return NextResponse.json({ leading: false, myMax: null });
  const admin = supabaseAdmin();
  const [{ data: lot }, { data: mb }] = await Promise.all([
    admin.from("lots").select("high_bidder_id, winner_id").eq("id", lotId).single(),
    admin.from("max_bids").select("max_amount").eq("lot_id", lotId).eq("bidder_id", user.id).maybeSingle(),
  ]);
  return NextResponse.json({
    leading: lot?.high_bidder_id === user.id,
    won: lot?.winner_id === user.id,
    myMax: mb ? Number(mb.max_amount) : null,
  });
}

// POST /api/bid  { lotId, maxAmount }
export async function POST(req: Request) {
  const { lotId, maxAmount } = await req.json().catch(() => ({}));
  const amt = Number(maxAmount);
  if (!lotId || !Number.isFinite(amt) || amt <= 0 || amt > 10_000_000) {
    return NextResponse.json({ error: "Enter a valid bid amount." }, { status: 400 });
  }
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in to bid." }, { status: 401 });

  const { data, error } = await supabase.rpc("place_bid", { p_lot_id: lotId, p_max: amt });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Tell the previous high bidder they were outbid
  if (data?.outbid_user) {
    const admin = supabaseAdmin();
    const [{ data: prof }, { data: lot }] = await Promise.all([
      admin.from("profiles").select("email").eq("id", data.outbid_user).single(),
      admin.from("lots").select("title, lot_number, current_price, ends_at").eq("id", lotId).single(),
    ]);
    if (prof && lot) {
      await sendEmail(
        prof.email,
        `You've been outbid on Lot ${lot.lot_number}: ${lot.title}`,
        `<p>Another bidder has outbid you on <b>${lot.title}</b>.</p>
         <p>Current bid: <b>${money(lot.current_price)}</b>. Closes ${new Date(lot.ends_at).toUTCString()}.</p>
         <p><a href="${siteUrl()}/lot/${lotId}">Bid again</a></p><p>— ${siteName()}</p>`
      );
    }
  }
  return NextResponse.json(data);
}
