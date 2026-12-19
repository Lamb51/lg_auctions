import Link from "next/link";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { money } from "@/lib/format";

export const dynamic = "force-dynamic";

async function markShipped(formData: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  await supabase.from("orders").update({
    status: "shipped",
    tracking_number: String(formData.get("tracking") || "") || null,
    shipped_at: new Date().toISOString(),
  }).eq("id", String(formData.get("id")));
  revalidatePath("/admin/orders");
}

export default async function Orders() {
  const { supabase } = await requireAdmin();
  const { data: orders } = await supabase
    .from("orders")
    .select("*, lots(title, lot_number), profiles(full_name, email, phone, ship_line1, ship_line2, ship_city, ship_state, ship_postal)")
    .order("created_at", { ascending: false });

  return (
    <div className="ui">
      <p className="small"><Link href="/admin">← Admin</Link></p>
      <h1 style={{ marginTop: 0, fontFamily: "Georgia, serif" }}>Orders</h1>
      <div className="panel" style={{ padding: 0, overflowX: "auto" }}>
        <table>
          <thead><tr><th>Lot</th><th>Buyer / ship to</th><th>Total</th><th>Status</th><th>Ship</th></tr></thead>
          <tbody>
            {(orders || []).map((o) => {
              const b = o.profiles;
              return (
                <tr key={o.id}>
                  <td><Link href={`/lot/${o.lot_id}`}>Lot {o.lots?.lot_number}: {o.lots?.title}</Link>
                    <div className="small">{new Date(o.created_at).toLocaleString()}</div></td>
                  <td>
                    <b>{b?.full_name}</b> · {b?.email} {b?.phone && `· ${b.phone}`}
                    <div className="small">{[b?.ship_line1, b?.ship_line2, b?.ship_city, b?.ship_state, b?.ship_postal].filter(Boolean).join(", ")}</div>
                  </td>
                  <td>{money(o.total)}<div className="small">hammer {money(o.hammer_price)} + prem {money(o.buyers_premium)} + tax {money(o.sales_tax)}</div></td>
                  <td>
                    <span className={`badge ${o.status === "paid" || o.status === "shipped" ? "live" : o.status === "failed" || o.status === "requires_action" ? "ending" : ""}`}>{o.status}</span>
                    {o.failure_message && <div className="small">{o.failure_message}</div>}
                    {o.tracking_number && <div className="small">Tracking: {o.tracking_number}</div>}
                  </td>
                  <td>
                    {o.status === "paid" && (
                      <form action={markShipped} className="row" style={{ gap: 6 }}>
                        <input type="hidden" name="id" value={o.id} />
                        <input name="tracking" placeholder="Tracking #" style={{ width: 140, padding: "5px 8px", fontSize: 13 }} />
                        <button style={{ padding: "5px 10px", fontSize: 13 }}>Shipped</button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!orders?.length && <p className="small" style={{ padding: 16 }}>No orders yet.</p>}
      </div>
    </div>
  );
}
