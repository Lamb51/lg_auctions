"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { CATEGORIES } from "@/lib/format";

type Lot = {
  id: string; lot_number: number; title: string; category: string; status: string;
  starts_at: string; ends_at: string; sale_name: string | null; images: string[];
};

const p2 = (n: number) => String(n).padStart(2, "0");
const toLocal = (d: Date) =>
  `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;

// Default first close: the first Sunday at 6:00 pm that is at least 7 days away
function defaultClose() {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  while (d.getDay() !== 0) d.setDate(d.getDate() + 1);
  d.setHours(18, 0, 0, 0);
  return d;
}

const fmt = (d: Date) =>
  d.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" });

export default function ScheduleSale({ lots }: { lots: Lot[] }) {
  const router = useRouter();
  const [order, setOrder] = useState<string[]>(lots.filter((l) => l.status === "draft").map((l) => l.id));
  const [saleName, setSaleName] = useState("");
  const [opens, setOpens] = useState(toLocal(new Date()));
  const [firstClose, setFirstClose] = useState(toLocal(defaultClose()));
  const [gap, setGap] = useState(60);
  const [publish, setPublish] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const byId = useMemo(() => Object.fromEntries(lots.map((l) => [l.id, l])), [lots]);
  const selected = order.map((id) => byId[id]).filter(Boolean);
  const closeAt = (i: number) => new Date(new Date(firstClose).getTime() + i * gap * 1000);
  const days = (new Date(firstClose).getTime() - new Date(opens).getTime()) / 864e5;

  const toggle = (id: string) =>
    setOrder((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  const move = (i: number, d: number) =>
    setOrder((o) => {
      const j = i + d;
      if (j < 0 || j >= o.length) return o;
      const n = [...o]; [n[i], n[j]] = [n[j], n[i]]; return n;
    });

  async function save() {
    setMsg(null);
    if (!selected.length) return setMsg({ ok: false, text: "Select at least one lot." });
    if (new Date(firstClose) <= new Date(opens)) return setMsg({ ok: false, text: "The first close must be after the opening time." });
    if (closeAt(0) <= new Date()) return setMsg({ ok: false, text: "The first close must be in the future." });
    setBusy(true);
    const startsIso = new Date(opens).toISOString();
    const results = await Promise.all(
      selected.map((l, i) => {
        const end = closeAt(i).toISOString();
        return supabaseBrowser().from("lots").update({
          sale_name: saleName.trim() || null,
          starts_at: startsIso,
          ends_at: end,
          original_ends_at: end,
          status: publish ? "live" : "draft",
          winner_id: null,
          updated_at: new Date().toISOString(),
        }).eq("id", l.id).eq("bid_count", 0);
      })
    );
    setBusy(false);
    const failed = results.filter((r) => r.error);
    if (failed.length) return setMsg({ ok: false, text: `${failed.length} lot(s) failed: ${failed[0].error?.message}` });
    setMsg({ ok: true, text: `Scheduled ${selected.length} lots.` });
    router.push("/admin");
    router.refresh();
  }

  if (!lots.length) return <div className="notice info">No lots are available to schedule. Create lots first (they start as drafts).</div>;

  return (
    <>
      <div className="panel">
        <div className="form-grid">
          <div><label>Sale name (shown to bidders, optional)</label>
            <input value={saleName} onChange={(e) => setSaleName(e.target.value)} placeholder="e.g. Winter Collectors' Sale" /></div>
          <div><label>Time between closes</label>
            <select value={gap} onChange={(e) => setGap(Number(e.target.value))}>
              <option value={30}>30 seconds</option><option value={60}>1 minute</option>
              <option value={120}>2 minutes</option><option value={300}>5 minutes</option>
            </select></div>
          <div><label>Bidding opens</label>
            <input type="datetime-local" value={opens} onChange={(e) => setOpens(e.target.value)} /></div>
          <div><label>First lot closes</label>
            <input type="datetime-local" value={firstClose} onChange={(e) => setFirstClose(e.target.value)} /></div>
        </div>
        <p className="small">
          {days > 0 ? `Bidding window: about ${days.toFixed(1)} days.` : ""}
          {days > 0 && days < 5 ? " Longer windows (7–10 days) usually draw more bidders." : ""}
          {selected.length > 0 && ` Last lot closes ${fmt(closeAt(selected.length - 1))}.`}
        </p>
        <label style={{ display: "flex", gap: 8, alignItems: "center", color: "var(--ink)" }}>
          <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} style={{ width: "auto" }} />
          Make these lots live (visible to bidders; bidding starts at the opening time)
        </label>
      </div>

      <div className="panel" style={{ padding: 0, overflowX: "auto" }}>
        <table>
          <thead><tr><th></th><th>Order</th><th>Lot</th><th>Category</th><th>Status now</th><th>Will close</th></tr></thead>
          <tbody>
            {selected.map((l, i) => (
              <tr key={l.id}>
                <td><input type="checkbox" checked onChange={() => toggle(l.id)} style={{ width: "auto" }} /></td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {i + 1}{" "}
                  <button type="button" className="secondary" style={{ padding: "2px 7px", fontSize: 12 }} onClick={() => move(i, -1)}>↑</button>{" "}
                  <button type="button" className="secondary" style={{ padding: "2px 7px", fontSize: 12 }} onClick={() => move(i, 1)}>↓</button>
                </td>
                <td>Lot {l.lot_number}: {l.title}</td>
                <td>{CATEGORIES[l.category]}</td>
                <td>{l.status}</td>
                <td className="small">{fmt(closeAt(i))}</td>
              </tr>
            ))}
            {lots.filter((l) => !order.includes(l.id)).map((l) => (
              <tr key={l.id} style={{ opacity: 0.6 }}>
                <td><input type="checkbox" checked={false} onChange={() => toggle(l.id)} style={{ width: "auto" }} /></td>
                <td>—</td>
                <td>Lot {l.lot_number}: {l.title}</td>
                <td>{CATEGORIES[l.category]}</td>
                <td>{l.status}</td>
                <td className="small">not in this sale</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small">Tip: put your strongest lots in the middle of the closing order, after bidders have warmed up.</p>
      <div className="row">
        <button onClick={save} disabled={busy}>{busy ? "Scheduling…" : `Schedule ${selected.length} lot${selected.length === 1 ? "" : "s"}`}</button>
      </div>
      {msg && <div className={`notice ${msg.ok ? "ok" : "err"}`}>{msg.text}</div>}
    </>
  );
}
