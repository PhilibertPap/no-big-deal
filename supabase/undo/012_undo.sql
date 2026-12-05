-- Undo 012 (story path v2): old 30-day story back, new chapters hidden. Run 013_undo first if 013 was applied.
update public.cards set active = false where mode in ('story', 'sunday') and id ~ '^c[0-9]';
update public.cards set active = true where mode in ('story', 'sunday') and id !~ '^c[0-9]';
