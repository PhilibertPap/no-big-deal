// Progress (the #journal tab): where you stand, then your past days as hands on a score sheet (cards stamped,
// rating moves, guesses, how it felt, the lines you wrote). Read only: you write on Story, after the card.
async function renderJournal() {
  const entries = (await q(sb.from("recaps").select("id, day, body, is_public, created_at")
    .eq("user_id", state.me.id).order("day", { ascending: false }).order("created_at", { ascending: false })))
    .filter(e => e.body && e.body.trim());
  mount(el("view-journal"),
    pageHead("Progress"),
    firstVisitTip("journal"),
    statTiles(),
    feelLine(),
    nervesCurve(),
    analyticsTabs(),
    readsList(),
    timeline(entries));
}

// Nerves before the card (1-5), asked now and then: the line should go down over the weeks
function nervesCurve() {
  const pts = state.attempts.filter(a => a.nerves != null).sort(Game.byTime);
  if (pts.length < 2) return null;
  const W = 320, H = 110, P = 14;
  const x = i => P + (i * (W - 2 * P)) / (pts.length - 1);
  const y = v => H - P - ((v - 1) * (H - 2 * P)) / 4;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "nerves-chart");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Nerves before the card, from ${pts[0].nerves} to ${pts[pts.length - 1].nerves} out of 5`);
  const line = document.createElementNS(ns, "polyline");
  line.setAttribute("points", pts.map((a, i) => `${x(i)},${y(a.nerves)}`).join(" "));
  line.setAttribute("class", "nerves-line");
  svg.append(line);
  pts.forEach((a, i) => {
    const c = document.createElementNS(ns, "circle");
    c.setAttribute("cx", x(i)); c.setAttribute("cy", y(a.nerves)); c.setAttribute("r", 4);
    c.setAttribute("class", "nerves-dot");
    svg.append(c);
  });
  const first = pts[0].nerves, last = pts[pts.length - 1].nerves;
  return h("section", { class: "nerves-card" },
    h("h3", {}, "Nerves before the card"),
    svg,
    h("p", { class: "muted small center" }, last < first ? `From ${first}/5 to ${last}/5. It gets easier.` : `${pts.length} check-ins · now ${last}/5`));
}

// Expectation vs reality: how often it was easier than you thought
function feelLine() {
  const felt = state.attempts.filter(a => a.feel);
  if (felt.length < 3) return null;
  const easier = felt.filter(a => a.feel === "easier").length;
  return h("p", { class: "feel-line" }, h("b", {}, `${easier} of ${felt.length}`), ` cards were easier than you thought.`);
}

// Hand number = rank of the day among the days you played
function ticketNumber(day) {
  const days = [...new Set(state.attempts.filter(a => a.result).map(a => a.day))].sort();
  const i = days.indexOf(day);
  return (i < 0 ? days.filter(d => d < day).length : i) + 1;
}

function ticketLine(a) {
  const c = cardFor(a);
  const kind = Game.isWarmup(a) ? "WARM-UP" : Game.isSit(a) ? `SIDE QUEST${c.place ? ` · ${PLACE_LABEL[c.place].toUpperCase()}` : ""}` : `TODAY'S CARD · LVL ${a.difficulty}`;
  return h("div", { class: "ticket-line" },
    h("button", { class: "ticket-what", onclick: () => showCard(a), title: "See the card" },
      h("span", { class: "ticket-kind" }, kind),
      h("b", {}, a.title),
      a.prediction != null && Game.isDone(a) ? h("span", { class: "ticket-guess" }, `guessed ${a.prediction}%`) : null,
      a.feel ? h("span", { class: "ticket-guess" }, FEEL_LABEL[a.feel]) : null),
    h("div", { class: "ticket-res" }, stampEl(a, "md"), h("span", { class: "ticket-pts" }, fmtPts(state.R.deltas[a.id] || 0))));
}

// One day as a ticket: lines, total, journal entries of that day
function dayTicket(day, entries = []) {
  const played = state.attempts.filter(a => a.day === day && a.result).sort(Game.byTime);
  const total = played.reduce((s, a) => s + (state.R.deltas[a.id] || 0), 0);
  const n = ticketNumber(day);
  return h("article", { class: `ticket${n % 2 ? "" : " tilt-r"}` },
    h("div", { class: "ticket-head" },
      h("b", {}, fmtDay(day, { weekday: "short", day: "numeric", month: "short" })),
      h("span", {}, `HAND Nº ${String(n).padStart(3, "0")}`)),
    played.length ? played.map(ticketLine) : h("p", { class: "ticket-empty" }, day === Game.today() ? "No card played yet today." : "No card played."),
    played.length > 1 ? h("div", { class: "ticket-total" }, h("span", {}, "Total"), h("span", {}, fmtPts(total))) : null,
    entries.map(e => h("div", { class: "ticket-note" },
      h("p", { class: "pre" }, e.body),
      h("span", { class: "ticket-shared" }, e.is_public ? "Shared with the team" : "Private", " · ",
        new Date(e.created_at).toLocaleTimeString("en-GB", { timeStyle: "short" })))));
}

// The card as it was that day, in a modal
function showCard(a) {
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = e => { if (e.key === "Escape") close(); };
  const overlay = h("div", { class: "overlay", onclick: e => { if (e.target === overlay || e.target.closest(".card")) close(); } },
    h("div", { class: "card-view", role: "dialog", "aria-modal": "true" },
      cardEl(cardFront({ ...cardFor(a), title: a.title, difficulty: a.difficulty }), true),
      h("p", { class: "center" }, h("span", { class: `badge badge-${a.result}` }, RESULT_LABEL[a.result]),
        h("span", { class: "muted small" }, ` ${fmtDay(a.day, { weekday: "long", day: "numeric", month: "long" })}`)),
      h("button", { class: "secondary", onclick: close }, "Close")));
  document.addEventListener("keydown", onKey);
  document.body.append(overlay);
}

// Every past day with a journal entry or a card played, newest first, as hands
function timeline(entries) {
  const days = [...new Set([...entries.map(e => e.day), ...state.attempts.filter(a => a.result).map(a => a.day)])]
    .sort().reverse();
  if (!days.length) return h("p", { class: "muted center empty-state" }, "Your days will show up here, one hand per day.");
  const list = h("div", {});
  let shown = 0;
  const more = h("button", { class: "secondary wide-btn", onclick: () => showMore() }, "Show older days");
  const showMore = () => {
    days.slice(shown, shown + 10).forEach(day => list.append(dayTicket(day, entries.filter(e => e.day === day))));
    shown += 10;
    if (shown >= days.length) more.remove();
  };
  showMore();
  return h("section", { class: "timeline tickets" }, h("h3", {}, "Your days"), list, days.length > 10 ? more : null);
}
