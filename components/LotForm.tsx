"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { CATEGORIES } from "@/lib/format";

type Lot = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const toLocal = (iso?: string) => {
  const d = iso ? new Date(iso) : new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default function LotForm({ lot }: { lot?: Lot }) {
  const router = useRouter();
  const supabase = supabaseBrowser();
  const locked = (lot?.bid_count ?? 0) > 0;
  const finished = lot && ["sold", "unsold", "ended"].includes(lot.status);
  const weekOut = new Date(Date.now() + 7 * 864e5);
  weekOut.setHours(19, 0, 0, 0); // default: ends 7 pm local, a week out

  const [f, setF] = useState<Lot>({
    title: "", description: "", category: "chinese_antique", period: "", origin: "", dimensions: "",
    condition_report: "", provenance: "", metal_weight_grams: "", metal_purity: "",
    starting_price: "", reserve_price: "", buyers_premium_pct: 15, shipping_note: "",
    status: "draft", images: [],
    ...lot,
    starts_at: toLocal(lot?.starts_at),
    ends_at: toLocal(lot?.ends_at || weekOut.toISOString()),
  });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const bind = (k: string) => ({
    value: f[k] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value }),
  });
  const isMetal = f.category === "gold" || f.category === "silver";

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    const urls: string[] = [];
    for (const file of Array.from(files)) {
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("lot-images").upload(path, file, { contentType: file.type });
      if (error) { setMsg({ ok: false, text: `Upload failed: ${error.message}` }); continue; }
      urls.push(supabase.storage.from("lot-images").getPublicUrl(path).data.publicUrl);
    }
    setF((prev) => ({ ...prev, images: [...(prev.images || []), ...urls] }));
    setUploading(false);
  }
  const moveImg = (i: number, d: number) => {
    const imgs = [...f.images]; const j = i + d;
    if (j < 0 || j >= imgs.length) return;
    [imgs[i], imgs[j]] = [imgs[j], imgs[i]];
    setF({ ...f, images: imgs });
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const num = (v: unknown) => (v === "" || v == null ? null : Number(v));
    const ends = new Date(f.ends_at).toISOString();
    const row: Lot = {
      title: f.title, description: f.description, category: f.category, period: f.period || null,
      origin: f.origin || null, dimensions: f.dimensions || null, condition_report: f.condition_report || null,
      provenance: f.provenance || null,
      metal_weight_grams: isMetal ? num(f.metal_weight_grams) : null,
      metal_purity: isMetal ? f.metal_purity || null : null,
      images: f.images, buyers_premium_pct: Number(f.buyers_premium_pct), shipping_note: f.shipping_note || null,
      status: finished ? lot!.status : f.status,
      updated_at: new Date().toISOString(),
    };
    if (!locked) {
      row.starting_price = Number(f.starting_price);
      row.reserve_price = num(f.reserve_price);
      row.starts_at = new Date(f.starts_at).toISOString();
      row.ends_at = ends;
      row.original_ends_at = ends;
    } else if (new Date(ends) > new Date(lot!.ends_at)) {
      row.ends_at = ends; // after bids, closing time may only be extended
    }
    if (row.reserve_price != null && row.reserve_price < (row.starting_price ?? lot?.starting_price)) {
      setBusy(false); setMsg({ ok: false, text: "Reserve must be at least the starting price." }); return;
    }
    const res = lot
      ? await supabase.from("lots").update(row).eq("id", lot.id).select("id").single()
      : await supabase.from("lots").insert(row).select("id").single();
    setBusy(false);
    if (res.error) { setMsg({ ok: false, text: res.error.message }); return; }
    setMsg({ ok: true, text: "Saved." });
    if (!lot) router.push(`/admin/lots/${res.data.id}`);
    else router.refresh();
  }

  return (
    <form onSubmit={save}>
      {locked && <div className="notice info">This lot has bids, so the starting price and reserve are locked. The closing time can only be extended.</div>}
      <div className="panel">
        <label>Title</label><input required {...bind("title")} />
        <div className="form-grid">
          <div><label>Category</label>
            <select {...bind("category")}>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div><label>Status</label>
            <select {...bind("status")} disabled={!!finished}>
              <option value="draft">Draft (hidden)</option>
              <option value="live">Live (visible; bidding opens at start time)</option>
              <option value="withdrawn">Withdrawn</option>
              {finished && <option value={lot!.status}>{lot!.status}</option>}
            </select></div>
          <div><label>Period / date</label><input placeholder="e.g. Qing dynasty, 19th c. / c. 1850" {...bind("period")} /></div>
          <div><label>Origin</label><input placeholder="e.g. Jingdezhen, China / Pennsylvania" {...bind("origin")} /></div>
          <div><label>Dimensions</label><input placeholder='e.g. H 12 in. (30.5 cm)' {...bind("dimensions")} /></div>
          {isMetal && <>
            <div><label>Metal purity</label><input placeholder=".999 fine / Sterling .925 / 14K" {...bind("metal_purity")} /></div>
            <div><label>Weight (grams)</label><input type="number" step="0.001" {...bind("metal_weight_grams")} /></div>
          </>}
        </div>
        <label>Description</label><textarea required {...bind("description")} />
        <label>Condition report</label><textarea {...bind("condition_report")} />
        <label>Provenance</label><textarea placeholder="Where the piece came from; collection history; documentation" {...bind("provenance")} />
      </div>

      <div className="panel">
        <h3 style={{ marginTop: 0 }}>Photos</h3>
        <input type="file" accept="image/*" multiple onChange={(e) => upload(e.target.files)} />
        {uploading && <p className="small">Uploading…</p>}
        <div className="thumbs" style={{ marginTop: 10 }}>
          {(f.images || []).map((src: string, i: number) => (
            <div key={src} style={{ textAlign: "center" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" style={{ width: 90, height: 90 }} />
              <div className="small">
                <a onClick={() => moveImg(i, -1)} style={{ cursor: "pointer" }}>◀</a>{" "}
                <a onClick={() => setF({ ...f, images: f.images.filter((x: string) => x !== src) })} style={{ cursor: "pointer" }}>remove</a>{" "}
                <a onClick={() => moveImg(i, 1)} style={{ cursor: "pointer" }}>▶</a>
              </div>
            </div>
          ))}
        </div>
        <p className="small">The first photo is the cover image.</p>
      </div>

      <div className="panel">
        <h3 style={{ marginTop: 0 }}>Pricing &amp; timing</h3>
        <div className="form-grid">
          <div><label>Starting bid ($)</label><input required type="number" min="1" step="1" disabled={locked} {...bind("starting_price")} /></div>
          <div><label>Reserve ($, hidden — leave blank for none)</label><input type="number" min="1" step="1" disabled={locked} {...bind("reserve_price")} /></div>
          <div><label>Buyer&apos;s premium (%)</label><input type="number" min="0" max="50" step="0.5" {...bind("buyers_premium_pct")} /></div>
          <div><label>Shipping note</label><input placeholder="e.g. Ships insured via FedEx; quote after sale" {...bind("shipping_note")} /></div>
          <div><label>Bidding opens</label><input type="datetime-local" disabled={locked} {...bind("starts_at")} /></div>
          <div><label>Bidding closes</label><input type="datetime-local" required {...bind("ends_at")} /></div>
        </div>
        <p className="small">Tip: stagger closing times (e.g. one lot per minute) so bidders can follow each lot as it closes.</p>
      </div>

      <div className="row">
        <button disabled={busy || uploading}>{busy ? "Saving…" : lot ? "Save changes" : "Create lot"}</button>
        {lot && <a className="btn secondary" href={`/lot/${lot.id}`} target="_blank">View public page</a>}
      </div>
      {msg && <div className={`notice ${msg.ok ? "ok" : "err"}`}>{msg.text}</div>}
    </form>
  );
}
