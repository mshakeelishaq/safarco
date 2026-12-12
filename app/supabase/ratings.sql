-- Star ratings for SafarCo itself, room for more kinds of review, and simple spam limits.
-- Paste into Supabase → SQL Editor → New query → Run. Safe to run again. Needs schema.sql and reviews.sql first.

-- Feedback can carry an optional 1 to 5 star rating of SafarCo. Admins can delete messages.
alter table public.feedback add column if not exists rating int check (rating between 1 and 5);
drop policy if exists "Admins delete feedback" on public.feedback;
create policy "Admins delete feedback" on public.feedback for delete to authenticated using (public.is_admin());

-- Reviews: hotels and drivers now, guides, porters and food stops later.
alter table public.reviews drop constraint if exists reviews_item_kind_check;
alter table public.reviews add constraint reviews_item_kind_check check (item_kind in ('hotel', 'driver', 'guide', 'porter', 'food'));

-- Quick star questions in each review (like "Driving and safety" for a driver), as {"driving": 5, ...}.
alter table public.reviews add column if not exists scores jsonb not null default '{}'::jsonb;
alter table public.reviews drop constraint if exists reviews_scores_check;
alter table public.reviews add constraint reviews_scores_check check (
  jsonb_typeof(scores) = 'object' and pg_column_size(scores) < 400
  and not jsonb_path_exists(scores, '$.* ? (@.type() != "number" || @ < 1 || @ > 5)'));

-- Spam limits. Feedback needs no sign-in, so it gets a limit for everyone together, one per
-- signed-in person, and no repeats of the same longer message within a day.
create or replace function public.feedback_spam_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.feedback where created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'Too many messages right now. Please try again in a few minutes.';
  end if;
  if new.user_id is not null and (select count(*) from public.feedback where user_id = new.user_id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'You have sent a lot of messages. Please try again later.';
  end if;
  if char_length(new.message) > 25 and exists (select 1 from public.feedback where message = new.message and created_at > now() - interval '1 day') then
    raise exception 'This message was already sent.';
  end if;
  return new;
end $$;
drop trigger if exists feedback_spam_guard on public.feedback;
create trigger feedback_spam_guard before insert on public.feedback for each row execute function public.feedback_spam_guard();
revoke execute on function public.feedback_spam_guard() from public, anon, authenticated;

-- Reviews need Google sign-in and allow one per place per person; this also caps a day at 10.
create or replace function public.reviews_spam_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.reviews where user_id = new.user_id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'You have written a lot of reviews today. Please try again tomorrow.';
  end if;
  return new;
end $$;
drop trigger if exists reviews_spam_guard on public.reviews;
create trigger reviews_spam_guard before insert on public.reviews for each row execute function public.reviews_spam_guard();
revoke execute on function public.reviews_spam_guard() from public, anon, authenticated;
