// Story (Idée 1): the chapter as a row of mini cards (played ones stamped YES / NO), today's two cards fanned out
// face down (warm-up first, then today's card), the card played face up, then the collected card with its stamp.
// Path = player's track and goal; Sunday variants; "Not today" swap; chapter test.
const skipKey = day => `notToday:${state.me.id}:${day}`;
const getSkip = day => { try { return localStorage.getItem(skipKey(day)); } catch (_) { return null; } };
const setSkip = (day, id) => { try { localStorage.setItem(skipKey(day), id); } catch (_) {} };
const warmKey = day => `noWarmup:${state.me.id}:${day}`;
const warmSkipped = day => { try { return !!localStorage.getItem(warmKey(day)); } catch (_) { return false; } };
const skipWarmup = day => { try { localStorage.setItem(warmKey(day), "1"); } catch (_) {} };
// "Test out": for today only, the card is the chapter's last one; done = the rest of the chapter is skipped
const testKey = day => `testOut:${state.me.id}:${day}`;
const getTest = day => { try { return Number(localStorage.getItem(testKey(day))) || null; } catch (_) { return null; } };
const setTest = (day, week) => { try { week ? localStorage.setItem(testKey(day), String(week)) : localStorage.removeItem(testKey(day)); } catch (_) {} };
const profileOf = (now = Game.today()) => ({ track: state.me.track, goal: state.me.goal, start: state.me.intake?.start, testing: getTest(now) });

const chapterInfo = n => chaptersFor(state.me.goal, state.me.track).find(c => c.n === n);
const slotLabel = text => h("p", { class: "eyebrow slot-label" }, text);

// The chapter's days as mini cards: played = stamped, today = card back, later = empty slot
function chapterStrip(S, now, week) {
  const cards = S.story.filter(c => c.week === week).sort((a, b) => a.day - b.day);
  const todayIds = new Set(state.attempts.filter(a => a.day === now && Game.isMain(a)).map(a => a.challenge_id));
  if (S.card) todayIds.add(S.card.id);
  return h("div", { class: "chapter-strip", role: "list", "aria-label": `Chapter ${week}` }, cards.map(c => {
    const plays = state.attempts.filter(a => a.challenge_id === c.id && Game.isMain(a) && Game.isDone(a)).sort(Game.byTime);
    const last = plays[plays.length - 1];
    const today = todayIds.has(c.id);
    if (last) return h("div", { class: `ch-slot played${today ? " today" : ""}`, role: "listitem", title: `Day ${c.day} · ${c.title}` }, stampEl(last, "sm"));
    if (today) return h("div", { class: "ch-slot today back", role: "listitem", title: "Today" });
    return h("div", { class: "ch-slot", role: "listitem" });
  }));
}

function storyHeader(S, now, started) {
  if (S.finished) return h("div", { class: "story-head" }, h("p", { class: "eyebrow" }, "PATH DONE"), h("h1", { class: "story-day" }, "Free play"));
  const doneCard = S.doneToday && state.cards.find(c => c.id === state.attempts.find(a => a.day === now && Game.isMain(a) && Game.isDone(a))?.challenge_id);
  const week = doneCard?.week || S.week;
  const chTotal = S.story.filter(c => c.week === week).length;
  const left = S.remaining.filter(c => c.week === week).length;
  const advanced = S.doneToday && doneCard && S.story.some(c => c.id === doneCard.id);   // a Sunday card doesn't move you along
  const dayIn = Math.max(1, Math.min(chTotal, chTotal - left + (advanced ? 0 : 1)));
  const ch = chapterInfo(week);
  const intro = ch && h("details", { class: "chapter-intro", open: dayIn === 1 && !S.doneToday }, h("summary", {}, "About this chapter"), h("p", {}, ch.intro));
  const test = S.canTest && !started && !Game.isSunday(now)
    ? h("button", { class: "link-btn", onclick: () => { setTest(now, S.week); renderToday(); } }, "Already easy for you? Take the chapter test")
    : null;
  return h("div", { class: "story-head" },
    h("p", { class: "eyebrow" }, `CHAPTER ${week}${ch ? ` · ${ch.title.toUpperCase()}` : ""}`),
    h("div", { class: "row between story-title" },
      h("h1", { class: "story-day" }, `Day ${dayIn}`, h("span", { class: "story-of" }, ` / ${chTotal}`)),
      Game.isSunday(now) ? h("span", { class: "tag tag-public" }, "Sunday card") : null),
    chapterStrip(S, now, week),
    intro,
    test ? h("p", { class: "center" }, test) : null);
}

function statusLine(now) {
  const todays = state.attempts.filter(a => a.day === now && a.result);
  if (todays.some(a => a.result === "choked" && Game.isMain(a)) && !Game.validatedToday(state.attempts, now))
    return h("p", { class: "status" }, "Didn't go. The card is still yours today — try again.");
  return null;
}

// After the scripted path: a fresh card every day, drawn around your level
function season2Card() {
  return Game.drawSituation(state.cards, state.attempts, state.R, state.data,
    { places: ["any"], duo: false, crush: state.me.goal !== "ease" && Math.random() < 0.35 });
}

// Small played card with its stamp (warm-up done, next to today's card)
const miniPlayed = (a, label) => h("div", { class: "mini-played", title: `${label} · ${a.title}` },
  h("div", { class: `mini-paper suit-${a.difficulty}` }, h("i", {}), stampEl(a, "sm")),
  h("span", { class: "muted small" }, label));

// Today's cards, face down, fanned out: tap the warm-up (first) or today's card
// ---- nerves 1-5 before flipping today's card, about one story day in five (never with the % guess)
const nervesKey = day => `nerves:${state.me.id}:${day}`;
function nervesDay(now) {
  const days = Game.validatedDays(state.attempts);
  if (days.has(now) || days.size < 3) return false;
  return days.size % 5 === 3;
}
const NERVES = ["Calm", "A bit", "Nervous", "Very", "Terrified"];
function nervesBox(now) {
  let v = null;
  try { v = Number(localStorage.getItem(nervesKey(now))) || null; } catch (_) {}
  const box = h("section", { class: "nerves-box" });
  const draw = () => mount(box,
    h("p", { class: "nerves-q" }, "Before you flip it: how nervous are you?"),
    h("div", { class: "nerves-row", role: "group", "aria-label": "Nerves from 1 to 5" }, NERVES.map((label, i) =>
      h("button", { class: `nerve${v === i + 1 ? " on" : ""}`, "aria-pressed": String(v === i + 1),
        onclick: () => { v = i + 1; try { localStorage.setItem(nervesKey(now), String(v)); } catch (_) {} draw(); } },
        h("b", {}, String(i + 1)), h("span", {}, label)))));
  draw();
  return box;
}

function handFan(now, S, withWarmup, triedToday) {
  const drawMain = async () => {
    if (withWarmup) skipWarmup(now);
    const card = S.finished ? season2Card() : S.card;
    if (!card) return;
    let nerves = null;
    try { nerves = Number(localStorage.getItem(nervesKey(now))) || null; } catch (_) {}
    dealSoon((await createAttempt(card, "story", false, "main", nerves ? { nerves } : {})).id);
    renderToday();
  };
  const drawWarm = async () => {
    const main = S.finished ? { difficulty: 3, day: null } : S.card;
    const card = Game.warmupFor(state.cards, state.attempts, main, state.data, profileOf(now), now);
    if (!card) { skipWarmup(now); return renderToday(); }
    dealSoon((await createAttempt(card, "story", false, "warmup")).id);
    renderToday();
  };
  const tap = fn => async e => {
    e.currentTarget.disabled = true;
    try { await fn(); } catch (err) { alert(errorText(err)); renderToday(); }
  };
  const mainLabel = triedToday ? "Try again" : S.testing ? "Chapter test" : "Today's card";
  return [
    !withWarmup && !triedToday && nervesDay(now) ? nervesBox(now) : null,
    // With a warm-up: the warm-up is the big card in front, today's card waits behind (not clickable yet)
    h("div", { class: `story-fan${withWarmup ? "" : " single"}` },
      withWarmup ? h("div", { class: "fan-card fan-waiting", "aria-hidden": "true" },
        h("span", { class: "fan-back alt" }, logoMark(), h("b", {}, mainLabel), h("small", {}, "after the warm-up"))) : null,
      withWarmup ? h("button", { class: "fan-card fan-front", onclick: tap(drawWarm), "aria-label": "Flip the warm-up" },
        h("span", { class: "fan-back" }, logoMark(), h("b", {}, "Warm-up")))
        : h("button", { class: "fan-card fan-front", onclick: tap(drawMain), "aria-label": `Flip ${mainLabel.toLowerCase()}` },
        h("span", { class: "fan-back" }, logoMark(), h("b", {}, mainLabel)))),
    h("p", { class: "center fan-caption" },
      withWarmup ? [h("b", {}, "Warm-up first"), ", then today's card."] : S.testing ? "Do it and you skip to the next chapter." : "Your card for today.",
      Game.validatedDays(state.attempts).size < 3 ? [h("br"), h("span", { class: "muted small" }, withWarmup ? "Tap the warm-up to flip it." : "Tap the card to flip it.")] : null),
    withWarmup ? h("p", { class: "center" }, h("button", { class: "link-btn", onclick: () => { skipWarmup(now); renderToday(); } }, "Skip the warm-up")) : null,
    S.testing && !triedToday ? h("p", { class: "center" }, h("button", { class: "link-btn", onclick: () => { setTest(now, null); renderToday(); } }, "Cancel the test")) : null,
  ];
}

// "How did it go?" in one tap (expectation vs reality), then an optional line for the day
function feelBox(a) {
  const box = h("section", { class: "feel-box" });
  const draw = async () => {
    if (!a.feel) {
      return mount(box, h("p", { class: "feel-q" }, "How did it go?"),
        h("div", { class: "feel-row" }, Object.entries(FEEL_LABEL).map(([k, label]) => h("button", { class: "secondary small",
          onclick: async e => { e.currentTarget.disabled = true; try { a = await updateAttempt(a, { feel: k }); } catch (err) { alert(errorText(err)); } draw(); } },
          label.replace(" than I thought", "").replace("As I thought", "As expected")))));
    }
    // Writing is in plain sight: a message box like a chat, its button lights up once you type
    const team = await myTeamId().catch(() => null);
    const text = h("textarea", { rows: 2, maxlength: 1000, class: "write-box",
      placeholder: team ? "Tell your team how it went…" : "A few words on how it went…", "aria-label": "Your message" });
    const toTeam = h("input", { type: "checkbox", checked: !!team, disabled: !team });
    const msg = h("p", { class: "muted small write-msg" });
    const send = h("button", { class: "write-send", disabled: true, onclick: async () => {
      const body = text.value.trim();
      if (!body) return text.focus();
      send.disabled = true;
      try { await saveLine(body, toTeam.checked); text.value = ""; msg.textContent = toTeam.checked ? "Posted on the team wall." : "Saved, only you can see it."; }
      catch (err) { alert(errorText(err)); send.disabled = false; }
    } }, team ? "Post" : "Save");
    text.addEventListener("input", () => {
      send.disabled = !text.value.trim();
      text.style.height = "auto"; text.style.height = `${Math.min(text.scrollHeight, 180)}px`;
    });
    toTeam.addEventListener("change", () => { send.textContent = toTeam.checked ? "Post" : "Save"; });
    mount(box,
      h("p", { class: "feel-done" }, FEEL_LABEL[a.feel], "."),
      h("p", { class: "write-q" }, team ? "Write it on the wall" : "Write it down"),
      h("div", { class: "write-row" }, text, send),
      team ? h("label", { class: "switch write-share" }, toTeam, h("span", { class: "slider" }), h("span", {}, "Share with the team")) : null,
      msg);
  };
  draw();
  return box;
}

// ---- "when?" once today's card is face up (implementation intentions: a plan makes you go).
// One tap and the question goes away; the plan shows next to "TODAY'S CARD" and a tap there changes it.
const PLAN_WHEN = ["Now", "Lunch", "After class", "After work", "Tonight"];
const planSkipKey = id => `planskip:${state.me.id}:${id}`;
const planSkipped = a => { try { return !!localStorage.getItem(planSkipKey(a.id)); } catch (_) { return false; } };
let planOpen = false;   // reopened from the label
function planBox(a) {
  if ((a.plan || planSkipped(a)) && !planOpen) return null;
  const pickWhen = async w => {
    planOpen = false;
    try { await updateAttempt(a, { plan: w }); } catch (err) { alert(errorText(err)); }
    renderToday();
  };
  return h("section", { class: "plan-box" },
    h("div", { class: "row between" },
      h("p", { class: "plan-q" }, "When will you do it?"),
      h("button", { class: "link-btn small", onclick: () => { planOpen = false; try { localStorage.setItem(planSkipKey(a.id), "1"); } catch (_) {} renderToday(); } }, "Skip")),
    h("div", { class: "plan-row" }, PLAN_WHEN.map(w => h("button", { class: `chip${a.plan === w ? " active" : ""}`, onclick: () => pickWhen(w) }, w))));
}
// "TODAY'S CARD · TONIGHT": the plan, tappable to change it
const planTag = a => a.plan && !planOpen
  ? h("button", { class: "plan-tag", onclick: () => { planOpen = true; renderToday(); }, "aria-label": `Planned: ${a.plan}. Change` }, a.plan)
  : null;

// Today's card is done: the gain, the card with its stamp, guess vs result, deck count
function collectedView(a) {
  const delta = state.R.deltas[a.id] || 0;
  const chips = Game.chipsFor(state.attempts, a, state.data);
  const s = streak();
  const talk = isTalkCard(cardFor(a));
  const said = a.result === "accepted" ? (talk ? "It kept going." : "They said yes.") : (talk ? "It died out." : "They said no.");
  const nos = state.attempts.filter(x => x.result === "rejected").length;
  const next = nextMilestone(nos);
  const ord = n => `${n}${[, "st", "nd", "rd"][(n % 100 >> 3 ^ 1) && n % 10] || "th"}`;
  const col = Game.collection(state.attempts);
  const pool = state.cards.filter(c => c.active && (c.mode === "situation" || Game.forPlayer(c, state.me)));
  const owned = pool.filter(c => col[c.id]).length;
  return h("section", { class: "collected-view" },
    h("p", { class: "big-delta" }, fmtPts(delta)),
    h("p", { class: "muted center" }, `Rating ${fmtNum(state.R.st.rating)} · ${s.current} day${s.current === 1 ? "" : "s"} in a row`,
      chips ? ` · +${chips} chips` : ""),
    h("div", { class: "collected-card" }, cardEl(cardFront(cardFor(a)), true), h("div", { class: "collected-stamp" }, stampEl(a))),
    h("div", { class: "recap-box" },
      h("p", {}, a.prediction != null ? ["You gave it ", h("b", {}, `${a.prediction}%`), `. ${said}`] : said),
      a.result === "rejected"
        ? h("p", { class: "muted" }, `A no counts as much as a yes: you asked. That's your ${ord(nos)} no${next ? `, next milestone at ${next}` : ""}.`)
        : h("p", { class: "muted" }, `Yes rate when you ask: ${yesRate(state.attempts)}.`)),
    feelBox(a),
    h("p", { class: "muted center small" }, `Added to your deck · ${owned} / ${pool.length}`),
    h("a", { class: "button-link wide", href: "#play" }, "Want more? Side quests"));
}

const postedDay = new Set();
async function renderToday() {
  const now = Game.today();
  const S = Game.storyState(state.cards, state.attempts, now, getSkip(now), profileOf(now));
  const mainToday = state.attempts.filter(a => a.day === now && Game.isMain(a));
  const pending = mainToday.find(a => !a.result);
  const doneStory = mainToday.filter(Game.isDone);
  const triedToday = mainToday.some(a => a.result === "choked");
  const warm = state.attempts.filter(a => a.day === now && Game.isWarmup(a));
  const warmPending = warm.find(a => !a.result);
  const warmPlayed = warm.find(a => a.result);
  const canWarm = !warmPlayed && !warmSkipped(now) && !mainToday.length && (S.card || S.finished);

  let main;
  if (doneStory.length) main = collectedView(doneStory[doneStory.length - 1]);
  else if (warmPending) {
    main = [slotLabel("WARM-UP · DO IT RIGHT BEFORE TODAY'S CARD"),
      faceUpCard(warmPending, renderToday, h("button", {
        class: "link-btn", onclick: async () => { skipWarmup(now); await deleteAttempt(warmPending); renderToday(); },
      }, "Skip the warm-up"))];
  } else if (pending) {
    const extra = S.canSwap && pending.challenge_id === S.card?.id
      ? h("button", { class: "link-btn", onclick: async () => { setSkip(now, pending.challenge_id); await deleteAttempt(pending); renderToday(); } },
          "Not today — swap with the next card of the week")
      : null;
    const isTest = S.testing && pending.challenge_id === S.card?.id;
    main = [
      h("div", { class: "row between slot-row" },
        h("div", { class: "row slot-plan" }, slotLabel(isTest ? "CHAPTER TEST · DO IT AND YOU SKIP AHEAD" : "TODAY'S CARD"), planTag(pending)),
        warmPlayed ? miniPlayed(warmPlayed, "Warm-up") : null),
      planBox(pending),
      faceUpCard(pending, renderToday, extra)];
  } else if (S.card || S.finished) {
    main = [warmPlayed ? h("div", { class: "row center" }, miniPlayed(warmPlayed, "Warm-up done")) : null, handFan(now, S, canWarm, triedToday)];
  } else main = h("p", { class: "muted center" }, "No card today.");

  mount(el("view-today"),
    state.me.track && state.me.goal && state.me.intake?.easy ? null : pathPanel(),
    storyHeader(S, now, mainToday.length > 0),
    doneStory.length ? null : statusLine(now),
    main);
  const v = el("view-today");
  dealIn([[`fan:${now}:${canWarm}:main`, v.querySelector(".fan-waiting") || v.querySelector(".fan-front")],
          [`fan:${now}:${canWarm}:front`, v.querySelector(".fan-waiting") ? v.querySelector(".fan-front") : null]]);
  const last = doneStory[doneStory.length - 1];
  if (last) { slamOnce(`stamp:${last.id}`, v.querySelector(".collected-stamp .stamp")); slamOnce(`slot:${last.id}`, v.querySelector(".ch-slot.today .stamp")); }
  if (warmPlayed) slamOnce(`stamp:${warmPlayed.id}`, v.querySelector(".mini-played .stamp"));
  // A short read now and then, after the day's celebration if there is one
  const onStory = () => document.body.dataset.tab === "today";
  setTimeout(() => whenFree(() => { if (onStory()) jokerUsedOnce(); }), 700);
  setTimeout(() => whenFree(() => { if (onStory()) maybeRead(S); }), 1600);
  if (last && Game.isDone(last) && last.day === now) {
    setTimeout(() => whenFree(() => celebrateOnce(last)), reduceMotion() ? 0 : 900);
    if (!postedDay.has(now)) { postedDay.add(now); ensureDayPost(now).catch(() => {}); }   // the day's post on the team wall
  }
}
