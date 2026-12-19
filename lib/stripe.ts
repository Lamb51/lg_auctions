import Stripe from "stripe";

let _stripe: Stripe | null = null;
export function stripe() {
  if (!_stripe) _stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
  return _stripe;
}

export const toCents = (n: number | string) => Math.round(Number(n) * 100);
