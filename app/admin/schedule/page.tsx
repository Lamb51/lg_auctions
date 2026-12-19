import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import ScheduleSale from "@/components/ScheduleSale";

export const dynamic = "force-dynamic";

export default async function Schedule() {
  const { supabase } = await requireAdmin();
  // Lots that can be (re)scheduled: no bids yet, not sold
  const { data: lots } = await supabase
    .from("lots")
    .select("id, lot_number, title, category, status, starts_at, ends_at, sale_name, images")
    .in("status", ["draft", "live", "unsold"])
    .eq("bid_count", 0)
    .order("lot_number", { ascending: true });

  return (
    <div className="ui">
      <p className="small"><Link href="/admin">← Admin</Link></p>
      <h1 style={{ marginTop: 0, fontFamily: "Georgia, serif" }}>Schedule a sale</h1>
      <p className="small">
        Pick the lots, the opening time and when the first lot closes. Each following lot closes a set interval later.
        Only lots with no bids are shown.
      </p>
      <ScheduleSale lots={lots || []} />
    </div>
  );
}
