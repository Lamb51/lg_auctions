-- =====================================================================
-- LG Auctions — database schema
-- Run this whole file once in Supabase: SQL Editor -> New query -> Run.
-- All bidding rules live here, inside the database, so nobody can
-- bypass them from a browser.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Profiles (one per signed-up user)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id                  uuid primary key references auth.users(id) on delete cascade,
  email               text,
  display_name        text,
  full_name           text,
  phone               text,
  ship_line1          text,
  ship_line2          text,
  ship_city           text,
  ship_state          text,
  ship_postal         text,
  ship_country        text default 'US',
  is_admin            boolean not null default false,
  stripe_customer_id  text,
  payment_method_id   text,
  card_brand          text,
  card_last4          text,
  has_payment_method  boolean not null default false,
  accepted_terms_at   timestamptz,
  created_at          timestamptz not null default now()
);

-- Create a profile automatically when someone signs up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, split_part(new.email, '@', 1))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

-- ---------------------------------------------------------------------
-- Lots (auction items)
-- ---------------------------------------------------------------------
create table if not exists public.lots (
  id                  uuid primary key default gen_random_uuid(),
  lot_number          serial,
  title               text not null,
  description         text not null default '',
  category            text not null default 'other'
                        check (category in ('chinese_antique','american_antique','gold','silver','other')),
  period              text,          -- e.g. "Qing Dynasty, Guangxu period" or "c. 1880"
  origin              text,
  dimensions          text,
  condition_report    text,
  provenance          text,
  metal_weight_grams  numeric(10,3), -- gold / silver
  metal_purity        text,          -- e.g. ".999", "14K", "Sterling .925"
  images              text[] not null default '{}',
  starting_price      numeric(12,2) not null check (starting_price > 0),
  reserve_price       numeric(12,2),           -- hidden; null = no reserve
  buyers_premium_pct  numeric(5,2) not null default 15,
  shipping_note       text,
  starts_at           timestamptz not null default now(),
  ends_at             timestamptz not null,
  original_ends_at    timestamptz,
  status              text not null default 'draft'
                        check (status in ('draft','live','ended','sold','unsold','withdrawn')),
  current_price       numeric(12,2),
  high_bidder_id      uuid references public.profiles(id),
  bid_count           integer not null default 0,
  winner_id           uuid references public.profiles(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
alter table public.lots add column if not exists sale_name text;  -- e.g. "Winter Collectors' Sale"
create index if not exists lots_status_ends_idx on public.lots(status, ends_at);

-- Public-safe view of lots (hides reserve amount and bidder ids)
create or replace view public.lots_public
with (security_invoker = false) as
select
  l.id, l.lot_number, l.title, l.description, l.category, l.period, l.origin,
  l.dimensions, l.condition_report, l.provenance, l.metal_weight_grams,
  l.metal_purity, l.images, l.starting_price, l.buyers_premium_pct,
  l.shipping_note, l.starts_at, l.ends_at, l.status, l.current_price,
  l.bid_count,
  (l.reserve_price is not null) as has_reserve,
  (l.reserve_price is null or coalesce(l.current_price,0) >= l.reserve_price) as reserve_met,
  l.sale_name
from public.lots l
where l.status <> 'draft' and l.status <> 'withdrawn';

-- ---------------------------------------------------------------------
-- Bids. Two tables:
--   max_bids  = each bidder's secret maximum (private)
--   bids      = the visible bid history (includes automatic proxy bids)
-- ---------------------------------------------------------------------
create table if not exists public.max_bids (
  lot_id      uuid not null references public.lots(id) on delete cascade,
  bidder_id   uuid not null references public.profiles(id) on delete cascade,
  max_amount  numeric(12,2) not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (lot_id, bidder_id)
);

create table if not exists public.bids (
  id          bigserial primary key,
  lot_id      uuid not null references public.lots(id) on delete cascade,
  bidder_id   uuid not null references public.profiles(id) on delete cascade,
  amount      numeric(12,2) not null,
  is_auto     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists bids_lot_idx on public.bids(lot_id, id desc);

-- Public bid history with anonymised bidder labels
create or replace view public.bid_history
with (security_invoker = false) as
select
  b.id, b.lot_id, b.amount, b.is_auto, b.created_at,
  'Bidder ' || upper(substr(md5(b.lot_id::text || b.bidder_id::text), 1, 4)) as bidder_label
from public.bids b
join public.lots l on l.id = b.lot_id
where l.status <> 'draft';

-- ---------------------------------------------------------------------
-- Orders (created when a lot sells)
-- ---------------------------------------------------------------------
create table if not exists public.orders (
  id                        uuid primary key default gen_random_uuid(),
  lot_id                    uuid not null unique references public.lots(id),
  buyer_id                  uuid not null references public.profiles(id),
  hammer_price              numeric(12,2) not null,
  buyers_premium            numeric(12,2) not null,
  sales_tax                 numeric(12,2) not null default 0,
  total                     numeric(12,2) not null,
  status                    text not null default 'pending'
                              check (status in ('pending','processing','requires_action','paid','failed','refunded','shipped')),
  stripe_payment_intent_id  text,
  failure_message           text,
  tracking_number           text,
  created_at                timestamptz not null default now(),
  paid_at                   timestamptz,
  shipped_at                timestamptz
);

-- ---------------------------------------------------------------------
-- Bid increments (edit to taste)
-- ---------------------------------------------------------------------
create or replace function public.bid_increment(p numeric)
returns numeric language sql immutable as $$
  select case
    when p <    100 then    5
    when p <    500 then   10
    when p <   1000 then   25
    when p <   5000 then   50
    when p <  10000 then  100
    when p <  25000 then  250
    when p < 100000 then  500
    else 1000 end::numeric;
$$;

-- Anti-sniping: a bid in the last N minutes pushes the end time out
create or replace function public.soft_close_minutes()
returns integer language sql immutable as $$ select 2 $$;

-- ---------------------------------------------------------------------
-- place_bid: the only way a bid gets in. Atomic, proxy (max) bidding,
-- reserve handling and soft close.
-- ---------------------------------------------------------------------
create or replace function public.place_bid(p_lot_id uuid, p_max numeric)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid         uuid := auth.uid();
  v_prof        public.profiles%rowtype;
  v_lot         public.lots%rowtype;
  v_min         numeric;
  v_leader      uuid;
  v_leader_max  numeric;
  v_price       numeric;
  v_new_leader  uuid;
  v_prev_leader uuid;
  v_my_old_max  numeric;
  v_soft        interval := make_interval(mins => public.soft_close_minutes());
  v_extended    boolean := false;
begin
  if v_uid is null then
    raise exception 'Please sign in to bid.';
  end if;

  select * into v_prof from public.profiles where id = v_uid;
  if not v_prof.has_payment_method then
    raise exception 'Please add a payment card in your account before bidding.';
  end if;
  if v_prof.accepted_terms_at is null then
    raise exception 'Please accept the auction terms in your account before bidding.';
  end if;

  p_max := round(p_max, 2);

  -- Lock the lot row so simultaneous bids are processed one at a time
  select * into v_lot from public.lots where id = p_lot_id for update;
  if not found then raise exception 'Lot not found.'; end if;
  if v_lot.status <> 'live' or now() < v_lot.starts_at then
    raise exception 'This lot is not open for bidding.';
  end if;
  if now() >= v_lot.ends_at then
    raise exception 'Bidding on this lot has closed.';
  end if;

  v_leader := v_lot.high_bidder_id;
  v_prev_leader := v_leader;

  if v_leader is null then
    v_min := v_lot.starting_price;
  else
    v_min := v_lot.current_price + public.bid_increment(v_lot.current_price);
  end if;

  -- ---------- Case 1: caller is already winning: raise their max ----------
  if v_leader = v_uid then
    select max_amount into v_my_old_max from public.max_bids
      where lot_id = p_lot_id and bidder_id = v_uid;
    if p_max <= v_my_old_max then
      raise exception 'You are already the high bidder. A new maximum must be above your current maximum of $%.', v_my_old_max;
    end if;
    update public.max_bids set max_amount = p_max, updated_at = now()
      where lot_id = p_lot_id and bidder_id = v_uid;
    v_price := v_lot.current_price;
    -- If a reserve exists and the new max reaches it, jump the price to the reserve
    if v_lot.reserve_price is not null and v_price < v_lot.reserve_price and p_max >= v_lot.reserve_price then
      v_price := v_lot.reserve_price;
      insert into public.bids(lot_id, bidder_id, amount, is_auto) values (p_lot_id, v_uid, v_price, true);
    end if;
    update public.lots set current_price = v_price, updated_at = now() where id = p_lot_id;
    return jsonb_build_object('ok', true, 'leading', true, 'current_price', v_price,
                              'message', 'Your maximum bid was raised.');
  end if;

  if p_max < v_min then
    raise exception 'Bid must be at least $%.', v_min;
  end if;

  insert into public.max_bids(lot_id, bidder_id, max_amount) values (p_lot_id, v_uid, p_max)
    on conflict (lot_id, bidder_id) do update set max_amount = excluded.max_amount, updated_at = now();

  -- ---------- Case 2: first bid on the lot ----------
  if v_leader is null then
    v_new_leader := v_uid;
    v_price := v_lot.starting_price;
    if v_lot.reserve_price is not null and p_max >= v_lot.reserve_price then
      v_price := greatest(v_price, v_lot.reserve_price);
    end if;
    insert into public.bids(lot_id, bidder_id, amount) values (p_lot_id, v_uid, v_price);

  else
    -- ---------- Case 3: challenging the current leader ----------
    select max_amount into v_leader_max from public.max_bids
      where lot_id = p_lot_id and bidder_id = v_leader;

    if p_max > v_leader_max then
      -- Challenger takes the lead
      v_new_leader := v_uid;
      v_price := least(p_max, v_leader_max + public.bid_increment(v_leader_max));
      if v_lot.reserve_price is not null and p_max >= v_lot.reserve_price then
        v_price := greatest(v_price, v_lot.reserve_price);
      end if;
      if v_leader_max > v_lot.current_price then
        insert into public.bids(lot_id, bidder_id, amount, is_auto) values (p_lot_id, v_leader, v_leader_max, true);
      end if;
      insert into public.bids(lot_id, bidder_id, amount) values (p_lot_id, v_uid, v_price);
    else
      -- Leader's proxy outbids the challenger (ties go to the earlier bidder)
      v_new_leader := v_leader;
      v_price := least(v_leader_max, p_max + public.bid_increment(p_max));
      if v_lot.reserve_price is not null and v_leader_max >= v_lot.reserve_price then
        v_price := greatest(v_price, v_lot.reserve_price);
      end if;
      insert into public.bids(lot_id, bidder_id, amount) values (p_lot_id, v_uid, p_max);
      insert into public.bids(lot_id, bidder_id, amount, is_auto) values (p_lot_id, v_leader, v_price, true);
    end if;
  end if;

  -- Soft close
  if v_lot.ends_at - now() < v_soft then
    update public.lots set ends_at = now() + v_soft where id = p_lot_id;
    v_extended := true;
  end if;

  update public.lots
     set current_price  = v_price,
         high_bidder_id = v_new_leader,
         bid_count      = (select count(*) from public.bids where lot_id = p_lot_id),
         updated_at     = now()
   where id = p_lot_id;

  return jsonb_build_object(
    'ok', true,
    'leading', v_new_leader = v_uid,
    'current_price', v_price,
    'extended', v_extended,
    'outbid_user', case when v_prev_leader is not null and v_prev_leader <> v_new_leader then v_prev_leader end,
    'message', case when v_new_leader = v_uid
                    then 'You are the high bidder.'
                    else 'Another bidder''s maximum is higher. You have been outbid.' end
  );
end $$;

revoke all on function public.place_bid(uuid, numeric) from public, anon;
grant execute on function public.place_bid(uuid, numeric) to authenticated;

-- ---------------------------------------------------------------------
-- close_ended_lots: marks finished lots sold/unsold and creates orders.
-- Called every minute by the server (see README).
-- ---------------------------------------------------------------------
create or replace function public.close_ended_lots(p_tax_rate numeric default 0)
returns setof public.orders
language plpgsql security definer set search_path = public as $$
declare
  r public.lots%rowtype;
  v_prem numeric; v_tax numeric;
  o public.orders%rowtype;
begin
  for r in
    select * from public.lots
     where status = 'live' and ends_at <= now()
     for update skip locked
  loop
    if r.high_bidder_id is not null
       and (r.reserve_price is null or r.current_price >= r.reserve_price) then
      update public.lots set status = 'sold', winner_id = r.high_bidder_id, updated_at = now() where id = r.id;
      v_prem := round(r.current_price * r.buyers_premium_pct / 100, 2);
      v_tax  := round((r.current_price + v_prem) * coalesce(p_tax_rate,0), 2);
      insert into public.orders(lot_id, buyer_id, hammer_price, buyers_premium, sales_tax, total)
      values (r.id, r.high_bidder_id, r.current_price, v_prem, v_tax, r.current_price + v_prem + v_tax)
      on conflict (lot_id) do nothing
      returning * into o;
      if o.id is not null then return next o; end if;
    else
      update public.lots set status = 'unsold', updated_at = now() where id = r.id;
    end if;
  end loop;
end $$;

revoke all on function public.close_ended_lots(numeric) from public, anon, authenticated;
grant execute on function public.close_ended_lots(numeric) to service_role;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.lots     enable row level security;
alter table public.max_bids enable row level security;
alter table public.bids     enable row level security;
alter table public.orders   enable row level security;

-- profiles: you see/edit your own; admin sees all
drop policy if exists profiles_self_select on public.profiles;
create policy profiles_self_select on public.profiles for select
  using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- Users may not change sensitive columns on their own profile
create or replace function public.protect_profile_columns()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.is_admin           := old.is_admin;
    new.stripe_customer_id := old.stripe_customer_id;
    new.payment_method_id  := old.payment_method_id;
    new.has_payment_method := old.has_payment_method;
    new.card_brand         := old.card_brand;
    new.card_last4         := old.card_last4;
    new.email              := old.email;
  end if;
  return new;
end $$;
drop trigger if exists protect_profile on public.profiles;
create trigger protect_profile before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- lots: only admin touches the base table (public reads lots_public view)
drop policy if exists lots_admin_all on public.lots;
create policy lots_admin_all on public.lots for all
  using (public.is_admin()) with check (public.is_admin());

-- max_bids: you see only your own; writes only via place_bid
drop policy if exists max_bids_own on public.max_bids;
create policy max_bids_own on public.max_bids for select
  using (bidder_id = auth.uid() or public.is_admin());

-- bids: you see your own rows; public sees bid_history view
drop policy if exists bids_own on public.bids;
create policy bids_own on public.bids for select
  using (bidder_id = auth.uid() or public.is_admin());

-- orders: buyer sees own; admin sees all and can update (shipping)
drop policy if exists orders_own on public.orders;
create policy orders_own on public.orders for select
  using (buyer_id = auth.uid() or public.is_admin());
drop policy if exists orders_admin_update on public.orders;
create policy orders_admin_update on public.orders for update
  using (public.is_admin()) with check (public.is_admin());

grant select on public.lots_public to anon, authenticated;
grant select on public.bid_history to anon, authenticated;

-- ---------------------------------------------------------------------
-- Live updates: broadcast a tiny "lot changed" signal (no private data)
-- ---------------------------------------------------------------------
create table if not exists public.lot_ticks (
  lot_id     uuid primary key references public.lots(id) on delete cascade,
  ends_at    timestamptz,
  current_price numeric(12,2),
  bid_count  integer,
  status     text,
  updated_at timestamptz default now()
);
alter table public.lot_ticks enable row level security;
drop policy if exists lot_ticks_read on public.lot_ticks;
create policy lot_ticks_read on public.lot_ticks for select using (true);

create or replace function public.sync_lot_tick()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.lot_ticks(lot_id, ends_at, current_price, bid_count, status, updated_at)
  values (new.id, new.ends_at, new.current_price, new.bid_count, new.status, now())
  on conflict (lot_id) do update set
    ends_at = excluded.ends_at, current_price = excluded.current_price,
    bid_count = excluded.bid_count, status = excluded.status, updated_at = now();
  return new;
end $$;
drop trigger if exists lots_tick on public.lots;
create trigger lots_tick after insert or update on public.lots
  for each row execute function public.sync_lot_tick();

do $$ begin
  alter publication supabase_realtime add table public.lot_ticks;
exception when others then null; end $$;

-- ---------------------------------------------------------------------
-- Image storage bucket (public read, admin write)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('lot-images', 'lot-images', true)
on conflict (id) do nothing;

drop policy if exists lot_images_admin_write on storage.objects;
create policy lot_images_admin_write on storage.objects for insert to authenticated
  with check (bucket_id = 'lot-images' and public.is_admin());
drop policy if exists lot_images_admin_delete on storage.objects;
create policy lot_images_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'lot-images' and public.is_admin());

-- ---------------------------------------------------------------------
-- Security hardening (from Supabase's security advisor)
-- ---------------------------------------------------------------------
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.protect_profile_columns() from public, anon, authenticated;
revoke execute on function public.sync_lot_tick() from public, anon, authenticated;
alter function public.bid_increment(numeric) set search_path = public;
alter function public.soft_close_minutes() set search_path = public;

-- ---------------------------------------------------------------------
-- API privileges (new Supabase projects don't grant these by default).
-- Row level security above still decides which rows each user can touch.
-- ---------------------------------------------------------------------
grant select, update                 on public.profiles  to authenticated;
grant select, insert, update, delete on public.lots      to authenticated;
grant select                         on public.max_bids  to authenticated;
grant select                         on public.bids      to authenticated;
grant select, update                 on public.orders    to authenticated;
grant select                         on public.lot_ticks to anon, authenticated;
grant usage, select on sequence public.lots_lot_number_seq to authenticated;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke truncate on all tables in schema public from anon, authenticated;
