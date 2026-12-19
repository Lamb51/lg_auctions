"use client";
import { useEffect, useState } from "react";

export function remaining(endsAt: string, now = Date.now()) {
  const ms = new Date(endsAt).getTime() - now;
  if (ms <= 0) return { ms: 0, text: "Ended" };
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const text = d > 0 ? `${d}d ${h}h ${m}m` : h > 0 ? `${h}h ${m}m ${sec}s` : `${m}m ${sec}s`;
  return { ms, text };
}

export default function Countdown({ endsAt, startsAt }: { endsAt: string; startsAt?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (now == null) return <span className="badge">…</span>;
  if (startsAt && new Date(startsAt).getTime() > now) {
    return <span className="badge">Opens {new Date(startsAt).toLocaleString()}</span>;
  }
  const r = remaining(endsAt, now);
  const cls = r.ms === 0 ? "badge ended" : r.ms < 3600_000 ? "badge ending" : "badge live";
  return <span className={cls}>{r.ms === 0 ? "Ended" : `${r.text} left`}</span>;
}
