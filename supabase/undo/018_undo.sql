-- undo 018 (reactions other than thumbs and strong are deleted)
drop table if exists public.reply_reactions;
delete from public.reactions where kind not in ('thumbs', 'strong');
alter table public.reactions drop constraint if exists reactions_kind_check;
alter table public.reactions add constraint reactions_kind_check check (kind in ('thumbs', 'strong'));
drop function if exists public.admin_set_password(uuid, text);
drop table if exists public.password_requests;
