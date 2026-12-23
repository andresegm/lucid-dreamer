-- Emails of people who want to hear when Lucid Plus opens. Safe to re-run. Run after per-user.sql.
-- Nobody can read the list through the app: read it in the Supabase Table Editor, or with the queries at the end.

create table if not exists public.plus_interest (
  email      text primary key check (email = lower(email) and length(email) <= 254),
  source     text not null check (source in ('landing', 'settings')),
  created_at timestamptz not null default now()
);

create index if not exists plus_interest_created_idx on public.plus_interest (created_at);

alter table public.plus_interest enable row level security;
alter table public.plus_interest force row level security;
revoke all on table public.plus_interest from public, anon, authenticated;

-- The only way in. It answers the same whether or not the email was already there, so it can't be used to look
-- anyone up, and it stops at 100 new emails an hour so a script can't fill the table.
create or replace function public.join_plus_interest(p_email text, p_source text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e text := lower(trim(p_email));
begin
  if e is null or length(e) > 254 or e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email.' using errcode = '22023';
  end if;
  if (select count(*) from public.plus_interest where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'Too many requests. Try again later.' using errcode = '54000';
  end if;
  insert into public.plus_interest (email, source)
  values (e, case when p_source = 'settings' then 'settings' else 'landing' end)
  on conflict (email) do nothing;
end $$;

revoke all on function public.join_plus_interest(text, text) from public;
grant execute on function public.join_plus_interest(text, text) to anon, authenticated;

-- FORCE applies to the table owner too, and the function runs as its owner. This lets it through where that role
-- does not bypass RLS; anon and authenticated still have no privileges on the table.
drop policy if exists "join function" on public.plus_interest;
do $$ begin
  execute format('create policy "join function" on public.plus_interest for all to %I using (true) with check (true)', current_user);
end $$;

notify pgrst, 'reload schema';

-- How is it going?
--   select source, count(*) from public.plus_interest group by source;
-- Someone asks to be taken off:
--   delete from public.plus_interest where email = 'their@email';
