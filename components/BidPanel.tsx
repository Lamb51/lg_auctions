"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { bidIncrement, money, type LotPublic } from "@/lib/format";
import Countdown from "./Countdown";

type Hist = { id: number; amount: number; is_auto: boolean; created_at: string; bidder_label: string };

export default function BidPanel({
  initialLot, initialHistory, signedIn, hasCard, acceptedTerms,
}: {
  initialLot: LotPublic; initialHistory: Hist[]; signedIn: boolean; hasCard: boolean; acceptedTerms: boolean;
}) {
  const supabase = useMemo(() => supabaseBrowser(), []);
  const [lot, setLot] = useState(initialLot);
  const [history, setHistory] = useState<Hist[]>(initialHistory);
  const [mine, setMine] = useState<{ leading: boolean; myMax: number | null; won?: boolean } | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);

  const minBid = lot.bid_count === 0 || lot.current_price == null
    ? Number(lot.starting_price)
    : Number(lot.current_price) + bidIncrement(Number(lot.current_price));

  const refresh = useCallback(async () => {
    const [{ data: l }, { data: h }] = await Promise.all([
      supabase.from("lots_public").select("*").eq("id", lot.id).single(),
      supabase.from("bid_history").select("*").eq("lot_id", lot.id).order("id", { ascending: false }).limit(50),
    ]);
    if (l) setLot(l as LotPublic);
    if (h) setHistory(h as Hist[]);
    if (signedIn) {
      const r = await fetch(`/api/bid?lot=${lot.id}`, { cache: "no-store" });
      if (r.ok) setMine(await r.json());
    }
  }, [supabase, lot.id, signedIn]);

  useEffect(() => {
    refresh();
    const ch = supabase
      .channel(`lot-${lot.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "lot_ticks", filter: `lot_id=eq.${lot.id}` }, () => refresh())
      .subscribe();
    const poll = setInterval(refresh, 20000); // backup in case live updates drop
    return () => { supabase.removeChannel(ch); clearInterval(poll); };
  }, [supabase, lot.id, refresh]);

  const ended = new Date(lot.ends_at).getTime() <= Date.now() || lot.status !== "live";
  const notOpen = new Date(lot.starts_at).getTime() > Date.now();
  const amt = Number(amount);
  const premium = amt ? amt * Number(lot.buyers_premium_pct) / 100 : 0;

  async function submit() {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/bid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lotId: lot.id, maxAmount: amt }),
      });
      const j = await r.json();
      if (!r.ok) setMsg({ ok: false, text: j.error || "Bid failed." });
      else {
        setMsg({ ok: j.leading, text: j.message + (j.extended ? " The closing time was extended." : "") });
        setAmount("");
      }
      await refresh();
    } finally {
      setBusy(false); setConfirming(false);
    }
  }

  return (
    <div className="panel ui">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <div className="small">{lot.bid_count > 0 ? "Current bid" : "Starting bid"}</div>
          <div className="big" style={{ fontFamily: "Georgia, serif" }}>{money(lot.current_price ?? lot.starting_price)}</div>
          <div className="small">
            {lot.bid_count} bid{lot.bid_count === 1 ? "" : "s"}
            {lot.has_reserve && (lot.reserve_met ? " · Reserve met" : " · Reserve not yet met")}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <Countdown endsAt={lot.ends_at} startsAt={lot.starts_at} />
          <div className="small" style={{ marginTop: 6 }}>Ends {new Date(lot.ends_at).toLocaleString()}</div>
        </div>
      </div>

      {mine?.leading && !ended && <div className="notice ok">You are the high bidder{mine.myMax ? ` (your max: ${money(mine.myMax)})` : ""}.</div>}
      {mine && !mine.leading && mine.myMax != null && !ended && <div className="notice err">You have been outbid.</div>}
      {ended && mine?.won && <div className="notice ok">You won this lot. <Link href="/account">Go to your account</Link> for payment status.</div>}

      {!ended && !notOpen && (
        <div style={{ marginTop: 14 }}>
          {!signedIn ? (
            <Link className="btn" href={`/login?next=/lot/${lot.id}`}>Sign in to bid</Link>
          ) : !hasCard || !acceptedTerms ? (
            <div className="notice info">
              Before bidding, please <Link href={`/account?next=/lot/${lot.id}`}>add a payment card and accept the auction terms</Link>.
            </div>
          ) : (
            <>
              <label htmlFor="bid">Your maximum bid (minimum {money(minBid)})</label>
              <div className="row">
                <input id="bid" type="number" inputMode="decimal" min={minBid} step="1" value={amount}
                  placeholder={String(minBid)} onChange={(e) => { setAmount(e.target.value); setConfirming(false); }} />
                {!confirming ? (
                  <button disabled={busy || !amt || amt < minBid} onClick={() => setConfirming(true)}>Bid</button>
                ) : (
                  <button disabled={busy} onClick={submit}>{busy ? "Placing…" : "Confirm"}</button>
                )}
              </div>
              <div className="small" style={{ marginTop: 6 }}>
                We bid for you only as much as needed to keep you in the lead, up to your maximum.
              </div>
              {confirming && (
                <div className="notice info">
                  Confirm a maximum bid of <b>{money(amt)}</b>. If you win at this amount you would pay {money(amt)} + {money(premium)} buyer&apos;s premium
                  {" "}(+ applicable tax and shipping), charged to your card on file when the auction closes. Bids are binding.
                </div>
              )}
              <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                {[0, 1, 2].map((k) => {
                  let v = minBid; for (let n = 0; n < k; n++) v += bidIncrement(v);
                  return <button key={k} className="secondary" style={{ padding: "6px 10px", fontSize: 13 }}
                    onClick={() => { setAmount(String(v)); setConfirming(false); }}>{money(v)}</button>;
                })}
              </div>
            </>
          )}
        </div>
      )}
      {msg && <div className={`notice ${msg.ok ? "ok" : "err"}`}>{msg.text}</div>}

      <h3 style={{ marginBottom: 6, fontFamily: "Georgia, serif" }}>Bid history</h3>
      {history.length === 0 ? <div className="small">No bids yet.</div> : (
        <table>
          <tbody>
            {history.map((h) => (
              <tr key={h.id}>
                <td>{h.bidder_label}</td>
                <td>{money(h.amount)}{h.is_auto ? <span className="small"> (auto)</span> : null}</td>
                <td className="small">{new Date(h.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
