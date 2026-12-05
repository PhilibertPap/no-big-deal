// Settings: profile, appearance, stats, password, tutorial, log out
const THEMES = [{ id: "night", label: "Night" }, { id: "passport", label: "Passport" }, { id: "felt", label: "Card table" }, { id: "matrix", label: "Matrix" }];

function setTheme(id) {
  document.documentElement.dataset.theme = id;
  try { localStorage.setItem("theme", id); } catch (_) {}
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  refreshViz();
}

function themePicker() {
  const current = document.documentElement.dataset.theme || "night";
  return h("div", { class: "themes", role: "radiogroup", "aria-label": "Theme" }, THEMES.map(t => h("button", {
    class: `theme-opt${t.id === current ? " active" : ""}`, role: "radio", "aria-checked": String(t.id === current),
    onclick: () => { setTheme(t.id); renderSettings(); },
  },
    h("span", { class: "theme-swatch", "data-theme": t.id, style: "background:var(--bg)" },
      ["accent", "card-back", "stamp-yes", "stamp-no"].map(c => h("i", { style: `background:var(--${c})` }))),
    t.label)));
}

async function renderSettings() {
  const me = state.me;

  const visibility = h("input", { type: "checkbox", checked: me.is_public });
  visibility.addEventListener("change", async () => {
    await q(sb.from("profiles").update({ is_public: visibility.checked }).eq("id", me.id));
    me.is_public = visibility.checked;
  });

  const pwd = h("input", { type: "password", minlength: 6, autocomplete: "new-password", placeholder: "New password" });
  const pwd2 = h("input", { type: "password", minlength: 6, autocomplete: "new-password", placeholder: "Repeat new password" });
  const pwdMsg = h("p", { class: "muted small" });
  const pwdForm = h("form", {
    class: "stack",
    onsubmit: async e => {
      e.preventDefault();
      if (pwd.value.length < 6) return (pwdMsg.textContent = "6 characters minimum.");
      if (pwd.value !== pwd2.value) return (pwdMsg.textContent = "Passwords don't match.");
      const { error } = await sb.auth.updateUser({ password: pwd.value });
      pwdMsg.textContent = error ? errorText(error) : "Password changed.";
      if (!error) pwdForm.reset();
    },
  }, pwd, pwd2, h("button", { class: "secondary" }, "Change password"), pwdMsg);

  mount(el("view-settings"),
    h("section", { class: "profile-head" },
      h("div", { class: "avatar avatar-lg" }, me.username[0].toUpperCase()),
      h("p", { class: "profile-name" }, me.username),
      h("p", { class: "muted small" }, `Member since ${new Date(me.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}`),
      h("p", { class: "muted small" }, "Profile picture and bio: coming soon.")),

    h("section", { class: "panel" }, h("h3", {}, "Theme"), themePicker()),

    me.is_admin ? null : h("section", { class: "panel" },
      h("h3", {}, "Privacy"),
      h("label", { class: "switch" }, visibility, h("span", { class: "slider" }), h("span", {}, "Share journal entries with my team by default"))),

    me.is_admin ? null : h("section", { class: "panel" }, h("h3", {}, "Your path"), pathSettings()),

    me.is_admin ? null : h("section", { class: "panel" }, h("h3", {}, "Stats"), statsTable()),

    h("section", { class: "panel" }, h("h3", {}, "Password"), pwdForm),

    h("section", { class: "panel" },
      h("h3", {}, "Session"),
      h("div", { class: "row" },
        me.is_admin ? null : h("button", { class: "secondary", onclick: () => { resetHints(); location.hash = "#today"; setTimeout(startTutorial, 300); } }, "Replay intro and tips"),
        h("button", { class: "secondary", onclick: logout }, "Log out"))));
}

// Path and goal: which story cards you get. Changing keeps the cards already done.
function pathSettings() {
  const select = (key, labels) => {
    const s = h("select", { "aria-label": key === "track" ? "Path" : "Goal" },
      h("option", { value: "", selected: !state.me[key] }, "—"),
      Object.entries(labels).map(([v, l]) => h("option", { value: v, selected: state.me[key] === v }, l)));
    s.addEventListener("change", async () => {
      if (!s.value) return;
      try { await q(sb.from("profiles").update({ [key]: s.value }).eq("id", state.me.id)); state.me[key] = s.value; }
      catch (err) { alert(errorText(err)); }
    });
    return s;
  };
  const chapters = chaptersFor(state.me.goal, state.me.track);
  const start = h("select", { "aria-label": "Start from chapter" },
    chapters.map(c => h("option", { value: c.n, selected: (state.me.intake?.start || 1) === c.n }, `${c.n} · ${c.title}`)));
  start.addEventListener("change", async () => {
    try { await saveIntake({ start: Number(start.value) }); } catch (err) { alert(errorText(err)); }
  });
  return h("div", { class: "stack" },
    h("label", {}, "What holds you back", select("track", TRACK_LABEL)),
    h("label", {}, "Goal", select("goal", GOAL_LABEL)),
    h("label", {}, "Start from chapter", start),
    h("p", { class: "muted small" }, "Changes which story cards come next. Cards already done stay done."));
}

function statsTable() {
  const a = state.attempts;
  const resolved = a.filter(x => x.result);
  const rows = [
    ["Rating", fmtNum(state.R.st.rating)],
    ["Current streak", streak().current],
    ["Best streak", streak().best],
    ["Streak freezes", streak().freezes],
    ["Days validated", Game.validatedDays(a).size],
    ["No", resolved.filter(x => x.result === "rejected").length],
    ["Yes", resolved.filter(x => x.result === "accepted").length],
    [RESULT_LABEL.choked, resolved.filter(x => x.result === "choked").length],
  ];
  return h("dl", { class: "kv" }, rows.map(([k, v]) => [h("dt", {}, k), h("dd", { class: "num" }, String(v))]));
}
