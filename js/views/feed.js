// Shared journal entries as posts, with reactions and collapsible replies.
// Players see their team's entries (RLS), the admin sees every shared entry.
const REACTIONS = [{ kind: "thumbs", emoji: "👍" }, { kind: "strong", emoji: "💪" }];

const rerender = () => route();

async function feedPosts(emptyText) {
  const entries = await q(sb.from("recaps")
    .select("id, day, body, user_id, created_at, author:profiles!recaps_user_id_fkey(username), reactions(kind, user_id), replies(id, body, created_at, author:profiles!replies_user_id_fkey(username))")
    .eq("is_public", true)
    .order("day", { ascending: false }).order("created_at", { ascending: false }).limit(50));

  if (!entries.length) return h("p", { class: "muted center empty-state" }, emptyText);

  const userIds = [...new Set(entries.map(e => e.user_id))];
  const days = [...new Set(entries.map(e => e.day))];
  const attempts = await q(sb.from("attempts").select("user_id, day, challenge_id, title, difficulty, result, mode, role, feel, shared, created_at")
    .in("user_id", userIds).in("day", days).not("result", "is", null));

  return h("div", { class: "feed" },
    entries.map(e => post(e, attempts.filter(a => a.user_id === e.user_id && a.day === e.day))));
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

function reactionPills(e) {
  return REACTIONS.map(r => {
    const list = (e.reactions || []).filter(x => x.kind === r.kind);
    const mine = list.some(x => x.user_id === state.me.id);
    return h("button", {
      class: `pill${mine ? " active" : ""}`, "aria-pressed": mine ? "true" : "false",
      onclick: async ev => {
        ev.currentTarget.disabled = true;
        if (mine) await q(sb.from("reactions").delete().match({ recap_id: e.id, user_id: state.me.id, kind: r.kind }));
        else await q(sb.from("reactions").insert({ recap_id: e.id, kind: r.kind }));
        rerender();
      },
    }, r.emoji, list.length ? h("span", { class: "num" }, String(list.length)) : null);
  });
}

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

  return h("article", { class: "post" },
    h("header", { class: "post-head" },
      avatar(e.author.username, mine),
      h("div", { class: "post-who" },
        nameEl(e.author.username),
        h("span", { class: "post-sub" }, fmtDay(e.day, { weekday: "short", day: "numeric", month: "short" }), h("span", { class: "faint" }, ` · ${fmtAgo(e.created_at)}`))),
      admin ? deleteBtn("Delete post", "post (and its replies)", () => q(sb.from("recaps").delete().eq("id", e.id))) : null),
    postCard(dayAttempts),
    autoLines(e, dayAttempts),
    e.body ? h("p", { class: "post-body pre" }, e.body) : null,
    h("div", { class: "post-actions" }, reactionPills(e), talk),
    last ? h("button", { class: "reply-peek", onclick: open },
      h("span", { class: "peek-line" }, nameEl(last.author.username), h("span", {}, ` ${last.body}`)),
      replies.length > 1 ? h("span", { class: "peek-more" }, `See all ${replies.length} replies`) : null) : null);
}

// Replies as a full-page conversation (like a chat app). Back button / phone back closes it.
function openChat(e, dayAttempts) {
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
    try { await q(sb.from("replies").insert({ recap_id: e.id, body })); changed = true; await load(); }
    catch (err) { input.value = body; alert(errorText(err)); }
  };
  input.addEventListener("keydown", ev => { if (ev.key === "Enter" && !ev.shiftKey && matchMedia("(pointer: fine)").matches) { ev.preventDefault(); send(); } });

  const bubble = r => {
    const me = r.author.username === state.me.username;
    return h("div", { class: `bubble${me ? " mine" : ""}` },
      me ? null : nameEl(r.author.username),
      h("p", { class: "pre" }, r.body),
      h("span", { class: "bubble-foot" },
        new Date(r.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
        me || admin ? h("button", { class: "bubble-del", "aria-label": "Delete reply", onclick: async () => {
          if (!confirm("Delete this reply?")) return;
          try { await q(sb.from("replies").delete().eq("id", r.id)); changed = true; await load(); } catch (err) { alert(errorText(err)); }
        } }, "Delete") : null));
  };
  const load = async () => {
    const replies = await q(sb.from("replies").select("id, body, created_at, author:profiles!replies_user_id_fkey(username)")
      .eq("recap_id", e.id).order("created_at"));
    mount(list,
      h("div", { class: "chat-origin" },
        postCard(dayAttempts),
        nameEl(e.author.username),
        autoLines(e, dayAttempts),
        e.body ? h("p", { class: "pre" }, e.body) : null,
        h("span", { class: "bubble-foot" }, postSub(e, dayAttempts))),
      replies.length ? replies.map(bubble) : h("p", { class: "chat-empty" }, "No reply yet. Say something nice."));
    list.scrollTop = list.scrollHeight;
  };

  const root = h("div", { class: "chat", role: "dialog", "aria-modal": "true", "aria-label": `Replies to ${e.author.username}` },
    h("header", { class: "chat-head" },
      h("button", { class: "icon-btn chat-back", "aria-label": "Back", onclick: () => history.back() }, icon("back")),
      avatar(e.author.username, e.user_id === state.me.id),
      h("div", {}, nameEl(e.author.username), h("span", { class: "post-sub" }, postSub(e, dayAttempts)))),
    list,
    h("form", { class: "chat-bar", onsubmit: ev => { ev.preventDefault(); send(); } },
      input, h("button", { class: "chat-send", "aria-label": "Send" }, icon("send"))));

  const close = () => {
    window.removeEventListener("popstate", close);
    root.remove();
    document.body.classList.remove("chat-open");
    if (changed) rerender();
  };
  history.pushState({ chat: e.id }, "");
  window.addEventListener("popstate", close);
  document.body.append(root);
  document.body.classList.add("chat-open");
  load().catch(err => mount(list, h("p", { class: "msg" }, errorText(err))));
}
