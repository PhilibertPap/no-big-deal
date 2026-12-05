// Admin: card catalogue, organised.
//  - Story: chapters in order (with path / goal variants), each day = warm-up + main side by side, then the Sunday card
//  - Side quests: grouped by place then level; filters (place, type, level, search), sort by play stats
//  - Stats per card from every player's attempts: played, yes rate, "didn't go" rate
//  - Edit in place; select several cards to hide or show them at once
// Note: re-running supabase/013 or 014 rewrites the text of the cards they contain (not their Active state).
const catalogUi = {
  tab: "situation", search: "", place: "all", type: "all", level: 0, sort: "place",
  showInactive: false, editing: null, selected: new Set(), openGroups: new Set(),
};
const CARD_TYPES = { all: "All", solo: "Solo", crush: "Attraction", duo: "With a friend", talk: "Conversation" };
const SORTS = { place: "Place & level", played: "Most played", skipped: "Most \"didn't go\"", yes: "Lowest yes rate" };
let cardStats = {};

const slugify = s => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function loadCardStats() {
  const rows = await q(sb.from("attempts").select("challenge_id, result").not("result", "is", null));
  cardStats = {};
  for (const r of rows) {
    const s = cardStats[r.challenge_id] || (cardStats[r.challenge_id] = { n: 0, yes: 0, no: 0, choked: 0 });
    s.n++;
    if (r.result === "accepted") s.yes++; else if (r.result === "rejected") s.no++; else s.choked++;
  }
}
const statOf = c => cardStats[c.id] || { n: 0, yes: 0, no: 0, choked: 0 };
const skipRate = c => { const s = statOf(c); return s.n ? s.choked / s.n : -1; };
const yesRateOf = c => { const s = statOf(c); return s.yes + s.no ? s.yes / (s.yes + s.no) : 2; };
function statLine(c) {
  const s = statOf(c);
  if (!s.n) return "not played yet";
  const went = s.yes + s.no;
  return `played ${s.n} · yes ${went ? Math.round((100 * s.yes) / went) : 0}% · didn't go ${Math.round((100 * s.choked) / s.n)}%`;
}
const flagsOf = c => [c.role === "warmup" ? "warm-up" : null, c.track ? `path ${c.track}` : null, c.goal ? `goal ${c.goal}` : null,
  c.crush ? "attraction" : null, c.duo ? "duo" : null, c.kind === "talk" ? "conversation" : null, c.checkpoint ? "chapter test" : null,
  c.active ? null : "hidden"].filter(Boolean);

// ---- edit form (all fields, new ones included)
function cardForm(card, defaults = {}) {
  const isNew = !card;
  const c = card || { mode: catalogUi.tab === "story" ? "story" : "situation", difficulty: 2, place: catalogUi.place !== "all" ? catalogUi.place : "street",
                      duo: false, crush: false, active: true, role: "main", kind: "ask", ...defaults };
  const sel = (opts, value) => h("select", {}, opts.map(([k, v]) => h("option", { value: k, selected: String(value ?? "") === String(k) }, v)));
  const f = {
    mode: sel([["situation", "Side quest"], ["story", "Story"], ["sunday", "Sunday"]], c.mode),
    title: h("input", { value: c.title || "", required: true, maxlength: 80 }),
    body: h("textarea", { rows: 3, maxlength: 500 }),
    tip: h("textarea", { rows: 2, maxlength: 400, placeholder: "Optional tip shown on the card" }),
    difficulty: sel([1, 2, 3, 4, 5].map(n => [n, `${SUITS[n].symbol} ${n}`]), c.difficulty),
    place: sel([["", "—"], ...Object.entries(PLACE_LABEL)], c.place),
    day: h("input", { type: "number", min: 1, max: 99, value: c.day ?? "" }),
    week: h("input", { type: "number", min: 1, max: 20, value: c.week ?? "" }),
    role: sel([["main", "Main"], ["warmup", "Warm-up"]], c.role || "main"),
    goal: sel([["", "Every goal"], ["meet", "meet"], ["ease", "ease"]], c.goal),
    tracks: ["dare", "talk", "both"].map(t => h("input", { type: "checkbox", value: t, checked: !c.track || c.track.split(",").includes(t) })),
    duo: h("input", { type: "checkbox", checked: !!c.duo }),
    crush: h("input", { type: "checkbox", checked: !!c.crush }),
    talk: h("input", { type: "checkbox", checked: c.kind === "talk" }),
    checkpoint: h("input", { type: "checkbox", checked: !!c.checkpoint }),
    active: h("input", { type: "checkbox", checked: c.active !== false }),
  };
  f.body.value = c.body || "";
  f.tip.value = c.tip || "";
  const msg = h("p", { class: "msg" });
  const check = (input, label) => h("label", { class: "inline small" }, input, ` ${label}`);
  const storyFields = h("div", { class: "story-fields" },
    h("div", { class: "form-grid" }, h("label", {}, "Day", f.day), h("label", {}, "Chapter", f.week), h("label", {}, "Role", f.role), h("label", {}, "Goal", f.goal)),
    h("div", { class: "row" }, h("span", { class: "small muted" }, "Paths:"), f.tracks.map(t => check(t, t)), check(f.checkpoint, "Chapter test")));
  const showStory = () => { storyFields.hidden = f.mode.value === "situation"; };
  f.mode.addEventListener("change", showStory);
  showStory();

  const save = async e => {
    e.preventDefault();
    const mode = f.mode.value;
    const tracks = f.tracks.filter(t => t.checked).map(t => t.value);
    const row = {
      mode, title: f.title.value.trim(), body: f.body.value.trim(), tip: f.tip.value.trim() || null,
      difficulty: Number(f.difficulty.value), place: f.place.value || null, duo: f.duo.checked, crush: f.crush.checked,
      kind: f.talk.checked ? "talk" : "ask", active: f.active.checked, updated_at: new Date().toISOString(),
      day: mode === "situation" ? null : f.day.value ? Number(f.day.value) : null,
      week: mode === "situation" ? null : f.week.value ? Number(f.week.value) : null,
      role: mode === "story" ? f.role.value : "main",
      goal: mode === "situation" ? null : f.goal.value || null,
      track: mode === "situation" || tracks.length === 3 || !tracks.length ? null : tracks.join(","),
      checkpoint: mode !== "situation" && f.checkpoint.checked,
    };
    if (!row.title) return (msg.textContent = "Title required.");
    if (mode === "situation" && !row.place) return (msg.textContent = "A side quest needs a place.");
    if (mode === "story" && (!row.day || !row.week)) return (msg.textContent = "A story card needs a day and a chapter.");
    if (mode === "sunday" && !row.week) return (msg.textContent = "A Sunday card needs a chapter.");
    try {
      if (isNew) {
        const tag = `c${row.week}${(row.goal || "").slice(0, 1)}${row.track && !row.track.includes(",") ? row.track[0] : ""}`;
        row.id = mode === "story" ? `${tag}-d${row.day}${row.role === "warmup" ? "w" : "m"}` : mode === "sunday" ? `${tag}-sun`
          : `q-${row.place}-${slugify(row.title)}${row.crush ? "-c" : ""}${row.duo ? "-d" : ""}`;
        if (state.cards.some(x => x.id === row.id)) row.id += `-${Date.now().toString(36).slice(-4)}`;
        await q(sb.from("cards").insert(row));
      } else {
        await q(sb.from("cards").update(row).eq("id", c.id));
      }
      state.cards = await q(sb.from("cards").select("*").order("id"));
      catalogUi.editing = null;
      renderCatalog();
    } catch (err) { msg.textContent = errorText(err); }
  };

  const del = async () => {
    if (!confirm(`Delete "${c.title}" for good? Past plays keep their title. To hide it instead, untick Active.`)) return;
    try {
      await q(sb.from("cards").delete().eq("id", c.id));
      state.cards = state.cards.filter(x => x.id !== c.id);
      catalogUi.editing = null;
      renderCatalog();
    } catch (err) { msg.textContent = errorText(err); }
  };

  return h("form", { class: "panel card-form", onsubmit: save },
    h("p", { class: "eyebrow" }, isNew ? "New card" : `Edit · ${c.id} · ${statLine(c)}`),
    h("div", { class: "form-grid" }, h("label", {}, "Type", f.mode), h("label", {}, "Level", f.difficulty), h("label", {}, "Place", f.place)),
    h("label", {}, "Title", f.title),
    h("label", {}, "Challenge", f.body),
    h("label", {}, "Tip", f.tip),
    storyFields,
    h("div", { class: "row" }, check(f.crush, "Attraction"), check(f.duo, "With a friend"), check(f.talk, "Conversation"), check(f.active, "Active")),
    msg,
    h("div", { class: "row" },
      h("button", { type: "submit" }, isNew ? "Add card" : "Save"),
      h("button", { type: "button", class: "secondary", onclick: () => { catalogUi.editing = null; renderCatalog(); } }, "Cancel"),
      isNew ? null : h("button", { type: "button", class: "danger", onclick: del }, "Delete")));
}

// ---- one card row: checkbox, level, title + text, flags, stats; tap to edit
function cardRow(c) {
  if (catalogUi.editing === c.id) return cardForm(c);
  const box = h("input", { type: "checkbox", checked: catalogUi.selected.has(c.id), "aria-label": `Select ${c.title}`,
    onclick: e => e.stopPropagation(),
    onchange: e => { e.target.checked ? catalogUi.selected.add(c.id) : catalogUi.selected.delete(c.id); renderCatalog(); } });
  const s = statOf(c);
  return h("div", { class: `cat-row${c.active ? "" : " inactive"}`, role: "button", tabindex: "0",
    onclick: () => { catalogUi.editing = c.id; renderCatalog(); },
    onkeydown: e => { if (e.key === "Enter") { catalogUi.editing = c.id; renderCatalog(); } } },
    box,
    suitBadge(c.difficulty),
    h("div", { class: "grow left cat-text" },
      h("strong", {}, c.title),
      h("span", { class: "cat-body" }, c.body),
      flagsOf(c).length ? h("span", { class: "cat-flags" }, flagsOf(c).map(x => h("i", {}, x))) : null,
      h("span", { class: `cat-stat${s.n >= 3 && s.choked / s.n >= 0.5 ? " warn" : ""}` }, statLine(c))));
}

// ---- Story: chapters, variants, days (warm-up | main), Sunday
function storyView() {
  const cards = state.cards.filter(c => (c.mode === "story" || c.mode === "sunday") && (catalogUi.showInactive || c.active) && matchesSearch(c));
  const key = c => `${c.week}|${c.goal || ""}|${c.track || ""}`;
  const groups = {};
  for (const c of cards) (groups[key(c)] = groups[key(c)] || []).push(c);
  const order = Object.keys(groups).sort((a, b) => {
    const [wa, ga, ta] = a.split("|"), [wb, gb, tb] = b.split("|");
    return Number(wa) - Number(wb) || ga.localeCompare(gb) || ta.localeCompare(tb);
  });
  if (!order.length) return h("p", { class: "muted" }, "No story card matches.");
  return order.map(k => {
    const list = groups[k];
    const [w, g, t] = k.split("|");
    const same = (state.data.chapters || []).filter(c => c.n === Number(w) && (c.goal || "") === g);
    const ch = same.find(c => c.track && c.track === t) || same.find(c => !c.track);
    const name = `Chapter ${w}${ch ? ` · ${ch.title}` : ""}`;
    const sub = [g ? `goal ${g}` : "every goal", t ? `path ${t}` : "every path"].join(" · ");
    const days = [...new Set(list.filter(c => c.day).map(c => c.day))].sort((a, b) => a - b);
    const sunday = list.filter(c => c.mode === "sunday");
    return groupBlock(`story:${k}`, name, sub, list.length, () => [
      days.map(d => {
        const warm = list.find(c => c.day === d && c.role === "warmup");
        const main = list.find(c => c.day === d && c.role !== "warmup");
        return h("div", { class: "day-pair" },
          h("p", { class: "eyebrow" }, `Day ${d}${main?.checkpoint ? " · chapter test" : ""}`),
          h("div", { class: "pair" },
            warm ? cardRow(warm) : h("p", { class: "muted small" }, "No warm-up (drawn from side quests)"),
            main ? cardRow(main) : h("p", { class: "muted small" }, "No main card")));
      }),
      sunday.length ? h("div", { class: "day-pair" }, h("p", { class: "eyebrow" }, "Sunday"), sunday.map(cardRow)) : null,
    ]);
  });
}

// ---- Side quests: filters, grouped by place then level (or a flat list when sorting by stats)
function matchesSearch(c) {
  const t = catalogUi.search.toLowerCase();
  return !t || `${c.id} ${c.title} ${c.body}`.toLowerCase().includes(t);
}
function sideFilter(c) {
  const T = catalogUi.type;
  return c.mode === "situation" && (catalogUi.showInactive || c.active) && matchesSearch(c)
    && (catalogUi.place === "all" || c.place === catalogUi.place)
    && (!catalogUi.level || c.difficulty === catalogUi.level)
    && (T === "all" || (T === "solo" && !c.duo && !c.crush) || (T === "crush" && c.crush) || (T === "duo" && c.duo) || (T === "talk" && c.kind === "talk"));
}
function sideView() {
  const cards = state.cards.filter(sideFilter);
  if (!cards.length) return h("p", { class: "muted" }, "No side quest matches.");
  if (catalogUi.sort !== "place") {
    const by = { played: c => -statOf(c).n, skipped: c => -skipRate(c), yes: c => yesRateOf(c) }[catalogUi.sort];
    return h("div", { class: "cat-list" }, [...cards].sort((a, b) => by(a) - by(b) || a.title.localeCompare(b.title)).slice(0, 200).map(cardRow));
  }
  return Object.keys(PLACE_LABEL).filter(p => cards.some(c => c.place === p)).map(p => {
    const inPlace = cards.filter(c => c.place === p);
    const sub = [1, 2, 3, 4, 5].map(d => `${SUITS[d].symbol}${inPlace.filter(c => c.difficulty === d).length}`).join("  ");
    return groupBlock(`side:${p}`, PLACE_LABEL[p], sub, inPlace.length, () =>
      [1, 2, 3, 4, 5].map(d => {
        const lvl = inPlace.filter(c => c.difficulty === d).sort((a, b) => a.title.localeCompare(b.title));
        return lvl.length ? [h("p", { class: "eyebrow cat-level" }, `Level ${d} · ${lvl.length}`), h("div", { class: "cat-list" }, lvl.map(cardRow))] : null;
      }));
  });
}

// Collapsible group; open when searching or filtering to one place
function groupBlock(id, title, sub, count, body) {
  const open = catalogUi.openGroups.has(id) || !!catalogUi.search || catalogUi.place !== "all";
  const d = h("details", { class: "cat-group", open },
    h("summary", {}, h("span", { class: "cat-group-title" }, title), h("span", { class: "muted small" }, `${count} · ${sub}`)));
  d.addEventListener("toggle", () => {
    if (d.open) { catalogUi.openGroups.add(id); if (!d.dataset.filled) { d.append(...clean([body()])); d.dataset.filled = "1"; } }
    else catalogUi.openGroups.delete(id);
  });
  if (open) { d.append(...clean([body()])); d.dataset.filled = "1"; }
  return d;
}

function chips(options, current, set) {
  return h("div", { class: "chip-row wrap-left" }, options.map(([k, label]) =>
    h("button", { class: `chip${current === k ? " active" : ""}`, onclick: () => { set(k); renderCatalog(); } }, label)));
}

function bulkBar() {
  const n = catalogUi.selected.size;
  if (!n) return null;
  const setActive = async active => {
    try {
      const ids = [...catalogUi.selected];
      await q(sb.from("cards").update({ active, updated_at: new Date().toISOString() }).in("id", ids));
      state.cards.forEach(c => { if (catalogUi.selected.has(c.id)) c.active = active; });
      catalogUi.selected.clear();
      renderCatalog();
    } catch (err) { alert(errorText(err)); }
  };
  return h("div", { class: "bulk-bar" },
    h("span", {}, `${n} selected`),
    h("button", { class: "small secondary", onclick: () => setActive(false) }, "Hide"),
    h("button", { class: "small secondary", onclick: () => setActive(true) }, "Show"),
    h("button", { class: "small link-btn", onclick: () => { catalogUi.selected.clear(); renderCatalog(); } }, "Clear"));
}

async function renderCatalog() {
  if (!Object.keys(cardStats).length) { try { await loadCardStats(); } catch (_) {} }
  const isStory = catalogUi.tab === "story";
  const search = h("input", { type: "search", placeholder: "Search title, text, id…", value: catalogUi.search });
  search.addEventListener("input", () => { catalogUi.search = search.value.trim(); clearTimeout(search.t); search.t = setTimeout(renderCatalog, 250); });
  const inactive = h("input", { type: "checkbox", checked: catalogUi.showInactive, onchange: e => { catalogUi.showInactive = e.target.checked; renderCatalog(); } });
  const count = m => state.cards.filter(c => m.includes(c.mode) && c.active).length;
  const sortSel = h("select", { "aria-label": "Sort" }, Object.entries(SORTS).map(([k, v]) => h("option", { value: k, selected: catalogUi.sort === k }, v)));
  sortSel.addEventListener("change", () => { catalogUi.sort = sortSel.value; renderCatalog(); });

  const focus = document.activeElement === el("view-catalog").querySelector('input[type="search"]');
  mount(el("view-catalog"),
    h("div", { class: "segmented cat-tabs" },
      [["story", "Story", `${count(["story", "sunday"])} cards`], ["situation", "Side quests", `${count(["situation"])} cards`]].map(([k, label, sub]) =>
        h("button", { class: catalogUi.tab === k ? "active" : "", onclick: () => { catalogUi.tab = k; catalogUi.editing = null; renderCatalog(); } },
          h("b", {}, label), h("small", {}, sub)))),
    h("div", { class: "row cat-tools" }, search,
      h("button", { class: "small", onclick: () => { catalogUi.editing = "new"; renderCatalog(); } }, "+ New card")),
    isStory ? null : [
      chips([["all", "All places"], ...Object.entries(PLACE_LABEL)], catalogUi.place, v => (catalogUi.place = v)),
      chips(Object.entries(CARD_TYPES), catalogUi.type, v => (catalogUi.type = v)),
      h("div", { class: "row between" },
        chips([[0, "All levels"], ...[1, 2, 3, 4, 5].map(d => [d, `${SUITS[d].symbol} ${d}`])], catalogUi.level, v => (catalogUi.level = v)),
        sortSel),
    ],
    h("label", { class: "inline small" }, inactive, " Show hidden cards"),
    bulkBar(),
    catalogUi.editing === "new" ? cardForm(null) : null,
    isStory ? storyView() : sideView(),
    h("p", { class: "muted small" }, "Re-running supabase/013 or 014 rewrites the text of the cards they contain (not whether they're active)."));
  if (focus) { const s = el("view-catalog").querySelector('input[type="search"]'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
}
