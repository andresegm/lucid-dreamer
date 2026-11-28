-- WBTB flag: the dream came after a wake-back-to-bed, paired with an induction method (MILD, WILD…). Safe to re-run. Run after tag-lock.sql.

alter table public.dreams add column if not exists wbtb boolean not null default false;

-- visible_dreams selects d.*, which is fixed when a view is created, so both views are rebuilt
-- to pick up the new column. tags_with_counts reads visible_dreams, so it is rebuilt too.
drop view if exists public.tags_with_counts;
drop view if exists public.visible_dreams;

create view public.visible_dreams
  with (security_invoker = true) as
  select d.*,
    lower(
      coalesce(d.title, '') || ' ' || coalesce(d.description, '') || ' ' || coalesce((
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

create view public.tags_with_counts
  with (security_invoker = true) as
  select t.id, t.name, t.color, t.created_at,
    (count(dt.dream_id) filter (where t.locked or v.id is not null))::int as dream_count,
    t.locked
  from public.tags t
  left join public.dream_tags dt on dt.tag_id = t.id
  left join public.visible_dreams v on v.id = dt.dream_id
  group by t.id;

grant select on table public.tags_with_counts to authenticated;

notify pgrst, 'reload schema';
