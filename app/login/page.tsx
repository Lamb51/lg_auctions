"use client";
import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

function LoginInner() {
  const next = useSearchParams().get("next") || "/";
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    const { error } = await supabaseBrowser().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    setBusy(false);
    if (error) setErr(error.message); else setSent(true);
  }

  return (
    <div className="panel ui" style={{ maxWidth: 440, margin: "30px auto" }}>
      <h1 style={{ marginTop: 0, fontFamily: "Georgia, serif" }}>Sign in or register</h1>
      {sent ? (
        <div className="notice ok">Check your email for a sign-in link. You can close this tab.</div>
      ) : (
        <form onSubmit={go}>
          <p className="small">Enter your email and we&apos;ll send you a one-click sign-in link. New bidders are registered automatically.</p>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <div style={{ marginTop: 14 }}><button disabled={busy}>{busy ? "Sending…" : "Email me a sign-in link"}</button></div>
          {err && <div className="notice err">{err}</div>}
        </form>
      )}
    </div>
  );
}

export default function Login() {
  return <Suspense><LoginInner /></Suspense>;
}
