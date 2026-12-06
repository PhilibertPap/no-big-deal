// Shared card UI: playing-card faces, flip, resolve buttons, choke message
const FLIP_MS = 600;
// Yes and no look the same and pay the same: what counts is asking. Both need a guess first.
const RESULTS = [
  { key: "accepted", label: "They said yes", cls: "btn-go", guess: true },
  { key: "rejected", label: "They said no", cls: "btn-go", guess: true },
  { key: "choked", label: "Didn't go", cls: "secondary btn-choked" },
];
const CHOKE_LINES = [
  "The no you're scared of lasts three seconds. The regret lasts all evening.",
  "Nobody out there is keeping score of your awkward moments. Only you are.",
  "You don't need courage for the whole thing. Just for the first five words.",
  "A racing heart means you're at the edge. That's exactly where the game is.",
  "Everyone you'll ask today has been turned down too. Many times.",
  "Choking is data, not a verdict. Try a smaller step.",
  "Walk up before your brain finishes the excuse.",
  "Worst case, they say no. That's literally how you win this game.",
  "The card is still in the deck. So are you.",
  "Ten seconds of awkward buys you a whole day of 'I did it'.",
  "You're not bad at this. You're early.",
  "Pick the next person you see. Don't negotiate with yourself.",
];
const PLACE_LABEL = { class: "Class", library: "Library", cafe: "Café", street: "Street & park", shop: "Shop",
                      transport: "Transport", party: "Party", gym: "Gym", home: "Home & phone" };

const corner = (d, pos) => h("div", { class: `corner ${pos}` }, h("b", {}, String(d)), h("span", {}, SUITS[d].symbol));

// Front of a card (a real playing card): thin suit-colour band, level + suit in the corners,
// what kind of card it is, tags, the ask, an optional tip
function cardFront(card) {
  const d = card.difficulty;
  const kind = card.mode === "intake" ? "First card" : card.mode === "story" && card.role === "warmup" ? "Warm-up"
    : card.mode === "story" ? `Story · day ${card.day}` : card.mode === "sunday" ? "Sunday card"
    : card.place ? PLACE_LABEL[card.place] : "Side quest";
  const tags = [card.kind === "talk" ? "Conversation" : null, card.duo ? "Duo" : null, card.tone === "fun" ? "Fun" : null, card.crush && card.mode === "situation" ? "Flirt" : null].filter(Boolean);
  const long = (card.body || "").length + (card.tip || "").length > 150;
  return h("div", { class: `card-face card-front suit-${d}${long ? " long" : ""}` },
    cardBand(d, kind),
    corner(d, "tl"),
    h("div", { class: "card-main" },
      h("p", { class: "card-kind" }, kind),
      tags.length ? h("p", { class: "card-tags" }, tags.map(t => h("span", {}, t))) : null,
      h("h2", {}, card.title),
      card.body ? h("p", {}, card.body) : null,
      card.tip ? h("p", { class: "tip" }, card.tip) : null),
    corner(d, "br"));
}

// Thin suit-colour band at the top of the front (kind kept for callers that pass it)
const cardBand = (d, kind) => h("div", { class: "card-band", title: `Level ${d} of 5` });

const pips = d => h("div", { class: "card-pips", title: `Level ${d} of 5` },
  [1, 2, 3, 4, 5].map(i => h("span", { class: i <= d ? "on" : "" }, SUITS[d].symbol)));

function cardEl(front, faceUp, backLabel = null, alt = false) {
  return h("div", { class: `card${faceUp ? " is-up" : ""}` },
    h("div", { class: "card-inner" },
      h("div", { class: `card-face card-back${alt ? " alt" : ""}` }, logoMark(), backLabel ? h("span", { class: "back-label" }, backLabel) : null),
      front || h("div", { class: "card-face card-front" })));
}

async function createAttempt(card, mode, duo = false, role = "main", extra = {}) {
  const row = await q(sb.from("attempts").insert({
    day: Game.today(), challenge_id: card.id, title: card.title, difficulty: card.difficulty, mode, duo, role, ...extra,
  }).select().single());
  state.attempts.push(row);
  return row;
}

async function deleteAttempt(attempt) {
  await q(sb.from("attempts").delete().eq("id", attempt.id));
  state.attempts = state.attempts.filter(a => a.id !== attempt.id);
}

async function resolveAttempt(attempt, result) {
  const row = await q(sb.from("attempts").update({ result }).eq("id", attempt.id).select().single());
  state.attempts[state.attempts.findIndex(a => a.id === row.id)] = row;
  refreshRating();
  return state.R.deltas[row.id] || 0;
}

function chokeModal(lost) {
  return new Promise(resolve => {
    const close = () => { overlay.remove(); resolve(); };
    const overlay = h("div", { class: "overlay", onclick: e => { if (e.target === overlay) close(); } },
      h("div", { class: "modal", role: "dialog", "aria-modal": "true" },
        h("p", { class: "modal-title" }, "Don't give up now."),
        h("p", {}, "You still have the rest of the day to try."),
        h("p", { class: "muted" }, CHOKE_LINES[Math.floor(Math.random() * CHOKE_LINES.length)]),
        h("p", { class: "muted small" }, lost < 0 ? `${fmtPts(lost)} rating · ` : "", "The card goes back in the deck."),
        h("button", { onclick: close }, "Got it")));
    document.body.append(overlay);
    overlay.querySelector("button").focus();
  });
}

// Face-down card: tap (or Enter) to run `onFlip()`, which returns the card to show; then `after()`
function faceDownCard(label, onFlip, after) {
  let busy = false;
  const card = cardEl(null, false);
  card.classList.add("clickable");
  card.setAttribute("role", "button");
  card.setAttribute("tabindex", "0");
  const flip = async () => {
    if (busy) return;
    busy = true;
    try {
      const shown = await onFlip();
      if (!shown) { busy = false; return; }
      card.querySelector(".card-front").replaceWith(cardFront(shown));
      card.classList.add("is-up");
      await wait(FLIP_MS);
      after();
    } catch (err) { busy = false; alert(errorText(err)); }
  };
  card.addEventListener("click", flip);
  card.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } });
  return [card, h("p", { class: "muted center" }, label)];
}

// Before going: the player guesses the chance of a yes. Compared later with what really happened
// (exposure works through the gap between what you expected and what you got).
function guessRow(attempt, onPick, talk = false) {
  const opts = state.data.guess?.options || [10, 30, 50, 70, 90];
  const chips = opts.map(p => h("button", {
    class: `chip${attempt.prediction === p ? " active" : ""}`, "aria-pressed": String(attempt.prediction === p),
    onclick: async e => {
      const btn = e.currentTarget;
      chips.forEach(c => (c.disabled = true));
      try {
        const row = await q(sb.from("attempts").update({ prediction: p }).eq("id", attempt.id).select().single());
        Object.assign(attempt, row);
        const i = state.attempts.findIndex(a => a.id === row.id);
        if (i >= 0) state.attempts[i] = row;
        chips.forEach(c => { c.classList.toggle("active", c === btn); c.setAttribute("aria-pressed", String(c === btn)); });
        onPick();
      } catch (err) { alert(errorText(err)); }
      chips.forEach(c => (c.disabled = false));
    },
  }, `${p}%`));
  return h("div", { class: "guess" },
    h("p", { class: "guess-q" }, talk ? "Before you go: chance it keeps going?" : "Before you go: chance they say yes?"),
    h("div", { class: "chip-row" }, chips));
}
const TALK_LABELS = { accepted: "Kept it going", rejected: "It died out" };

// "Chance they say yes?" only on cards where a no is a real option: a favour, a discount, a number, an invite,
// joining a group. Not on "ask the time" (always yes) nor "message an old friend" (no yes or no at all).
const ODDS_YES = /\b(invite|borrow|lend|discount|for free|free (sample|taste|refill)|upgrade|their number|your number|phone number|instagram|socials|let you|let me|can i|could you|would you|may i|join (you|them|their|in)|to join|if (you|we|the two of you) (can|could)|if they mind|to have (lunch|coffee|a coffee|a drink)|to grab (lunch|coffee|a coffee|a drink|a bite)|propose a|for a raise|a better grade|a job|an internship|to introduce you|to share|in your own cup|a favour|a favor|a photo|a picture|a selfie|a sip|a bite|a taste|a sample|a lighter|a pen|a charger|a cigarette|change for|out for|on a date|for a date|coffee with|a drink with|lunch with|a walk with|to dance|for a dance|a refund|go ahead of|ask (them|him|her|someone|a stranger|a \w+) to (take|show|help|lend|swap|watch|hold|save|keep|teach|dance|play|sign|record|come|walk|share|give|try|draw|sing|split|switch|pass|guard|look after|wait|carry|film|explain))\b/i;
const ODDS_NO = /\b(propose a plan|compliment|the time|directions|the way to|what they would|their pick|recommend\w*|starts a conversation|then swap|swap, then|seat (next to (someone|them) )?is free)\b/i;
const hasOdds = c => !!c && c.kind !== "talk" && ODDS_YES.test(c.body || "") && !ODDS_NO.test(c.body || "");

// On those cards: always the first few times, then one in two (same answer for the same card on every render)
function asksGuess(attempt) {
  if (attempt.prediction != null) return true;
  if (attempt.nerves != null || !hasOdds(cardFor(attempt))) return false;   // never both on the same card
  const G = state.data.guess || {};
  if (state.attempts.filter(a => a.prediction != null).length < (G.always_first ?? 3)) return true;
  return Number(attempt.id) % (G.every || 2) === 0;
}

// Face-up card: guess, then the three result buttons; `extra` = small actions under them (Not today, Reroll)
let dealId = null;                        // attempt drawn from a fan: its face-up card flips in once
const dealSoon = id => { dealId = id; };

function faceUpCard(attempt, after, extra = null) {
  const talk = isTalkCard(cardFor(attempt));
  const card = cardEl(cardFront(cardFor(attempt)), true);
  if (attempt.id === dealId) { card.classList.add("deal"); dealId = null; }
  const gains = Game.preview(state.R, attempt, state.data);
  const counts = Object.values(gains).some(Boolean);   // past the daily cap of side quests: no rating shown
  const buttons = RESULTS.map(r => h("button", {
    class: r.cls,
    disabled: r.guess && attempt.prediction == null && asksGuess(attempt),
    "data-guess": r.guess ? "1" : null,
    onclick: async e => {
      const btn = e.currentTarget;
      // "Didn't go" asks for a second tap, so a slip of the thumb doesn't cost the streak
      if (r.key === "choked" && !btn.classList.contains("armed")) {
        btn.classList.add("armed");
        btn.firstChild.textContent = "Tap again to confirm";
        setTimeout(() => { if (btn.isConnected && !btn.disabled) { btn.classList.remove("armed"); btn.firstChild.textContent = r.label; } }, 4000);
        return;
      }
      btn.parentElement.querySelectorAll("button").forEach(b => (b.disabled = true));
      const delta = await resolveAttempt(attempt, r.key);
      if (r.key === "choked") await chokeModal(delta);
      card.classList.remove("is-up");
      await wait(FLIP_MS);
      after();
    },
  }, (talk && TALK_LABELS[r.key]) || r.label, counts ? h("small", {}, ` ${fmtPts(gains[r.key])}`) : null));
  const guess = asksGuess(attempt) ? guessRow(attempt, () => buttons.forEach(b => { if (b.dataset.guess) b.disabled = false; }), talk) : null;
  return [card, guess, h("div", { class: "actions" }, buttons), extra ? h("div", { class: "row center small-actions" }, extra) : null];
}

function resultList(list) {
  const done = list.filter(a => a.result).sort(Game.byTime);
  if (!done.length) return null;
  return h("ul", { class: "list" }, done.map(a =>
    h("li", {}, h("span", {}, suitBadge(a.difficulty), "  ", a.title),
      h("span", { class: `muted res-${a.result}` },
        `${resultLabel(a)}${a.prediction != null && Game.isDone(a) ? ` (guessed ${a.prediction}%)` : ""} ${fmtPts(state.R.deltas[a.id] || 0)}`))));
}
