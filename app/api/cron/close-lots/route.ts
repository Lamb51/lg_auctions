import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { chargeOrder } from "@/lib/charge";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Closes ended lots, creates orders, and charges winners.
// Call every minute with header  Authorization: Bearer <CRON_SECRET>
async function handler(req: Request) {
  const auth = req.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const admin = supabaseAdmin();
  const tax = Number(process.env.SALES_TAX_RATE || 0);
  const { error } = await admin.rpc("close_ended_lots", { p_tax_rate: tax });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Charge every order still waiting (includes any left over from a previous run)
  const { data: pending } = await admin.from("orders").select("*").eq("status", "pending").limit(25);
  for (const o of pending || []) await chargeOrder(o);

  return NextResponse.json({ ok: true, charged: pending?.length || 0 });
}

export const GET = handler;
export const POST = handler;
