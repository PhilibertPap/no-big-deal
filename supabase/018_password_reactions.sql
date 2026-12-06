-- 018: forgotten password (a request to the admin, who sets a temporary one), reactions like WhatsApp
-- (hold a message, pick an emoji) on posts and on chat messages

-- ---- Forgotten password. Usernames have no real email behind them, so no reset link: the player leaves a
-- request on the log-in screen (no account needed), the admin sets a temporary password and sends it to them.
create table if not exists public.password_requests (
  id         bigint generated always as identity primary key,
  username   text not null check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  note       text check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
alter table public.password_requests enable row level security;
revoke all on public.password_requests from anon, authenticated;
grant insert on public.password_requests to anon, authenticated;
grant select, delete on public.password_requests to authenticated;
create policy pwreq_insert on public.password_requests for insert to anon, authenticated with check (true);
create policy pwreq_admin_read on public.password_requests for select to authenticated using (public.is_admin());
create policy pwreq_admin_delete on public.password_requests for delete to authenticated using (public.is_admin());

-- The admin sets a player's password (never another admin's). The player's requests are cleared.
create or replace function public.admin_set_password(target uuid, pw text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if char_length(pw) < 6 then raise exception 'Password too short (6 characters minimum).'; end if;
  if exists (select 1 from public.profiles where id = target and is_admin) then raise exception 'Not on an admin account'; end if;
  update auth.users set encrypted_password = extensions.crypt(pw, extensions.gen_salt('bf')), updated_at = now() where id = target;
  if not found then raise exception 'No such account'; end if;
  delete from public.password_requests r using public.profiles p where p.id = target and lower(r.username) = lower(p.username);
end; $$;
revoke execute on function public.admin_set_password(uuid, text) from public, anon;
grant execute on function public.admin_set_password(uuid, text) to authenticated;

-- ---- Reactions: the WhatsApp set on posts (thumbs and strong stay as they were)
alter table public.reactions drop constraint if exists reactions_kind_check;
alter table public.reactions add constraint reactions_kind_check
  check (kind in ('thumbs', 'heart', 'laugh', 'wow', 'strong', 'fire'));

-- ... and on chat messages: one reaction per person per message (pick another one = it replaces it)
create table if not exists public.reply_reactions (
  reply_id   bigint not null references public.replies(id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('thumbs', 'heart', 'laugh', 'wow', 'strong', 'fire')),
  created_at timestamptz not null default now(),
  primary key (reply_id, user_id)
);
alter table public.reply_reactions enable row level security;
revoke all on public.reply_reactions from anon, authenticated;
grant select, insert, update, delete on public.reply_reactions to authenticated;
create policy reply_reactions_read on public.reply_reactions for select to authenticated
using (public.is_approved() and exists (select 1 from public.replies r where r.id = reply_id));
create policy reply_reactions_insert on public.reply_reactions for insert to authenticated
with check (user_id = auth.uid() and public.is_approved() and exists (select 1 from public.replies r where r.id = reply_id));
create policy reply_reactions_update on public.reply_reactions for update to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy reply_reactions_delete on public.reply_reactions for delete to authenticated
using (user_id = auth.uid());
