// Journal (Idée 1.G): each day is a hand (a round of the card game), on a score sheet: the cards played (stamped, with points and guesses), the total,
// and that day's lines. Today's ticket sits on top with the composer.
async function renderJournal() {
  const today = Game.today();
  const entries = await q(sb.from("recaps").select("id, day, body, is_public, created_at")
    .eq("user_id", state.me.id).order("day", { ascending: false }).order("created_at", { ascending: false }));
  const publishedToday = entries.some(e => e.day === today && e.is_public);

  const text = h("textarea", { rows: 5, placeholder: "How did it go? What did you feel before, during, after?" });
  const publish = h("input", { type: "checkbox", checked: state.me.is_public && !publishedToday, disabled: publishedToday });
  const hint = h("p", { class: "hint" });
  const updateHint = () => {
    hint.textContent = publishedToday ? "You already shared an entry today. New entries stay private."
      : publish.checked ? "Your team will see it. One shared entry per day."
      : "Only you will see this entry.";
    hint.classList.toggle("hint-public", publish.checked && !publishedToday);
  };
  publish.addEventListener("change", updateHint);
  updateHint();

  const save = h("button", {
    onclick: async () => {
      const body = text.value.trim();
      if (!body) return text.focus();
      const isPublic = publish.checked && !publishedToday;
      if (isPublic && !confirm("Share this entry with your team? It's your only shared entry today.")) return;
      save.disabled = true;
      try {
        await q(sb.from("recaps").insert({ day: today, body, is_public: isPublic }));
        renderJournal();
      } catch (err) { save.disabled = false; alert(errorText(err)); }
    },
  }, isPublicLabel(publish));
  publish.addEventListener("change", () => (save.textContent = isPublicLabel(publish)));

  mount(el("view-journal"),
    pageHead("Journal"),
    firstVisitTip("journal"),
    dayTicket(today, entries.filter(e => e.day === today)),
    h("section", { class: "composer" },
      h("div", { class: "composer-head" }, h("span", { class: "eyebrow" }, "Tonight's lines")),
      text,
      h("div", { class: "composer-foot" },
        h("label", { class: "switch" }, publish, h("span", { class: "slider" }), h("span", {}, "Share with team")),
        save),
      hint),
    timeline(entries));
}

const isPublicLabel = publish => (publish.checked && !publish.disabled ? "Share" : "Save");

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
      a.prediction != null && Game.isDone(a) ? h("span", { class: "ticket-guess" }, `guessed ${a.prediction}%`) : null),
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
    played.length ? h("div", { class: "ticket-total" }, h("span", {}, "Total"), h("span", {}, fmtPts(total))) : null,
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
    .filter(d => d !== Game.today()).sort().reverse();
  if (!days.length) return h("p", { class: "muted center empty-state" }, "Your past days will show up here, one hand per day.");
  return h("section", { class: "timeline tickets" },
    h("h3", {}, "Past days"),
    days.map(day => dayTicket(day, entries.filter(e => e.day === day))));
}
