-- Businesses that want to be listed on SafarCo, and where visitors come from.
-- Paste into Supabase → SQL Editor → New query → Run. Safe to run again. Needs schema.sql first (is_admin).

-- "List your business" form: hotels, jeeps, rent-a-cars, guides, porters, buses, food stops.
-- Anyone can send one; only admins can read, update or delete them. Every sign-up starts as "new" (not verified)
-- and is never shown to travellers: a business reaches plans only when an admin adds it under Hotels and drivers.
create table if not exists public.business_signups (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 80),
  business text not null default '' check (char_length(business) <= 120),
  kind text not null check (kind in ('hotel', 'jeep', 'car', 'guide', 'porter', 'bus', 'food', 'other')),
  area text not null default '' check (char_length(area) <= 40),
  place text not null check (char_length(place) between 2 and 80),
  phone text not null check (phone ~ '^[0-9+() -]{7,20}$'),
  phone2 text not null default '' check (phone2 = '' or phone2 ~ '^[0-9+() -]{7,20}$'),
  link text not null default '' check (link = '' or (char_length(link) <= 200 and link ~ '^https://')),
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'new' check (status in ('new', 'contacted', 'verified', 'not_now'))
);
-- For a table made by an earlier copy of this file.
alter table public.business_signups add column if not exists area text not null default '' check (char_length(area) <= 40);
alter table public.business_signups add column if not exists phone2 text not null default '' check (phone2 = '' or phone2 ~ '^[0-9+() -]{7,20}$');
alter table public.business_signups add column if not exists link text not null default '' check (link = '' or (char_length(link) <= 200 and link ~ '^https://'));
alter table public.business_signups drop constraint if exists business_signups_status_check;
update public.business_signups set status = 'verified' where status = 'listed';
alter table public.business_signups add constraint business_signups_status_check check (status in ('new', 'contacted', 'verified', 'not_now'));
alter table public.business_signups enable row level security;
drop policy if exists "Anyone can sign up a business" on public.business_signups;
create policy "Anyone can sign up a business" on public.business_signups for insert to anon, authenticated with check (status = 'new');
drop policy if exists "Admins read business sign-ups" on public.business_signups;
create policy "Admins read business sign-ups" on public.business_signups for select to authenticated using (public.is_admin());
drop policy if exists "Admins update business sign-ups" on public.business_signups;
create policy "Admins update business sign-ups" on public.business_signups for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Admins delete business sign-ups" on public.business_signups;
create policy "Admins delete business sign-ups" on public.business_signups for delete to authenticated using (public.is_admin());
grant insert on public.business_signups to anon, authenticated;
grant select, update, delete on public.business_signups to authenticated;

-- Where visitors come from (Instagram bio, story, reel, Google…) and plans made, as anonymous counts:
-- the source, the link's tags and the page. No names, accounts, addresses or locations.
create table if not exists public.visit_sources (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  event text not null check (event in ('visit', 'plan')),
  source text not null check (char_length(source) between 1 and 40),
  medium text not null default '' check (char_length(medium) <= 40),
  campaign text not null default '' check (char_length(campaign) <= 60),
  page text not null default '' check (char_length(page) <= 100)
);
create index if not exists visit_sources_created_at on public.visit_sources (created_at desc);
alter table public.visit_sources enable row level security;
drop policy if exists "Anyone can count a visit" on public.visit_sources;
create policy "Anyone can count a visit" on public.visit_sources for insert to anon, authenticated with check (true);
drop policy if exists "Admins read visit counts" on public.visit_sources;
create policy "Admins read visit counts" on public.visit_sources for select to authenticated using (public.is_admin());
grant insert on public.visit_sources to anon, authenticated;
grant select on public.visit_sources to authenticated;
