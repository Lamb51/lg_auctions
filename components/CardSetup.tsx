"use client";
import { useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!);

function Form({ onDone }: { onDone: (s: string) => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true); setErr(null);
    const { error, setupIntent } = await stripe.confirmSetup({
      elements,
      redirect: "if_required",
      confirmParams: { return_url: window.location.href },
    });
    if (error) { setErr(error.message || "Card could not be saved."); setBusy(false); return; }
    const r = await fetch("/api/stripe/confirm-setup", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ setupIntentId: setupIntent?.id }),
    });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) setErr(j.error); else onDone(`${j.brand?.toUpperCase() ?? "Card"} ending ${j.last4}`);
  }

  return (
    <form onSubmit={save}>
      <PaymentElement
        onLoadError={(e) => setErr(`The card form couldn't load: ${e.error?.message || "check the Stripe publishable key"}`)}
      />
      <div style={{ marginTop: 12 }}><button disabled={busy || !stripe}>{busy ? "Saving…" : "Save card"}</button></div>
      {err && <div className="notice err">{err}</div>}
    </form>
  );
}

export default function CardSetup({ current }: { current: string | null }) {
  const [secret, setSecret] = useState<string | null>(null);
  const [card, setCard] = useState(current);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function start() {
    setLoading(true); setErr(null);
    if (!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY) {
      setLoading(false);
      return setErr("The Stripe publishable key is missing from the site settings (NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY).");
    }
    try {
      const r = await fetch("/api/stripe/setup-intent", { method: "POST" });
      const j = await r.json().catch(() => ({}));
      if (j.clientSecret) setSecret(j.clientSecret);
      else setErr(j.error || `Couldn't start card setup (error ${r.status}).`);
    } catch {
      setErr("Couldn't reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (secret) {
    return (
      <Elements stripe={stripePromise} options={{ clientSecret: secret, appearance: { theme: "stripe" } }}>
        <Form onDone={(c) => { setCard(c); setSecret(null); }} />
      </Elements>
    );
  }
  return (
    <div>
      {card ? <p>Card on file: <b>{card}</b></p> : <p className="small">No card on file. A card is required to bid; it is charged only if you win.</p>}
      <button className={card ? "secondary" : ""} onClick={start} disabled={loading}>
        {loading ? "Loading…" : card ? "Replace card" : "Add card"}
      </button>
      {err && <div className="notice err">{err}</div>}
    </div>
  );
}
