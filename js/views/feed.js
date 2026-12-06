// Shared journal entries as posts, with reactions and collapsible replies.
// Players see their team's entries (RLS), the admin sees every shared entry.
// Reactions, like WhatsApp: hold a post or a message (right-click on a computer), pick one. One per person.
const EMOJI = { thumbs: "👍", heart: "❤️", laugh: "😂", wow: "😮", strong: "💪", fire: "🔥" };
const KINDS = Object.keys(EMOJI);

const rerender = () => route();

async function feedPosts(emptyText) {
  const entries = await q(sb.from("recaps")
    .select("id, day, body, user_id, created_at, author:profiles!recaps_user_id_fkey(username), reactions(kind, user_id), replies(id, body, created_at, author:profiles!replies_user_id_fkey(username))")
    .eq("is_public", true)
    .order("day", { ascending: false }).order("created_at", { ascending: false }).limit(50));

  const team = state.me.is_admin ? null : await myTeamId().catch(() => null);
  const duels = team ? await loadDuels() : [];
  const bar = team ? duelBar(duels) : null;
  if (!entries.length && !duels.length) return h("div", { class: "feed" }, bar, h("p", { class: "muted center empty-state" }, emptyText));

  const userIds = [...new Set(entries.map(e => e.user_id))];
  const days = [...new Set(entries.map(e => e.day))];
  const attempts = entries.length ? await q(sb.from("attempts").select("user_id, day, challenge_id, title, difficulty, result, mode, role, feel, shared, created_at")
    .in("user_id", userIds).in("day", days).not("result", "is", null)) : [];
  const duelAtts = duels.length ? await q(sb.from("attempts").select("id, user_id, duel_id, result, difficulty, challenge_id, mode")
    .in("duel_id", duels.map(d => d.id))) : [];

  const items = [
    ...entries.map(e => ({ at: e.created_at, make: () => post(e, attempts.filter(a => a.user_id === e.user_id && a.day === e.day)) })),
    ...duels.map(d => ({ at: d.created_at, make: () => duelItem(d, duelAtts) })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return h("div", { class: "feed" }, bar, items.map(i => i.make()));
}

// ---- duels: a side quest put on the wall; the first teammate who takes it within 24 h gets the same card
const DUEL_HOURS = 24;
const loadDuels = () => q(sb.from("duels")
  .select("id, team_id, from_user, challenge_id, place, title, difficulty, accepted_by, accepted_at, created_at, challenger:profiles!duels_from_user_fkey(username), taker:profiles!duels_accepted_by_fkey(username), replies(id, body, created_at, author:profiles!replies_user_id_fkey(username))")
  .gte("created_at", new Date(Date.now() - 7 * 864e5).toISOString())
  .order("created_at", { ascending: false }));
const duelLeft = d => DUEL_HOURS - (Date.now() - new Date(d.created_at)) / 36e5;
const duelOpen = d => !d.accepted_by && duelLeft(d) > 0;

function duelBar(duels) {
  const mineOpen = duels.some(d => d.from_user === state.me.id && duelOpen(d));
  return h("div", { class: "duel-bar" },
    h("button", { class: "secondary small", disabled: mineOpen, onclick: duelSheet }, "Challenge the team"),
    h("span", { class: "muted small" }, mineOpen ? "Your duel is open." : "Same card for two, face down until taken."));
}

// The duel's card stays face down until a teammate takes it (nobody sees it before, not even the challenger)
function duelCard(d) {
  if (!d.accepted_by) return h("div", { class: "post-card post-card-back", title: "Face down until someone takes the duel" },
    h("span", { class: "post-card-more" }, "DUEL"), logoMark());
  const lvl = d.difficulty;
  return h("div", { class: `post-card suit-${lvl}`, title: d.title },
    h("i", { class: "mini-band" }),
    h("span", { class: "post-card-corner" }, `${lvl} ${SUITS[lvl].symbol}`),
    h("span", { class: "post-card-title" }, d.title),
    h("span", { class: "post-card-more" }, "DUEL"));
}

function duelPlayers(d, atts) {
  const players = [[d.from_user, d.challenger.username]];
  if (d.accepted_by) players.push([d.accepted_by, d.taker ? d.taker.username : "?"]);
  return h("div", { class: "duel-players" }, players.map(([uid, name]) => {
    const a = atts.find(x => x.duel_id === d.id && x.user_id === uid);
    return h("div", { class: "duel-player" }, avatar(name, uid === state.me.id), nameEl(name),
      a && a.result ? stampEl(a, "sm") : h("span", { class: "muted small" }, "to play"));
  }));
}

function duelItem(d, atts) {
  const mine = d.from_user === state.me.id;
  const left = duelLeft(d);
  const where = PLACE_LABEL[d.place] || "Side quest";
  const replies = [...(d.replies || [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const last = replies[replies.length - 1];
  const accept = async e => {
    e.currentTarget.disabled = true;
    try {
      await q(sb.rpc("accept_duel", { d: d.id }));
      const card = state.cards.find(c => c.id === d.challenge_id) || { id: d.challenge_id, title: d.title, difficulty: d.difficulty };
      const a = await createAttempt(card, "situation", false, "main", { duel_id: d.id });
      openId = a.id;
      location.hash = "#play";
    } catch (err) { alert(errorText(err)); rerender(); }
  };
  const cancel = async () => {
    if (!confirm("Cancel this duel?")) return;
    try {
      const own = state.attempts.find(a => a.duel_id === d.id && !a.result);
      if (own) await deleteAttempt(own);
      await q(sb.from("duels").delete().eq("id", d.id));
      rerender();
    } catch (err) { alert(errorText(err)); }
  };
  // Your card of a taken duel, not played yet: straight to it (it sits in your side quest hand)
  const myCard = d.accepted_by && state.attempts.find(a => a.duel_id === d.id && !a.result);
  const play = myCard ? h("button", { class: "duel-accept", onclick: () => { openId = myCard.id; location.hash = "#play"; } }, "Play your card") : null;
  const status = d.accepted_by ? [duelPlayers(d, atts), play]
    : left <= 0 ? h("p", { class: "muted small" }, "Nobody took it.")
    : mine ? h("p", { class: "muted small" }, `Waiting for a teammate · ${Math.ceil(left)} h left · `, h("button", { class: "link-btn", onclick: cancel }, "Cancel"))
    : h("button", { class: "duel-accept", onclick: accept }, "Take the duel");
  const open = () => openThread({ key: "duel_id", id: d.id, who: d.challenger.username, mine, sub: `Duel · ${where}`,
    origin: () => [duelCard(d), h("p", { class: "duel-title" }, d.accepted_by ? d.title : `A ${where.toLowerCase()} card, face down until someone takes it.`), d.accepted_by ? duelPlayers(d, atts) : null] });
  return h("article", { class: "post duel" },
    h("header", { class: "post-head" },
      avatar(d.challenger.username, mine),
      h("div", { class: "post-who" },
        h("span", {}, nameEl(d.challenger.username), d.accepted_by ? [h("span", { class: "duel-verb" }, " vs "), nameEl(d.taker ? d.taker.username : "?")] : h("span", { class: "duel-verb" }, " challenges the team")),
        h("span", { class: "post-sub" }, `Duel · ${where}`, h("span", { class: "faint" }, ` · ${fmtAgo(d.created_at)}`)))),
    duelCard(d),
    h("p", { class: "duel-title" }, d.accepted_by ? d.title : `A ${where.toLowerCase()} card, face down until someone takes it.`),
    status,
    h("div", { class: "post-actions" }, h("button", { class: "pill", onclick: open, "aria-label": "Open the comments" },
      "💬", h("span", { class: "num" }, replies.length ? String(replies.length) : "Comment"))),
    last ? h("button", { class: "reply-peek", onclick: open },
      h("span", { class: "peek-line" }, nameEl(last.author.username), h("span", {}, ` ${last.body}`))) : null);
}

// Launch a duel: pick a place, a side quest is drawn, it goes on the wall and into your hand
function duelSheet() {
  let place = null;
  const tiles = h("div", { class: "place-grid" });
  const go = h("button", { disabled: true, onclick: async () => {
    go.disabled = true;
    try {
      const card = Game.drawSituation(state.cards, state.attempts, state.R, state.data, { places: [place], duo: false, crush: false });
      if (!card) { alert("No card for that place right now."); go.disabled = false; return; }
      const team = await myTeamId();
      await q(sb.from("duels").insert({ team_id: team, challenge_id: card.id, place, title: card.title, difficulty: card.difficulty }).select().single());
      close();
      rerender();
    } catch (err) { alert(errorText(err)); go.disabled = false; }
  } }, "Draw a card and challenge");
  const drawTiles = () => mount(tiles, PICKABLE.map(p => h("button", { class: `place-tile${place === p ? " on" : ""}`, "aria-pressed": String(place === p),
    onclick: () => { place = p; go.disabled = false; drawTiles(); } }, PLACE_LABEL[p])));
  drawTiles();
  const close = () => overlay.remove();
  const overlay = h("div", { class: "overlay", onclick: e => { if (e.target === overlay) close(); } },
    h("div", { class: "modal duel-modal", role: "dialog", "aria-modal": "true", "aria-label": "Challenge the team" },
      h("p", { class: "modal-title" }, "Challenge the team"),
      h("p", { class: "muted small" }, `Pick a place. A side quest is drawn and goes on the wall face down. The first teammate who takes it within ${DUEL_HOURS} h reveals it, and you both get it in your side quests. Then compare in the comments.`),
      tiles, go,
      h("button", { class: "link-btn", onclick: close }, "Cancel")));
  document.body.append(overlay);
}

// Admin: every team, then every shared entry (moderation)
async function renderFeed() {
  const [teams, members] = await Promise.all([
    q(sb.from("teams").select("id, name, is_public, created_at").order("created_at", { ascending: false })),
    q(sb.from("team_members").select("team_id, profile:profiles(username)")),
  ]);
  mount(el("view-feed"),
    h("section", { class: "settings-block" },
      h("h3", {}, `Teams · ${teams.length}`),
      teams.length ? teams.map(t => {
        const names = members.filter(m => m.team_id === t.id).map(m => m.profile.username);
        return h("div", { class: "team-admin-row" },
          h("strong", {}, t.name), tag(t.is_public),
          h("span", { class: "muted small" }, ` ${names.length}/${TEAM_MAX}${names.length ? " · " + names.join(", ") : ""}`));
      }) : h("p", { class: "muted" }, "No team yet.")),
    h("h3", {}, "Shared entries"),
    await feedPosts("No shared entry yet."));
}

// Hold (or right-click) a post or a message: calls fn. A short tap still does what it did.
function onHold(node, fn) {
  let t = null, x0 = 0, y0 = 0, held = 0;
  const fire = () => { if (Date.now() - held < 700) return; held = Date.now(); fn(); };
  const cancel = () => { clearTimeout(t); t = null; };
  node.addEventListener("pointerdown", e => {
    if (e.button > 0 || e.target.closest("button, a, input, textarea")) return;
    x0 = e.clientX; y0 = e.clientY; t = setTimeout(() => { t = null; fire(); }, 420);
  });
  node.addEventListener("pointermove", e => { if (t && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) cancel(); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(ev => node.addEventListener(ev, cancel));
  node.addEventListener("contextmenu", e => { if (e.target.closest("a, input, textarea")) return; e.preventDefault(); cancel(); fire(); });
  node.addEventListener("click", e => { if (Date.now() - held < 700) { e.preventDefault(); e.stopPropagation(); } }, true);
  node.classList.add("holdable");
}

// The emoji bar, just above what was held (below it near the top of the screen)
function reactBar(anchor, mine, pick, alignRight = false) {
  document.querySelector(".react-layer")?.remove();
  const close = () => { document.removeEventListener("keydown", onKey); anchor.classList.remove("held"); layer.remove(); };
  const onKey = e => { if (e.key === "Escape") close(); };
  const bar = h("div", { class: "react-bar", role: "menu", "aria-label": "React" }, KINDS.map((k, i) =>
    h("button", { class: `react-opt${mine === k ? " on" : ""}`, role: "menuitem", style: `--i:${i}`, "aria-label": k,
      onclick: () => { close(); pick(k); } }, EMOJI[k])));
  const layer = h("div", { class: "react-layer", onclick: e => { if (e.target === layer) close(); } }, bar);
  document.body.append(layer);
  anchor.classList.add("held");
  const r = anchor.getBoundingClientRect(), bw = bar.offsetWidth, bh = bar.offsetHeight;   // offset*: not scaled by the pop-in
  const top = r.top - bh - 8 > 60 ? r.top - bh - 8 : Math.min(r.bottom + 8, innerHeight - bh - 12);
  const left = alignRight ? r.right - bw : r.left;
  bar.style.top = `${top}px`;
  bar.style.left = `${Math.max(8, Math.min(left, innerWidth - bw - 8))}px`;
  document.addEventListener("keydown", onKey);
  bar.querySelector(".react-opt").focus({ preventScroll: true });
}

// What people reacted: the emojis (most used first, 3 at most) and how many
function reactSummary(list, onclick) {
  if (!list.length) return null;
  const count = {};
  list.forEach(x => { count[x.kind] = (count[x.kind] || 0) + 1; });
  const kinds = Object.keys(count).filter(k => EMOJI[k]).sort((a, b) => count[b] - count[a]);
  const mine = list.some(x => x.user_id === state.me.id);
  return h("button", { class: `react-sum${mine ? " mine" : ""}`, onclick, title: kinds.map(k => `${EMOJI[k]} ${count[k]}`).join("  "),
    "aria-label": `${list.length} reaction${list.length === 1 ? "" : "s"}` },
    h("span", { class: "react-emo" }, kinds.slice(0, 3).map(k => EMOJI[k]).join("")), list.length > 1 ? h("span", { class: "num" }, String(list.length)) : null);
}

// Posts: one reaction per person (picking the same one again takes it back)
async function reactPost(e, kind) {
  const mine = (e.reactions || []).find(x => x.user_id === state.me.id);
  try {
    if (mine) await q(sb.from("reactions").delete().match({ recap_id: e.id, user_id: state.me.id }));
    if (!mine || mine.kind !== kind) await q(sb.from("reactions").insert({ recap_id: e.id, kind }));
    markSeenKey("react-hint");
  } catch (err) { alert(errorText(err)); }
  rerender();
}
const myKind = (list, id = state.me.id) => (list || []).find(x => x.user_id === id)?.kind || null;
const smileIcon = () => svgIcon("0 0 24 24", '<circle cx="11" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="8.2" cy="10.3" r="1.1"/><circle cx="13.8" cy="10.3" r="1.1"/><path d="M7.8 14.2c1.8 2 4.6 2 6.4 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M20 3v5M17.5 5.5h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>', "smile-plus");

// Delete button: admin on everything, users on their own replies
function deleteBtn(label, what, fn) {
  return h("button", {
    class: "icon-btn del", "aria-label": label, title: label,
    onclick: async ev => {
      ev.stopPropagation();
      if (!confirm(`Delete this ${what}? This can't be undone.`)) return;
      try { await fn(); rerender(); } catch (err) { alert(errorText(err)); }
    },
  }, "×");
}

// The day's card on a post: a small paper card, tilted, with its stamp
function postCard(dayAttempts) {
  const { card, more } = Game.dailyCard(dayAttempts);
  if (!card) return null;
  const d = card.difficulty;
  return h("div", { class: `post-card suit-${d}`, title: card.title },
    h("i", { class: "mini-band" }),
    h("span", { class: "post-card-corner" }, `${d} ${SUITS[d].symbol}`),
    h("span", { class: "post-card-title" }, card.title),
    h("span", { class: "post-card-stamp" }, stampEl(card, "sm")),
    more ? h("span", { class: "post-card-more" }, "+ more") : null);
}

// Where the player was with that day's card: "Chapter 2 · Day 3", "Side quest · Café"
function whereLabel(dayAttempts) {
  const { card } = Game.dailyCard(dayAttempts);
  if (!card) return null;
  const c = cardFor(card);
  if (c.mode === "story" && c.week && c.day) return `Chapter ${c.week} · Day ${c.day}`;
  if (c.mode === "intake") return "First card";
  if (c.mode === "sunday") return "Sunday card";
  if (c.place) return `Side quest · ${PLACE_LABEL[c.place]}`;
  return null;
}
// Grey lines like a chat app's system messages: the story card of the day, side quests the player added
function autoLines(e, dayAttempts) {
  const lines = [];
  const main = dayAttempts.filter(a => Game.isMain(a) && Game.isDone(a)).sort(Game.byTime).pop();
  if (main) {
    const c = cardFor(main);
    const where = c.mode === "story" && c.week && c.day ? `Chapter ${c.week} · Day ${c.day}` : c.mode === "intake" ? "First card" : "Story card";
    lines.push(h("li", {}, h("span", {}, `${where} · ${main.title}`), stampEl(main, "sm"), main.feel ? h("span", { class: "auto-feel" }, FEEL_LABEL[main.feel]) : null));
  } else if (e.day === Game.today()) lines.push(h("li", {}, h("span", {}, "Story card not played yet")));
  dayAttempts.filter(a => Game.isSit(a) && a.shared && Game.isDone(a)).sort(Game.byTime).forEach(a => {
    const c = cardFor(a);
    lines.push(h("li", {}, h("span", {}, `Side quest${c.place ? ` · ${PLACE_LABEL[c.place]}` : ""} · ${a.title}`), stampEl(a, "sm")));
  });
  return lines.length ? h("ul", { class: "auto-lines" }, lines) : null;
}
const postSub = (e, dayAttempts) => [whereLabel(dayAttempts), fmtDay(e.day, { day: "numeric", month: "short" })].filter(Boolean).join(" · ");

function post(e, dayAttempts) {
  const mine = e.user_id === state.me.id;
  const admin = state.me.is_admin;
  const replies = [...(e.replies || [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const last = replies[replies.length - 1];
  const open = () => openChat(e, dayAttempts);
  const talk = h("button", { class: "pill", onclick: open, "aria-label": "Open the replies" },
    "💬", h("span", { class: "num" }, replies.length ? String(replies.length) : "Reply"));
  const react = () => reactBar(art, myKind(e.reactions), k => reactPost(e, k));

  const art = h("article", { class: "post" },
    h("header", { class: "post-head" },
      avatar(e.author.username, mine),
      h("div", { class: "post-who" },
        nameEl(e.author.username),
        h("span", { class: "post-sub" }, fmtDay(e.day, { weekday: "short", day: "numeric", month: "short" }), h("span", { class: "faint" }, ` · ${fmtAgo(e.created_at)}`))),
      admin ? deleteBtn("Delete post", "post (and its replies)", () => q(sb.from("recaps").delete().eq("id", e.id))) : null),
    postCard(dayAttempts),
    autoLines(e, dayAttempts),
    e.body ? h("p", { class: "post-body pre" }, e.body) : null,
    h("div", { class: "post-actions" },
      reactSummary(e.reactions || [], react),
      h("button", { class: "pill react-add", onclick: react, "aria-label": "React", title: "React (or hold the post)" }, smileIcon()),
      talk),
    last ? h("button", { class: "reply-peek", onclick: open },
      h("span", { class: "peek-line" }, nameEl(last.author.username), h("span", {}, ` ${last.body}`)),
      replies.length > 1 ? h("span", { class: "peek-more" }, `See all ${replies.length} replies`) : null) : null);
  onHold(art, react);
  return art;
}

// Replies as a full-page conversation (like a chat app). Back button / phone back closes it.
function openChat(e, dayAttempts) {
  openThread({ key: "recap_id", id: e.id, who: e.author.username, mine: e.user_id === state.me.id, sub: postSub(e, dayAttempts),
    origin: () => [postCard(dayAttempts), nameEl(e.author.username), autoLines(e, dayAttempts),
      e.body ? h("p", { class: "pre" }, e.body) : null, h("span", { class: "bubble-foot" }, postSub(e, dayAttempts))] });
}

// cfg: { key: "recap_id" | "duel_id", id, who (name in the header), mine, sub, origin: () => what the thread is about }
function openThread(cfg) {
  const admin = state.me.is_admin;
  let changed = false;
  const list = h("div", { class: "chat-list" });
  const input = h("textarea", { rows: 1, placeholder: "Message", maxlength: 500, "aria-label": "Message" });
  const grow = () => { input.style.height = "auto"; input.style.height = `${Math.min(input.scrollHeight, 130)}px`; };
  input.addEventListener("input", grow);

  const send = async () => {
    const body = input.value.trim();
    if (!body) return input.focus();
    input.value = ""; grow();
    try { await q(sb.from("replies").insert({ [cfg.key]: cfg.id, body })); changed = true; await load(); }
    catch (err) { input.value = body; alert(errorText(err)); }
  };
  input.addEventListener("keydown", ev => { if (ev.key === "Enter" && !ev.shiftKey && matchMedia("(pointer: fine)").matches) { ev.preventDefault(); send(); } });

  let reacts = [];
  const pickReply = async (r, kind) => {
    const was = myKind(reacts.filter(x => x.reply_id === r.id));
    try {
      if (was === kind) await q(sb.from("reply_reactions").delete().match({ reply_id: r.id, user_id: state.me.id }));
      else await q(sb.from("reply_reactions").upsert({ reply_id: r.id, kind }, { onConflict: "reply_id,user_id" }));
      markSeenKey("react-hint");
      await load();
    } catch (err) { alert(errorText(err)); }
  };
  const bubble = r => {
    const me = r.author.username === state.me.username;
    const mineR = reacts.filter(x => x.reply_id === r.id);
    const react = () => reactBar(node, myKind(mineR), k => pickReply(r, k), me);
    const node = h("div", { class: `bubble${me ? " mine" : ""}${mineR.length ? " has-react" : ""}` },
      me ? null : nameEl(r.author.username),
      h("p", { class: "pre" }, r.body),
      h("span", { class: "bubble-foot" },
        new Date(r.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
        me || admin ? h("button", { class: "bubble-del", "aria-label": "Delete reply", onclick: async () => {
          if (!confirm("Delete this reply?")) return;
          try { await q(sb.from("replies").delete().eq("id", r.id)); changed = true; await load(); } catch (err) { alert(errorText(err)); }
        } }, "Delete") : null),
      reactSummary(mineR, react));
    onHold(node, react);
    return node;
  };
  const load = async () => {
    const replies = await q(sb.from("replies").select("id, body, created_at, author:profiles!replies_user_id_fkey(username)")
      .eq(cfg.key, cfg.id).order("created_at"));
    reacts = replies.length ? await q(sb.from("reply_reactions").select("reply_id, user_id, kind").in("reply_id", replies.map(r => r.id))).catch(() => []) : [];
    mount(list,
      h("div", { class: "chat-origin" }, cfg.origin()),
      replies.length && !seenKey("react-hint") ? h("p", { class: "chat-hint" }, "Hold a message to react") : null,
      replies.length ? replies.map(bubble) : h("p", { class: "chat-empty" }, "No reply yet. Say something nice."));
    list.scrollTop = list.scrollHeight;
  };

  const root = h("div", { class: "chat", role: "dialog", "aria-modal": "true", "aria-label": `Replies to ${cfg.who}` },
    h("header", { class: "chat-head" },
      h("button", { class: "icon-btn chat-back", "aria-label": "Back", onclick: () => history.back() }, icon("back")),
      avatar(cfg.who, cfg.mine),
      h("div", {}, nameEl(cfg.who), h("span", { class: "post-sub" }, cfg.sub))),
    list,
    h("form", { class: "chat-bar", onsubmit: ev => { ev.preventDefault(); send(); } },
      input, h("button", { class: "chat-send", "aria-label": "Send" }, icon("send"))));

  const close = () => {
    window.removeEventListener("popstate", close);
    root.remove();
    document.body.classList.remove("chat-open");
    if (changed) rerender();
  };
  history.pushState({ chat: `${cfg.key}:${cfg.id}` }, "");
  window.addEventListener("popstate", close);
  document.body.append(root);
  document.body.classList.add("chat-open");
  load().catch(err => mount(list, h("p", { class: "msg" }, errorText(err))));
}
