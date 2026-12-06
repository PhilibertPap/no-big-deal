-- 017: "when & where" plan on the story card, nerves 1-5 now and then, team duels (same side quest for two players)

-- Plan ("Tonight · Café") and nerves before flipping (1 calm … 5 very nervous)
alter table public.attempts add column if not exists plan text check (char_length(plan) <= 60);
alter table public.attempts add column if not exists nerves smallint check (nerves between 1 and 5);

-- Duels: a player puts a side quest on the team wall, a teammate takes it within 24 h, both play the same card
create table if not exists public.duels (
  id           bigint generated always as identity primary key,
  team_id      bigint not null references public.teams(id) on delete cascade,
  from_user    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  challenge_id text not null,
  place        text,
  title        text not null,
  difficulty   smallint not null check (difficulty between 1 and 5),
  accepted_by  uuid references public.profiles(id) on delete set null,
  accepted_at  timestamptz,
  created_at   timestamptz not null default now()
);
alter table public.duels enable row level security;
revoke all on public.duels from anon, authenticated;
grant select, insert, delete on public.duels to authenticated;
create policy duels_read on public.duels for select to authenticated
using (public.is_admin() or (public.is_approved() and team_id = public.my_team()));
create policy duels_insert on public.duels for insert to authenticated
with check (public.is_approved() and from_user = auth.uid() and team_id = public.my_team() and accepted_by is null);
create policy duels_cancel on public.duels for delete to authenticated
using (from_user = auth.uid() and accepted_by is null);

-- Taking a duel: one teammate, not the one who launched it, within 24 h
create or replace function public.accept_duel(d bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.duels set accepted_by = auth.uid(), accepted_at = now()
   where id = d and accepted_by is null and from_user <> auth.uid()
     and team_id = public.my_team() and created_at > now() - interval '24 hours';
  if not found then raise exception 'This duel is no longer open'; end if;
end; $$;
revoke execute on function public.accept_duel(bigint) from public, anon;
grant execute on function public.accept_duel(bigint) to authenticated;

-- The players' cards point to their duel
alter table public.attempts add column if not exists duel_id bigint references public.duels(id) on delete set null;

-- Replies on a duel (a reply belongs to a journal entry or to a duel)
alter table public.replies alter column recap_id drop not null;
alter table public.replies add column if not exists duel_id bigint references public.duels(id) on delete cascade;
alter table public.replies add constraint replies_one_target check ((recap_id is null) <> (duel_id is null));
drop policy if exists replies_read on public.replies;
create policy replies_read on public.replies for select to authenticated
using (public.is_approved() and (exists (select 1 from public.recaps r where r.id = recap_id)
                                 or exists (select 1 from public.duels x where x.id = duel_id)));
drop policy if exists replies_insert on public.replies;
create policy replies_insert on public.replies for insert to authenticated
with check (user_id = auth.uid() and public.is_approved()
            and (exists (select 1 from public.recaps r where r.id = recap_id)
                 or exists (select 1 from public.duels x where x.id = duel_id)));
