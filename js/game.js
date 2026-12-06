// Pure game logic. No DOM.
//
// Two modes:
//  - story: a warm-up then the main card each day. Main cards are scripted (cards.mode = 'story', ordered by
//    day; 'sunday' variants on Sundays), filtered by the player's path (track) and goal (no crush cards for
//    'ease'). Warm-up = a scripted warm-up card for that day if any, else an easy everyday card drawn below
//    the main card's level. Attempts: mode 'story', role 'warmup' | 'main'.
//  - situation: optional cards drawn on the Play page (place, duo, tone, crush filters)
//
// Rating = an Elo (Glicko-like skill theta, shown as elo.offset + theta). One number: it is shown to the player
// and it picks the cards. A no counts like a yes (you went), "didn't go" costs a little. A card that is easy
// for you moves it a little, a hard one a lot; moves shrink as the estimate gets surer (u), so it rises fast
// then levels off, and the hardest cards cap it in practice. Warm-ups and side quests weigh half, duo a
// quarter; only the first elo.side_daily_max side quests of a day count.
//
// Chips = the weekly team ranking, capped per day so playing 50 cards is useless: story card 3, warm-up 1,
// side quests 1 each for the first 2 of the day.
//
// Day validated = the main story card done (yes or no). Side quests and warm-ups don't count for the streak.
// Jokers (streak freezes): streak.start_jokers at the start, one every streak.joker_every days of streak, freeze_max at most,
// spent automatically on a missed day.
const Game = (() => {
  const isDone = a => a.result === "accepted" || a.result === "rejected";
  const isSit = a => a.mode === "situation";
  const isWarmup = a => !isSit(a) && a.role === "warmup";
  const isMain = a => !isSit(a) && a.role !== "warmup";
  const byTime = (a, b) => a.created_at.localeCompare(b.created_at);
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const pick = list => list[Math.floor(Math.random() * list.length)];

  // ---- dates (local days, YYYY-MM-DD)
  const fmt = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const today = () => fmt(new Date());
  const parse = day => { const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (day, n) => { const d = parse(day); d.setDate(d.getDate() + n); return fmt(d); };
  const utc = day => { const [y, m, d] = day.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
  const isSunday = day => parse(day).getDay() === 0;

  // ---- validated days, streak with freezes
  function validatedDays(attempts) {
    return new Set(attempts.filter(a => isDone(a) && isMain(a)).map(a => a.day));
  }
  const validatedToday = (attempts, now = today()) => validatedDays(attempts).has(now);

  // Walks every day from the first story day to today. Every joker_every days of streak earn a joker
  // (freeze_max at most); a missed day before today spends one if the streak is alive, else the streak resets.
  // next = streak days still needed for the next joker.
  function streakInfo(attempts, cards, cfg, now = today()) {
    const days = validatedDays(attempts), every = cfg.streak.joker_every, max = cfg.streak.freeze_max;
    const first = [...days].sort()[0];
    let current = 0, best = 0, freezes = Math.min(max, cfg.streak.start_jokers || 0), frozen = [], run = 0;
    if (first) {
      for (let d = first; d <= now; d = addDays(d, 1)) {
        if (days.has(d)) {
          current++; run++;
          if (run % every === 0) freezes = Math.min(max, freezes + 1);
        } else if (d < now) {
          if (freezes > 0 && current > 0) { freezes--; frozen.push(d); }
          else { current = 0; run = 0; }
        }
        best = Math.max(best, current);
      }
    }
    return { current, best, freezes, frozen, max, next: freezes >= max ? null : every - (run % every),
             doneToday: days.has(now) };
  }

  // ---- story progression
  // profile = { track, goal, start, testing }:
  //  - cards of another path / goal are skipped (card.track = comma list; null on the card = every path / goal;
  //    no path chosen = 'both', no goal chosen = 'meet');
  //    goal 'ease' also skips crush cards
  //  - start: first chapter (cards.week) from the onboarding placement; earlier chapters are skipped
  //  - a chapter whose checkpoint card is done is passed: its other cards are skipped ("test out")
  //  - testing = a chapter number: today's card is that chapter's checkpoint (the test card)
  const forPlayer = (c, profile = {}) =>
    (!c.track || c.track.split(",").includes(profile.track || "both")) &&
    (!c.goal || c.goal === (profile.goal || "meet")) &&
    (profile.goal !== "ease" || !c.crush);

  function storyState(cards, attempts, now = today(), skipped = null, profile = {}) {
    const story = cards.filter(c => c.mode === "story" && c.active && (c.role || "main") === "main" && forPlayer(c, profile))
      .sort((a, b) => a.day - b.day);
    const done = new Set(attempts.filter(a => isMain(a) && isDone(a)).map(a => a.challenge_id));
    const passed = new Set(story.filter(c => c.checkpoint && done.has(c.id)).map(c => c.week));
    const start = profile.start || 1;
    const remaining = story.filter(c => !done.has(c.id) && c.week >= start && !passed.has(c.week));
    const doneToday = attempts.some(a => a.day === now && isMain(a) && isDone(a));
    const next = remaining[0] || null;
    const testCard = next && remaining.find(c => c.week === next.week && c.checkpoint);
    let card = null, swapped = false, testing = false;
    if (!doneToday && next) {
      if (profile.testing === next.week && testCard) { card = testCard; testing = true; }
      else if (isSunday(now)) {
        card = cards.find(c => c.mode === "sunday" && c.active && c.week === next.week && forPlayer(c, profile)) || next;
      } else if (skipped === next.id) {
        const alt = remaining.find(c => c.week === next.week && !c.checkpoint && c.id !== next.id);
        if (alt) { card = alt; swapped = true; }
        else card = next;
      } else card = next;
    }
    const canSwap = !!(card && card.mode === "story" && !card.checkpoint && !swapped && !testing && !isSunday(now) &&
      remaining.some(c => c.week === card.week && !c.checkpoint && c.id !== card.id));
    const canTest = !!(next && testCard && !testing && card && card.id !== testCard.id);
    const chapterLeft = next ? remaining.filter(c => c.week === next.week).length : 0;
    return { story, remaining, card, doneToday, swapped, canSwap, testing, canTest, chapterLeft,
             position: story.length - remaining.length + (doneToday ? 0 : 1), total: story.length,
             finished: remaining.length === 0, week: next ? next.week : null };
  }

  // Warm-up for today's main card: scripted for that day and path if any, else an easy everyday card
  // (serious, solo, no crush, out of home) one level below the main card, not among recent cards.
  function warmupFor(cards, attempts, main, cfg, profile = {}, now = today()) {
    if (!main) return null;
    const scripted = cards.filter(c => c.mode === "story" && c.active && c.role === "warmup" && c.day === main.day && forPlayer(c, profile));
    if (scripted.length) return pick(scripted);
    const cap = Math.max(1, main.difficulty - 1);
    const places = cfg.anywhere.filter(p => p !== "home");
    const recent = new Set([...attempts].sort(byTime).slice(-cfg.draw.avoid_recent).map(a => a.challenge_id));
    const todayIds = new Set(attempts.filter(a => a.day === now).map(a => a.challenge_id));
    const pool = cards.filter(c => c.mode === "situation" && c.active && c.tone === "serious" && !c.duo && !c.crush &&
      places.includes(c.place) && c.difficulty <= cap && !todayIds.has(c.id));
    const fresh = pool.filter(c => !recent.has(c.id));
    const from = fresh.length ? fresh : pool;
    if (!from.length) return null;
    const top = Math.max(...from.map(c => c.difficulty));
    return pick(from.filter(c => c.difficulty === top));
  }

  // ---- hidden skill (Glicko-like) + rating
  const Q = Math.LN10 / 400;
  const g = u => 1 / Math.sqrt(1 + (3 * Q * Q * u * u) / (Math.PI * Math.PI));
  const cardRating = (d, S) => S.card_rating_step * d + S.card_rating_offset;
  const expected = (st, d, S) => 1 / (1 + Math.pow(10, (-g(st.u) * (st.theta - cardRating(d, S))) / 400));

  const initState = cfg => ({ rating: eloOf(cfg.skill.start, cfg), theta: cfg.skill.start, u: cfg.skill.u_start, lastDay: null,
                              validated: new Set(), storyByDay: {}, sitByDay: {}, sitPlayed: {} });
  const clone = st => ({ ...st, validated: new Set(st.validated), storyByDay: { ...st.storyByDay }, sitByDay: { ...st.sitByDay }, sitPlayed: { ...st.sitPlayed } });
  const eloOf = (theta, cfg) => Math.max(cfg.elo.floor, Math.round(cfg.elo.offset + theta));

  function idle(st, day, S) {
    if (!st.lastDay || day === st.lastDay) return;
    const gap = daysBetween(st.lastDay, day) - 1;
    if (gap > 0) st.u = Math.min(S.u_start, Math.sqrt(st.u ** 2 + S.u_idle_per_day ** 2 * gap));
  }

  // How much a card counts for the rating: story 1, warm-up and side quests less, nothing past the daily cap
  function weightOf(st, a, cfg) {
    const S = cfg.skill;
    if (isSit(a)) return (st.sitPlayed[a.day] || 0) >= cfg.elo.side_daily_max ? 0 : a.duo ? S.duo_weight : S.situation_weight;
    return isWarmup(a) ? S.situation_weight : 1;
  }

  // One card resolved: moves theta (and u), returns the change of the shown rating
  function step(st, a, result, cfg) {
    const S = cfg.skill;
    idle(st, a.day, S);
    const before = st.rating;
    const weight = weightOf(st, a, cfg);
    if (weight > 0) {
      const p = expected(st, a.difficulty, S);
      const X = result === "accepted" || result === "rejected" ? 1 : 0;
      const fast = X && a.resolved_at && new Date(a.resolved_at) - new Date(a.created_at) <= S.fast_minutes * 60000;
      st.theta += S.k * (st.u / S.u_start) * weight * (fast ? S.fast_weight : 1) * (X - p);
      const surprise = Math.abs(X - p) > S.surprise && weight === 1;
      st.u = surprise ? Math.min(S.u_start, st.u * S.surprise_boost) : Math.max(S.u_min, st.u * (1 - (1 - S.u_decay) * weight));
      st.rating = eloOf(st.theta, cfg);
    }
    if (isSit(a)) st.sitPlayed[a.day] = (st.sitPlayed[a.day] || 0) + 1;
    if (result === "accepted" || result === "rejected") {
      if (isSit(a)) st.sitByDay[a.day] = (st.sitByDay[a.day] || 0) + 1;
      else if (isMain(a)) { st.storyByDay[a.day] = (st.storyByDay[a.day] || 0) + 1; st.validated.add(a.day); }
    }
    st.lastDay = a.day;
    return st.rating - before;
  }

  function replay(attempts, cfg) {
    const st = initState(cfg), deltas = {}, history = [];
    for (const a of attempts.filter(a => a.result).sort(byTime)) {
      deltas[a.id] = step(st, a, a.result, cfg);
      const last = history[history.length - 1];
      if (last && last.day === a.day) last.rating = st.rating;
      else history.push({ day: a.day, rating: st.rating });
    }
    return { st, deltas, history };
  }

  // What each answer would do to the rating, before answering
  function preview(R, attempt, cfg) {
    const out = {};
    for (const r of ["rejected", "accepted", "choked"]) out[r] = step(clone(R.st), attempt, r, cfg);
    return out;
  }

  // Side quests already played today (any answer) and whether the next one still counts
  const sidePlayedToday = (attempts, now = today()) => attempts.filter(a => isSit(a) && a.day === now && a.result).length;

  // ---- chips: weekly ranking, capped per day
  function chipsByDay(attempts, cfg) {
    const C = cfg.chips, out = {}, seen = {};
    for (const a of attempts.filter(isDone).sort(byTime)) {
      const s = seen[a.day] || (seen[a.day] = { story: false, warm: false, side: 0 });
      let n = 0;
      if (isSit(a)) { if (s.side < C.side_max) { s.side++; n = C.side; } }
      else if (isWarmup(a)) { if (!s.warm) { s.warm = true; n = C.warmup; } }
      else if (!s.story) { s.story = true; n = C.story; }
      out[a.day] = (out[a.day] || 0) + n;
    }
    return out;
  }
  const chipsSince = (attempts, cfg, from) =>
    Object.entries(chipsByDay(attempts, cfg)).reduce((s, [d, n]) => s + (d >= from ? n : 0), 0);
  // Chips the card would earn (0 past the daily cap)
  function chipsFor(attempts, attempt, cfg) {
    const C = cfg.chips, day = attempts.filter(a => a.day === attempt.day && isDone(a) && a.id !== attempt.id);
    if (isSit(attempt)) return day.filter(isSit).length < C.side_max ? C.side : 0;
    if (isWarmup(attempt)) return day.some(isWarmup) ? 0 : C.warmup;
    return day.some(isMain) ? 0 : C.story;
  }

  function comfort(st, cfg) {
    const S = cfg.skill, t = S.target_p;
    const D = st.theta - (400 * Math.log10(t / (1 - t))) / g(st.u);
    return clamp((D - S.card_rating_offset) / S.card_rating_step, 1, 5);
  }

  // ---- situation draw
  function weightedIndex(weights) {
    let r = Math.random() * weights.reduce((s, w) => s + w, 0);
    for (let i = 0; i < weights.length; i++) if ((r -= weights[i]) <= 0) return i;
    return weights.length - 1;
  }

  // opts: { places: ['any' | <place>, ...] (or place), duo (cards for two), stretch (a level above),
  //         crush: true | false | 'any' (mixed in, for the 'meet' goal) }. No more fun / serious split.
  function situationPool(cards, cfg, opts) {
    const base = cards.filter(c => c.mode === "situation" && c.active);
    const places = opts.places || [opts.place || "any"];
    const inPlace = c => places.includes(c.place) || (places.includes("any") && cfg.anywhere.includes(c.place));
    const match = c => c.duo === !!opts.duo && (opts.crush === "any" || c.crush === !!opts.crush);
    const filters = [c => inPlace(c) && match(c), match];  // relax the place only
    for (const f of filters) { const pool = base.filter(f); if (pool.length) return pool; }
    return [];
  }

  function drawSituation(cards, attempts, R, cfg, opts, now = today()) {
    const pool = situationPool(cards, cfg, opts);
    if (!pool.length) return null;
    const st = clone(R.st);
    idle(st, now, cfg.skill);
    const todayIds = new Set(attempts.filter(a => a.day === now).map(a => a.challenge_id));
    const doneIds = new Set(attempts.filter(isDone).map(a => a.challenge_id));
    // Back in the deck: cards you didn't go for, and cards left in your hand on an earlier day
    const chokedIds = new Set(attempts.filter(a => a.day !== now && isSit(a) && (a.result === "choked" || !a.result)).map(a => a.challenge_id));
    const c = comfort(st, cfg);
    const backlog = pool.filter(x => chokedIds.has(x.id) && !doneIds.has(x.id) && !todayIds.has(x.id) && Math.abs(x.difficulty - c) <= 1);
    if (backlog.length && Math.random() < cfg.draw.backlog_chance) return pick(backlog);

    // Fresh = not drawn today and not among the last N cards. Pick the level among fresh cards,
    // so a level with a single card can't come back again and again.
    const S = cfg.skill;
    const recent = new Set([...attempts].sort(byTime).slice(-cfg.draw.avoid_recent).map(a => a.challenge_id));
    const notToday = pool.filter(x => !todayIds.has(x.id));
    const fresh = notToday.filter(x => !recent.has(x.id));
    const from = fresh.length ? fresh : notToday.length ? notToday : pool;
    // Right after a "didn't go" on a side quest today: a notch easier than that card
    const lastSit = [...attempts].filter(a => isSit(a) && a.day === now && a.result).sort(byTime).pop();
    const cap = lastSit && lastSit.result === "choked" ? Math.max(1, lastSit.difficulty - 1) : 5;
    const easier = from.filter(x => x.difficulty <= cap);
    // Stretch card (one per hand): a level above your comfort level, if there is one (not right after a "didn't go")
    if (opts.stretch && cap === 5) {
      const up = Math.min(5, Math.round(c) + 1);
      const harder = from.filter(x => x.difficulty === up);
      if (harder.length && up > Math.round(c)) return pick(harder);
    }
    const levels = [...new Set((easier.length ? easier : from).map(x => x.difficulty))].sort();
    const weights = levels.map(d => Math.exp(-(((expected(st, d, S) - S.target_p) / S.target_width) ** 2)) + S.explore);
    const d = levels[weightedIndex(weights)];
    return pick(from.filter(x => x.difficulty === d));  // levels only holds allowed difficulties
  }

  // ---- collection
  function collection(attempts) {
    const out = {};
    for (const a of attempts.filter(isDone)) {
      const e = out[a.challenge_id] || (out[a.challenge_id] = { count: 0, rejected: false });
      e.count++;
      if (a.result === "rejected") e.rejected = true;
    }
    return out;
  }

  // Card of the day for summaries: the story card if any, else the first done card
  function dailyCard(dayAttempts) {
    const resolved = dayAttempts.filter(a => a.result).sort(byTime);
    const story = resolved.filter(isMain);
    const card = story.find(isDone) || resolved.find(isDone) || story[0] || resolved[0] || null;
    return { card, more: resolved.length > 1 };
  }

  return { today, addDays, daysBetween, isSunday, byTime, isDone, isSit, isWarmup, isMain, validatedDays, validatedToday, streakInfo,
           storyState, forPlayer, warmupFor, replay, preview, comfort, sidePlayedToday, chipsByDay, chipsSince, chipsFor, expected, drawSituation, situationPool, collection, dailyCard };
})();
