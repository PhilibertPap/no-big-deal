// First login: a 3-step intro (the idea, the card, points). Each other tab explains itself with a
// one-time tip the first time you open it (firstVisitTip()). Settings > "Replay intro" shows everything again.
const TOUR = [
  { title: "No Big Deal",
    body: ["Every day: an easy warm-up, then today's card. Small real-life asks that get harder over the weeks.",
           "A no counts exactly like a yes. You asked: that's the win."] },
  { target: ".story-fan", title: "Guess, go, tell",
    body: ["Go do it for real, then say honestly how it went. Now and then, you'll first guess the chance they say yes.",
           "Didn't go? Say so. The card stays until you do it."] },
  { target: "#stats", title: "Streak and rating",
    body: ["Play every day to keep your streak. Your rating goes up with every card you play, yes or no.",
           "The other tabs explain themselves."] },
];

// ---- one-time tips, shown at the top of a tab on the first visit
const HINTS = {
  play: { title: "Side quests", text: "Tick where you are today and draw a hand. No rerolls: a card leaves your hand when you play it. They don't count for the streak: only the story card does." },
  journal: { title: "Progress", text: "Your streak, rating and yes rate, then every day you played. You write on Story, right after the card." },
  team: { title: "Team", text: "Up to 7 friends. You see each other's week and shared journal entries. Invite friends with a link." },
};
// Seen once per account: stored on the profile (profiles.seen), with this browser as a fallback
const hintKey = page => `hint:${state.me.id}:${page}`;
const seenLocal = k => { try { return !!localStorage.getItem(k); } catch (_) { return false; } };
async function markSeen(page) {
  try { localStorage.setItem(hintKey(page), "1"); } catch (_) {}
  state.me.seen = { ...(state.me.seen || {}), [page]: true };
  try { await q(sb.from("profiles").update({ seen: state.me.seen }).eq("id", state.me.id)); } catch (err) { console.warn("seen", err); }
}
function firstVisitTip(page) {
  const tip = HINTS[page];
  if (!tip || (state.me.seen || {})[page] || seenLocal(hintKey(page))) return null;
  const box = h("div", { class: "hint-card", role: "note" },
    h("p", { class: "hint-title" }, tip.title),
    h("p", {}, tip.text),
    h("button", { class: "small secondary", onclick: () => { box.remove(); markSeen(page); } }, "Got it"));
  return box;
}
function resetHints() {
  Object.keys(HINTS).forEach(p => { try { localStorage.removeItem(hintKey(p)); } catch (_) {} });
  state.me.seen = {};
  q(sb.from("profiles").update({ seen: {} }).eq("id", state.me.id)).catch(() => {});
}
const introDone = () => state.me.onboarded || seenLocal(`intro:${state.me.id}`);

function startTutorial() {
  try { sessionStorage.setItem("intro-session", Game.today()); } catch (_) {}
  if (location.hash && location.hash !== "#today") { location.hash = "#today"; }
  let i = 0;
  const spot = h("div", { class: "tour-spot" });
  const bubble = h("div", { class: "tour-bubble", role: "dialog", "aria-modal": "true" });
  const root = h("div", { class: "tour" }, spot, bubble);
  document.body.append(root);
  document.body.classList.add("touring");

  const finish = async () => {
    root.remove();
    document.body.classList.remove("touring");
    window.removeEventListener("resize", place);
    document.removeEventListener("keydown", onKey);
    try { localStorage.setItem(`intro:${state.me.id}`, "1"); } catch (_) {}
    if (!state.me.onboarded) {
      state.me.onboarded = true;
      try { await q(sb.from("profiles").update({ onboarded: true }).eq("id", state.me.id)); } catch (err) { console.warn("onboarded", err); }
    }
  };
  const onKey = e => {
    if (e.key === "Escape") finish();
    if (e.key === "ArrowRight") go(1);
    if (e.key === "ArrowLeft") go(-1);
  };
  const go = d => { i = Math.max(0, Math.min(TOUR.length - 1, i + d)); show(); };

  function place() {
    const step = TOUR[i];
    const target = step.target && document.querySelector(step.target);
    root.classList.toggle("no-target", !target);
    if (!target) { bubble.style.left = ""; bubble.style.top = ""; return; }
    const r = target.getBoundingClientRect(), pad = 6;
    Object.assign(spot.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + 2 * pad}px`, height: `${r.height + 2 * pad}px` });
    const bw = Math.min(320, window.innerWidth - 24), bh = bubble.offsetHeight;
    const below = r.bottom + pad + 12 + bh < window.innerHeight;
    const top = below ? r.bottom + pad + 12 : Math.max(12, r.top - pad - 12 - bh);
    const left = Math.min(window.innerWidth - bw - 12, Math.max(12, r.left + r.width / 2 - bw / 2));
    Object.assign(bubble.style, { left: `${left}px`, top: `${top}px`, width: `${bw}px` });
  }

  function show() {
    const step = TOUR[i];
    const last = i === TOUR.length - 1;
    mount(bubble,
      h("p", { class: "tour-step" }, `${i + 1} / ${TOUR.length}`),
      h("p", { class: "tour-title" }, step.title),
      step.body.map(t => h("p", {}, t)),
      h("div", { class: "tour-foot" },
        h("button", { class: "secondary small", onclick: finish }, "Skip"),
        h("span", { class: "grow" }),
        i ? h("button", { class: "secondary small", onclick: () => go(-1) }, "Back") : null,
        h("button", { class: "small", onclick: () => (last ? finish() : go(1)) }, last ? "Let's go" : "Next")));
    const target = step.target && document.querySelector(step.target);
    if (target) target.scrollIntoView({ block: "center", behavior: "instant" });
    requestAnimationFrame(place);
    bubble.querySelector(".tour-foot button:last-child").focus();
  }

  window.addEventListener("resize", place);
  document.addEventListener("keydown", onKey);
  show();
}
