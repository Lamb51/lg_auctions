"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { money } from "@/lib/format";

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!);

function Form({ total, onPaid }: { total: number; onPaid: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function pay(e: React.FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true); setErr(null);
    const { error, paymentIntent } = await stripe.confirmPayment({
      elements, redirect: "if_required", confirmParams: { return_url: window.location.href },
    });
    setBusy(false);
    if (error) setErr(error.message || "Payment failed.");
    else if (paymentIntent?.status === "succeeded") onPaid();
  }
  return (
    <form onSubmit={pay}>
      <p>Amount due: <b>{money(total)}</b></p>
      <PaymentElement />
      <div style={{ marginTop: 12 }}><button disabled={busy || !stripe}>{busy ? "Paying…" : `Pay ${money(total)}`}</button></div>
      {err && <div className="notice err">{err}</div>}
    </form>
  );
}

export default function PayOrder({ orderId }: { orderId: string }) {
  const [state, setState] = useState<{ clientSecret?: string; total?: number; paid?: boolean; error?: string } | null>(null);
  useEffect(() => {
    fetch(`/api/orders/${orderId}/intent`, { method: "POST" }).then((r) => r.json()).then(setState);
  }, [orderId]);
  if (!state) return <p className="small">Loading…</p>;
  if (state.error) return <div className="notice err">{state.error}</div>;
  if (state.paid) return <div className="notice ok">Paid — thank you! <Link href="/account">Back to your account</Link></div>;
  return (
    <Elements stripe={stripePromise} options={{ clientSecret: state.clientSecret! }}>
      <Form total={Number(state.total)} onPaid={() => setState({ paid: true })} />
    </Elements>
  );
}
