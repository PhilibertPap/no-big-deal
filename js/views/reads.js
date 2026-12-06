// Short reads: a few lines on the fear of asking, now and then (a sheet over 3/4 of the screen; close with the
// cross, a swipe down, Escape or a tap outside). One per day at most, each once per account (profiles.seen).
// They stay readable in Progress. Facts come from published studies, named under each read.
const READS = [
  { id: "ch1", when: "Chapter 1", title: "Why asking works",
    body: ["Before asking strangers for small favours (lending a phone, filling in a form, walking them to the gym), people in a Columbia study guessed how many they'd have to approach. They overestimated it by about half.",
           "The people you ask feel a quiet pressure to say yes. Saying no costs them something too.",
           "That's the whole game here: small, real asks, and you watch your guess meet reality. The fear doesn't go away because you understand it. It shrinks because you test it."],
    source: "Flynn & Lake (2008), Journal of Personality and Social Psychology" },
  { id: "first-no", when: "Your first no", title: "Your first no",
    body: ["That's it. That was the thing you were scared of.",
           "Notice what happened next: probably nothing. They moved on within seconds. A no is about the request, the moment, their day. Very rarely about you.",
           "Here it counts exactly like a yes, because the hard part, the part that changes you, is asking."] },
  { id: "first-choke", when: "First time you didn't go", title: "When you freeze",
    body: ["Heart pounding, a good excuse showing up right on time, and the moment is gone. Everyone who has tried this knows it.",
           "Walking away brings relief, and that relief is the trap: it tells your brain the danger was real.",
           "No drama. Next time make the step smaller: a shorter question, an easier person, and go within ten seconds, before the excuse finishes loading."],
    source: "Exposure research: avoidance keeps fear going (Craske et al., 2014)" },
  { id: "ch2", when: "Chapter 2", title: "Look out, not in",
    body: ["When you're nervous, your attention turns inward: how do I sound, am I red, what do I say next. That running commentary is exactly what makes you stiff.",
           "Turn it outward. Notice one thing about them: what they're holding, what they just said, how they said it. The next question comes from there.",
           "Curiosity beats preparation for not knowing what to say."],
    source: "Clark & Wells (1995), cognitive model of social anxiety" },
  { id: "ch3", when: "Chapter 3", title: "Nobody is watching that closely",
    body: ["At Cornell, students walked into a room wearing an embarrassing T-shirt. They guessed about half the room had noticed it. Barely a quarter had.",
           "Everyone lives in their own spotlight, and they're busy with theirs.",
           "That awkward second you'll replay all evening? For them it's already gone."],
    source: "Gilovich, Medvec & Savitsky (2000)" },
  { id: "ch4", when: "Chapter 4", title: "They want to talk too",
    body: ["Train commuters in Chicago guessed that only about 40% of the people around them would be willing to chat.",
           "Everyone who actually tried found the person next to them happy to talk, and they had a better ride than those who stayed silent. Introverts included.",
           "The silence on a train is mostly everyone assuming the others want silence."],
    source: "Epley & Schroeder (2014), Journal of Experimental Psychology: General" },
  { id: "ch5", when: "Chapter 5", title: "They liked you more than you think",
    body: ["After talking with someone new, people consistently underestimate how much the other person liked them and enjoyed the conversation.",
           "Researchers found it between strangers in the lab, at workshops, between new roommates, and it lasted for months.",
           "When you replay a chat and wince, remember who the harshest judge in that conversation was."],
    source: "Boothby, Cooney, Sandstrom & Clark (2018), Psychological Science" },
  { id: "ch6", when: "Chapter 6", title: "What you expected, what happened",
    body: ["Exposure doesn't work by getting used to fear. It works when what you expected and what happened don't match.",
           "That's why you get asked how it went after each card. Every 'easier than I thought' is your brain updating.",
           "Before your card today, notice what you think will happen. After, compare."],
    source: "Craske et al. (2014), inhibitory learning in exposure therapy" },
  { id: "crush", when: "First card with someone you're drawn to", title: "Same moves, louder",
    body: ["With someone you're drawn to, the same mechanics play at a higher volume: you overestimate how obvious you are and how bad a no would feel.",
           "Keep it simple and honest. A real question or a real compliment, then see how they respond. Interest isn't a debt: they owe you nothing, you owe them nothing.",
           "Their answer isn't in your hands. Asking is, and that's the part that counts."] },
  { id: "streak-back", when: "Back after a break", title: "Back at the table",
    body: ["You missed a few days. It happens to everyone who builds a habit.",
           "What matters isn't the number at the top, it's coming back while it's still easy. One card today and you're in again."] },
  { id: "ten-nos", when: "Your 10th no", title: "Ten no's",
    body: ["Ten times someone said no. Ten times you were fine.",
           "Look at your guesses next to what happened: most people expect far more no's than they get.",
           "Asking may stay a little scary. The answer usually gets much quieter."] },
];

// Now and then, when nothing above is due (every third day at most): one of these, in this order
const MORE_READS = [
  { id: "because", title: "Give a reason",
    body: ["In a classic study, someone asked to cut in line at a photocopier. With no reason, 60% let them. With \"because I'm in a rush\", 94%.",
           "With \"because I have to make copies\", which says nothing at all, still 93%.",
           "For a small ask, a reason, any honest one, opens doors. \"Could you take a photo of us, it's our last day here\" lands better than \"Could you take a photo?\"."],
    source: "Langer, Blank & Chanowitz (1978), Journal of Personality and Social Psychology" },
  { id: "reach-out", title: "They'll be glad you wrote",
    body: ["People sent a short message or a small gift to someone they had lost touch with, then guessed how it would be received.",
           "They kept underestimating it. The other person was more surprised and more touched than they thought, and the more out of the blue the message, the bigger the gap.",
           "That old friend you keep meaning to text: it won't be as weird as you think."],
    source: "Liu, Rim, Min & Min (2022), Journal of Personality and Social Psychology" },
  { id: "compliments", title: "Compliments land better than you think",
    body: ["Before giving a compliment, people guessed how the other person would feel. They expected it to be awkward and not that welcome.",
           "Then they gave it. The people complimented felt much better, and much less awkward, than predicted.",
           "Specific works best: \"good choice of book\" beats \"nice\"."],
    source: "Boothby & Bohns (2021), Personality and Social Psychology Bulletin" },
  { id: "barista", title: "The barista counts",
    body: ["Coffee-shop customers were asked either to be efficient, or to smile and have a short real exchange with the barista.",
           "The ones who talked left in a better mood and felt more connected. Thirty seconds was enough.",
           "Weak ties, the people you see without knowing them, weigh more in your day than you'd think."],
    source: "Sandstrom & Dunn (2014), Social Psychological and Personality Science" },
  { id: "deep-talk", title: "Go one question deeper",
    body: ["Strangers in a study were asked to talk about deep things (what they're grateful for, a time they cried) instead of small talk.",
           "Before, they expected it to be awkward. After, they found it less awkward, felt closer, and enjoyed it more than they'd predicted.",
           "The other person is usually as curious as you are. Ask the second question."],
    source: "Kardas, Kumar & Epley (2022), Journal of Personality and Social Psychology" },
  { id: "hurts-less", title: "It hurts less, and for less long",
    body: ["Ask people how bad a disappointment will feel and how long it will last: they almost always guess too much and too long.",
           "Once it happens, the mind gets busy making sense of it and moving on, much faster than predicted.",
           "Before your next card, picture the no. Then notice how long it actually stays with you."],
    source: "Gilbert, Pinel, Wilson, Blumberg & Wheatley (1998), Journal of Personality and Social Psychology" },
  { id: "mess", title: "Showing it is braver than it looks",
    body: ["Showing you're unsure, admitting a mistake, saying you like someone: we judge it as weak when we do it.",
           "When others do the very same thing, we see courage, and it makes us like them more.",
           "Your \"sorry, this is a bit random but…\" looks better from the outside than from the inside."],
    source: "Bruk, Scholl & Bless (2018), Journal of Personality and Social Psychology" },
  { id: "ending", title: "When to leave",
    body: ["In a study of hundreds of conversations, almost none ended when both people wanted them to. Each side guessed wrong about what the other wanted.",
           "So don't read too much into how a chat ended. An awkward goodbye isn't a verdict on the talk.",
           "Leave when you want to, with a simple \"nice talking to you\". It's fine."],
    source: "Mastroianni, Gilbert, Cooney & Wilson (2021), PNAS" },
].map(r => ({ ...r, when: "Now and then" }));

const readSeen = id => (state.me.seen || {})[`read:${id}`] || seenLocal(`read:${state.me.id}:${id}`);
const readDayKey = () => `read-day:${state.me.id}`;
const lastReadDay = () => { try { return localStorage.getItem(readDayKey()) || ""; } catch (_) { return Game.today(); } };
const readToday = () => lastReadDay() === Game.today();

// Which read is due now, if any. One a day: when several are due, the first of READS comes today and the
// others on the next days. Called from Story, queued after any other popup (whenFree).
function dueRead(S) {
  if (state.me.is_admin || readToday() || !introDone()) return null;
  try { if (sessionStorage.getItem("intro-session") === Game.today()) return null; } catch (_) {}   // the day of the intro: the intro is enough (a phone tab can stay open for days)
  const a = state.attempts, s = streak();
  const nos = a.filter(x => x.result === "rejected").length;
  const story = a.filter(x => Game.isMain(x));
  const cand = [];
  if (nos >= 10) cand.push("ten-nos");
  if (nos >= 1) cand.push("first-no");
  if (a.some(x => x.result === "choked")) cand.push("first-choke");
  if (s.best >= 3 && s.current <= 1 && story.some(Game.isDone)) cand.push("streak-back");
  if (story.some(x => cardFor(x).crush) || (S.card && S.card.crush)) cand.push("crush");
  if (S.week) cand.push(`ch${S.week}`);
  const due = READS.find(r => cand.includes(r.id) && !readSeen(r.id));
  if (due) return due;
  if (lastReadDay() > Game.addDays(Game.today(), -3)) return null;   // the "now and then" ones: every third day at most
  return MORE_READS.find(r => !readSeen(r.id)) || null;
}

function maybeRead(S) {
  const r = dueRead(S);
  if (!r || busyUI()) return;
  try { localStorage.setItem(readDayKey(), Game.today()); } catch (_) {}
  try { localStorage.setItem(`read:${state.me.id}:${r.id}`, "1"); } catch (_) {}
  state.me.seen = { ...(state.me.seen || {}), [`read:${r.id}`]: true };
  q(sb.from("profiles").update({ seen: state.me.seen }).eq("id", state.me.id)).catch(err => console.warn("seen", err));
  openRead(r);
}

// The sheet: 3/4 of the screen, paper like the cards
function openRead(r) {
  const sheet = h("div", { class: "sheet", role: "dialog", "aria-modal": "true", "aria-labelledby": "sheet-title" },
    h("div", { class: "sheet-grip", "aria-hidden": "true" }),
    h("button", { class: "sheet-x", "aria-label": "Close", onclick: () => close() }, "×"),
    h("div", { class: "sheet-body" },
      h("p", { class: "sheet-kicker" }, `A short read · ${r.when}`),
      h("h2", { id: "sheet-title" }, r.title),
      r.body.map(p => h("p", {}, p)),
      r.source ? h("p", { class: "sheet-source" }, r.source) : null));
  const wrap = h("div", { class: "sheet-wrap", onclick: e => { if (e.target === wrap) close(); } }, sheet);
  const onKey = e => { if (e.key === "Escape") close(); };
  function close() {
    document.removeEventListener("keydown", onKey);
    wrap.classList.add("closing");
    setTimeout(() => wrap.remove(), reduceMotion() ? 0 : 200);
  }
  // Swipe down to close (when the text is scrolled to the top)
  let y0 = null, dy = 0;
  const body = sheet.querySelector(".sheet-body");
  sheet.addEventListener("touchstart", e => { y0 = body.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  sheet.addEventListener("touchmove", e => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    sheet.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  sheet.addEventListener("touchend", () => {
    if (y0 == null) return;
    if (dy > 110) close(); else sheet.style.transform = "";
    y0 = null;
  });
  document.addEventListener("keydown", onKey);
  document.body.append(wrap);
  sheet.querySelector(".sheet-x").focus();
}

// Progress: the reads already opened, to read again
function readsList() {
  const seen = [...READS, ...MORE_READS].filter(r => readSeen(r.id));
  if (!seen.length) return null;
  return h("section", { class: "reads" },
    h("h3", {}, "Short reads"),
    h("div", { class: "reads-list" }, seen.map(r => h("button", { class: "read-chip", onclick: () => openRead(r) }, r.title))));
}
