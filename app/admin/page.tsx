import Link from "next/link";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { CATEGORIES, money } from "@/lib/format";

export const dynamic = "force-dynamic";

async function relist(formData: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  const id = String(formData.get("id"));
  const { data: l } = await supabase.from("lots").select("*").eq("id", id).single();
  if (!l) return;
  const now = new Date();
  const dur = Math.max(new Date(l.original_ends_at || l.ends_at).getTime() - new Date(l.starts_at).getTime(), 7 * 864e5);
  await supabase.from("lots").insert({
    title: l.title, description: l.description, category: l.category, period: l.period, origin: l.origin,
    dimensions: l.dimensions, condition_report: l.condition_report, provenance: l.provenance,
    metal_weight_grams: l.metal_weight_grams, metal_purity: l.metal_purity, images: l.images,
    starting_price: l.starting_price, reserve_price: l.reserve_price, buyers_premium_pct: l.buyers_premium_pct,
    shipping_note: l.shipping_note, starts_at: now.toISOString(), ends_at: new Date(now.getTime() + dur).toISOString(),
    status: "draft",
  });
  revalidatePath("/admin");
}

export default async function Admin({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const { s } = await searchParams;
  const { supabase } = await requireAdmin();
  let q = supabase.from("lots").select("id, lot_number, title, category, status, starts_at, ends_at, current_price, reserve_price, bid_count, images").order("lot_number", { ascending: false });
  if (s) q = q.eq("status", s);
  const { data: lots } = await q;
  const { count: unpaid } = await supabase.from("orders").select("id", { count: "exact", head: true }).in("status", ["failed", "requires_action"]);
  const { count: toShip } = await supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "paid");

  const tabs = ["", "draft", "live", "sold", "unsold", "withdrawn"];
  return (
    <div className="ui">
      <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
        <h1 style={{ margin: 0, fontFamily: "Georgia, serif" }}>Admin</h1>
        <div className="row">
          <Link className="btn secondary" href="/admin/orders">Orders {toShip ? `(${toShip} to ship)` : ""}{unpaid ? ` · ${unpaid} unpaid` : ""}</Link>
          <Link className="btn secondary" href="/admin/reports">Reports</Link>
          <Link className="btn secondary" href="/admin/schedule">Schedule a sale</Link>
          <Link className="btn" href="/admin/lots/new">+ New lot</Link>
        </div>
      </div>
      <div className="filters">
        {tabs.map((t) => <Link key={t} href={t ? `/admin?s=${t}` : "/admin"} className={`chip ${(s || "") === t ? "active" : ""}`}>{t || "all"}</Link>)}
      </div>
      <div className="panel" style={{ padding: 0, overflowX: "auto" }}>
        <table>
          <thead><tr><th></th><th>#</th><th>Title</th><th>Category</th><th>Status</th><th>Current</th><th>Reserve</th><th>Bids</th><th>Ends</th><th></th></tr></thead>
          <tbody>
            {(lots || []).map((l) => (
              <tr key={l.id}>
                <td>{l.images?.[0] && /* eslint-disable-next-line @next/next/no-img-element */ <img src={l.images[0]} alt="" width={44} height={44} style={{ objectFit: "cover", borderRadius: 4 }} />}</td>
                <td>{l.lot_number}</td>
                <td><Link href={`/admin/lots/${l.id}`}>{l.title}</Link></td>
                <td>{CATEGORIES[l.category]}</td>
                <td><span className={`badge ${l.status === "live" ? "live" : ""}`}>{l.status}</span></td>
                <td>{money(l.current_price)}</td>
                <td>{money(l.reserve_price)}</td>
                <td>{l.bid_count}</td>
                <td className="small">{new Date(l.ends_at).toLocaleString()}</td>
                <td>
                  <Link href={`/lot/${l.id}`} className="small">view</Link>
                  {l.status === "unsold" && (
                    <form action={relist} style={{ display: "inline", marginLeft: 8 }}>
                      <input type="hidden" name="id" value={l.id} />
                      <button className="secondary" style={{ padding: "3px 8px", fontSize: 12 }}>relist</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!lots?.length && <p className="small" style={{ padding: 16 }}>No lots yet. Click “New lot” to add your first item.</p>}
      </div>
    </div>
  );
}
