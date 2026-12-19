"use client";
import { useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";

type P = Record<string, string | null | boolean | undefined>;

export default function ProfileForm({ profile }: { profile: P }) {
  const [p, setP] = useState<P>(profile);
  const [agree, setAgree] = useState(!!profile.accepted_terms_at);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const f = (k: string) => ({
    value: (p[k] as string) ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, [k]: e.target.value }),
  });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const { error } = await supabaseBrowser().from("profiles").update({
      display_name: p.display_name, full_name: p.full_name, phone: p.phone,
      ship_line1: p.ship_line1, ship_line2: p.ship_line2, ship_city: p.ship_city,
      ship_state: p.ship_state, ship_postal: p.ship_postal, ship_country: p.ship_country,
      accepted_terms_at: agree ? (profile.accepted_terms_at || new Date().toISOString()) : null,
    }).eq("id", profile.id as string);
    setBusy(false);
    setMsg(error ? error.message : "Saved.");
  }

  return (
    <form onSubmit={save}>
      <div className="form-grid">
        <div><label>Full name</label><input required {...f("full_name")} /></div>
        <div><label>Phone</label><input {...f("phone")} /></div>
        <div><label>Address</label><input {...f("ship_line1")} /></div>
        <div><label>Address line 2</label><input {...f("ship_line2")} /></div>
        <div><label>City</label><input {...f("ship_city")} /></div>
        <div><label>State</label><input {...f("ship_state")} /></div>
        <div><label>ZIP</label><input {...f("ship_postal")} /></div>
        <div><label>Country</label><input {...f("ship_country")} /></div>
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "flex-start", color: "var(--ink)", marginTop: 16 }}>
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: "auto", marginTop: 2 }} />
        <span>I have read and agree to the <Link href="/terms" target="_blank">auction terms</Link>, including that bids are binding and that my card will be charged the winning bid plus buyer&apos;s premium, tax and shipping.</span>
      </label>
      <div style={{ marginTop: 14 }}><button disabled={busy}>{busy ? "Saving…" : "Save details"}</button></div>
      {msg && <div className={`notice ${msg === "Saved." ? "ok" : "err"}`}>{msg}</div>}
    </form>
  );
}
