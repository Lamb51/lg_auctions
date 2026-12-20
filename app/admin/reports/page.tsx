import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { money, CATEGORIES } from "@/lib/format";

export const dynamic = "force-dynamic";

type Lot = {
  id: string; lot_number: number; title: string; category: string; sale_name: string | null;
  status: string; current_price: number | null; reserve_price: number | null; starting_price: number;
  bid_count: number; ends_at: string;
};
type Order = { lot_id: string; hammer_price: number; buyers_premium: number; total: number; status: string };

// Rough item type from the title, so you can see what sells (spoons, jade, porcelain...)
const TYPES: [string, RegExp][] = [
  ["Spoons", /spoon/i], ["Jade", /jade/i], ["Bronze", /bronze/i], ["Hair ornaments", /hair/i],
  ["Han / pottery", /\bhan\b|pottery|earthenware|tomb|brick/i], ["Jun / Cizhou", /\bjun\b|cizhou|chizhou/i],
  ["Porcelain", /porcelain|celadon|blue and white|wine cup|bowl|vase/i], ["Gold", /gold/i], ["Silver", /silver|sterling/i],
];
const typeOf = (t: string) => TYPES.find(([, re]) => re.test(t))?.[0] ?? "Other";
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const PAID = new Set(["paid", "shipped"]);

function summarize(lots: Lot[], orders: Map<string, Order>) {
  const closed = lots.filter((l) => l.status === "sold" || l.status === "unsold");
  const sold = closed.filter((l) => l.status === "sold");
  let hammer = 0, premium = 0, collected = 0, bids = 0;
  for (const l of sold) {
    const o = orders.get(l.id);
    hammer += Number(o?.hammer_price ?? l.current_price ?? 0);
    premium += Number(o?.buyers_premium ?? 0);
    if (o && PAID.has(o.status)) collected += Number(o.total);
  }
  for (const l of closed) bids += l.bid_count;
  const noBids = closed.filter((l) => l.bid_count === 0).length;
  const belowReserve = closed.filter((l) => l.status === "unsold" && l.bid_count > 0).length;
  return { closed: closed.length, sold: sold.length, hammer, premium, collected, bids, noBids, belowReserve };
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="panel" style={{ flex: "1 1 150px", margin: 0 }}>
      <div className="small">{label}</div>
      <div style={{ fontSize: 26, fontFamily: "Georgia, serif" }}>{value}</div>
      {note && <div className="small">{note}</div>}
    </div>
  );
}

export default async function Reports() {
  await requireAdmin();
  const db = supabaseAdmin();
  const [{ data: lotsData }, { data: ordersData }, { data: bidsData }, { count: members }, { count: withCard }] =
    await Promise.all([
      db.from("lots").select("id, lot_number, title, category, sale_name, status, current_price, reserve_price, starting_price, bid_count, ends_at").order("ends_at", { ascending: false }),
      db.from("orders").select("lot_id, hammer_price, buyers_premium, total, status"),
      db.from("bids").select("lot_id, bidder_id"),
      db.from("profiles").select("id", { count: "exact", head: true }),
      db.from("profiles").select("id", { count: "exact", head: true }).eq("has_payment_method", true),
    ]);

  const lots = (lotsData || []) as Lot[];
  const orders = new Map(((ordersData || []) as Order[]).map((o) => [o.lot_id, o]));
  const bidders = new Set((bidsData || []).map((b: { bidder_id: string }) => b.bidder_id));
  const all = summarize(lots, orders);
  const live = lots.filter((l) => l.status === "live");
  const unpaid = [...orders.values()].filter((o) => !PAID.has(o.status) && o.status !== "refunded");

  // Group closed lots by sale (sale name, or closing date if unnamed)
  const saleKey = (l: Lot) => l.sale_name || new Date(l.ends_at).toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", year: "numeric" });
  const sales = new Map<string, Lot[]>();
  for (const l of lots.filter((l) => l.status === "sold" || l.status === "unsold")) {
    const k = saleKey(l);
    sales.set(k, [...(sales.get(k) || []), l]);
  }
  const byType = new Map<string, Lot[]>();
  for (const l of lots.filter((l) => l.status === "sold" || l.status === "unsold")) {
    const k = typeOf(l.title);
    byType.set(k, [...(byType.get(k) || []), l]);
  }
  const unsold = lots.filter((l) => l.status === "unsold");

  return (
    <div className="ui">
      <p className="small"><Link href="/admin">← Admin</Link></p>
      <h1 style={{ marginTop: 0, fontFamily: "Georgia, serif" }}>Reports</h1>

      <div className="row" style={{ gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
        <Stat label="Sell-through (all closed lots)" value={pct(all.sold, all.closed)} note={`${all.sold} of ${all.closed} sold`} />
        <Stat label="Hammer total" value={money(all.hammer)} note={`+ ${money(all.premium)} buyer's premium`} />
        <Stat label="Collected" value={money(all.collected)} note={unpaid.length ? `${unpaid.length} order(s) not yet paid` : "all orders paid"} />
        <Stat label="Avg. hammer per sold lot" value={all.sold ? money(all.hammer / all.sold) : "—"} />
        <Stat label="Registered / card on file" value={`${members ?? 0} / ${withCard ?? 0}`} note={`${bidders.size} have bid`} />
        <Stat label="Live now" value={String(live.length)} note={`${live.reduce((s, l) => s + l.bid_count, 0)} bids so far`} />
      </div>

      <h2 style={{ fontFamily: "Georgia, serif" }}>By sale</h2>
      <div className="panel" style={{ padding: 0, overflowX: "auto" }}>
        <table>
          <thead><tr><th>Sale</th><th>Lots</th><th>Sold</th><th>Sell-through</th><th>Hammer</th><th>Bids</th><th>No bids</th><th>Below reserve</th></tr></thead>
          <tbody>
            {[...sales.entries()].map(([k, ls]) => {
              const s = summarize(ls, orders);
              return (
                <tr key={k}><td>{k}</td><td>{s.closed}</td><td>{s.sold}</td><td>{pct(s.sold, s.closed)}</td>
                  <td>{money(s.hammer)}</td><td>{s.bids}</td><td>{s.noBids}</td><td>{s.belowReserve}</td></tr>
              );
            })}
            {!sales.size && <tr><td colSpan={8} className="small">No sales have closed yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <h2 style={{ fontFamily: "Georgia, serif" }}>What sells — by item type</h2>
      <div className="panel" style={{ padding: 0, overflowX: "auto" }}>
        <table>
          <thead><tr><th>Type</th><th>Lots</th><th>Sold</th><th>Sell-through</th><th>Avg. hammer</th><th>Avg. bids/lot</th></tr></thead>
          <tbody>
            {[...byType.entries()].sort((a, b) => b[1].length - a[1].length).map(([k, ls]) => {
              const s = summarize(ls, orders);
              return (
                <tr key={k}><td>{k}</td><td>{s.closed}</td><td>{s.sold}</td><td>{pct(s.sold, s.closed)}</td>
                  <td>{s.sold ? money(s.hammer / s.sold) : "—"}</td><td>{s.closed ? (s.bids / s.closed).toFixed(1) : "—"}</td></tr>
              );
            })}
            {!byType.size && <tr><td colSpan={6} className="small">Nothing closed yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <h2 style={{ fontFamily: "Georgia, serif" }}>Unsold — ready to relist</h2>
      <div className="panel" style={{ padding: 0, overflowX: "auto" }}>
        <table>
          <thead><tr><th>Lot</th><th>Category</th><th>Start</th><th>Reserve</th><th>High bid</th><th>Bids</th><th>Why</th></tr></thead>
          <tbody>
            {unsold.map((l) => (
              <tr key={l.id}>
                <td><Link href={`/admin/lots/${l.id}`}>Lot {l.lot_number}: {l.title}</Link></td>
                <td>{CATEGORIES[l.category] ?? l.category}</td>
                <td>{money(l.starting_price)}</td>
                <td>{l.reserve_price ? money(l.reserve_price) : "none"}</td>
                <td>{l.current_price ? money(l.current_price) : "—"}</td>
                <td>{l.bid_count}</td>
                <td className="small">{l.bid_count === 0 ? "No bids — try a lower start" : "Below reserve — consider lowering it"}</td>
              </tr>
            ))}
            {!unsold.length && <tr><td colSpan={7} className="small">None.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="small">Visitor traffic is in Vercel → Analytics; Google searches are in Search Console → Performance.</p>
    </div>
  );
}
