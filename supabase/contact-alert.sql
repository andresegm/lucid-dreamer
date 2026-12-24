-- Emails you when someone uses the contact form. Safe to re-run. Run after contact.sql.
-- The email never includes the message or who sent it: people may write private things. Read it in the Table Editor.
--
-- Needs two secrets in Supabase → Integrations → Vault. Until both exist, messages are saved without an alert:
--   resend_api_key     a Resend key with sending access only
--   contact_alert_to   the address to alert

create extension if not exists pg_net with schema extensions;

create or replace function public.alert_contact_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  api_key text;
  send_to text;
  today int;
begin
  -- Ten a day at most: sign-up emails share the same daily allowance, so a script must not be able to use it up
  select count(*) into today from public.contact_messages where created_at > now() - interval '24 hours';
  if today > 10 then return null; end if;
  select decrypted_secret into api_key from vault.decrypted_secrets where name = 'resend_api_key';
  select decrypted_secret into send_to from vault.decrypted_secrets where name = 'contact_alert_to';
  if api_key is null or send_to is null then return null; end if;
  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || btrim(api_key, E' \n\r\t'), 'Content-Type', 'application/json'),
    body := jsonb_build_object(
      'from', 'Lucid <hello@lucid-dreamer.app>',
      'to', jsonb_build_array(btrim(send_to, E' \n\r\t')),
      'subject', 'New message for Lucid',
      'text', 'Someone wrote to you through Lucid’s contact form. Read it in Supabase: Table Editor, contact_messages.'
        || case when today = 10 then E'\n\nThis is the 10th message in 24 hours, so alerts are paused until it slows down.' else '' end
    )
  );
  return null;
exception when others then
  -- The message matters more than the alert
  raise warning 'contact alert failed: %', sqlerrm;
  return null;
end $$;

revoke all on function public.alert_contact_message() from public, anon, authenticated;

drop trigger if exists contact_messages_alert on public.contact_messages;
create trigger contact_messages_alert
  after insert on public.contact_messages
  for each row execute function public.alert_contact_message();

-- Did the last alerts go out? 200 means Resend took it.
--   select created, status_code, error_msg from net._http_response order by created desc limit 5;
