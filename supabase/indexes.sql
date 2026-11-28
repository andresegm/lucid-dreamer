-- Index the practice → dream link so deleting a dream doesn't scan practice_days (Supabase advisor 0001). Safe to re-run.
create index if not exists practice_days_mild_dream_id_idx on public.practice_days (mild_dream_id);

-- dreams_favorite_idx is kept even though the advisor lists it as unused: the Favorites filter on Dreams uses it.
