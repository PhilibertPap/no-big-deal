# Story path v2 -> supabase/013_story_tracks.sql (+ tools/story.json for previews)
# (012_story_v2.sql was the first version of this output; 013 adds paths and conversation cards and is idempotent.)
# Run: python3 tools/story.py
#
# Chapters (cards.week) of 7 days; each day = a warm-up (role 'warmup') + a main card; day 7 = checkpoint
# (also the "test out" card). One Sunday card per chapter (mode 'sunday').
#   1 Ask · 2 Keep going · 3 No pretext           -> every player (goal null)
#   4 Same moves, new person · 5 Honest · 6 What's next  -> goal 'meet' (crush cards)
#   4 Groups · 5 Make plans                        -> goal 'ease'
# Paths (cards.track, comma list, null = every path):
#   chapter 2: 'Keep going' for both,talk · 'More people' for dare (approach volume, short exchanges)
#   chapter 3: 'No pretext' for dare,both · 'Go deeper' for talk (follow-ups, self-disclosure, length)
# kind 'talk' = a conversation to keep going: results read "Kept it going / It died out / Didn't go".
# Rules for every card: claude/regles-cartes.md in the project (real reason, no show, no gimmick, honest).
import json, re

ATTR = "someone you find attractive"

# (chapter, goal, crush_main, days, sunday[, track]): days = [((warmup title, body, d), (main title, body, d))] x 7
CH = []
TALK = re.compile(r"(?<!within )\b(two|three|five|ten)[ -]minutes?\b|keep (it|the conversation) going|keep talking|three questions in a row", re.I)

CH.append((1, None, False, [
  (("Where is it?", "Ask a staff member where to find something you're looking for.", 1),
   ("The real question", "Ask someone in the street something you'd usually check on your phone: a street, a stop, a shop. Phone stays in your pocket.", 1)),
  (("Their pick", "In a café or a bakery, ask what they'd recommend, and take it.", 1),
   ("Help me choose", "Hesitating between two things in a shop? Ask another customer which one they'd pick.", 2)),
  (("Is it free?", "Ask if the seat next to someone is free, and sit there.", 1),
   ("Local tip", "Ask a stranger where they'd go for a coffee or lunch around here. Then go there.", 2)),
  (("A photo, please", "Ask a stranger to take your photo.", 1),
   ("Take two", "Ask a stranger for a photo, take your phone back, look at it, and ask for another one.", 2)),
  (("Borrow it", "Ask someone to lend you a pen, a charger or a lighter.", 1),
   ("Better price", "At a market, a small shop or a second-hand shop, ask if they can do a better price.", 2)),
  (("Say it properly", "When you pay, look at the cashier and say a full sentence, not just \"thanks\".", 1),
   ("Three asks", "Three different asks to three different people today. Any card from this week counts.", 2)),
  (("Back to day 1", "Ask someone the way. Notice how it feels compared to day 1.", 1),
   ("Your own ask", "Ask for something small you actually want and usually don't dare to: a table by the window, a bit more of something, a quieter seat. It has to be real.", 3)),
], ("Park question", "On a walk or in a park, ask someone something real about the place: a path, a view, where it leads.", 1)))

CH.append((2, None, False, [
  (("Their pick, again", "Ask a staff member what they'd recommend.", 1),
   ("Why that one?", "Ask someone for a recommendation (food, a book, a place), then ask why they like it.", 2)),
  (("The way", "Ask someone the way somewhere.", 1),
   ("And is it good?", "Ask someone the way to a place, then ask if they've been and what it's like.", 2)),
  (("Help me choose", "Ask another customer which of two things they'd pick.", 1),
   ("Queue talk", "In a queue, say something about the wait or what's around you, and keep it going until it's your turn.", 2)),
  (("Local tip", "Ask someone where they'd eat or have a coffee around here.", 1),
   ("Their story", "Ask someone who works there (a barista, a seller, a librarian) how long they've been there and what they like about it.", 2)),
  (("Is it free?", "Ask if a seat is free, and sit there.", 1),
   ("Two minutes", "Ask someone a real question (a tip, an opinion), then keep it going for two minutes.", 3)),
  (("Your photo", "Ask a stranger to take your photo.", 1),
   ("What do you think?", "Ask someone what they think of something you're both looking at or waiting for. Then ask why.", 3)),
  (("Two asks", "Two quick asks to two different people.", 2),
   ("Leave well", "Have a two-minute chat with a stranger, then end it properly: \"Nice talking to you, have a good day.\" Leaving well is part of it.", 3)),
], ("Walk talk", "In a park or at a market, ask someone about their dog, their bike or what they're buying. Then one more question.", 2), "both,talk"))

CH.append((3, None, False, [
  (("Question + follow-up", "Ask someone something, then a second question about their answer.", 2),
   ("Say what you see", "Make a remark to someone about something you're both seeing: a dog, a queue, a street musician. If they answer, it's a yes.", 2)),
  (("Say what you see", "Make a remark to someone about something around you.", 2),
   ("Remark + question", "Make a remark about something around you, then ask a question that follows from it.", 3)),
  (("Three hellos", "Say hello to three people you pass, with eye contact.", 1),
   ("Names", "Introduce yourself by name to someone you see often but never talked to: a neighbour, a classmate, someone at the gym. Ask theirs.", 3)),
  (("Precise compliment", "Compliment something precise someone chose (a jacket, a bag, a book), then leave.", 2),
   ("Compliment + question", "Compliment something someone chose, ask where it's from, and listen.", 3)),
  (("Sit and say hi", "Sit next to someone (a café, a class, a bench) and say hi.", 2),
   ("Out of nothing", "Start a conversation with someone near you, no reason at all, and keep it going for two minutes.", 3)),
  (("Remark + question", "Make a remark about something around you, then ask a question about it.", 2),
   ("Join in", "Join two or three people who are already talking (a party, an event, a break) and say something. Stay five minutes.", 4)),
  (("Names, again", "Ask the name of someone you talk to today, and use it.", 2),
   ("Hi, I'm…", "Go up to a stranger with no pretext, introduce yourself, chat for two minutes and use their name when you leave.", 4)),
], ("Bench", "Sit near someone in a park or on a bench and start a conversation.", 3), "dare,both"))

CH.append((2, None, False, [
  (("The way", "Ask someone the way somewhere.", 1),
   ("Two in a row", "Ask two different strangers something within ten minutes of each other.", 2)),
  (("Their pick", "Ask a staff member what they'd recommend.", 1),
   ("Three kinds of people", "Ask something real to someone older than you, someone younger, and someone in a group.", 3)),
  (("Is it free?", "Ask if a seat is free, and sit there.", 1),
   ("Hands free", "Go into a shop or a café with no headphones and no phone in your hand, and ask the staff two questions.", 2)),
  (("Your photo", "Ask a stranger to take your photo.", 1),
   ("The busy one", "Politely ask something to someone who looks busy or serious.", 3)),
  (("Two asks", "Two quick asks to two different people.", 2),
   ("Five asks", "Five asks to five different people today. Any kind.", 3)),
  (("Local tip", "Ask someone where they'd eat or have a coffee around here.", 1),
   ("Five seconds", "Pick someone and ask them something within five seconds of deciding. No rehearsing.", 3)),
  (("Three asks", "Three asks to three different people.", 2),
   ("Ten in a day", "Ten asks to ten different people, in one day.", 4)),
], ("Park round", "Ask three people in a park something real: a path, their dog's name, a good spot.", 2), "dare"))

CH.append((3, None, False, [
  (("Question + follow-up", "Ask someone something, then a second question about their answer.", 2),
   ("Three follow-ups", "In a conversation, ask three questions in a row that each build on their last answer.", 3)),
  (("Say what you see", "Make a remark to someone about something around you.", 2),
   ("Why that?", "When someone tells you what they do or what they like, ask why they chose it, and listen to the whole answer.", 3)),
  (("Their story", "Ask a staff member how long they've worked there.", 2),
   ("Your turn", "After someone answers a question, share something real about you on the same topic, then ask another question.", 3)),
  (("Remark + question", "Make a remark about something around you, then ask a question about it.", 2),
   ("The detail", "Pick up a detail someone mentioned in passing and ask about it.", 3)),
  (("Leave well", "End a conversation properly: \"Nice talking to you.\"", 2),
   ("Five minutes", "Keep a conversation with someone new going for five minutes.", 4)),
  (("Out of nothing", "Start a conversation with someone near you, no reason at all.", 3),
   ("A real story", "Tell someone new a short story about something that happened to you this week, then ask about theirs.", 4)),
  (("Question + follow-up", "Ask someone something, then a second question about their answer.", 2),
   ("Ten minutes", "Have a ten-minute conversation with someone you just met, and end it well.", 4)),
], ("Bench, longer", "Start a conversation on a bench or in a park and keep it going for five minutes.", 3), "talk"))

CH.append((4, "meet", True, [
  (("The way", "Ask anyone the way somewhere.", 1),
   ("The way", f"Ask {ATTR} the way somewhere.", 2)),
  (("Their pick", "Ask a staff member what they'd recommend.", 1),
   ("Their pick", f"In a bookshop, a café or a shop, ask {ATTR} what they'd recommend.", 2)),
  (("Help me choose", "Ask anyone which of two things they'd pick.", 1),
   ("Help me choose", f"Ask {ATTR} which of two things they'd pick.", 2)),
  (("Is it free?", "Ask anyone if a seat is free, and sit there.", 1),
   ("Free seat", f"Ask {ATTR} if the seat next to them is free, sit there, and say hi.", 3)),
  (("Question + follow-up", "Ask anyone a question, then a second one about their answer.", 2),
   ("One more question", f"Ask {ATTR} a question, then a second one about their answer.", 3)),
  (("Precise compliment", "Compliment something precise someone chose, then leave.", 2),
   ("Precise compliment", f"Compliment something {ATTR} chose (a book, a jacket), then leave.", 3)),
  (("Remark + question", "Make a remark to anyone about something around you, then ask a question.", 2),
   ("Two minutes", f"Have a two-minute conversation with {ATTR}, starting with a question or a recommendation.", 4)),
], ("Park question", f"On a walk or in a park, ask {ATTR} something about the place.", 2)))

CH.append((5, "meet", True, [
  (("Say what you see", "Make a remark to anyone about something you're both seeing.", 2),
   ("Say what you see", f"Make a remark to {ATTR} about something you're both seeing.", 3)),
  (("Three hellos", "Say hello to three people you pass, with eye contact.", 1),
   ("Hi, I'm…", f"Say hi to {ATTR}, introduce yourself, ask their name and use it when you leave.", 3)),
  (("Compliment + question", "Compliment something someone chose, then ask a question about it.", 3),
   ("Compliment and stay", f"Compliment {ATTR} and keep talking instead of leaving.", 4)),
  (("Out of nothing", "Start a conversation with anyone near you, no reason at all.", 3),
   ("Out of nothing", f"Start a conversation with {ATTR}, no reason at all, and keep it going for two minutes.", 4)),
  (("Leave well", "End a conversation properly: \"Nice talking to you.\"", 2),
   ("Say it", f"After a nice exchange with {ATTR}, tell them you enjoyed talking to them.", 3)),
  (("Hi, I'm…", "Introduce yourself to a stranger and ask their name.", 3),
   ("The real reason", f"Tell {ATTR}, simply, that you noticed them and wanted to say hi. Then talk.", 5)),
  (("Remark + question", "Make a remark to anyone, then ask a question about it.", 2),
   ("Honest approach", f"Go up to {ATTR}, say you wanted to meet them, and talk for at least three minutes.", 5)),
], ("Walk together", f"Ask {ATTR} who's going your way (a park, a market, a street) if you can walk together for a bit.", 4)))

CH.append((6, "meet", True, [
  (("Names", "Ask the name of someone you talk to today, and use it.", 2),
   ("Stay in touch", "After a good conversation with anyone, ask for their number or Instagram.", 3)),
  (("Old friend", "Message someone you haven't talked to in months.", 1),
   ("The plan", "Propose a concrete plan (a day, a time, a place) to someone you know a little.", 3)),
  (("Out of nothing", "Start a conversation with anyone, no reason at all.", 3),
   ("Their number", f"After a good chat with {ATTR}, ask for their number or Instagram.", 4)),
  (("Real reply", "Reply to a story of someone you like with a real comment or question.", 2),
   ("By message", "Message someone you like and propose a coffee, with a day and a place.", 4)),
  (("Compliment and stay", "Compliment someone and keep talking instead of leaving.", 3),
   ("Coffee, now", f"After a good chat with {ATTR}, propose to continue over a coffee, right now.", 5)),
  (("Stay in touch", "Ask someone you've just talked to for their number or Instagram.", 3),
   ("Coffee?", f"Ask {ATTR} you've already talked to out for a coffee.", 5)),
  (("Hi, I'm…", "Introduce yourself to a stranger and chat for two minutes.", 3),
   ("Cold coffee", f"Go up to {ATTR}, talk, and ask them out for a coffee.", 5)),
], ("The message", f"Message {ATTR} and propose a coffee next week, with a day and a place.", 4)))

CH.append((4, "ease", False, [
  (("The way", "Ask someone the way somewhere.", 1),
   ("Ask a group", "Ask a group of people for a recommendation or the way.", 2)),
  (("Question + follow-up", "Ask someone something, then a second question about their answer.", 2),
   ("Out loud", "Ask a question out loud in a class, a talk or a meeting.", 3)),
  (("Sit and say hi", "Sit next to someone and say hi.", 2),
   ("Join the circle", "Join a group that's already talking and say something.", 3)),
  (("Names, again", "Ask the name of someone you talk to today, and use it.", 2),
   ("Matchmaker", "Introduce two people who don't know each other.", 3)),
  (("Remark + question", "Make a remark about something around you, then ask a question about it.", 2),
   ("Speak first", "In a group (a class, a meeting, friends of friends), speak first or propose something.", 3)),
  (("Three hellos", "Say hello to three people you pass, with eye contact.", 1),
   ("Five names", "At an event, a class or a party, learn and use five new names.", 3)),
  (("Ask a group", "Ask a group of people a quick question.", 2),
   ("A few words", "Say a few words to a group: a toast, an announcement, a thank-you.", 4)),
], ("Join the game", "Ask a group in a park if you can join their game: football, frisbee, pétanque.", 4)))

CH.append((5, "ease", False, [
  (("Names", "Ask the name of someone you talk to today, and use it.", 2),
   ("Stay in touch", "After a good conversation, ask for their number or Instagram.", 3)),
  (("Old friend", "Message someone you haven't talked to in months.", 1),
   ("Lunch", "Ask someone you barely know (class, work, gym) to have lunch together.", 3)),
  (("Question + follow-up", "Ask someone something, then a second question about their answer.", 2),
   ("Work together", "Propose to two people to study, work or train together this week, with a day and a place.", 3)),
  (("The call", "Call someone you'd usually just text.", 2),
   ("Old friend, real plan", "Message someone you haven't seen in a while and propose a concrete plan.", 3)),
  (("Leave well", "End a conversation properly: \"Nice talking to you.\"", 2),
   ("The plan", "Propose a plan (a day, a time, a place) to someone you met recently.", 4)),
  (("Matchmaker", "Introduce two people who don't know each other.", 3),
   ("Bring someone", "Invite someone new to something you already do: a sport, a club, a party.", 4)),
  (("Old friend", "Message someone you haven't talked to in months.", 1),
   ("Host", "Organise something small (drinks, a walk, a game) and invite at least three people, one of them new.", 5)),
], ("The call", "Call someone you haven't talked to in months and suggest a plan.", 3)))

rows = []
for ch, goal, crush, days, sun, *rest in CH:
    track = rest[0] if rest else None
    tag = f"c{ch}{(goal or '')[:1]}" + ("" if not track or "," in track else track[0])
    for i, ((wt, wb, wd), (mt, mb, md)) in enumerate(days):
        day = (ch - 1) * 7 + i + 1
        base = dict(mode="story", tip=None, place=None, duo=False, tone="serious", day=day, week=ch, active=True, track=track, goal=goal)
        rows.append(dict(base, id=f"{tag}-d{day}w", title=wt, body=wb, difficulty=wd, crush=False, checkpoint=False, role="warmup", kind="ask"))
        rows.append(dict(base, id=f"{tag}-d{day}m", title=mt, body=mb, difficulty=md, crush=crush and ATTR in mb, checkpoint=(i == 6), role="main",
                         kind="talk" if TALK.search(mb) else "ask"))
    t, b, d = sun
    rows.append(dict(id=f"{tag}-sun", mode="sunday", title=t, body=b, difficulty=d, tip=None, place=None, duo=False, tone="serious",
                     crush=crush and ATTR in b, day=None, week=ch, checkpoint=False, active=True, role="main", track=track, goal=goal,
                     kind="talk" if TALK.search(b) else "ask"))

ids = [r["id"] for r in rows]
assert len(ids) == len(set(ids))

def q(v):
    if v is None: return "null"
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, int): return str(v)
    return "'" + str(v).replace("'", "''") + "'"

cols = ["id", "mode", "title", "body", "tip", "difficulty", "place", "duo", "tone", "crush", "day", "week", "checkpoint", "active", "role", "track", "goal", "kind"]
# Side quests that are conversations to keep going (not yes/no asks)
SIT_TALK = ["s-transport-all-the-way", "s-street-bench-talk", "s-class-walk-out-together", "s-transport-two-stops"]
out = ["-- 013: story paths + conversation cards (generated by tools/story.py, do not edit by hand). Safe to re-run.",
       "-- track becomes a comma list (dare,both); kind 'talk' = keep a conversation going.",
       "alter table public.cards add column if not exists goal text check (goal in ('ease', 'meet'));",
       "alter table public.cards add column if not exists kind text not null default 'ask' check (kind in ('ask', 'talk'));",
       "alter table public.cards drop constraint if exists cards_track_check;",
       "alter table public.cards add constraint cards_track_check check (track ~ '^(dare|talk|both)(,(dare|talk|both))*$');",
       "update public.cards set active = false where mode in ('story', 'sunday') and id !~ '^c[0-9]';",
       "update public.cards set kind = 'talk' where id in (" + ", ".join(f"'{i}'" for i in SIT_TALK) + ");",
       f"insert into public.cards ({', '.join(cols)}) values"]
out.append(",\n".join("  (" + ", ".join(q(r[c]) for c in cols) + ")" for r in rows))
out.append("on conflict (id) do update set " + ", ".join(f"{c} = excluded.{c}" for c in cols if c != "id") + ", updated_at = now();")
open("supabase/013_story_tracks.sql", "w", encoding="utf-8").write("\n".join(out) + "\n")
json.dump(rows, open("tools/story.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(rows), "story cards")
