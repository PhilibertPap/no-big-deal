-- 016: "how did it go" after a card, and side quests added to the day's post on the team wall
alter table public.attempts add column if not exists feel text check (feel in ('easier', 'same', 'harder'));
alter table public.attempts add column if not exists shared boolean not null default false;
