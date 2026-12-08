"use strict";

const Store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      showToast("Storage is full or unavailable");
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {}
  }
};

const KEYS = {
  theme: "pd-theme",
  todos: "pd-todos",
  goals: "pd-goals",
  planner: "pd-planner",
  clock: "pd-clock-format",
  city: "pd-weather-city",
  pomodoro: "pd-pomodoro-settings",
  sessions: "pd-pomodoro-sessions"
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = (n) => String(n).padStart(2, "0");
const todayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function escapeHTML(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

let toastTimer = null;
function showToast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

async function fetchJSON(url, timeout = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

const Navigation = (() => {
  const dashboard = $("#dashboard");
  const features = $$(".feature");
  const valid = new Set(features.map((f) => f.id.replace("feature-", "")));
  let active = "dashboard";
  let busy = false;

  function render(target) {
    if (!valid.has(target)) target = "dashboard";
    if (target === active) return;
    features.forEach((f) => (f.hidden = true));
    if (target === "dashboard") {
      dashboard.hidden = false;
      Cards.refresh();
    } else {
      dashboard.hidden = true;
      const section = $(`#feature-${target}`);
      section.hidden = false;
      const focusable = section.querySelector("input[type='text'], .btn");
      if (focusable && window.innerWidth > 600) focusable.focus({ preventScroll: true });
      document.dispatchEvent(new CustomEvent("feature:open", { detail: target }));
    }
    active = target;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function open(target) {
    if (busy || target === active) return;
    busy = true;
    setTimeout(() => (busy = false), 300);
    const hash = target === "dashboard" ? "" : `#${target}`;
    if (location.hash !== hash) {
      history.pushState(null, "", hash || location.pathname + location.search);
    }
    render(target);
  }

  function fromHash() {
    render(location.hash.replace("#", "") || "dashboard");
  }

  function init() {
    $("#cards").addEventListener("click", (e) => {
      const card = e.target.closest(".card");
      if (card) open(card.dataset.target);
    });
    document.addEventListener("click", (e) => {
      if (e.target.closest("[data-back]")) open("dashboard");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && active !== "dashboard") open("dashboard");
    });
    window.addEventListener("popstate", fromHash);
    fromHash();
  }

  return { init, open, get active() { return active; } };
})();

const Theme = (() => {
  const root = document.documentElement;
  const toggle = $("#themeToggle");
  const label = $("#themeLabel");

  function apply(theme) {
    root.setAttribute("data-theme", theme);
    label.textContent = theme === "dark" ? "Dark" : "Light";
    toggle.setAttribute("aria-pressed", String(theme === "dark"));
  }

  function init() {
    apply(root.getAttribute("data-theme") || Store.get(KEYS.theme, "light"));
    toggle.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      apply(next);
      try {
        localStorage.setItem(KEYS.theme, next);
      } catch (e) {}
    });
  }

  return { init };
})();

const Clock = (() => {
  const timeEl = $("#clockTime");
  const dateEl = $("#clockDate");
  const formatBtn = $("#formatToggle");
  let use24 = Store.get(KEYS.clock, false);
  let intervalId = null;

  function tick() {
    const now = new Date();
    let h = now.getHours();
    const m = pad(now.getMinutes());
    const s = pad(now.getSeconds());
    if (use24) {
      timeEl.textContent = `${pad(h)}:${m}:${s}`;
    } else {
      const suffix = h >= 12 ? "PM" : "AM";
      h = h % 12 || 12;
      timeEl.textContent = `${pad(h)}:${m}:${s} ${suffix}`;
    }
    dateEl.textContent = now.toLocaleDateString(undefined, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  }

  function updateBtn() {
    formatBtn.textContent = use24 ? "12h" : "24h";
    formatBtn.title = use24 ? "Switch to 12-hour" : "Switch to 24-hour";
  }

  function init() {
    updateBtn();
    tick();
    if (intervalId) clearInterval(intervalId);
    intervalId = setInterval(tick, 1000);
    formatBtn.addEventListener("click", () => {
      use24 = !use24;
      Store.set(KEYS.clock, use24);
      updateBtn();
      tick();
    });
  }

  return { init };
})();

const Background = (() => {
  const root = document.documentElement;
  const greeting = $("#greeting");
  let intervalId = null;

  function periodFor(hour) {
    if (hour >= 5 && hour < 12) return "morning";
    if (hour >= 12 && hour < 17) return "afternoon";
    if (hour >= 17 && hour < 21) return "evening";
    return "night";
  }

  const greetings = {
    morning: "Good morning ☀️ Let's make today count.",
    afternoon: "Good afternoon 🌤️ Keep the momentum going.",
    evening: "Good evening 🌇 Time to wrap things up.",
    night: "Good night 🌙 Rest is productive too."
  };

  function update() {
    const period = periodFor(new Date().getHours());
    if (root.getAttribute("data-period") !== period) {
      root.setAttribute("data-period", period);
      greeting.textContent = greetings[period];
    }
  }

  function init() {
    update();
    if (intervalId) clearInterval(intervalId);
    intervalId = setInterval(update, 60000);
  }

  return { init };
})();

const Todo = (() => {
  const form = $("#todoForm");
  const input = $("#todoInput");
  const importantBox = $("#todoImportant");
  const list = $("#todoList");
  const empty = $("#todoEmpty");
  const error = $("#todoError");
  const count = $("#todoCount");
  const filtersEl = $("#todoFilters");
  let todos = Store.get(KEYS.todos, []);
  let filter = "all";

  if (!Array.isArray(todos)) todos = [];

  function save() {
    Store.set(KEYS.todos, todos);
    Cards.refresh();
  }

  function visible() {
    switch (filter) {
      case "active":
        return todos.filter((t) => !t.completed);
      case "important":
        return todos.filter((t) => t.important);
      case "completed":
        return todos.filter((t) => t.completed);
      default:
        return todos;
    }
  }

  function render() {
    const items = visible()
      .slice()
      .sort((a, b) => a.completed - b.completed || b.important - a.important || a.createdAt - b.createdAt);
    list.innerHTML = items
      .map(
        (t) => `
        <li class="item${t.completed ? " completed" : ""}${t.important ? " important" : ""}" data-id="${t.id}">
          <button class="item-check" data-action="toggle" type="button" aria-label="${t.completed ? "Mark as not done" : "Mark as done"}">${t.completed ? "✓" : ""}</button>
          <span class="item-text">${escapeHTML(t.text)}</span>
          <div class="item-actions">
            <button class="item-btn star${t.important ? " on" : ""}" data-action="important" type="button" aria-label="Toggle important" title="Important">★</button>
            <button class="item-btn delete" data-action="delete" type="button" aria-label="Delete task" title="Delete">✕</button>
          </div>
        </li>`
      )
      .join("");
    const left = todos.filter((t) => !t.completed).length;
    count.textContent = `${left} left`;
    empty.hidden = items.length > 0;
    empty.textContent = todos.length === 0 ? "No tasks yet. Add one above." : "No tasks match this filter.";
  }

  function add(text, important) {
    todos.push({ id: uid(), text, important, completed: false, createdAt: Date.now() });
    save();
    render();
  }

  function init() {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) {
        error.hidden = false;
        input.focus();
        return;
      }
      error.hidden = true;
      add(text, importantBox.checked);
      input.value = "";
      importantBox.checked = false;
      input.focus();
    });

    input.addEventListener("input", () => {
      if (input.value.trim()) error.hidden = true;
    });

    list.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const id = btn.closest(".item").dataset.id;
      const todo = todos.find((t) => t.id === id);
      if (!todo) return;
      const action = btn.dataset.action;
      if (action === "toggle") todo.completed = !todo.completed;
      if (action === "important") todo.important = !todo.important;
      if (action === "delete") {
        todos = todos.filter((t) => t.id !== id);
        showToast("Task deleted");
      }
      save();
      render();
    });

    filtersEl.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-filter]");
      if (chip) {
        filter = chip.dataset.filter;
        $$("[data-filter]", filtersEl).forEach((c) => c.classList.toggle("active", c === chip));
        render();
        return;
      }
      if (e.target.closest("#clearCompleted")) {
        const before = todos.length;
        todos = todos.filter((t) => !t.completed);
        if (before === todos.length) return showToast("No completed tasks");
        save();
        render();
        showToast("Completed tasks cleared");
      }
    });

    render();
  }

  return {
    init,
    stats: () => ({ total: todos.length, left: todos.filter((t) => !t.completed).length })
  };
})();

const Planner = (() => {
  const container = $("#plannerList");
  const dateEl = $("#plannerDate");
  const clearAll = $("#plannerClearAll");
  const START = 0;
  const END = 23;
  let data = loadToday();
  const timers = {};

  function loadToday() {
    const stored = Store.get(KEYS.planner, null);
    const key = todayKey();
    if (!stored || stored.date !== key || typeof stored.slots !== "object") {
      return { date: key, slots: {} };
    }
    return stored;
  }

  function label(hour) {
    const suffix = hour >= 12 ? "PM" : "AM";
    return `${pad(hour % 12 || 12)}:00 ${suffix}`;
  }

  function save() {
    Store.set(KEYS.planner, data);
    Cards.refresh();
  }

  function setSlot(hour, value) {
    const text = value.trim();
    if (text) data.slots[hour] = text;
    else delete data.slots[hour];
    save();
  }

  function flash(hour) {
    const el = $(`.slot[data-hour="${hour}"] .slot-saved`, container);
    if (!el) return;
    el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 1200);
  }

  function render() {
    let html = "";
    for (let h = START; h <= END; h++) {
      const value = data.slots[h] || "";
      html += `
        <div class="slot" data-hour="${h}">
          <span class="slot-time">${label(h)}</span>
          <input type="text" maxlength="160" placeholder="Plan for this hour…" value="${escapeHTML(value)}" aria-label="Plan for ${label(h)}">
          <span class="slot-saved">Saved ✓</span>
        </div>`;
    }
    container.innerHTML = html;
    dateEl.textContent = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
    highlight();
  }

  function highlight() {
    const hour = new Date().getHours();
    $$(".slot", container).forEach((slot) => {
      const h = Number(slot.dataset.hour);
      slot.classList.toggle("current", h === hour);
      slot.classList.toggle("past", h < hour);
    });
  }

  function checkNewDay() {
    if (data.date !== todayKey()) {
      data = { date: todayKey(), slots: {} };
      save();
      render();
    } else {
      highlight();
    }
  }

  function scrollToNow() {
    const current = $(".slot.current", container);
    if (current) container.scrollTop = current.offsetTop - container.offsetTop - 8;
  }

  function init() {
    render();

    container.addEventListener("input", (e) => {
      const slot = e.target.closest(".slot");
      if (!slot) return;
      const hour = slot.dataset.hour;
      clearTimeout(timers[hour]);
      timers[hour] = setTimeout(() => {
        setSlot(hour, e.target.value);
        flash(hour);
      }, 500);
    });

    container.addEventListener(
      "blur",
      (e) => {
        const slot = e.target.closest && e.target.closest(".slot");
        if (!slot) return;
        const hour = slot.dataset.hour;
        clearTimeout(timers[hour]);
        if ((data.slots[hour] || "") !== e.target.value.trim()) {
          setSlot(hour, e.target.value);
          flash(hour);
        }
      },
      true
    );

    container.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      const slot = e.target.closest(".slot");
      const next = slot && slot.nextElementSibling;
      if (next) next.querySelector("input").focus();
      else e.target.blur();
    });

    clearAll.addEventListener("click", () => {
      if (!Object.keys(data.slots).length) return showToast("Planner is already empty");
      if (!confirm("Clear all planner entries for today?")) return;
      data.slots = {};
      save();
      render();
      showToast("Planner cleared");
    });

    document.addEventListener("feature:open", (e) => {
      if (e.detail === "planner") {
        checkNewDay();
        scrollToNow();
      }
    });

    setInterval(checkNewDay, 60000);
  }

  return { init, count: () => Object.keys(data.slots).length };
})();

const Goals = (() => {
  const form = $("#goalForm");
  const input = $("#goalInput");
  const list = $("#goalList");
  const empty = $("#goalEmpty");
  const error = $("#goalError");
  const badge = $("#goalsBadge");
  const bar = $("#goalsProgress");
  let goals = Store.get(KEYS.goals, []);

  if (!Array.isArray(goals)) goals = [];

  function stats() {
    const done = goals.filter((g) => g.completed).length;
    return { done, total: goals.length };
  }

  function save() {
    Store.set(KEYS.goals, goals);
    Cards.refresh();
  }

  function render() {
    list.innerHTML = goals
      .map(
        (g) => `
        <li class="item${g.completed ? " completed" : ""}" data-id="${g.id}">
          <button class="item-check" data-action="toggle" type="button" aria-label="${g.completed ? "Mark as not done" : "Mark as done"}">${g.completed ? "✓" : ""}</button>
          <span class="item-text">${escapeHTML(g.text)}</span>
          <div class="item-actions">
            <button class="item-btn delete" data-action="delete" type="button" aria-label="Delete goal" title="Delete">✕</button>
          </div>
        </li>`
      )
      .join("");
    const { done, total } = stats();
    badge.textContent = `${done} of ${total} completed`;
    bar.style.width = total ? `${(done / total) * 100}%` : "0%";
    empty.hidden = total > 0;
  }

  function init() {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) {
        error.hidden = false;
        input.focus();
        return;
      }
      error.hidden = true;
      goals.push({ id: uid(), text, completed: false, createdAt: Date.now() });
      save();
      render();
      input.value = "";
      input.focus();
    });

    input.addEventListener("input", () => {
      if (input.value.trim()) error.hidden = true;
    });

    list.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const id = btn.closest(".item").dataset.id;
      const goal = goals.find((g) => g.id === id);
      if (!goal) return;
      if (btn.dataset.action === "toggle") {
        goal.completed = !goal.completed;
        const { done, total } = stats();
        if (goal.completed && done === total) showToast("🎉 All goals completed!");
      }
      if (btn.dataset.action === "delete") goals = goals.filter((g) => g.id !== id);
      save();
      render();
    });

    render();
  }

  return { init, stats };
})();

const Quote = (() => {
  const card = $("#quoteCard");
  const textEl = $("#quoteText");
  const authorEl = $("#quoteAuthor");
  const statusEl = $("#quoteStatus");
  const btn = $("#newQuote");
  const copyBtn = $("#copyQuote");
  let loading = false;
  let loadedOnce = false;
  let lastIndex = -1;

  const fallback = [
    { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
    { text: "It always seems impossible until it's done.", author: "Nelson Mandela" },
    { text: "Focus on being productive instead of busy.", author: "Tim Ferriss" },
    { text: "Small deeds done are better than great deeds planned.", author: "Peter Marshall" },
    { text: "Action is the foundational key to all success.", author: "Pablo Picasso" },
    { text: "Well done is better than well said.", author: "Benjamin Franklin" },
    { text: "You don't have to be great to start, but you have to start to be great.", author: "Zig Ziglar" },
    { text: "Discipline is choosing between what you want now and what you want most.", author: "Abraham Lincoln" }
  ];

  const sources = [
    async () => {
      const d = await fetchJSON("https://dummyjson.com/quotes/random");
      return { text: d.quote, author: d.author };
    },
    async () => {
      const d = await fetchJSON("https://api.quotable.kurokeita.dev/api/quotes/random");
      const q = d.quote || d;
      return { text: q.content, author: q.author && (q.author.name || q.author) };
    }
  ];

  function show(q) {
    textEl.textContent = q.text;
    authorEl.textContent = q.author ? `— ${q.author}` : "— Unknown";
  }

  function randomFallback() {
    let i;
    do {
      i = Math.floor(Math.random() * fallback.length);
    } while (i === lastIndex && fallback.length > 1);
    lastIndex = i;
    return fallback[i];
  }

  async function load() {
    if (loading) return;
    loading = true;
    btn.disabled = true;
    btn.textContent = "Loading…";
    card.classList.add("loading");
    statusEl.hidden = true;

    let quote = null;
    for (const source of sources) {
      try {
        const q = await source();
        if (q && q.text) {
          quote = q;
          break;
        }
      } catch (e) {}
    }

    if (quote) {
      show(quote);
    } else {
      show(randomFallback());
      statusEl.textContent = "Couldn't reach the quote service — showing an offline quote.";
      statusEl.hidden = false;
    }

    card.classList.remove("loading");
    btn.disabled = false;
    btn.textContent = "New Quote";
    loading = false;
  }

  function init() {
    btn.addEventListener("click", load);
    copyBtn.addEventListener("click", async () => {
      const text = `"${textEl.textContent}" ${authorEl.textContent}`;
      try {
        await navigator.clipboard.writeText(text);
        showToast("Quote copied");
      } catch (e) {
        showToast("Copy not supported");
      }
    });
    document.addEventListener("feature:open", (e) => {
      if (e.detail === "motivation" && !loadedOnce) {
        loadedOnce = true;
        load();
      }
    });
  }

  return { init };
})();

const Pomodoro = (() => {
  const wrap = $(".pomodoro");
  const display = $("#timerDisplay");
  const label = $("#sessionLabel");
  const startBtn = $("#timerStart");
  const pauseBtn = $("#timerPause");
  const resetBtn = $("#timerReset");
  const tabs = $("#modeTabs");
  const message = $("#timerMessage");
  const ring = $("#ringFg");
  const sessionCount = $("#sessionCount");
  const autoStart = $("#autoStart");
  const inputs = { work: $("#setWork"), short: $("#setShort"), long: $("#setLong") };
  const CIRC = 2 * Math.PI * 54;
  const baseTitle = document.title;

  const labels = { work: "Work Session", short: "Short Break", long: "Long Break" };
  const settings = Object.assign({ work: 25, short: 5, long: 15, auto: false }, Store.get(KEYS.pomodoro, {}));
  let sessions = Store.get(KEYS.sessions, { date: todayKey(), count: 0 });
  if (sessions.date !== todayKey()) sessions = { date: todayKey(), count: 0 };

  let mode = "work";
  let total = settings.work * 60;
  let remaining = total;
  let intervalId = null;
  let endAt = 0;

  function format(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${pad(m)}:${pad(s)}`;
  }

  function render() {
    const text = format(remaining);
    display.textContent = text;
    label.textContent = labels[mode];
    wrap.dataset.mode = mode;
    ring.style.strokeDasharray = CIRC;
    ring.style.strokeDashoffset = CIRC * (1 - remaining / total);
    sessionCount.textContent = `Sessions: ${sessions.count}`;
    document.title = intervalId ? `${text} · ${labels[mode]}` : baseTitle;
    Cards.refresh();
  }

  function isRunning() {
    return intervalId !== null;
  }

  function stopInterval() {
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }

  function tick() {
    remaining = Math.max(0, Math.round((endAt - Date.now()) / 1000));
    render();
    if (remaining <= 0) complete();
  }

  function start() {
    if (isRunning() || remaining <= 0) return;
    stopInterval();
    endAt = Date.now() + remaining * 1000;
    intervalId = setInterval(tick, 250);
    startBtn.disabled = true;
    pauseBtn.disabled = false;
    message.textContent = "";
    unlockAudio();
    render();
  }

  function pause() {
    if (!isRunning()) return;
    stopInterval();
    remaining = Math.max(0, Math.round((endAt - Date.now()) / 1000));
    startBtn.disabled = false;
    startBtn.textContent = "Resume";
    pauseBtn.disabled = true;
    render();
  }

  function reset() {
    stopInterval();
    total = settings[mode] * 60;
    remaining = total;
    startBtn.disabled = false;
    startBtn.textContent = "Start";
    pauseBtn.disabled = true;
    message.textContent = "";
    render();
  }

  function setMode(next) {
    if (isRunning() && !confirm("A timer is running. Switch mode and reset it?")) return false;
    mode = next;
    $$("[data-mode]", tabs).forEach((t) => t.classList.toggle("active", t.dataset.mode === mode));
    reset();
    return true;
  }

  function complete() {
    stopInterval();
    beep();
    const finished = labels[mode];
    let next;
    if (mode === "work") {
      sessions.count += 1;
      Store.set(KEYS.sessions, sessions);
      next = sessions.count % 4 === 0 ? "long" : "short";
      message.textContent = `✅ ${finished} complete! Time for a ${labels[next].toLowerCase()}.`;
    } else {
      next = "work";
      message.textContent = `⏰ ${finished} over. Ready to focus again?`;
    }
    notify(finished);
    showToast(`${finished} complete`);
    const msg = message.textContent;
    mode = next;
    $$("[data-mode]", tabs).forEach((t) => t.classList.toggle("active", t.dataset.mode === mode));
    reset();
    message.textContent = msg;
    if (settings.auto) start();
  }

  let audioCtx = null;
  function unlockAudio() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) {}
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  }

  function beep() {
    try {
      unlockAudio();
      if (!audioCtx) return;
      [0, 0.35, 0.7].forEach((offset) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.value = 880;
        const t = audioCtx.currentTime + offset;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.32);
      });
    } catch (e) {}
  }

  function notify(finished) {
    try {
      if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
        new Notification("Pomodoro", { body: `${finished} complete!`, icon: "assets/icons/timer.svg" });
      }
    } catch (e) {}
  }

  function saveSettings() {
    Store.set(KEYS.pomodoro, settings);
  }

  function init() {
    Object.entries(inputs).forEach(([key, el]) => {
      el.value = settings[key];
      el.addEventListener("change", () => {
        const max = Number(el.max) || 120;
        let v = Math.round(Number(el.value));
        if (!Number.isFinite(v) || v < 1) v = 1;
        if (v > max) v = max;
        el.value = v;
        settings[key] = v;
        saveSettings();
        if (key === mode && !isRunning()) reset();
      });
    });

    autoStart.checked = !!settings.auto;
    autoStart.addEventListener("change", () => {
      settings.auto = autoStart.checked;
      saveSettings();
    });

    startBtn.addEventListener("click", start);
    pauseBtn.addEventListener("click", pause);
    resetBtn.addEventListener("click", reset);
    tabs.addEventListener("click", (e) => {
      const tab = e.target.closest("[data-mode]");
      if (tab && tab.dataset.mode !== mode) setMode(tab.dataset.mode);
    });

    document.addEventListener("keydown", (e) => {
      if (Navigation.active !== "pomodoro" || e.target.matches("input, textarea")) return;
      if (e.code === "Space") {
        e.preventDefault();
        isRunning() ? pause() : start();
      }
    });

    total = settings.work * 60;
    remaining = total;
    render();
  }

  return {
    init,
    summary: () => `${format(remaining)} · ${isRunning() ? "Running" : remaining < total ? "Paused" : "Ready"} (${labels[mode]})`
  };
})();

const Weather = (() => {
  const body = $("#weatherBody");
  const refresh = $("#weatherRefresh");
  const form = $("#weatherSearch");
  const cityInput = $("#cityInput");
  const DEFAULT = { name: "New Delhi", lat: 28.6139, lon: 77.209 };
  let current = Store.get(KEYS.city, null);
  let loading = false;

  const codes = {
    0: ["Clear sky", "☀️", "🌙"],
    1: ["Mainly clear", "🌤️", "🌙"],
    2: ["Partly cloudy", "⛅", "☁️"],
    3: ["Overcast", "☁️", "☁️"],
    45: ["Fog", "🌫️", "🌫️"],
    48: ["Rime fog", "🌫️", "🌫️"],
    51: ["Light drizzle", "🌦️", "🌧️"],
    53: ["Drizzle", "🌦️", "🌧️"],
    55: ["Dense drizzle", "🌧️", "🌧️"],
    56: ["Freezing drizzle", "🌧️", "🌧️"],
    57: ["Freezing drizzle", "🌧️", "🌧️"],
    61: ["Light rain", "🌦️", "🌧️"],
    63: ["Rain", "🌧️", "🌧️"],
    65: ["Heavy rain", "🌧️", "🌧️"],
    66: ["Freezing rain", "🌧️", "🌧️"],
    67: ["Freezing rain", "🌧️", "🌧️"],
    71: ["Light snow", "🌨️", "🌨️"],
    73: ["Snow", "🌨️", "🌨️"],
    75: ["Heavy snow", "❄️", "❄️"],
    77: ["Snow grains", "🌨️", "🌨️"],
    80: ["Rain showers", "🌦️", "🌧️"],
    81: ["Rain showers", "🌧️", "🌧️"],
    82: ["Violent showers", "⛈️", "⛈️"],
    85: ["Snow showers", "🌨️", "🌨️"],
    86: ["Snow showers", "❄️", "❄️"],
    95: ["Thunderstorm", "⛈️", "⛈️"],
    96: ["Thunderstorm, hail", "⛈️", "⛈️"],
    99: ["Thunderstorm, hail", "⛈️", "⛈️"]
  };

  function setLoading(msg) {
    body.innerHTML = `<div class="loader"></div><p class="muted">${escapeHTML(msg)}</p>`;
  }

  function setError(msg) {
    body.innerHTML = `<p style="font-size:2rem;margin:0">🌥️</p><p class="muted">${escapeHTML(msg)}</p><button class="btn small" type="button" id="weatherRetry">Try again</button>`;
    $("#weatherRetry").addEventListener("click", () => load(current || DEFAULT));
  }

  function render(place, d) {
    const c = d.current;
    const info = codes[c.weather_code] || ["Unknown", "🌡️", "🌡️"];
    const icon = c.is_day ? info[1] : info[2];
    body.innerHTML = `
      <div class="weather-location">📍 ${escapeHTML(place.name)}</div>
      <div class="weather-main">
        <span class="weather-icon">${icon}</span>
        <span class="weather-temp">${Math.round(c.temperature_2m)}°C</span>
      </div>
      <p class="weather-cond">${info[0]} · Feels like ${Math.round(c.apparent_temperature)}°C</p>
      <div class="weather-details">
        <div><strong>${c.relative_humidity_2m}%</strong>Humidity</div>
        <div><strong>${Math.round(c.wind_speed_10m)} km/h</strong>Wind</div>
        <div><strong>${c.precipitation} mm</strong>Precip.</div>
      </div>
      <p class="muted" style="font-size:0.75rem;margin:6px 0 0">Updated ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>`;
  }

  async function load(place) {
    if (loading) return;
    loading = true;
    setLoading(`Fetching weather for ${place.name}…`);
    try {
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m&timezone=auto`;
      const data = await fetchJSON(url);
      if (!data || !data.current) throw new Error("Bad response");
      current = place;
      render(place, data);
    } catch (e) {
      setError("Couldn't load weather. Check your connection.");
    } finally {
      loading = false;
    }
  }

  async function reverseName(lat, lon) {
    try {
      const d = await fetchJSON(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`,
        5000
      );
      return d.city || d.locality || d.principalSubdivision || "Your location";
    } catch (e) {
      return "Your location";
    }
  }

  function locate() {
    if (!("geolocation" in navigator)) {
      load(DEFAULT);
      return;
    }
    setLoading("Detecting your location…");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude.toFixed(4);
        const lon = pos.coords.longitude.toFixed(4);
        const name = await reverseName(lat, lon);
        load({ name, lat, lon });
      },
      () => {
        showToast(`Location unavailable — showing ${DEFAULT.name}`);
        load(DEFAULT);
      },
      { timeout: 8000, maximumAge: 600000 }
    );
  }

  async function search(query) {
    setLoading(`Searching “${query}”…`);
    try {
      const d = await fetchJSON(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en&format=json`
      );
      if (!d.results || !d.results.length) {
        setError(`No city found for “${query}”.`);
        return;
      }
      const r = d.results[0];
      const place = { name: [r.name, r.country_code].filter(Boolean).join(", "), lat: r.latitude, lon: r.longitude };
      Store.set(KEYS.city, place);
      await load(place);
    } catch (e) {
      setError("City search failed. Try again.");
    }
  }

  function init() {
    if (current && current.lat) load(current);
    else locate();

    refresh.addEventListener("click", () => {
      if (current) load(current);
      else locate();
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = cityInput.value.trim();
      if (!q) {
        Store.remove(KEYS.city);
        current = null;
        locate();
        return;
      }
      cityInput.value = "";
      search(q);
    });

    setInterval(() => {
      if (current && !document.hidden) load(current);
    }, 15 * 60 * 1000);
  }

  return { init };
})();

const Cards = (() => {
  let ready = false;

  function refresh() {
    if (!ready) return;
    const t = Todo.stats();
    $("#metaTodo").textContent = t.total ? `${t.left} of ${t.total} tasks left` : "No tasks yet";
    const p = Planner.count();
    $("#metaPlanner").textContent = `${p} slot${p === 1 ? "" : "s"} planned today`;
    const g = Goals.stats();
    $("#metaGoals").textContent = `${g.done} of ${g.total} completed`;
    $("#metaPomodoro").textContent = Pomodoro.summary();
  }

  return {
    refresh,
    enable() {
      ready = true;
      refresh();
    }
  };
})();

document.addEventListener("DOMContentLoaded", () => {
  Theme.init();
  Background.init();
  Clock.init();
  Todo.init();
  Planner.init();
  Goals.init();
  Quote.init();
  Pomodoro.init();
  Weather.init();
  Cards.enable();
  Navigation.init();
});
