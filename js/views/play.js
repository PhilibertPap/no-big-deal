// Side quests: say where you are, tap the card. Flirt cards come with the "meet" goal (no switch);
// Fun and "with a friend" sit in a folded Options. After a "didn't go", the next draw is a notch easier (game.js).
const PLACES = ["any", "class", "library", "cafe", "street", "shop", "transport", "party", "gym", "home"];
const playOpts = { place: "any", duo: false, tone: "serious" };
try { const p = localStorage.getItem("playPlace"); if (PLACES.includes(p)) playOpts.place = p; } catch (_) {}
let rerollUsed = false;

function chip(label, active, onclick, attrs = {}) {
  return h("button", { class: `chip${active ? " active" : ""}`, "aria-pressed": String(active), onclick, ...attrs }, label);
}

const drawOpts = () => ({ ...playOpts, crush: state.me.goal === "ease" ? false : "any" });

function placePicker() {
  const set = p => () => { playOpts.place = p; try { localStorage.setItem("playPlace", p); } catch (_) {} renderPlay(); };
  return h("div", { class: "play-chips" },
    h("p", { class: "opt-label center" }, "Where are you?"),
    h("div", { class: "chip-row" }, PLACES.map(p => chip(p === "any" ? "Anywhere" : PLACE_LABEL[p], playOpts.place === p, set(p)))));
}

function playOptions() {
  const toggle = (label, sub, on, set) => {
    const input = h("input", { type: "checkbox", checked: on, onchange: e => { set(e.target.checked); renderPlay(); } });
    return h("label", { class: "switch opt" }, input, h("span", { class: "slider" }), h("span", {}, h("b", {}, label), h("small", {}, sub)));
  };
  const open = playOpts.duo || playOpts.tone === "fun";
  return h("details", { class: "play-more", open },
    h("summary", {}, "Options"),
    h("div", { class: "opts" },
      toggle("With a friend", "Cards for two: you both do it", playOpts.duo, v => (playOpts.duo = v)),
      toggle("Fun cards", "Lighter, more playful asks", playOpts.tone === "fun", v => (playOpts.tone = v ? "fun" : "serious"))));
}

async function drawPlayCard(exclude = null) {
  const card = Game.drawSituation(state.cards, state.attempts, state.R, state.data, { ...drawOpts(), exclude });
  if (!card) { alert("No card for this place yet. Try Anywhere."); return null; }
  await createAttempt(card, "situation", playOpts.duo);
  return card;
}

function dayNote(doneCount) {
  if (Game.validatedToday(state.attempts)) return doneCount ? `${doneCount} done today · day validated` : "Day validated";
  return doneCount === 1 ? "1 done · one more validates your day" : "Two side quests validate your day";
}

async function renderPlay() {
  const now = Game.today();
  const todays = state.attempts.filter(a => a.day === now && Game.isSit(a));
  const pending = todays.find(a => !a.result);
  const doneCount = todays.filter(Game.isDone).length;

  let main;
  if (pending) {
    const reroll = !rerollUsed
      ? h("button", {
          class: "link-btn",
          onclick: async () => {
            rerollUsed = true;
            await deleteAttempt(pending);
            await drawPlayCard(pending.challenge_id);
            renderPlay();
          },
        }, "Another card (once)")
      : null;
    main = faceUpCard(pending, () => { rerollUsed = false; refreshRating(); renderPlay(); }, reroll);
  } else {
    main = [placePicker(), ...faceDownCard("Tap to draw", drawPlayCard, renderPlay), playOptions()];
  }

  mount(el("view-play"),
    pageHead("Side quests", "Extra cards, wherever you are."),
    firstVisitTip("play"),
    h("p", { class: "muted small center" }, dayNote(doneCount)),
    main,
    resultList(todays));
}
