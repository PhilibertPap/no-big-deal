// Side quests: tick where you are (or will be today), alone or with a friend, draw a hand of cards
// (one per place). No reroll: a card leaves the hand only when you play it (yes, no or didn't go), and a new
// one takes its place. Cards left in your hand come back another day (game.js backlog). After a "didn't go",
// the next card is a notch easier. Flirt cards come with the "meet" goal.
const PLACES = ["any", "class", "library", "cafe", "street", "shop", "transport", "party", "gym", "home"];
const PICKABLE = PLACES.slice(1);
const playOpts = { places: ["street", "cafe", "transport"], duo: false };
try {
  const saved = JSON.parse(localStorage.getItem("playPlaces") || "null");
  if (Array.isArray(saved) && saved.length && saved.every(p => PICKABLE.includes(p))) playOpts.places = saved;
} catch (_) {}
let openId = null;   // card of the hand shown big
let shareAsk = null;
let whereOpen = false; // the "where / with a friend" panel stays open across re-renders // side quest just done: "add it to today's post?"
const pick = list => list[Math.floor(Math.random() * list.length)];

// Cards arrive face down: tap to flip, like the story card. Revealed ids are kept per device.
const revKey = () => `revealed:${state.me.id}`;
const revealed = () => { try { return new Set(JSON.parse(localStorage.getItem(revKey()) || "[]")); } catch (_) { return new Set(); } };
function reveal(id) {
  const ids = new Set([...revealed()].filter(x => hand().some(a => a.id === x)));
  ids.add(id);
  try { localStorage.setItem(revKey(), JSON.stringify([...ids])); } catch (_) {}
}

const savePlaces = () => { try { localStorage.setItem("playPlaces", JSON.stringify(playOpts.places)); } catch (_) {} };
const handSize = () => state.data.draw?.hand_size || 3;
// Today's side quests not played yet, plus a duel from the last two days
const hand = () => state.attempts.filter(a => Game.isSit(a) && !a.result &&
  (a.day === Game.today() || (a.duel_id && a.day >= Game.addDays(Game.today(), -2)))).sort(Game.byTime);

// One card for the ticked place with the fewest cards in hand (ties at random), never a card already drawn today
async function drawOne(stretch = false) {
  const order = playOpts.places.length ? playOpts.places : ["any"];
  const inHand = p => hand().filter(a => cardFor(a).place === p).length;
  const least = Math.min(...order.map(inHand));
  const place = pick(order.filter(p => inHand(p) === least));
  const opts = { duo: playOpts.duo, crush: state.me.goal === "ease" ? false : "any", stretch };
  const card = Game.drawSituation(state.cards, state.attempts, state.R, state.data, { ...opts, places: [place] })
    || Game.drawSituation(state.cards, state.attempts, state.R, state.data, { ...opts, places: order })
    || Game.drawSituation(state.cards, state.attempts, state.R, state.data, { ...opts, places: ["any"] });
  if (card) await createAttempt(card, "situation", playOpts.duo);
  return card;
}

// The last slot of the hand gets a stretch card (a level above you) when the hand has none
async function fillHand() {
  while (hand().length < handSize()) {
    const c = Math.round(Game.comfort(state.R.st, state.data));
    const stretch = hand().length === handSize() - 1 && !hand().some(a => a.difficulty > c);
    if (!(await drawOne(stretch))) break;
  }
}

// Place tiles: a grid, tap to tick / untick (no sideways scrolling)
function placeGrid(onChange) {
  return h("div", { class: "place-grid", role: "group", "aria-label": "Places" }, PICKABLE.map(p => {
    const on = playOpts.places.includes(p);
    return h("button", {
      class: `place-tile${on ? " on" : ""}`, "aria-pressed": String(on),
      onclick: () => {
        playOpts.places = on ? playOpts.places.filter(x => x !== p) : [...playOpts.places, p];
        savePlaces();
        onChange();
      },
    }, PLACE_LABEL[p]);
  }));
}

function duoSwitch(onChange) {
  const input = h("input", { type: "checkbox", checked: playOpts.duo, onchange: e => { playOpts.duo = e.target.checked; onChange(); } });
  return h("label", { class: "switch opt" }, input, h("span", { class: "slider" }),
    h("span", {}, h("b", {}, "With a friend"), h("small", {}, "Cards you do together, or side by side")));
}

function setupPanel() {
  const fun = Game.sidePlayedToday(state.attempts) >= sideMax();
  const draw = h("button", {
    class: "draw-btn", disabled: !playOpts.places.length,
    onclick: async e => {
      e.currentTarget.disabled = true;
      try { await fillHand(); } catch (err) { alert(errorText(err)); }
      renderPlay();
    },
  }, fun ? "Keep playing for fun" : `Draw my hand · ${handSize()} cards`);
  return h("section", { class: "play-setup" },
    fun ? h("p", { class: "hint-card" }, `That's ${sideMax()} side quests today, well played. The next ones don't change your rating or chips.`) : null,
    h("p", { class: "opt-label" }, "Where are you, or where will you be today?"),
    placeGrid(renderPlay),
    h("div", { class: "opts" }, duoSwitch(renderPlay)),
    draw,
    h("p", { class: "muted small center" }, "No rerolls: a card leaves your hand when you play it. Cards you leave come back another day."));
}

// The hand: small cards (face down until flipped); the open one is shown big
function handView(cards) {
  const rev = revealed();
  const open = cards.find(a => a.id === openId) || cards.find(a => !rev.has(a.id)) || cards[0];
  openId = open.id;
  // Fanned out like a hand of cards: tilted, the open one raised
  // (a duel can come on top of a full hand: 4 cards or more spread the same way, closer together)
  const n = cards.length;
  const mini = (a, i) => {
    const c = cardFor(a), d = c.difficulty, up = rev.has(a.id), on = a.id === open.id;
    const t = n === 1 ? 0.5 : i / (n - 1);
    const rot = n === 1 ? 0 : Math.round((t - 0.5) * (n === 2 ? 14 : 20));
    const left = n === 1 ? 36 : n === 2 ? [19, 53][i] : Math.round(6 + 60 * t);
    const style = `left:${left}%; top:${on ? 0 : Math.abs(rot) * 2 + 10}px; transform: rotate(${rot}deg)`;
    return h("button", { class: `mini-card${up ? ` suit-${d}` : " back"}${on ? " on" : ""}${a.duel_id ? " duel" : ""}`, style, role: "listitem", "data-id": a.id,
      onclick: () => { openId = a.id; renderPlay(); }, "aria-label": up ? `${c.title}, level ${d}` : `Card face down, ${PLACE_LABEL[c.place] || "side quest"}` },
      up ? [h("i", { class: "mini-band" }), h("span", { class: "mini-corner" }, h("b", {}, String(d)), h("span", {}, SUITS[d].symbol)),
            h("span", { class: "mini-title" }, c.title)] : h("span", { class: "mini-corner" }, "?"),
      h("span", { class: "mini-place" }, a.duel_id ? "Duel" : c.place ? PLACE_LABEL[c.place] : ""));
  };
  const afterPlay = async () => {
    openId = null;
    refreshRating();
    // Past the daily cap, the hand no longer refills by itself
    if (Game.sidePlayedToday(state.attempts) < sideMax()) { try { await fillHand(); } catch (err) { alert(errorText(err)); } }
    renderPlay();
  };
  const where = h("details", { class: "play-more", open: whereOpen, ontoggle: e => { whereOpen = e.currentTarget.open; } },
    h("summary", {}, `${playOpts.places.map(p => PLACE_LABEL[p]).join(" · ") || "No place"}${playOpts.duo ? " · with a friend" : ""} — change`),
    h("p", { class: "muted small" }, "Changes apply to the next cards you draw."),
    placeGrid(renderPlay), h("div", { class: "opts" }, duoSwitch(renderPlay)));
  const big = rev.has(open.id)
    ? faceUpCard(open, () => { const a = state.attempts.find(x => x.id === open.id); if (a && Game.isDone(a)) shareAsk = a.id; return afterPlay(); })
    : faceDownCard("Tap to flip", async () => { reveal(open.id); return cardFor(open); }, renderPlay);
  return [
    h("div", { class: "hand hand-fan", role: "list", "aria-label": "Your hand" }, cards.map(mini)),
    open.duel_id ? h("p", { class: "duel-tag" }, "DUEL · a teammate plays the same card. Compare on the wall.") : null,
    big,
    where,
  ];
}

// Only the first few side quests of a day count (rating and chips): enough for a morning and a night out
const sideMax = () => state.data.elo.side_daily_max;
function dayNote() {
  const n = Game.sidePlayedToday(state.attempts);
  return n >= sideMax() ? `${n} played today · the next ones are just for fun` : `${n} / ${sideMax()} side quests today count for your rating`;
}

// Small bar after a side quest: add it to today's post on the team wall (team players only)
function shareBar() {
  const a = state.attempts.find(x => x.id === shareAsk);
  if (!a || a.shared || !teamIdCache) return null;
  const bar = h("div", { class: "share-bar" },
    h("span", { class: "grow" }, "Add ", h("b", {}, a.title), " to today's post?"),
    h("button", { class: "small", onclick: async e => {
      e.currentTarget.disabled = true;
      try { await updateAttempt(a, { shared: true }); await ensureDayPost(); shareAsk = null; bar.replaceChildren(h("span", { class: "muted" }, "Added to your post on the team wall.")); }
      catch (err) { alert(errorText(err)); }
    } }, "Add"),
    h("button", { class: "icon-btn share-x", "aria-label": "No thanks", onclick: () => { shareAsk = null; bar.remove(); } }, "×"));
  return bar;
}

// Your duels taken by a teammate: the card joins your hand (once)
async function syncMyDuels() {
  if (!(await myTeamId().catch(() => null))) return;
  const since = new Date(Date.now() - 2 * 864e5).toISOString();
  const taken = await q(sb.from("duels").select("id, challenge_id, title, difficulty, accepted_by, from_user, created_at")
    .eq("from_user", state.me.id).gte("created_at", since)).catch(() => []);
  for (const d of taken.filter(d => d.accepted_by && !state.attempts.some(a => a.duel_id === d.id))) {
    const card = state.cards.find(c => c.id === d.challenge_id) || { id: d.challenge_id, title: d.title, difficulty: d.difficulty };
    await createAttempt(card, "situation", false, "main", { duel_id: d.id }).catch(() => {});
  }
}

async function renderPlay() {
  await syncMyDuels();
  const todays = state.attempts.filter(a => a.day === Game.today() && Game.isSit(a));
  const cards = hand();
  mount(el("view-play"),
    pageHead("Side quests", "Extra cards, wherever you are."),
    firstVisitTip("play"),
    shareBar(),
    h("p", { class: "muted small center" }, dayNote()),
    cards.length ? handView(cards) : setupPanel(),
    resultList(todays));
  dealIn([...document.querySelectorAll("#view-play .hand-fan .mini-card")].map(e => [`sq:${e.dataset.id}`, e]));
}
