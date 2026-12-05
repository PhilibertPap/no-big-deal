-- Undo 013 (paths Oser / Tenir + conversation cards). Back to the 012 state.
-- Columns stay (harmless for older code); only the cards change.
update public.cards set active = false where id ~ '^c(2d|3t)-';                 -- path-specific chapters
update public.cards set track = null where mode in ('story', 'sunday') and id ~ '^c[0-9]';
update public.cards set kind = 'ask';
