-- Undo 011 (card audit): every side quest active again.
update public.cards set active = true where mode = 'situation';
