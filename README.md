# Online auction site: timed auctions with card-on-file payment

A complete auction website for selling your own inventory (Chinese and American antiques, gold, silver).
It runs on the same setup as your other sites: **GitHub, then Vercel**, plus **Supabase** (database, logins and photos) and **Stripe** (payments).

## What it does

**For bidders**
- Browse current lots, filter by category, search, and see past results
- Register or sign in with an email link (no passwords)
- Save a card once (Stripe). It is charged **only if they win**
- Proxy bidding: the bidder enters a maximum and the system bids for them only as much as needed
- Live updates on the lot page: current price, bid history with anonymous bidder labels, and a countdown
- Anti-sniping: a bid in the final 2 minutes extends that lot's closing time to 2 minutes after the bid
- Email when outbid and when they win
- An "Action needed: pay now" page if the bank asks the buyer to confirm the charge

**For you (admin)**
- Add and edit lots: photos (drag in several, reorder), period, origin, dimensions, condition report, provenance, and weight and purity for metals
- Starting bid, hidden reserve, buyer's premium %, and open and close times
- Lots are locked against price changes once bidding starts. After bids arrive, you can only extend the closing time
- Orders page: buyer, shipping address, totals, payment status, and a "mark shipped" button with a tracking number
- One-click relist of unsold lots
- When a lot closes, the site charges the winner the hammer price plus buyer's premium plus tax (as set) and emails both of you

## Setup (about 1 hour)

### 1. Supabase (database)
1. Create a project at supabase.com.
2. **SQL Editor, New query**: paste all of `supabase/schema.sql` and click **Run**.
3. **Authentication, URL Configuration**: set *Site URL* to your domain and add `https://YOUR-DOMAIN.com/auth/callback` under Redirect URLs. Add `http://localhost:3000/auth/callback` too if you will test locally.
4. **Project Settings, API**: copy the URL, the `anon` key and the `service_role` key.

### 2. Stripe (payments)
1. Create an account at stripe.com. Use **test mode** first.
2. **Developers, API keys**: copy the publishable and secret keys.
3. After deploying (step 3), go to **Developers, Webhooks** and add the endpoint `https://YOUR-DOMAIN.com/api/stripe/webhook` with these events: `payment_intent.succeeded`, `payment_intent.payment_failed` and `charge.refunded`. Copy the signing secret (`whsec_...`).

### 3. Deploy
1. Push this folder to a new GitHub repo and import it in Vercel.
2. In Vercel, under **Settings, Environment Variables**, add every value from `.env.example`.
3. Deploy, then attach your domain.

### 4. Make yourself the admin
Sign in on the site once with your email. Then run this in the Supabase SQL Editor:
```sql
update public.profiles set is_admin = true where email = 'you@your-domain.com';
```
An **Admin** link appears in the menu.

### 5. Turn on automatic closing
In Supabase, go to **Database, Extensions** and enable `pg_cron` and `pg_net`. Then edit and run `supabase/schedule.sql`.
This calls your site every minute to close finished lots and charge the winners.

### 6. Test before going live
Use Stripe test cards. `4242 4242 4242 4242` succeeds. `4000 0027 6000 3184` requires bank confirmation, which tests the "pay now" flow.
Create a lot that closes in 5 minutes, bid on it from two different email accounts, and watch it close.

### 7. Optional: email notifications
Create a free account at resend.com, verify your domain, and set `RESEND_API_KEY`, `EMAIL_FROM` and `ADMIN_EMAIL`. Without these, the site still works but sends no emails.

## Run locally
```bash
npm install
cp .env.example .env.local   # fill in values
npm run dev                  # http://localhost:3000
```

## Settings you may want to change
| What | Where |
|---|---|
| Bid increments | `bid_increment()` in `supabase/schema.sql` **and** `bidIncrement()` in `lib/format.ts` (keep them identical) |
| Anti-sniping window (2 min) | `soft_close_minutes()` in `schema.sql`. Also update the terms page |
| Default buyer's premium (15%) | `buyers_premium_pct` default in `schema.sql` and in `components/LotForm.tsx` |
| Sales tax | `SALES_TAX_RATE` environment variable |
| Terms of sale | `app/terms/page.tsx` (a **template**: have your attorney review it) |
| Colors and fonts | `app/globals.css` |

## How it's built
- All bidding rules run inside the database (`place_bid`), which locks each lot row while processing a bid. Two bids arriving at the same moment are therefore handled one after the other, and nobody can bypass the rules from a browser.
- Each bidder's secret maximum is stored separately. Other users see only the public bid history.
- The reserve amount is never sent to browsers. They see only "reserve met" or "reserve not met".
- Cards are stored by Stripe, never in your database.

## Before you go live: check these
- **Stripe approval for gold and silver.** Stripe lists precious metals as a restricted business category that needs extra review. Tell Stripe during sign-up that you sell bullion and coins, and get confirmation before listing metals.
- **Ivory, rhino horn and similar materials.** Washington's I-1401 law (RCW 77.15.135) bans selling items made from elephant ivory, rhino horn, tiger, pangolin, sea turtle shell, shark and other covered species, with narrow exceptions. These materials often turn up in Chinese antiques, for example in carvings, inlays, tortoiseshell and fittings. Screen each piece before listing it.
- **Auction license.** Washington DOL says that if you personally own the goods and did not buy them to resell, you don't need an auctioneer license. Inventory bought for resale may require an auction company license. Confirm with DOL at 360-664-6636.
- **Sales tax.** Confirm your obligations with WA DOR, then set `SALES_TAX_RATE` (or move to Stripe Tax).
