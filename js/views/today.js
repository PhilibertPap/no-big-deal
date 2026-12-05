// Today: a warm-up (easy, right before), then the story card of the day (scripted path for the player's
// track and goal, Sunday variants, "Not today" swap)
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

const chapterInfo = n => (state.data.chapters || []).find(c => c.n === n && (!c.goal || c.goal === (state.me.goal || "meet")));

// Chapter title, day in the chapter, overall progress, chapter intro (open on its first day), test-out link
function storyHeader(S, now, started) {
  if (S.finished) return h("div", { class: "story-head" }, h("span", { class: "story-day" }, "Free play"));
  const doneCard = S.doneToday && state.cards.find(c => c.id === state.attempts.find(a => a.day === now && Game.isMain(a) && Game.isDone(a))?.challenge_id);
  const week = doneCard?.week || S.week;
  const chTotal = S.story.filter(c => c.week === week).length;
  const left = S.remaining.filter(c => c.week === week).length;
  const dayIn = Math.max(1, Math.min(chTotal, chTotal - left + (S.doneToday ? 0 : 1)));
  const ch = chapterInfo(week);
  const pct = Math.round((100 * (S.total - S.remaining.length)) / Math.max(1, S.total));
  const intro = ch && h("details", { class: "chapter-intro", open: dayIn === 1 && !S.doneToday }, h("summary", {}, "About this chapter"), h("p", {}, ch.intro));
  const test = S.canTest && !started && !Game.isSunday(now)
    ? h("button", { class: "link-btn", onclick: () => { setTest(now, S.week); renderToday(); } }, "Already easy for you? Take the chapter test")
    : null;
  return h("div", { class: "story-head" },
    h("p", { class: "eyebrow" }, `Chapter ${week}${ch ? ` · ${ch.title}` : ""}`),
    h("div", { class: "row between" },
      h("span", { class: "story-day" }, `Day ${dayIn}`),
      Game.isSunday(now) ? h("span", { class: "tag tag-public" }, "Sunday card") : h("span", { class: "eyebrow" }, `of ${chTotal}`)),
    h("div", { class: "progress", title: `${pct}% of the path` }, h("i", { style: `width:${pct}%` })),
    intro,
    test ? h("p", { class: "center" }, test) : null);
}

function statusLine(now) {
  const todays = state.attempts.filter(a => a.day === now && a.result);
  if (Game.validatedToday(state.attempts, now)) return h("p", { class: "status ok" }, `Day validated. Streak ${streak().current}.`);
  if (todays.some(a => a.result === "choked" && Game.isMain(a))) return h("p", { class: "status" }, "Didn't go. The card is still yours today — try again.");
  return null;
}

function collectedCard(attempt) {
  const d = attempt.difficulty;
  return h("div", { class: "card is-up collected" }, h("div", { class: "card-inner" },
    h("div", { class: `card-face card-front suit-${d}${attempt.result === "rejected" ? " shine" : ""}` },
      cardBand(d, null),
      corner(d, "tl"),
      h("div", { class: "card-main center" },
        h("h2", {}, attempt.title),
        h("p", { class: "card-result" }, RESULT_LABEL[attempt.result])),
      corner(d, "br"))));
}

// After the scripted path: a fresh card every day, drawn around your level
function season2Card() {
  return Game.drawSituation(state.cards, state.attempts, state.R, state.data,
    { place: "any", duo: false, crush: state.me.goal !== "ease" && Math.random() < 0.35, tone: "serious" });
}

const slotLabel = text => h("p", { class: "eyebrow center slot-label" }, text);

// Warm-up block, or null when it's done, skipped, or there's nothing to warm up for
function warmupBlock(now, S, mainStarted) {
  const warm = state.attempts.filter(a => a.day === now && Game.isWarmup(a));
  const pending = warm.find(a => !a.result);
  const skip = h("button", {
    class: "link-btn",
    onclick: async () => { skipWarmup(now); if (pending) await deleteAttempt(pending); renderToday(); },
  }, "Skip the warm-up");
  if (pending) return [slotLabel("Warm-up · do it right before today's card"), faceUpCard(pending, renderToday, skip)];
  if (warm.some(a => a.result) || warmSkipped(now) || mainStarted || S.doneToday || (!S.card && !S.finished)) return null;
  return [
    slotLabel("Warm-up · something easy, right before today's card"),
    faceDownCard("Tap to reveal the warm-up", async () => {
      const main = S.finished ? { difficulty: 3, day: null } : S.card;
      const card = Game.warmupFor(state.cards, state.attempts, main, state.data, profileOf(), now);
      if (!card) { skipWarmup(now); renderToday(); return null; }
      await createAttempt(card, "story", false, "warmup");
      return card;
    }, renderToday),
    h("p", { class: "center" }, skip),
  ];
}

async function renderToday() {
  const now = Game.today();
  const S = Game.storyState(state.cards, state.attempts, now, getSkip(now), profileOf(now));
  const mainToday = state.attempts.filter(a => a.day === now && Game.isMain(a));
  const pending = mainToday.find(a => !a.result);
  const doneStory = mainToday.filter(Game.isDone);
  const triedToday = mainToday.some(a => a.result === "choked");
  const warmup = warmupBlock(now, S, mainToday.length > 0);

  let main;
  if (warmup) main = warmup;
  else if (pending) {
    const extra = S.canSwap && pending.challenge_id === S.card?.id
      ? h("button", {
          class: "link-btn",
          onclick: async () => { setSkip(now, pending.challenge_id); await deleteAttempt(pending); renderToday(); },
        }, "Not today — swap with the next card of the week")
      : null;
    const isTest = S.testing && pending.challenge_id === S.card?.id;
    main = [slotLabel(isTest ? "Chapter test · do it and you skip to the next chapter" : "Today's card"), faceUpCard(pending, renderToday, extra)];
  } else if (doneStory.length) {
    main = [
      collectedCard(doneStory[0]),
      h("p", { class: "muted center" }, "Today's card is collected. See you tomorrow."),
      h("p", { class: "center" }, h("a", { class: "button-link", href: "#play" }, "Want more? Side quests →")),
    ];
  } else {
    const label = triedToday ? "Tap to try again" : S.testing ? "Tap to reveal the chapter test" : "Tap to reveal today's card";
    const cancel = S.testing && !triedToday
      ? h("p", { class: "center" }, h("button", { class: "link-btn", onclick: () => { setTest(now, null); renderToday(); } }, "Cancel the test"))
      : null;
    main = [slotLabel(S.testing ? "Chapter test · do it and you skip to the next chapter" : "Today's card"), faceDownCard(label, async () => {
      const card = S.finished ? season2Card() : S.card;
      if (!card) return null;
      await createAttempt(card, "story");
      return card;
    }, renderToday), cancel];
  }

  mount(el("view-today"),
    state.me.track && state.me.goal && state.me.intake?.easy ? null : pathPanel(),
    statTiles(),
    storyHeader(S, now, mainToday.length > 0),
    statusLine(now),
    main,
    resultList(state.attempts.filter(a => a.day === now && !Game.isSit(a))),
    analyticsTabs());
}
