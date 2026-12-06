-- undo 017 (replies on duels are deleted with them)
delete from public.replies where duel_id is not null;
drop policy if exists replies_read on public.replies;
create policy replies_read on public.replies for select to authenticated
using (public.is_approved() and exists (select 1 from public.recaps r where r.id = recap_id));
drop policy if exists replies_insert on public.replies;
create policy replies_insert on public.replies for insert to authenticated
with check (user_id = auth.uid() and public.is_approved() and exists (select 1 from public.recaps r where r.id = recap_id));
alter table public.replies drop constraint if exists replies_one_target;
alter table public.replies drop column if exists duel_id;
alter table public.replies alter column recap_id set not null;
alter table public.attempts drop column if exists duel_id;
drop function if exists public.accept_duel(bigint);
drop table if exists public.duels;
alter table public.attempts drop column if exists plan;
alter table public.attempts drop column if exists nerves;
