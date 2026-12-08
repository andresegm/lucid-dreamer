-- Hidden text: parts of a dream kept apart from the dream. Safe to re-run. Run after tag-lock.sql.
--
-- Where a part was, the dream's text holds a marker, ⟦hidden 1⟧, ⟦hidden 2⟧, … and the part itself lives here.
-- The app reads this table only while hidden text is shown with the passcode, so search, previews, sharing,
-- export and the dream-sign scan only ever see the marker.

create table if not exists public.dream_hidden (
  dream_id   uuid not null references public.dreams (id) on delete cascade,
  part       int  not null check (part > 0),
  body       text not null,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (dream_id, part)
);

create index if not exists dream_hidden_user_idx on public.dream_hidden (user_id);

alter table public.dream_hidden enable row level security;

revoke all on table public.dream_hidden from public, anon;
revoke truncate on table public.dream_hidden from authenticated;
grant select, insert, update, delete on table public.dream_hidden to authenticated;

drop policy if exists "own dream_hidden" on public.dream_hidden;
create policy "own dream_hidden" on public.dream_hidden
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = (select auth.uid()))
  );

-- Same view as tag-lock.sql, except that search skips the markers: searching "hidden" shouldn't list every dream with a hidden part.
create or replace view public.visible_dreams
  with (security_invoker = true) as
  select d.*,
    lower(
      coalesce(d.title, '') || ' ' || regexp_replace(coalesce(d.description, ''), '⟦hidden [0-9]+⟧', ' ', 'g') || ' ' || coalesce((
        select string_agg(t.name, ' ')
        from public.dream_tags dt
        join public.tags t on t.id = dt.tag_id
        where dt.dream_id = d.id
      ), '')
    ) as search_text,
    coalesce((select array_agg(dt.tag_id) from public.dream_tags dt where dt.dream_id = d.id), '{}'::uuid[]) as tag_ids
  from public.dreams d
  where not exists (
    select 1
    from public.dream_tags dt
    join public.tags t on t.id = dt.tag_id
    where dt.dream_id = d.id and t.locked
  );

revoke all on table public.visible_dreams from public, anon;
grant select on table public.visible_dreams to authenticated;

notify pgrst, 'reload schema';
