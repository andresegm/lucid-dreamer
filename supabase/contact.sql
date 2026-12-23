-- Messages from the form on the privacy page. Safe to re-run. Run after per-user.sql.
-- Nobody can read them through the app: read them in the Supabase Table Editor.

create table if not exists public.contact_messages (
  id         uuid primary key default gen_random_uuid(),
  email      text not null check (length(email) <= 254),
  message    text not null check (length(message) between 1 and 4000),
  -- Set when the sender was signed in, so a request to delete an account is known to come from its owner
  user_id    uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists contact_messages_created_idx on public.contact_messages (created_at);
create index if not exists contact_messages_user_idx on public.contact_messages (user_id);

alter table public.contact_messages enable row level security;
revoke all on table public.contact_messages from public, anon, authenticated;

-- The only way in. Stops at 30 messages an hour so a script can't fill the table.
create or replace function public.send_contact_message(p_email text, p_message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e text := lower(trim(p_email));
  m text := trim(p_message);
begin
  if e is null or length(e) > 254 or e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email.' using errcode = '22023';
  end if;
  if m is null or length(m) not between 1 and 4000 then
    raise exception 'Write a message of up to 4,000 characters.' using errcode = '22023';
  end if;
  if (select count(*) from public.contact_messages where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Too many messages. Try again later.' using errcode = '54000';
  end if;
  insert into public.contact_messages (email, message, user_id) values (e, m, (select auth.uid()));
end $$;

revoke all on function public.send_contact_message(text, text) from public;
grant execute on function public.send_contact_message(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
