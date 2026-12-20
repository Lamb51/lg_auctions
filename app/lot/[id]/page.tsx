import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getUserAndProfile, supabaseServer } from "@/lib/supabase/server";
import { CATEGORIES, type LotPublic } from "@/lib/format";
import Gallery from "@/components/Gallery";
import BidPanel from "@/components/BidPanel";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await supabaseServer();
  const { data } = await supabase.from("lots_public").select("title, description, category, images, period").eq("id", id).maybeSingle();
  if (!data) return { title: "Lot not found" };
  const desc = `${data.period ? data.period + ". " : ""}${(data.description || "").slice(0, 150)}`;
  return {
    title: data.title,
    description: desc || `${CATEGORIES[data.category]} at auction.`,
    openGraph: { title: data.title, description: desc, images: data.images?.[0] ? [data.images[0]] : undefined },
  };
}

export default async function LotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, profile } = await getUserAndProfile();
  const { data } = await supabase.from("lots_public").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const lot = data as LotPublic;
  const { data: history } = await supabase
    .from("bid_history").select("*").eq("lot_id", id).order("id", { ascending: false }).limit(50);

  const isMetal = lot.category === "gold" || lot.category === "silver";

  return (
    <>
      <p className="small ui"><Link href="/">← All auctions</Link> · Lot {lot.lot_number} · {CATEGORIES[lot.category]}</p>
      <div className="lot">
        <div>
          <Gallery images={lot.images} title={lot.title} />
          <div className="panel" style={{ marginTop: 20 }}>
            <h2 style={{ marginTop: 0 }}>Description</h2>
            <div className="pre">{lot.description}</div>
          </div>
          {lot.condition_report && (
            <div className="panel"><h3 style={{ marginTop: 0 }}>Condition report</h3><div className="pre">{lot.condition_report}</div></div>
          )}
          {lot.provenance && (
            <div className="panel"><h3 style={{ marginTop: 0 }}>Provenance</h3><div className="pre">{lot.provenance}</div></div>
          )}
        </div>
        <div>
          <h1 style={{ marginTop: 0 }}>{lot.title}</h1>
          <BidPanel
            initialLot={lot}
            initialHistory={history || []}
            signedIn={!!user}
            hasCard={!!profile?.has_payment_method}
            acceptedTerms={!!profile?.accepted_terms_at}
          />
          <div className="panel">
            <dl className="specs">
              {lot.period && (<><dt>Period</dt><dd>{lot.period}</dd></>)}
              {lot.origin && (<><dt>Origin</dt><dd>{lot.origin}</dd></>)}
              {lot.dimensions && (<><dt>Dimensions</dt><dd>{lot.dimensions}</dd></>)}
              {isMetal && lot.metal_purity && (<><dt>Purity</dt><dd>{lot.metal_purity}</dd></>)}
              {isMetal && lot.metal_weight_grams && (
                <><dt>Weight</dt><dd>{Number(lot.metal_weight_grams)} g ({(Number(lot.metal_weight_grams) / 31.1035).toFixed(3)} ozt)</dd></>
              )}
              <dt>Buyer&apos;s premium</dt><dd>{Number(lot.buyers_premium_pct)}%</dd>
              <dt>Shipping</dt><dd>{lot.shipping_note || "Calculated after the auction; local pickup available by arrangement."}</dd>
            </dl>
          </div>
        </div>
      </div>
    </>
  );
}
