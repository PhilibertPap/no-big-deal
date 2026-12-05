// Deck: the collection album. A card is collected once done (Rejected or Yes).
async function renderDeck() {
  const col = Game.collection(state.attempts);
  const active = state.cards.filter(c => c.active);
  const mine = c => Game.forPlayer(c, state.me);
  const sets = [
    { name: "Story", cards: active.filter(c => c.mode === "story" && c.role !== "warmup" && mine(c)).sort((a, b) => a.day - b.day), story: true },
    { name: "Warm-ups", cards: active.filter(c => c.mode === "story" && c.role === "warmup" && mine(c)).sort((a, b) => a.day - b.day), story: true },
    { name: "Sundays", cards: active.filter(c => c.mode === "sunday" && mine(c)).sort((a, b) => a.week - b.week), story: true },
    ...PLACES.slice(1).map(p => ({ name: PLACE_LABEL[p], cards: active.filter(c => c.mode === "situation" && c.place === p)
      .sort((a, b) => a.difficulty - b.difficulty || a.title.localeCompare(b.title)) })),
  ].filter(s => s.cards.length);

  const total = sets.reduce((n, s) => n + s.cards.length, 0);
  const owned = sets.reduce((n, s) => n + s.cards.filter(c => col[c.id]).length, 0);

  const tile = (c, hideFuture) => {
    const got = col[c.id];
    const hidden = !got;
    return h("div", {
      class: `deck-card suit-${c.difficulty}${got ? "" : " locked"}${got && got.rejected ? " shine" : ""}`,
      title: got ? `${c.title} · done ${got.count}×${got.rejected ? " · got a no at least once" : ""}` : "Not collected yet",
    },
      h("div", { class: "deck-corner" }, h("b", {}, String(c.difficulty)), h("span", { class: "suit-mark" }, SUITS[c.difficulty].symbol)),
      h("span", { class: "deck-title" }, hidden ? "???" : c.title),
      got && got.count > 1 ? h("span", { class: "deck-count" }, `×${got.count}`) : null,
      c.tone === "fun" ? h("span", { class: "deck-flag" }, "Fun") : c.crush && c.mode === "situation" ? h("span", { class: "deck-flag" }, "Flirt") : c.duo ? h("span", { class: "deck-flag" }, "Duo") : null);
  };

  mount(el("view-deck"),
    pageHead("Deck", "Every card you've done. A gold edge means you got a no on it."),
    h("div", { class: "deck-head" },
      h("p", { class: "tile-value" }, `${owned}`, h("small", {}, ` / ${total}`)),
      h("p", { class: "muted small" }, "cards collected")),
    sets.map(s => h("section", { class: "deck-set" },
      h("h3", {}, s.name, h("span", { class: "muted small" }, `  ${s.cards.filter(c => col[c.id]).length} / ${s.cards.length}`)),
      h("div", { class: "deck-grid" }, s.cards.map(c => tile(c, s.story))))));
}
