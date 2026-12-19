const SITE = process.env.NEXT_PUBLIC_SITE_NAME || "the Seller";

export const metadata = { title: "Auction terms" };

// TEMPLATE — have these reviewed by your attorney before going live.
export default function Terms() {
  return (
    <div className="panel" style={{ maxWidth: 820 }}>
      <h1 style={{ marginTop: 0 }}>Terms &amp; Conditions of Sale</h1>
      <p className="small ui">Last updated: [DATE]</p>
      <ol style={{ lineHeight: 1.65 }}>
        <li><b>The seller.</b> All lots are offered by {SITE} from its own inventory.</li>
        <li><b>Registration.</b> Bidders must register, provide accurate contact and shipping details, and keep a valid payment card on file. We may refuse or cancel any registration or bid at our discretion.</li>
        <li><b>Binding bids.</b> Every bid is a binding offer to buy the lot at the bid amount plus the buyer&apos;s premium, applicable taxes, and shipping. Bids cannot be retracted.</li>
        <li><b>Maximum (proxy) bidding.</b> You may enter a maximum bid. The system bids on your behalf only as much as needed to keep you in the lead, up to your maximum. If two bidders enter the same maximum, the earlier bid wins.</li>
        <li><b>Reserve.</b> Some lots have a confidential reserve price. A lot will not sell below its reserve.</li>
        <li><b>Closing and extensions.</b> Each lot closes at its stated time. A bid placed within the final two minutes extends that lot&apos;s closing time to two minutes after the bid. Our server clock is official.</li>
        <li><b>Buyer&apos;s premium.</b> A buyer&apos;s premium (shown on each lot) is added to the hammer price.</li>
        <li><b>Payment.</b> The winning bidder authorizes us to charge the card on file for the total due when the lot closes. If the charge fails, the buyer must complete payment within [3] days or the sale may be cancelled and the buyer barred from future auctions.</li>
        <li><b>Taxes.</b> Sales tax is charged where required by law.</li>
        <li><b>Condition; &ldquo;as is.&rdquo;</b> Lots are sold as is. Descriptions, dates, attributions, and condition reports are our opinion given in good faith and are not warranties. Bidders are encouraged to ask questions and request additional photos before bidding.</li>
        <li><b>Precious metals.</b> Weights and purities are as stated. Prices are not tied to spot price after the sale closes.</li>
        <li><b>Restricted materials.</b> We do not offer items made from elephant ivory, rhinoceros horn, or other materials whose sale is prohibited under state or federal law. Buyers are responsible for complying with import rules in their own jurisdiction.</li>
        <li><b>Shipping and pickup.</b> Shipping is quoted after the sale unless stated on the lot. Title and risk pass to the buyer upon delivery to the carrier or upon pickup.</li>
        <li><b>Returns.</b> [State your return policy — e.g., returns accepted only if a lot is materially misdescribed, reported within 7 days of receipt.]</li>
        <li><b>Governing law.</b> These terms are governed by the laws of the State of Washington.</li>
      </ol>
    </div>
  );
}
