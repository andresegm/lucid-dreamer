-- "Delete account" in Settings. Safe to re-run. Run after contact.sql.
-- Dreams, tags, hidden text, sleep logs, practice, scans and settings all reference auth.users with
-- on delete cascade, so they go with the account.

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  mail text;
begin
  if uid is null then
    raise exception 'Not signed in.' using errcode = '28000';
  end if;
  -- The app asks for the password first, which starts a new session. An unlocked phone with an older one isn't enough.
  if not exists (
    select 1 from auth.sessions
    where id = (auth.jwt() ->> 'session_id')::uuid and user_id = uid and created_at > now() - interval '10 minutes'
  ) then
    raise exception 'Enter your password again.' using errcode = '28000';
  end if;
  select lower(email) into mail from auth.users where id = uid;
  delete from public.plus_interest where email = mail;
  delete from public.contact_messages where user_id = uid or email = mail;
  delete from auth.users where id = uid;
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

notify pgrst, 'reload schema';
