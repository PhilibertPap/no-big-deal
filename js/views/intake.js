// Onboarding while the account waits for approval: 4 questions, then card 0 right away (guess + result).
// Placement: "what's already easy" sets the starting chapter (each chapter ticked in order is skipped);
// later the player can still take a chapter test on Story, or change the start in Settings.
// Saved with the save_intake RPC, which works before approval. At the first approved login, card 0
// becomes the first attempt (dated the day it was played: day 1 of the streak), and the path (track)
// and goal pick the story cards. Approved players who never chose get the first two questions on Story.
const INTAKE_Q = {
  track: { q: "What holds you back the most?", opts: [
    ["dare", "Going up to people", "Once I'm talking, I'm fine"],
    ["talk", "Knowing what to say", "I can go up, then I freeze or it dies out"],
    ["both", "Both", "Going up, and keeping it going"]] },
  goal: { q: "What do you want out of it?", opts: [
    ["ease", "Be at ease with anyone", "Strangers, class, work, parties"],
    ["meet", "That, and meet someone", "Including people I find attractive"]] },
  easy: { q: "What's already easy for you?", multi: true, opts: [
    ["ask", "Asking a stranger for something small", "The way, a recommendation, a photo"],
    ["chat", "Chatting a few minutes with a stranger", "With a reason to talk"],
    ["open", "Starting a conversation out of nothing", "No pretext, just saying hi"],
    ["attract", "Talking to someone I find attractive", ""]] },
  where: { q: "Where are you right now?", opts: [
    ["out", "Out", "Street, shop, café, transport"],
    ["class", "In class or at work", ""],
    ["home", "At home", "Even late at night, there's a card for that"]] },
};
const TRACK_LABEL = Object.fromEntries(INTAKE_Q.track.opts.map(([k, l]) => [k, l]));
const GOAL_LABEL = Object.fromEntries(INTAKE_Q.goal.opts.map(([k, l]) => [k, l]));

const intakeNow = () => state.me.intake || {};

// Starting chapter: 1 + the answers ticked in chapter order, stopping at the first gap.
// "Knowing what to say" players can already go up to people: chapter 2 at least. Max = last chapter but one.
function placementStart(I) {
  const order = state.data.placement?.order || ["ask", "chat", "open", "attract"];
  const easy = I.easy || [];
  let s = 1;
  for (const k of order) { if (easy.includes(k) && (k !== "attract" || I.goal === "meet")) s++; else break; }
  if (I.track === "talk") s = Math.max(s, 2);
  const last = Math.max(1, ...(state.data.chapters || []).filter(c => !c.goal || c.goal === (I.goal || "meet")).map(c => c.n));
  return Math.min(s, last - 1);
}

async function saveIntake(patch) {
  const next = { ...intakeNow(), ...patch };
  await q(sb.rpc("save_intake", { answers: next }));
  state.me.intake = next;
  if (next.track) state.me.track = next.track;
  if (next.goal) state.me.goal = next.goal;
}

// Several answers: tap to toggle, then Continue. Options can depend on the goal (attract = meet only).
function multiStep(key, n, total, onAnswer) {
  const Q = INTAKE_Q[key];
  const picked = new Set();
  const opts = Q.opts.filter(([v]) => v !== "attract" || intakeNow().goal === "meet" || state.me.goal === "meet");
  const go = h("button", {
    class: "intake-go",
    onclick: async e => {
      e.currentTarget.disabled = true;
      try { await onAnswer([...picked]); } catch (err) { alert(errorText(err)); e.currentTarget.disabled = false; }
    },
  }, "None of these yet");
  return [
    h("p", { class: "intake-step" }, `${n} / ${total}`),
    h("p", { class: "intake-q" }, Q.q),
    h("p", { class: "muted small" }, "Tick all that apply. You'll start further along the path."),
    h("div", { class: "choices" }, opts.map(([v, label, sub]) => h("button", {
      "aria-pressed": "false",
      onclick: e => {
        const b = e.currentTarget;
        picked.has(v) ? picked.delete(v) : picked.add(v);
        b.classList.toggle("picked", picked.has(v));
        b.setAttribute("aria-pressed", String(picked.has(v)));
        go.textContent = picked.size ? "Continue" : "None of these yet";
      },
    }, h("b", {}, label), sub ? h("small", {}, sub) : null))),
    go,
  ];
}

function questionStep(key, n, total, onAnswer) {
  const Q = INTAKE_Q[key];
  return [
    h("p", { class: "intake-step" }, `${n} / ${total}`),
    h("p", { class: "intake-q" }, Q.q),
    h("div", { class: "choices" }, Q.opts.map(([v, label, sub]) => h("button", {
      onclick: async e => {
        const all = e.currentTarget.parentElement.querySelectorAll("button");
        all.forEach(b => (b.disabled = true));
        try { await onAnswer(v); } catch (err) { alert(errorText(err)); all.forEach(b => (b.disabled = false)); }
      },
    }, h("b", {}, label), sub ? h("small", {}, sub) : null))),
  ];
}

// Card 0: matches where the player is, and their path when a card is path-specific
function intakeCard(I) {
  const cards = (state.data.intake_cards || []).map(c => ({ ...c, mode: "intake" }));
  const here = cards.filter(c => c.where === I.where);
  const fits = c => !c.tracks || c.tracks.includes(I.track);
  return here.find(c => c.id === I.card0?.id) || here.find(fits) || here[0] || cards[0];
}

function cardStep(I) {
  const card = intakeCard(I);
  if (!I.card0?.id) {
    return [
      h("p", { class: "intake-q" }, "Your first card"),
      h("p", { class: "muted" }, "Not a test. Something small you can do right now, where you are."),
      faceDownCard("Tap to reveal it", async () => {
        await saveIntake({ card0: { id: card.id, title: card.title, difficulty: card.difficulty } });
        return card;
      }, renderIntake),
      h("p", { class: "center" }, h("button", { class: "link-btn", onclick: async () => { await saveIntake({ where: null }); renderIntake(); } }, "Not where you said anymore? Change")),
    ];
  }
  let guess = I.card0.prediction ?? null;
  const opts = state.data.guess?.options || [10, 30, 50, 70, 90];
  const chips = opts.map(p => h("button", {
    class: `chip${guess === p ? " active" : ""}`,
    onclick: e => {
      guess = p;
      chips.forEach(c => c.classList.toggle("active", c === e.currentTarget));
      buttons.forEach(b => { if (b.dataset.guess) b.disabled = false; });
    },
  }, `${p}%`));
  const buttons = RESULTS.map(r => h("button", {
    class: r.cls, disabled: r.guess && guess == null, "data-guess": r.guess ? "1" : null,
    onclick: async e => {
      const all = e.currentTarget.parentElement.querySelectorAll("button");
      all.forEach(b => (b.disabled = true));
      try {
        await saveIntake({ card0: { ...I.card0, prediction: guess, result: r.key, day: Game.today(), at: new Date().toISOString() } });
        renderIntake();
      } catch (err) { alert(errorText(err)); all.forEach(b => (b.disabled = false)); }
    },
  }, r.label));
  return [
    cardEl(cardFront(card), true),
    h("div", { class: "guess" }, h("p", { class: "guess-q" }, "Before you go: chance they say yes?"), h("div", { class: "chip-row" }, chips)),
    h("div", { class: "actions" }, buttons),
  ];
}

function doneStep(I) {
  const c = I.card0;
  const went = c.result !== "choked";
  const title = c.result === "accepted" ? "They said yes." : c.result === "rejected" ? "They said no. It counts just the same." : "Not this time.";
  return [
    h("p", { class: "intake-q" }, title),
    went && c.prediction != null
      ? h("p", {}, `You gave it ${c.prediction}%. Most people guess low: strangers say yes far more often than we expect.`) : null,
    h("p", { class: "muted" }, went
      ? "Saved. It counts as day 1 as soon as your account is approved."
      : "Saved. Your path starts as soon as your account is approved, with something smaller."),
  ];
}

async function renderIntake() {
  try {
    if (!state.data) state.data = await fetch("data/config.json", { cache: "no-store" }).then(r => r.json());
    const I = intakeNow();
    const next = key => v => saveIntake({ [key]: v }).then(renderIntake);
    const body = I.card0?.result ? doneStep(I)
      : !I.track ? questionStep("track", 1, 4, next("track"))
      : !I.goal ? questionStep("goal", 2, 4, next("goal"))
      : !I.easy ? multiStep("easy", 3, 4, v => saveIntake({ easy: v, start: placementStart({ ...I, easy: v }) }).then(renderIntake))
      : !I.where ? questionStep("where", 4, 4, next("where"))
      : cardStep(I);
    mount(el("intake"), h("div", { class: "intake" }, body));
  } catch (err) {
    mount(el("intake"), h("p", { class: "msg" }, errorText(err)));
  }
}

// Approved player who never chose a path: the first three questions, on top of Story
function pathPanel() {
  const box = h("section", { class: "panel intake" });
  const draw = () => mount(box,
    h("h3", {}, "Pick your path"),
    !state.me.track ? questionStep("track", 1, 3, v => saveIntake({ track: v }).then(draw))
      : !state.me.goal ? questionStep("goal", 2, 3, v => saveIntake({ goal: v }).then(draw))
      : multiStep("easy", 3, 3, v => saveIntake({ easy: v, start: placementStart({ ...intakeNow(), track: state.me.track, goal: state.me.goal, easy: v }) }).then(renderToday)));
  draw();
  return box;
}

// First approved login: card 0 becomes the first attempt, once
async function syncCard0() {
  const I = state.me.intake;
  const c = I && I.card0;
  if (!c || !c.result || I.synced || state.me.is_admin) return;
  await q(sb.from("attempts").insert({
    day: c.day, challenge_id: c.id, title: c.title, difficulty: c.difficulty, mode: "story", role: "main",
    prediction: c.prediction ?? null, result: c.result, created_at: c.at,
  }));
  await saveIntake({ synced: true });
}
