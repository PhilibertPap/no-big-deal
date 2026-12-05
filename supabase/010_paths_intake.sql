-- 010: paths (tracks), warm-up cards, guess before each card, onboarding while waiting for approval
-- Run once in Supabase > SQL Editor, before deploying the matching site version.

-- ---- cards: which path a story card belongs to (null = every path), warm-up or main card
alter table public.cards add column track text check (track in ('dare', 'talk', 'both'));
alter table public.cards add column role text not null default 'main' check (role in ('main', 'warmup'));

-- ---- attempts: the player's guess (chance of a yes, 0-100) and warm-up / main
alter table public.attempts add column prediction smallint check (prediction between 0 and 100);
alter table public.attempts add column role text not null default 'main' check (role in ('main', 'warmup'));

-- ---- profiles: chosen path and goal, onboarding answers (+ card 0) saved before approval
alter table public.profiles add column track text check (track in ('dare', 'talk', 'both'));
alter table public.profiles add column goal text check (goal in ('ease', 'meet'));
alter table public.profiles add column intake jsonb;
grant update (track, goal) on public.profiles to authenticated;   -- approved players, through profiles_update_own

-- Works before approval (the normal update policy needs an approved account). Own row only.
-- track / goal are copied out of the answers when present.
create or replace function public.save_intake(answers jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if pg_column_size(answers) > 4000 then raise exception 'too large'; end if;
  update public.profiles
     set intake = answers,
         track  = coalesce(answers ->> 'track', track),
         goal   = coalesce(answers ->> 'goal', goal)
   where id = auth.uid();
end; $$;
revoke execute on function public.save_intake(jsonb) from public, anon;
grant execute on function public.save_intake(jsonb) to authenticated;

-- Admin user list: + path, goal and onboarding answers (return type changes, so drop first)
drop function public.admin_users();
create function public.admin_users()
returns table (id uuid, username text, approved boolean, is_public boolean, onboarded boolean,
               created_at timestamptz, last_sign_in_at timestamptz, last_seen_at timestamptz,
               track text, goal text, intake jsonb)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.approved, p.is_public, p.onboarded, p.created_at, u.last_sign_in_at, p.last_seen_at,
         p.track, p.goal, p.intake
  from public.profiles p join auth.users u on u.id = p.id
  where public.is_admin() and not p.is_admin
  order by p.created_at;
$$;
revoke execute on function public.admin_users() from public, anon;
grant execute on function public.admin_users() to authenticated;
