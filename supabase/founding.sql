-- The first 24 accounts keep night sessions, the full practice plan and one dream-sign scan a month free for life.
-- Safe to re-run.
-- Places go by when the email was confirmed, so nobody can lose one: a later account can't move ahead, and a
-- deleted account only moves people up. Keep 24 in sync with FOUNDING_PLACES in app/src/components/FoundingOffer.tsx

-- 'member': the signed-in account has a place. 'open': there are places left. 'full': there are none.
create or replace function public.founding_status()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  with places as (
    select id from auth.users
    where email_confirmed_at is not null
    order by email_confirmed_at, id
    limit 24
  )
  select case
    when exists (select 1 from places where id = (select auth.uid())) then 'member'
    when (select count(*) from places) < 24 then 'open'
    else 'full'
  end
$$;

revoke all on function public.founding_status() from public;
grant execute on function public.founding_status() to anon, authenticated;

notify pgrst, 'reload schema';

-- Who has a place:
--   select email, email_confirmed_at from auth.users where email_confirmed_at is not null order by email_confirmed_at, id limit 24;
