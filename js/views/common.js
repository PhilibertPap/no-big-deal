// Shared bits used by several views
// A no counts as much as a yes: what matters is that you asked
const RESULT_LABEL = { rejected: "No", accepted: "Yes", choked: "Didn't go" };

// Chapters for a player: matching goal and path; a path-specific chapter replaces the shared one
function chaptersFor(goal, track) {
  const g = goal || "meet", t = track || "both";
  const fits = (state.data.chapters || []).filter(c => (!c.goal || c.goal === g) && (!c.track || c.track.split(",").includes(t)));
  const byN = {};
  for (const c of fits) if (!byN[c.n] || c.track) byN[c.n] = c;
  return Object.values(byN).sort((a, b) => a.n - b.n);
}

// Rubber stamp for a played card: YES / NO (KEPT / SHORT for conversations), tilted, in the theme's ink
function stampEl(a, cls = "") {
  const talk = isTalkCard(cardFor(a));
  const text = a.result === "accepted" ? (talk ? "KEPT" : "YES") : a.result === "rejected" ? (talk ? "SHORT" : "NO") : "SKIP";
  const kind = a.result === "accepted" ? "yes" : a.result === "rejected" ? "no" : "skip";
  return h("span", { class: `stamp stamp-${kind}${cls ? " " + cls : ""}`, "aria-label": resultLabel(a) }, text);
}

// Conversation cards (kind 'talk') read differently from asks
const isTalkCard = card => card && card.kind === "talk";
const resultLabel = a => (isTalkCard(cardFor(a)) ? { accepted: "Kept going", rejected: "Died out", choked: RESULT_LABEL.choked } : RESULT_LABEL)[a.result];

// One suit per difficulty: color + symbol (the symbol keeps it readable without color)
const SUITS = {
  1: { name: "Green", symbol: "●" },
  2: { name: "Blue", symbol: "◆" },
  3: { name: "Gold", symbol: "▲" },
  4: { name: "Ruby", symbol: "■" },
  5: { name: "White", symbol: "★" },
};
const suitBadge = n => h("span", { class: `suit suit-${n}`, title: `Level ${n} · ${SUITS[n].name}` },
  h("span", { class: "suit-mark" }, SUITS[n].symbol), ` ${n}`);

// Logo: two stacked cards
// The No Big Deal logo: a card back (theme colour) and the paper card that says NO
function brandLogo() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 64 64");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "brand-logo");
  svg.innerHTML = '<rect x="8" y="14" width="30" height="42" rx="5" transform="rotate(-14 23 35)" style="fill:var(--card-back)"/>' +
    '<rect x="11.5" y="17.5" width="23" height="35" rx="3" transform="rotate(-14 23 35)" style="fill:none;stroke:var(--card-back-line);stroke-width:1.5"/>' +
    '<g transform="rotate(7 38 32)"><rect x="22" y="9" width="32" height="46" rx="5" style="fill:var(--paper);stroke:var(--paper-line)"/>' +
    '<text x="38" y="38" text-anchor="middle" style="fill:var(--stamp-no);font-family:var(--display);font-weight:var(--display-weight);font-size:15px">NO</text></g>';
  return svg;
}

function logoMark() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = '<rect x="3.5" y="5.5" width="11" height="15" rx="2" transform="rotate(-10 9 13)" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
                  '<rect x="9.5" y="3.5" width="11" height="15" rx="2" style="fill:var(--bg)" stroke="currentColor" stroke-width="1.6"/>';
  return svg;
}

// Page title at the top of a tab (coloured by the tab accent through h3/buttons below it)
const pageHead = (title, sub) => h("div", { class: "page-head" },
  h("h2", { class: "page-title" }, title), sub ? h("p", { class: "page-sub" }, sub) : null);

// Small line icons (24px grid, stroke = currentColor)
const ICONS = {
  flame: '<path d="M12 3c.8 2.9 4.5 4.6 4.5 9a4.5 4.5 0 0 1-9 0c0-1.8.8-3.1 1.8-4 .2 1.5 1 2.4 2.2 2.4C11.5 7.6 11 5.4 12 3z"/>',
  diamond: '<path d="M12 3.5l6 8.5-6 8.5-6-8.5z"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  chip: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3"/>',
  send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>',
};
function icon(name) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8"); svg.setAttribute("stroke-linejoin", "round"); svg.setAttribute("stroke-linecap", "round");
  svg.innerHTML = ICONS[name];
  return svg;
}

// Mini playing card for the card of the day, then "+n" if more cards were played
function dailySummary(dayAttempts) {
  const { card, more } = Game.dailyCard(dayAttempts);
  if (!card) return h("div", { class: "chip-card chip-empty" }, h("span", { class: "muted small" }, "No card played"));
  const d = card.difficulty;
  return h("div", { class: `chip-card suit-${d}` },
    h("span", { class: "chip-corner" }, h("b", {}, String(d)), h("span", { class: "suit-mark" }, SUITS[d].symbol)),
    h("span", { class: "chip-title" }, card.title),
    h("span", { class: `badge badge-${card.result}` }, RESULT_LABEL[card.result]),
    more ? h("span", { class: "chip-more", title: "More cards played that day" }, "…") : null);
}

// "2h ago", "Yesterday", "12 Nov"
function fmtAgo(iso) {
  const diff = (Date.now() - new Date(iso)) / 1000;
  if (diff < 60) return "now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 172800) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

// One muted colour per player (until profile photos), as in WhatsApp: avatar background and name
const HUES = [8, 30, 50, 140, 172, 198, 222, 255, 285, 325];
const hueOf = name => { let x = 0; for (const ch of name) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return HUES[x % HUES.length]; };
const avatar = (name, mine = false) => h("div", { class: `avatar-sm${mine ? " mine" : ""}`, style: `--h:${hueOf(name)}`, "aria-hidden": "true" }, name[0].toUpperCase());
const nameEl = name => h("strong", { class: "uname", style: `--h:${hueOf(name)}` }, name);

// Dealer moves: small cards arrive from a corner (once per session for each key); stamps slam down once
const dealtOnce = new Set();
const reduceMotion = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (_) { return false; } };
const DEAL_FROM = () => ({ x: window.innerWidth + 60, y: -80 });   // the dealer sits top right, off screen
function dealIn(items, from = DEAL_FROM()) {
  const fresh = items.filter(([key, e]) => e && !dealtOnce.has(key));
  fresh.forEach(([key]) => dealtOnce.add(key));
  if (!fresh.length || reduceMotion()) return;
  fresh.forEach(([, e], i) => {
    const r = e.getBoundingClientRect();
    e.style.setProperty("--dx", `${from.x - (r.left + r.width / 2)}px`);
    e.style.setProperty("--dy", `${from.y - (r.top + r.height / 2)}px`);
    e.style.setProperty("--i", i);
    e.classList.add("dealing");
    e.addEventListener("animationend", () => e.classList.remove("dealing"), { once: true });
  });
}
function slamOnce(key, e) {
  if (!e || dealtOnce.has(key)) return;
  dealtOnce.add(key);
  if (reduceMotion()) return;
  e.classList.add("slam");
  e.addEventListener("animationend", () => e.classList.remove("slam"), { once: true });
}

const tag = (isPublic, on = "Public", off = "Private") => h("span", { class: `tag${isPublic ? " tag-public" : ""}` }, isPublic ? on : off);

// ---- one popup at a time: anything that opens over the page waits until nothing else is open
const busyUI = () => !!document.querySelector(".tour, .overlay, .sheet-wrap, .chat, .streak-panel, .streak-moment");
function whenFree(fn, tries = 60) {
  if (!busyUI()) return fn();
  if (tries > 0) setTimeout(() => whenFree(fn, tries - 1), 600);
}
const markSeenKey = key => {
  try { localStorage.setItem(`${key}:${state.me.id}`, "1"); } catch (_) {}
  state.me.seen = { ...(state.me.seen || {}), [key]: true };
  q(sb.from("profiles").update({ seen: state.me.seen }).eq("id", state.me.id)).catch(err => console.warn("seen", err));
};
const seenKey = key => (state.me.seen || {})[key] || seenLocal(`${key}:${state.me.id}`);

// ---- streak: flame, week, jokers (the panel under the flame, and the moment after the story card)
const SVG_NS = "http://www.w3.org/2000/svg";
const svgIcon = (vb, inner, cls) => { const e = document.createElementNS(SVG_NS, "svg"); e.setAttribute("viewBox", vb); e.setAttribute("aria-hidden", "true"); if (cls) e.setAttribute("class", cls); e.innerHTML = inner; return e; };
// The joker's mark: a jester's cap with three bells
const JESTER = '<path opacity=".5" d="M8.6 17.5C9 11 10.6 6.4 13.6 3.6c1 4.2 1 9.1.6 13.9z"/>'
  + '<path d="M5 17.5C5.3 13.6 4.4 10.7 1.9 8.9c3.7-.2 7.1 2.3 8.5 6.6l.2 2z"/><path d="M13.2 17.5c1.2-5.2 4.2-8.2 8.4-8.6-2.4 1.8-3 4.7-2.6 8.6z"/>'
  + '<rect x="4.4" y="17" width="15.2" height="3.8" rx="1.4"/><circle cx="1.9" cy="8.7" r="1.7"/><circle cx="13.7" cy="3" r="1.7"/><circle cx="21.7" cy="8.9" r="1.7"/>';
const jesterIcon = cls => svgIcon("0 0 24 24", JESTER, `jester${cls ? ` ${cls}` : ""}`);
// A joker as a small playing card (dashed empty slot when you don't hold it). big: with corners and its name
const jokerCard = (on, big = false) => h("span", { class: `joker-card${on ? " on" : ""}${big ? " big" : ""}`, "aria-hidden": "true" },
  on && big ? h("b", { class: "jk-corner" }, "J") : null,
  jesterIcon(),
  on && big ? h("b", { class: "jk-corner jk-bottom" }, "J") : null,
  on && big ? h("span", { class: "jk-name" }, "JOKER") : null);
const jokerCards = s => h("span", { class: "jokers", title: `${s.freezes} of ${s.max} jokers` },
  Array.from({ length: s.max }, (_, i) => jokerCard(i < s.freezes)));

// The streak flame, drawn big (lit = played today)
const flameBig = (lit = true) => svgIcon("0 0 64 80",
  '<path class="fl-out" d="M32 3c4 14 21 22 21 45 0 17-9.5 29-21 29S11 65 11 48c0-10 5-17 11-21.5 0 7 3 12 8.5 13C27 28 28 14 32 3z"/>'
  + '<path class="fl-in" d="M32 39c3 8 11 12 11 21.5C43 68 38 73 32 73s-11-5-11-12.5c0-5 3-8.5 6.5-10.5.6 4 2.6 5.5 5 5.5C30.5 50.5 30.5 45 32 39z"/>',
  `flame-big${lit ? "" : " unlit"}`);

// Monday to Sunday: played (✓), covered by a joker, today, or still to come
function weekDots(s) {
  const now = Game.today(), days = Game.validatedDays(state.attempts);
  const monday = Game.addDays(now, -((new Date(`${now}T12:00`).getDay() + 6) % 7));
  return h("div", { class: "week-dots", role: "list" }, ["M", "T", "W", "T", "F", "S", "S"].map((l, i) => {
    const d = Game.addDays(monday, i);
    const done = days.has(d), joker = s.frozen.includes(d);
    const cls = done ? "done" : joker ? "joker" : d === now ? "today" : d > now ? "later" : "";
    return h("span", { role: "listitem", class: d === now ? "is-today" : "", title: `${fmtDay(d, { weekday: "long" })}${done ? ": played" : joker ? ": joker" : ""}` },
      l, h("i", { class: cls }, done ? "✓" : joker ? jesterIcon() : ""));
  }));
}

// One line that says what to do next
function streakLine(s) {
  if (s.doneToday) return "Done for today. See you tomorrow.";
  if (!s.current) return "Play today's card to start a streak.";
  return `Play today's card to make it ${s.current + 1}.`;
}

// Jokers: the cards you hold, and how far the next one is (one every 7 days of streak)
function jokerBox(s) {
  const every = state.data.streak?.joker_every || 7;
  const got = s.next ? every - s.next : every;
  return h("div", { class: "sp-jokers" },
    jokerCards(s),
    h("div", { class: "grow" },
      h("b", {}, `Jokers ${s.freezes}/${s.max}`),
      h("span", { class: "muted small block" }, "A joker covers a missed day by itself.")),
    s.next ? h("div", { class: "sp-next", title: `Next joker in ${s.next} day${s.next === 1 ? "" : "s"}` },
      h("span", { class: "sp-bar" }, Array.from({ length: every }, (_, i) => h("i", { class: i < got ? "on" : "" }))),
      h("span", { class: "muted small" }, `next in ${s.next}`)) : h("span", { class: "muted small" }, "full hand"));
}

// Tap the flame
function streakPanel() {
  const old = document.querySelector(".streak-panel");
  if (old) return old.remove();
  const s = streak();
  const more = h("p", { class: "sp-more muted small", hidden: true },
    "Your streak counts the days in a row you play your story card, yes or no. Side quests don't count. Miss a day and a joker covers it by itself. You start with one, earn one every 7 days of streak, and hold 2 at most.");
  const panel = h("div", { class: "streak-panel", role: "dialog", "aria-label": "Streak" },
    h("div", { class: "sp-hero" },
      h("div", {}, h("span", { class: "sp-num" }, String(s.current)), h("span", { class: "sp-label" }, s.current === 1 ? "day streak" : "day streak")),
      flameBig(s.doneToday)),
    h("p", { class: "sp-line" }, streakLine(s)),
    weekDots(s),
    jokerBox(s),
    h("div", { class: "row between sp-foot" },
      h("span", { class: "muted small" }, `Best: ${s.best} day${s.best === 1 ? "" : "s"}`),
      h("button", { class: "link-btn small", onclick: e => { e.stopPropagation(); more.hidden = !more.hidden; } }, "How it works")),
    more);
  const close = e => { if (!panel.contains(e.target)) { panel.remove(); document.removeEventListener("click", close); } };
  document.body.append(panel);
  setTimeout(() => document.addEventListener("click", close), 0);
}

// Next visit after a joker was spent: show it covering the missed day (once per day covered)
function jokerUsedOnce() {
  const s = streak();
  const fresh = s.frozen.filter(d => !seenKey(`joker:${d}`));
  if (!fresh.length) return;
  fresh.forEach(d => markSeenKey(`joker:${d}`));
  const day = fresh[fresh.length - 1];
  const first = !seenKey("joker-help");
  if (first) markSeenKey("joker-help");
  const flying = jokerCard(true, true); flying.classList.add("joker-fly");
  const close = () => overlay.remove();
  const overlay = h("div", { class: "overlay", onclick: e => { if (e.target === overlay) close(); } },
    h("div", { class: "modal joker-modal", role: "dialog", "aria-modal": "true" },
      flying,
      h("p", { class: "modal-title" }, fresh.length > 1 ? `${fresh.length} jokers saved your streak` : "A joker saved your streak"),
      h("p", {}, `You missed ${fmtDay(day, { weekday: "long" })}. ${fresh.length > 1 ? "Jokers" : "A joker"} covered it: your streak is still `, h("b", {}, String(s.current)), "."),
      weekDots(s),
      h("div", { class: "row center" }, jokerCards(s), h("span", { class: "small muted" }, ` ${s.freezes} / ${s.max} left`)),
      first ? h("p", { class: "muted small" }, "A joker covers a missed day by itself. You earn one every 7 days of streak, 2 at most.") : null,
      h("button", { onclick: close }, "Got it")));
  document.body.append(overlay);
  overlay.querySelector("button").focus();
}

// ---- once a day, after the story card: full screen, the flame lights up, the number turns, today gets its tick
const celebratedKey = () => `celebrated:${state.me.id}:${Game.today()}`;
function celebrateOnce(a) {
  try { if (localStorage.getItem(celebratedKey())) return; localStorage.setItem(celebratedKey(), "1"); } catch (_) { return; }
  const s = streak();
  const delta = state.R.deltas[a.id] || 0, chips = Game.chipsFor(state.attempts, a, state.data);
  const flip = h("div", { class: "flip-num", "aria-hidden": "true" }, h("div", { class: "old" }, String(Math.max(0, s.current - 1))), h("div", { class: "new" }, String(s.current)));
  const close = () => { document.removeEventListener("keydown", onKey); overlay.classList.add("closing"); setTimeout(() => overlay.remove(), reduceMotion() ? 0 : 180); };
  const onKey = e => { if (e.key === "Escape") close(); };
  const sub = s.current === 1 ? "Day one. The hardest one is done."
    : s.next === 1 ? "One more day and you earn a joker."
    : s.current === s.best && s.current > 2 ? "Your best streak so far."
    : `${s.current} days in a row of asking.`;
  const overlay = h("div", { class: "streak-moment", role: "dialog", "aria-modal": "true", "aria-label": `Streak: ${s.current} days` },
    h("div", { class: "sm-body" },
      flameBig(true),
      flip,
      h("p", { class: "sm-label" }, "day streak"),
      h("p", { class: "sm-sub" }, sub),
      weekDots(s),
      h("div", { class: "sm-gains" },
        h("span", { class: "pill" }, icon("diamond"), `${fmtNum(state.R.st.rating)} `, h("b", {}, fmtPts(delta))),
        chips ? h("span", { class: "pill" }, icon("chip"), h("b", {}, `+${chips}`), " chips") : null,
        s.freezes ? h("span", { class: "pill" }, jokerCards(s)) : null)),
    h("button", { class: "btn-go sm-go", onclick: close }, "Continue"));
  document.addEventListener("keydown", onKey);
  document.body.append(overlay);
  overlay.querySelector(".sm-go").focus();
  setTimeout(() => flip.classList.add("turned"), reduceMotion() ? 0 : 650);
}

// ---- the day's post on the team wall (one public recap per player and day)
const FEEL_LABEL = { easier: "Easier than I thought", same: "As I thought", harder: "Harder than I thought" };
let teamIdCache;
async function myTeamId() {
  if (teamIdCache === undefined) {
    const rows = await q(sb.from("team_members").select("team_id").eq("user_id", state.me.id));
    teamIdCache = rows.length ? rows[0].team_id : null;
  }
  return teamIdCache;
}
// Today's post, created empty if needed (its grey lines come from the cards of the day). Team players only.
// One request at a time per day, so two callers never create two posts.
const dayPostP = {};
function ensureDayPost(day = Game.today()) {
  if (!dayPostP[day]) dayPostP[day] = (async () => {
    if (state.me.is_admin || !(await myTeamId())) return null;
    const find = () => q(sb.from("recaps").select("id").eq("user_id", state.me.id).eq("day", day).eq("is_public", true));
    const rows = await find();
    if (rows.length) return rows[0].id;
    try { return (await q(sb.from("recaps").insert({ day, body: "", is_public: true }).select().single())).id; }
    catch (_) { return (await find())[0]?.id ?? null; }   // created meanwhile (another tab)
  })().catch(err => { delete dayPostP[day]; throw err; });
  return dayPostP[day];
}
// A written line: added to today's post (team) or kept private
async function saveLine(body, toTeam, day = Game.today()) {
  if (toTeam) {
    const id = await ensureDayPost(day);
    if (id) {
      const [post] = await q(sb.from("recaps").select("body").eq("id", id));
      return q(sb.from("recaps").update({ body: post && post.body ? `${post.body}\n${body}` : body }).eq("id", id));
    }
  }
  return q(sb.from("recaps").insert({ day, body, is_public: false }));
}
async function updateAttempt(attempt, patch) {
  const row = await q(sb.from("attempts").update(patch).eq("id", attempt.id).select().single());
  state.attempts[state.attempts.findIndex(a => a.id === row.id)] = row;
  return row;
}
