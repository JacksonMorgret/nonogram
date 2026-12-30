// Screens, game rules, hints, themes.
"use strict";
{
const $ = id => document.getElementById(id);
const page = $("page"), game = $("game"), sheet = $("sheet"), veil = $("veil");
const icon = name => `<svg><use href="#i-${name}"/></svg>`;
const S = () => Store.data;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const clock = t => { t = Math.floor(t); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = String(t % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`; };

// ---- puzzles
const BANK = new Map([...PUZZLES, ...RETIRED].map(([id, name, n, hex]) => [id, { id, name, n, hex }]));
const cache = new Map();
// "20-fox" is a puzzle; "20-fox~m" is its mirror image, used once a set has been played through.
function puzzle(id) {
  if (cache.has(id)) return cache.get(id);
  const flip = id.endsWith("~m"), p = BANK.get(flip ? id.slice(0, -2) : id);
  if (!p) return null;
  const n = p.n, bits = [...p.hex].map(h => parseInt(h, 16).toString(2).padStart(4, "0")).join(""), sol = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) sol[flip ? i - i % n + n - 1 - i % n : i] = +bits[i];
  const out = { id, name: p.name, n, sol, clues: Engine.cluesFor(sol, n), total: sol.reduce((a, b) => a + b, 0) };
  cache.set(id, out);
  return out;
}
const DIFF = { easy: ["Easy", 5], medium: ["Medium", 10], hard: ["Hard", 15], expert: ["Expert", 20] };
const pickFrom = (pool, k) => { const L = pool.length; k = ((k % (2 * L)) + 2 * L) % (2 * L); return k < L ? pool[k] : pool[k - L] + "~m"; };

const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayFrom = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const dayNo = k => { const [y, m, d] = k.split("-").map(Number); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 0, 1)) / 864e5); };
const dailyId = k => pickFrom(k > OLD_DAILY_UNTIL ? POOLS.daily : OLD_DAILY, dayNo(k));
// Levels finished before the path changed keep the picture that was solved there.
const levelId = l => (l <= S().old ? OLD_LEVELS : POOLS.levels)[l - 1];
// Where a difficulty is up to: the next puzzle not finished yet, or simply the next one once all are done.
function nextIn(kind) {
  const pool = POOLS[kind], from = S().next[kind];
  for (let k = from; k < from + 2 * pool.length; k++) if (!S().done[pickFrom(pool, k)]) return k;
  return from;
}
function passBy(kind, id) {
  const pool = POOLS[kind], from = S().next[kind];
  for (let k = from; k < from + 2 * pool.length; k++) if (pickFrom(pool, k) === id) { S().next[kind] = k + 1; return; }
}

// ---- themes: a = accent, f = filled squares, t = tint; the second set is for dark mode
const THEMES = {
  classic: ["Classic", "#2b7de9", "#34495e", "#e8edf8", "#5aa2ff", "#a3c4ec", "#10151d"],
  pine: ["Pine", "#1f7a55", "#1f4d3a", "#e2efe7", "#5fc596", "#8bd3ae", "#0d1713"],
  coral: ["Coral", "#cc4730", "#c2452f", "#fdeae5", "#ff8a73", "#ff9d88", "#1c1210"],
  plum: ["Plum", "#7b4bb8", "#4f2f7a", "#f0eaf8", "#b794f0", "#c9aff3", "#15111d"],
  honey: ["Honey", "#9a5f00", "#6e4a12", "#faf0d8", "#f0b84a", "#f2c875", "#19140b"],
  berry: ["Berry", "#c02c68", "#7d1f48", "#fbe7ee", "#ff7fae", "#ff9cc0", "#1c1016"],
  lagoon: ["Lagoon", "#0b7382", "#12535f", "#def1f3", "#4cc8d6", "#7ed7e0", "#0b1719"],
  graphite: ["Graphite", "#3c4043", "#202124", "#ececee", "#d0d3d8", "#d6d8dc", "#121314"],
};
function mix(a, b, k) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b);
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, "0")).join("");
}
const systemDark = matchMedia("(prefers-color-scheme: dark)");
function isDark() {
  const look = S().set.look;
  return look === "auto" ? systemDark.matches : look === "dark";
}
function colours(id, dark) {
  const [, a, f, t, da, df, dg] = THEMES[id] || THEMES.classic, W = "#ffffff", K = "#000000";
  return dark ? {
    accent: da, on: mix(dg, K, .3), fill: df, page: dg, ground: mix(dg, K, .25), card: mix(dg, W, .07), card2: mix(dg, W, .12), ink: "#f2f3f5", mute: mix(dg, W, .62),
    pill: mix(dg, W, .13), line: mix(dg, W, .16), off: mix(dg, W, .28), ctl: mix(dg, W, .1), shadow: "#0006", bad: "#ff6b6b",
    edge: mix(dg, W, .2), clue: mix(df, W, .65), spent: mix(dg, W, .4), minor: mix(dg, W, .24), major: mix(dg, W, .66), cell: mix(dg, W, .03), cross: mix(df, dg, .3), glow: mix(da, K, .22), haze: .34, hot: mix(dg, da, .4), wash: da + "2b",
  } : {
    accent: a, on: W, fill: f, page: W, ground: mix(t, W, .35), card: W, card2: W, ink: "#121417", mute: mix(mix(f, "#6b7078", .6), W, .06),
    pill: t, line: mix(t, "#7a8088", .22), off: mix(t, "#7a8088", .35), ctl: mix(t, W, .3), shadow: f + "26", bad: "#d92c2c",
    edge: mix(t, f, .13), clue: mix(f, "#0a0830", .45), spent: mix(f, W, .55), minor: mix(f, W, .72), major: mix(f, K, .75), cell: W, cross: f, glow: mix(mix(f, a, .7), W, .16), haze: .42, hot: mix(t, a, .28), wash: a + "1c",
  };
}
function applyTheme() {
  const dark = isDark(), c = colours(S().set.theme, dark);
  for (const k in c) document.body.style.setProperty("--" + k, c[k]);
  document.body.style.colorScheme = dark ? "dark" : "light";
  board.pal = c; board.draw();
}
const setOption = (k, v) => { S().set[k] = v; S().set.at = Date.now(); Store.save(); };

// Draw a puzzle's picture on a small canvas.
function paint(cv, id, opt = {}) {
  const p = puzzle(id), c = board.pal, n = p.n, pad = opt.pad || 0, k = opt.k || Math.max(4, Math.ceil(240 / n)), N = n * k + pad * 2;
  cv.width = cv.height = N;
  const x = cv.getContext("2d");
  if (opt.back) { x.fillStyle = opt.back; x.fillRect(0, 0, N, N); }
  x.fillStyle = opt.ink || c.fill;
  for (let i = 0; i < n * n; i++) if (p.sol[i]) x.fillRect(pad + i % n * k, pad + Math.floor(i / n) * k, k, k);
}
function paintAll(root) { for (const cv of root.querySelectorAll("canvas[data-p]")) paint(cv, cv.dataset.p, { k: 6, ...(cv.dataset.on ? { ink: board.pal.on } : {}) }); }

// ---- sound and vibration (both optional)
let audio;
function sound(kind) {
  const s = S().set;
  if (s.buzz && navigator.vibrate) navigator.vibrate(kind === "bad" ? [40, 40, 40] : kind === "win" ? 80 : 8);
  if (!s.sound) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    const notes = { fill: [520], cross: [340], tick: [620], bad: [180, 140], line: [659, 880], win: [523, 659, 784, 1047] }[kind];
    notes.forEach((hz, i) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .11;
      o.frequency.value = hz; o.type = kind === "bad" ? "square" : "triangle";
      g.gain.setValueAtTime(kind === "tick" ? .03 : .09, t); g.gain.exponentialRampToValueAtTime(.0001, t + (kind === "win" ? .3 : .09));
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .35);
    });
  } catch (e) { /* sound is a bonus */ }
}

// ---- the game being played
// slot says where a game lives: "level:12", "easy", "daily:2026-12-27" or "again:20-fox"
let G = null, clockTimer = 0;
const board = new Board($("board"), $("stage"), {
  touch: () => note(""), tick: () => sound("tick"), stroke: list => commit(list), zoom: z => $("b-zoom").setAttribute("aria-pressed", z > 1),
});

function slotInfo(slot) {
  const [kind, arg] = slot.split(":");
  if (kind === "level") return { title: `Level ${arg}`, id: levelId(+arg) };
  if (kind === "daily") return { title: dayFrom(arg).toLocaleDateString("en-US", { month: "long", day: "numeric" }), id: dailyId(arg) };
  if (kind === "again") { const flip = arg.endsWith("~m"), id = flip ? arg.slice(0, -2) : arg; return { title: "Replay", id: (REPLACED[id] || id) + (flip ? "~m" : "") }; }
  return { title: DIFF[kind][0], id: pickFrom(POOLS[kind], nextIn(kind)) };
}
const saved = slot => { const g = S().games[slot]; return g && !g.gone && puzzle(g.id) && g.c.length === puzzle(g.id).n ** 2 ? g : null; };

function play(slot, fresh) {
  if (fresh) {
    if (DIFF[slot] && saved(slot)) passBy(slot, saved(slot).id);    // skipping a puzzle moves on to another
    delete S().games[slot];
  }
  const g = saved(slot), id = g ? g.id : slotInfo(slot).id, p = puzzle(id), mode = g ? g.m : S().set.mode;
  G = { slot, id, p, mode, cells: g ? Uint8Array.from(g.c, Number) : new Uint8Array(p.n ** 2), t: g ? g.t : 0, hints: g ? g.h : 0, lives: g ? g.l : 3, undo: [], redo: [] };
  if (!g && S().set.autoX) autoCross([...p.sol.keys()], []);
  closeSheet(); page.hidden = true; game.hidden = false;
  $("g-title").textContent = slotInfo(slot).title;
  board.open(p.n, p.clues, G.cells);
  applyZoom();
  setTool(1); note(""); hud(); applyMode(); startClock(); keep();
  if (G.mode === "standard" && G.lives <= 0) outOfLives();
}
function applyZoom() {
  board.canZoom = !!S().set.zoom; $("b-zoom").hidden = !S().set.zoom || G.p.n < 12;
  if (!S().set.zoom && board.zoom > 1) board.setZoom(1);
}
function applyMode() {
  const std = G.mode === "standard";
  $("b-check").style.visibility = $("n-check").style.visibility = std ? "hidden" : "";
  $("g-lives").innerHTML = std ? [1, 2, 3].map(i => `<svg class="${i > G.lives ? "gone" : ""}"><use href="#i-heart"/></svg>`).join("") : "";
  $("g-lives").setAttribute("aria-label", std ? plural(G.lives, "life").replace("lifes", "lives") + " left" : "");
}
function keep() {
  if (!G || G.over) return;
  S().games[G.slot] = { id: G.id, c: G.cells.join(""), t: Math.round(G.t), h: G.hints, l: G.lives, m: G.mode, at: Date.now() };
  Store.save();
}
function hud() {
  const filled = G.cells.reduce((a, v) => a + (v === 1), 0);
  $("g-count").textContent = `${filled}/${G.p.total}`;
  $("g-time").textContent = S().set.timer ? clock(G.t) : "";
  $("b-undo").disabled = !G.undo.length; $("b-redo").disabled = !G.redo.length;
}
function startClock() {
  clearInterval(clockTimer);
  let last = performance.now();
  clockTimer = setInterval(() => {
    const now = performance.now(), dt = (now - last) / 1000;
    last = now;
    if (!G || G.over || document.hidden || !sheet.hidden || game.hidden) return;
    G.t += Math.min(dt, 2);
    if (S().set.timer) $("g-time").textContent = clock(G.t);
  }, 500);
}
function setTool(t) {
  board.tool = t;
  $("b-tool").classList.toggle("fill", t === 1);
  $("b-tool").setAttribute("aria-label", t === 1 ? "Filling squares. Press to switch to X's" : "Placing X's. Press to switch to filling");
}
let noteAction = null, zoomTip = false;
function note(text, label, action) {
  const el = $("note");
  if (!text && !el.firstChild) return;
  el.textContent = ""; noteAction = action || null;
  if (!text) { board.wrong.clear(); return; }
  const s = document.createElement("span"); s.textContent = text; el.append(s);
  if (label) { const b = document.createElement("button"); b.textContent = label; b.dataset.a = "note"; el.append(b); }
}

// Cross out what is left of any row or column whose numbers are all in place.
function autoCross(touched, list) {
  const { n, clues } = G.p;
  const lines = new Set(touched.flatMap(i => [`0:${Math.floor(i / n)}`, `1:${i % n}`]));
  for (const key of lines) {
    const [axis, i] = key.split(":").map(Number), line = Engine.lineOf(G.cells, n, axis, i);
    if (String(Engine.clueOf(line)) !== String((axis ? clues.cols : clues.rows)[i])) continue;
    line.forEach((v, p) => { if (!v) { const at = Engine.cellAt(n, axis, i, p); G.cells[at] = 2; list.push([at, 0, 2]); } });
  }
  return list;
}
// Apply a finished stroke: check it in Standard, add automatic crosses, remember it for undo.
function commit(list) {
  if (!list.length || !G || G.over) return;
  const was = matched(before(list)), tip = list[list.length - 1][0];
  let slip = false;
  if (G.mode === "standard") {
    const at = list.findIndex(([i, , to]) => to && (to === 1) !== (G.p.sol[i] === 1));
    if (at >= 0) {
      slip = true;
      for (const [i, old] of list.slice(at + 1)) G.cells[i] = old;
      list = list.slice(0, at + 1);
      const bad = list[at], right = G.p.sol[bad[0]] ? 1 : 2;
      G.cells[bad[0]] = right; bad[2] = right;
      board.wrong.clear(); board.wrong.add(bad[0]);
      G.lives--;
    }
  }
  if (S().set.autoX && list.some(x => x[1] === 1 || x[2] === 1)) autoCross(list.map(x => x[0]), list);
  G.undo.push(list); G.redo = [];
  sound(slip ? "bad" : list[0][2] === 1 ? "fill" : "cross");
  if (slip) { applyMode(); note(G.lives > 0 ? `That one was ${G.p.sol[list.find(x => board.wrong.has(x[0]))[0]] ? "a filled square" : "an empty square"}. ${G.lives === 1 ? "1 life" : G.lives + " lives"} left.` : "Out of lives."); }
  after();
  celebrate(was, tip, list);
  if (slip && G.lives <= 0 && !G.over) outOfLives();
}
// Which rows and columns have all their numbers in order, as "axis:line".
function matched(cells) {
  const { n, clues } = G.p, out = new Set();
  for (let axis = 0; axis < 2; axis++) for (let i = 0; i < n; i++)
    if (String(Engine.clueOf(Engine.lineOf(cells, n, axis, i))) === String((axis ? clues.cols : clues.rows)[i])) out.add(`${axis}:${i}`);
  return out;
}
const before = list => { const c = G.cells.slice(); for (const [i, old] of list) c[i] = old; return c; };
// Light up every line this move finished, starting from the square that finished it.
function celebrate(was, tip, list) {
  if (!G || G.over) return;
  const n = G.p.n, lines = [...matched(G.cells)].filter(k => !was.has(k)).map(k => k.split(":").map(Number));
  if (!lines.length) return;
  board.sweep(lines.map(([axis, i]) => ({ axis, i, from: axis ? Math.floor(tip / n) : tip % n })), list.filter(x => x[2] === 2 && x[1] === 0).map(x => x[0]));
  sound("line");
}
function after() {
  board.refresh(); board.draw(); hud();
  if (board.state[0].every(x => x.match) && board.state[1].every(x => x.match)) return finish();
  keep();
}
function step(from, to, back) {
  const list = G[from].pop();
  if (!list) return;
  for (const [i, old, now] of back ? list.slice().reverse() : list) G.cells[i] = back ? old : now;
  G[to].push(list);
  board.clearMarks(); note(""); after();
}

const NEXT_AFTER = 2000;   // how long a finished picture stays up before the next puzzle opens (ms)
function finish() {
  G.over = true; note(""); sound("win");
  const d = S(), t = Math.max(1, Math.round(G.t)), was = d.done[G.id], [kind, arg] = G.slot.split(":");
  const best = !was || t < was.t;
  d.done[G.id] = { t: best ? t : was.t, h: best ? G.hints : was.h, n: (was ? was.n : 0) + 1, at: was ? was.at : Date.now() };
  d.games[G.slot] = { gone: 1, at: Date.now() };
  if (kind === "level" && +arg === d.level) d.level++;
  if (kind === "daily") d.days[arg] = 1;
  if (DIFF[kind]) passBy(kind, G.id);
  Store.save();
  const g = G;
  let timer = 0;
  // Runs once the picture is drawn, and again on the way back if Settings was opened meanwhile.
  const wrapUp = () => {
    clearTimeout(timer);
    if (G !== g || game.hidden) return;
    const next = kind === "level" ? (+arg < POOLS.levels.length ? [`play:level:${+arg + 1}`, `Level ${+arg + 1}`] : ["home", "Back to home"])
      : DIFF[kind] ? [`play:${kind}`, `Next ${DIFF[kind][0].toLowerCase()} puzzle`] : ["leave", kind === "daily" ? "Back to the calendar" : "Back to collection"];
    if (S().set.autoNext && next[0].startsWith("play:")) {      // show the picture for a moment, then carry on
      const go = () => { if (G === g && !game.hidden) play(next[0].slice(5)); };
      note(`${g.p.name}, ${clock(t)}${was && best ? ", a new best time" : ""}`, "Next", go);
      timer = setTimeout(go, NEXT_AFTER);
      return;
    }
    note("");
    openSheet(`<canvas id="won"></canvas><h2>${g.p.name}</h2>
      <p>${clock(t)}${was ? (best ? ", a new best time" : `, best is ${clock(was.t)}`) : ""}${g.hints ? ` with ${plural(g.hints, "hint")}` : ", no hints"}</p>
      ${kind === "level" && +arg === POOLS.levels.length ? `<p>You finished all ${POOLS.levels.length} levels.</p>` : ""}
      <button class="big main" data-a="${next[0]}">${next[1]}</button>${next[0] === "home" || next[0] === "leave" ? "" : `<button class="quiet" data-a="leave">Done for now</button>`}`, false);
    paint($("won"), g.id);
  };
  board.win(() => { g.wrapUp = wrapUp; wrapUp(); });
}
function outOfLives() {
  openSheet(`<h2>Out of lives</h2><p>Start this puzzle over, or keep your progress and carry on without lives.</p>
    <button class="big main" data-a="restart">Start over</button><button class="big" data-a="to-classic">Keep going in Classic</button><button class="quiet" data-a="leave">Leave</button>`, false);
}

// ---- hints: find one line where logic settles something, and say why
const mistakes = () => [...G.cells.keys()].filter(i => G.cells[i] && (G.cells[i] === 1) !== (G.p.sol[i] === 1));
const span = (a, b) => a === b ? `square ${a + 1}` : `squares ${a + 1} to ${b + 1}`;
function findHint() {
  const { n, clues } = G.p;
  let best = null;
  for (let axis = 0; axis < 2; axis++) for (let i = 0; i < n; i++) {
    const line = Engine.lineOf(G.cells, n, axis, i);
    if (!line.includes(0)) continue;
    const clue = (axis ? clues.cols : clues.rows)[i], r = Engine.solveLine(clue, line);
    if (!r) continue;
    const fills = [], crosses = [];
    for (let p = 0; p < n; p++) if (!line[p] && r.cells[p]) (r.cells[p] === 1 ? fills : crosses).push(p);
    const found = fills.length + crosses.length;
    if (!found) continue;
    const need = clue.reduce((a, b) => a + b, 0) + Math.max(0, clue.length - 1);
    const h = { axis, i, clue, line, r, fills, crosses, need, score: fills.length * 2 + crosses.length + (need === n ? 50 : 0) };
    if (!best || h.score > best.score) best = h;
  }
  return best;
}
function explain(h) {
  const where = `${h.axis ? "Column" : "Row"} ${h.i + 1}`, n = G.p.n, { clue, r, line } = h;
  if (!clue.length) return { why: `${where} is 0, so every square is empty.`, use: h.crosses };
  if (h.need === n) return { why: `${where}: ${clue.join(" + ")}${clue.length > 1 ? " plus the gaps between" : ""} makes ${n}, so it fills the whole line exactly.`, use: h.fills.concat(h.crosses) };
  const runs = clue.map((L, j) => ({ L, a: r.first[j], b: r.last[j] }));
  let pick = null;
  for (const k of runs) {
    const use = h.fills.filter(p => p >= k.b && p < k.a + k.L);
    if (use.length && (!pick || use.length > pick.use.length)) pick = { ...k, use };
  }
  if (pick) {
    const { L, a, b, use } = pick, where2 = span(use[0], use[use.length - 1]);
    const same = clue.filter(v => v === L).length > 1 ? `One ${L}` : `The ${L}`;
    const dir = h.axis ? ["highest", "lowest"] : ["furthest left", "furthest right"];
    return { why: a === b ? `${where}: with the marks already there, ${same.toLowerCase()} can only go in ${span(a, a + L - 1)}.`
      : `${where}: at its ${dir[0]} ${same.toLowerCase()} covers ${span(a, a + L - 1)}, and at its ${dir[1]} ${span(b, b + L - 1)}. ${where2[0].toUpperCase() + where2.slice(1)} ${use.length > 1 ? "are" : "is"} filled either way.`, use };
  }
  if (h.fills.length) return { why: `${where}: every way to fit ${clue.join(", ")} fills these squares.`, use: h.fills };
  const total = clue.reduce((a, b) => a + b, 0), have = line.reduce((a, v) => a + (v === 1), 0);
  return { why: have === total ? `${where} already has all its filled squares, so the rest are empty.` : `${where}: none of its numbers can reach ${h.crosses.length > 1 ? "these squares" : "this square"}, so ${h.crosses.length > 1 ? "they're" : "it's"} empty.`, use: h.crosses };
}
function hint() {
  if (G.over) return;
  if (noteAction && noteAction.hint) return noteAction();
  if (mistakes().length) return check("There's a mistake on the board, so fix that first.");
  const h = findHint();
  if (!h) return;
  const { why, use } = explain(h), cells = use.map(p => Engine.cellAt(G.p.n, h.axis, h.i, p));
  board.zoom > 1 && board.setZoom(1);
  board.wrong.clear(); board.focusLine = { axis: h.axis, i: h.i }; board.targets = new Set(cells);
  board.draw();
  const go = () => {
    G.hints++; board.clearMarks(); note("");
    const was = matched(G.cells);
    const list = cells.map(i => [i, 0, G.p.sol[i] ? 1 : 2]);
    for (const [i, , v] of list) G.cells[i] = v;
    if (S().set.autoX) autoCross(cells, list);
    G.undo.push(list); G.redo = []; sound("fill"); after(); celebrate(was, cells[cells.length - 1], list);
  };
  go.hint = true;
  note(why, h.fills.length ? "Fill it in" : "Cross it out", go);
}
function check(lead) {
  if (G.over) return;
  const bad = mistakes();
  board.clearMarks(); note("");
  if (!bad.length) { board.draw(); return note("No mistakes so far."); }
  board.wrong = new Set(bad); board.draw();
  note(typeof lead === "string" ? lead : `${plural(bad.length, "square")} ${bad.length === 1 ? "is" : "are"} wrong, shown in red.`, "Clear", () => {
    const list = bad.map(i => [i, G.cells[i], 0]);
    for (const i of bad) G.cells[i] = 0;
    G.undo.push(list); G.redo = []; note(""); after();
  });
}

// ---- screens
let screen = "home", month = null, selected = null, filter = "all", settingsFrom = null;
const tabs = on => `<nav class="tabs">${[["home", "home", "Main"], ["daily", "day", "Daily"], ["collection", "grid", "Collection"]].map(([s, i, t]) => `<button data-a="${s}" ${s === on ? 'aria-current="page"' : ""}>${icon(i)}${t}</button>`).join("")}</nav>`;
const bar = (title, back, done) => `<header class="bar">${back ? `<button class="icon" data-a="${back}" aria-label="Back">${icon("back")}</button>` : `<span style="width:44px"></span>`}<h1>${title}</h1>${done ? `<button class="text" data-a="${done}">Done</button>` : `<span style="width:44px"></span>`}</header>`;

function show(name, keepScroll) {
  const top = keepScroll && page.querySelector(".scroll") ? page.querySelector(".scroll").scrollTop : 0;
  screen = name; game.hidden = true; page.hidden = false;
  page.innerHTML = SCREENS[name]();
  paintAll(page);
  const sc = page.querySelector(".scroll"); if (sc) sc.scrollTop = top;
  if (name === "home") {
    const last = Object.entries(S().done).filter(([id]) => puzzle(id)).sort((a, b) => b[1].at - a[1].at)[0];
    const cv = $("hero"), id = last ? last[0] : "20-rocket";
    paint(cv, BANK.has(id) || last ? id : "20-rocket", { pad: 20, back: board.pal.card });
  }
  if (name === "touch") startPad();
  if (name === "levels" && !keepScroll) { const now = page.querySelector(".now"); if (now) now.scrollIntoView({ block: "center" }); }
}
const latest = () => Object.keys(S().games).filter(saved).sort((a, b) => S().games[b].at - S().games[a].at)[0];

const SCREENS = {
  home() {
    const lv = S().level, max = POOLS.levels.length, all = lv > max, now = Math.min(lv, max), cont = latest();
    const last = Object.entries(S().done).filter(([id]) => puzzle(id)).sort((a, b) => b[1].at - a[1].at)[0];
    const first = Math.max(1, Math.min(now - 1, max - 3)), trail = [0, 1, 2, 3].map(i => first + i);
    const n = puzzle((saved("level:" + now) || { id: levelId(now) }).id).n, lvSlot = "level:" + now;
    return `<header class="bar"><button class="icon" data-a="flip" aria-label="${isDark() ? "Switch to light mode" : "Switch to dark mode"}">${icon(isDark() ? "sun" : "moon")}</button><span class="space"></span><button class="icon" data-a="stats" aria-label="Your stats">${icon("cup")}</button><button class="icon" data-a="settings" aria-label="Settings">${icon("gear")}</button></header>
    <div class="scroll"><div class="home">
      <div class="hero"><canvas id="hero"></canvas>${last ? `<p>Last solved: ${puzzle(last[0]).name}</p>` : ""}</div>
      <h1 class="word">Nonogram</h1>
      <div class="trail" aria-label="${all ? "All levels finished" : "You are on level " + lv}">${trail.map((l, i) => `${i ? `<i class="${l <= lv ? "done" : ""}"></i>` : ""}<span class="${l < lv ? "done" : l === lv ? "now" : ""}">${l}</span>`).join("")}</div>
      <div class="stack">
        ${cont && cont !== lvSlot ? `<button class="big main" data-a="play:${cont}">Continue<small>${slotInfo(cont).title}, ${clock(S().games[cont].t)}</small></button>` : ""}
        ${all ? "" : `<button class="big ${cont && cont !== lvSlot ? "" : "main"}" data-a="play:${lvSlot}">${saved(lvSlot) ? "Continue level" : "Play level"} ${now}<small>${n} × ${n}</small></button>`}
        <button class="big" data-a="pick">Pick a difficulty</button>
        <button class="quiet" data-a="levels">See all ${max} levels</button>
      </div></div></div>${tabs("home")}`;
  },
  levels() {
    const lv = S().level, by = new Map();
    POOLS.levels.forEach((id, i) => { const n = puzzle(id).n; by.has(n) || by.set(n, []); by.get(n).push([i + 1, levelId(i + 1)]); });
    return bar("Levels", "home") + `<div class="scroll">${[...by].map(([n, list]) => `<h2 class="sec">${n} × ${n}<span>${list.filter(([l]) => l < lv).length} of ${list.length}</span></h2><div class="levels">${list.map(([l, id]) =>
      l < lv ? `<button data-a="detail:${id}:level:${l}" aria-label="Level ${l}, ${puzzle(id).name}, finished"><canvas data-p="${id}"></canvas></button>`
      : l === lv ? `<button class="now" data-a="play:level:${l}" aria-label="Play level ${l}">${l}</button>` : `<button disabled aria-label="Level ${l}, locked">${l}</button>`).join("")}</div>`).join("")}</div>`;
  },
  daily() {
    const today = dayKey(new Date());
    month = month || today.slice(0, 7); selected = selected || today;
    const [y, m] = month.split("-").map(Number), days = new Date(y, m, 0).getDate(), lead = new Date(y, m - 1, 1).getDay();
    let run = 0, d = new Date();
    if (!S().days[today]) d.setDate(d.getDate() - 1);
    while (S().days[dayKey(d)]) { run++; d.setDate(d.getDate() - 1); }
    const id = dailyId(selected), n = puzzle(id).n, done = S().days[selected], slot = "daily:" + selected;
    return bar("Daily puzzle") + `<div class="scroll">
      <div class="month"><header><button class="icon" data-a="month:-1" aria-label="Earlier month">${icon("back")}</button>${new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" })}<button class="icon" data-a="month:1" aria-label="Later month" ${month >= today.slice(0, 7) ? 'style="visibility:hidden"' : ""}>${icon("next")}</button></header>
      <div class="days">${["S", "M", "T", "W", "T", "F", "S"].map(x => `<b>${x}</b>`).join("")}${"<span></span>".repeat(lead)}${Array.from({ length: days }, (_, i) => {
        const k = `${month}-${String(i + 1).padStart(2, "0")}`;
        return `<button data-a="day:${k}" ${k > today ? "disabled" : ""} class="${S().days[k] ? "done" : saved("daily:" + k) ? "part" : ""} ${k === selected ? "sel" : ""}">${i + 1}</button>`;
      }).join("")}</div></div>
      <div class="streak"><div><b>${run}</b><span>day streak</span></div><div><b>${Object.keys(S().days).filter(k => k.startsWith(month)).length}</b><span>finished this month</span></div></div>
      <div class="stack"><button class="big main" data-a="${done ? `detail:${id}:${slot}` : "play:" + slot}">${done ? "See " + puzzle(id).name : saved(slot) ? "Continue" : "Play"}<small>${dayFrom(selected).toLocaleDateString("en-US", { month: "long", day: "numeric" })}, ${n} × ${n}</small></button></div></div>${tabs("daily")}`;
  },
  collection() {
    const all = Object.entries(S().done).filter(([id]) => puzzle(id)).sort((a, b) => b[1].at - a[1].at);
    const sizes = [...new Set(all.map(([id]) => puzzle(id).n))].sort((a, b) => a - b);
    if (filter !== "all" && !sizes.includes(+filter)) filter = "all";
    const list = all.filter(([id]) => filter === "all" || puzzle(id).n === +filter);
    return bar("Collection") + `<div class="scroll">${all.length ? `<div class="chips">${["all", ...sizes].map(s => `<button data-a="filter:${s}" aria-pressed="${String(s) === String(filter)}">${s === "all" ? `All ${all.length}` : `${s} × ${s}`}</button>`).join("")}</div>
      <div class="shelf">${list.map(([id, r]) => `<button data-a="detail:${id}"><canvas data-p="${id}"></canvas>${puzzle(id).name}<small>${clock(r.t)}</small></button>`).join("")}</div>`
      : `<div class="empty"><p>Every picture you finish is kept here with your best time.</p><button class="big main" data-a="play:level:1">Play level 1</button></div>`}</div>${tabs("collection")}`;
  },
  settings() {
    const s = S().set, tog = (k, t) => `<button class="row" role="switch" aria-checked="${!!s[k]}" data-a="set:${k}"><span>${t}</span><i class="tog"></i></button>`;
    return bar("Settings", "settings-back", "settings-back") + `<div class="scroll">
      <div class="group"><button class="row" role="switch" aria-checked="${s.look === "auto"}" data-a="match"><span>Match my phone's light or dark mode</span><i class="tog"></i></button>
      ${s.look === "auto" ? "" : `<div class="seg" role="radiogroup" aria-label="Appearance">${[["light", "Light"], ["dark", "Dark"]].map(([k, t]) => `<button role="radio" aria-checked="${s.look === k}" data-a="look:${k}">${t}</button>`).join("")}</div>`}
      <div class="themes" role="radiogroup" aria-label="Theme">${Object.keys(THEMES).map(k => { const c = colours(k, isDark()); return `<button role="radio" aria-checked="${s.theme === k}" data-a="theme:${k}"><i><u style="background:${c.pill}"></u><u style="background:${c.fill}"></u><u style="background:${c.accent}"></u><u style="background:${c.cell}"></u></i>${THEMES[k][0]}</button>`; }).join("")}</div></div>
      <div class="group"><button class="row" data-a="mode"><span>Game mode</span><small>${s.mode === "classic" ? "Classic" : "Standard"}</small>${icon("next")}</button>${tog("autoNext", "Auto-continue")}${tog("autoX", "Auto-crosses")}${tog("zoom", "Pinch to zoom")}${tog("timer", "Show timer")}</div>
      <p class="tip">Auto-continue opens the next puzzle when you finish a level, or another of the same difficulty when you picked one.</p>
      <p class="tip">Auto-crosses adds the X's once a row or column has all its numbers in order, even if they turn out to be in the wrong spots.</p>
      <div class="group">${tog("sound", "Sounds")}${navigator.vibrate ? tog("buzz", "Vibration") : ""}</div>
      <div class="group"><div class="row"><span>Backup</span><small>${Store.status === "synced" ? "On" : "This device only"}</small></div><button class="row" data-a="transfer"><span>Move or back up progress</span>${icon("next")}</button></div>
      <p class="tip">${Store.status === "synced" ? "Your progress is saved to your account, so it follows you to other devices." : "Your progress is saved on this device. Copy a code now and then to keep a backup."}</p>
      <div class="group"><button class="row" data-a="touch"><span>Touch check</span>${icon("next")}</button></div>
      <p class="tip">If presses land in the wrong place, this shows where your phone feels them.</p>
      <div class="group"><button class="row warn" data-a="ask-reset"><span>Reset progress</span></button></div>
      <p class="tip">No ads. Pictures adapted from game-icons.net (Lorc, Delapouite and contributors, CC BY 3.0), Fluent UI Emoji (Microsoft), Phosphor, Tabler, IconPark and Material Design Icons.</p></div>`;
  },
  touch() {
    return bar("Touch check", "settings-again", "settings-back") + `<div class="scroll"><p class="tip">Press the middle of each circle. A red dot shows where the phone felt your finger.</p>
      <div id="pad">${[[14, 14], [86, 14], [50, 50], [14, 86], [86, 86]].map(([x, y]) => `<i style="left:${x}%;top:${y}%"></i>`).join("")}</div><p id="facts"></p></div>`;
  },
  mode() {
    const m = S().set.mode, row = (k, t, d) => `<div class="group"><button class="row" role="radio" aria-checked="${m === k}" data-a="mode:${k}"><span>${t}</span>${m === k ? `<svg class="tick"><use href="#i-check"/></svg>` : ""}</button></div><p class="tip">${d}</p>`;
    return bar("Game mode", "settings-again", "settings-back") + `<div class="scroll">${row("standard", "Standard", "See mistakes right away. You get 3 lives for each puzzle.")}${row("classic", "Classic", "Place and remove squares freely. Undo, redo, and check for mistakes whenever you want.")}<p class="tip">A change applies to the next puzzle you start.</p></div>`;
  },
};

// After the keyboard closes (or a turn, or a return to the app), an iPhone Home Screen app can be left with the page
// pushed up while it still looks right, so presses land away from what is drawn. Put it back whenever nobody is typing.
const typing = () => { const a = document.activeElement; return !!a && a.matches("textarea:not([readonly]),input"); };
const stopTyping = () => { const a = document.activeElement; if (a && a.matches("textarea,input")) a.blur(); };   // removing a focused box can leave the keyboard state stuck
const shifted = () => { const v = window.visualViewport; return Math.max(Math.abs(scrollY), Math.abs(scrollX), v ? Math.abs(v.offsetTop) : 0, v ? Math.abs(v.offsetLeft) : 0, Math.abs(document.body.getBoundingClientRect().top)); };
const tallest = {};
let fixes = 0, worst = 0;
function straighten() {
  const v = window.visualViewport;
  if (typing() || (v && v.scale > 1.01)) return;
  const off = shifted();
  if (off >= 1) {
    fixes++; worst = Math.max(worst, Math.round(off));
    scrollTo(0, 1); scrollTo(0, 0);
    document.documentElement.scrollTop = document.body.scrollTop = 0;
  }
  // The height can also stay stuck at its with-keyboard size until something as tall as the screen is laid out again.
  if (!navigator.standalone) return;
  const w = innerWidth, h = innerHeight, el = game.hidden ? page : game;
  if (h >= (tallest[w] || 0)) tallest[w] = h;
  else if (tallest[w] - h > 4) {
    const sc = el.querySelector(".scroll"), top = sc ? sc.scrollTop : 0;
    el.style.display = "none"; void el.offsetHeight; el.style.display = "";
    if (sc) sc.scrollTop = top;
    if (innerHeight < tallest[w] - 4) tallest[w] = innerHeight;   // it really is this size now, so don't keep trying
  }
}
let settling = [];
function settle() { settling.forEach(clearTimeout); settling = [0, 150, 400, 900].map(ms => setTimeout(straighten, ms)); }
for (const t of ["resize", "orientationchange", "pageshow", "scroll", "focusout"]) addEventListener(t, settle);
if (window.visualViewport) for (const t of ["resize", "scroll"]) visualViewport.addEventListener(t, settle);
document.addEventListener("pointerup", () => { if (!typing() && shifted() >= 1) settle(); }, true);

function touchFacts() {
  const v = window.visualViewport, b = document.body.getBoundingClientRect(), g = page.getBoundingClientRect(), c = getComputedStyle(page), r = Math.round;
  return `app ${navigator.standalone ? "home screen" : "browser"}, ${(navigator.userAgent.match(/(?:OS|Version)[ /][\d_.]+/g) || ["?"]).join(" ")}
screen ${window.screen.width}x${window.screen.height}, page ${innerWidth}x${innerHeight}, box ${r(g.top)} to ${r(g.bottom)}
view ${v ? `${r(v.width)}x${r(v.height)} at ${r(v.offsetLeft)},${r(v.offsetTop)} x${v.scale.toFixed(2)}` : "none"}
scroll ${r(scrollY)}, body ${r(b.top)}, edges ${c.paddingTop} ${c.paddingBottom}
straightened ${fixes} times, most ${worst}`;
}
function startPad() {
  const pad = $("pad"), out = $("facts");
  let n = 0, miss = [];
  const say = () => { out.textContent = `${n} presses${miss.length ? `, last off by ${miss.join(",")}` : ""}\n${touchFacts()}`; };
  pad.addEventListener("touchstart", e => e.preventDefault(), { passive: false });
  pad.addEventListener("pointerdown", e => {
    const b = pad.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, dot = document.createElement("u");
    const [near] = [...pad.querySelectorAll("i")].map(t => [x - t.offsetLeft - 22, y - t.offsetTop - 22]).sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
    n++; miss = near.map(Math.round);
    dot.style.left = x + "px"; dot.style.top = y + "px"; pad.append(dot); say();
  });
  say();
}

function openSheet(html, closable = true) {
  stopTyping();
  sheet.innerHTML = html; sheet.hidden = veil.hidden = false; veil.dataset.a = closable ? "close" : "";
  sheet.classList.toggle("high", !!sheet.querySelector("textarea"));
  paintAll(sheet);
  const b = sheet.querySelector("button"); if (b) b.focus({ preventScroll: true });
}
function closeSheet() { stopTyping(); sheet.hidden = veil.hidden = true; }

function leave() {
  if (G && !G.over) keep();
  const kind = G ? G.slot.split(":")[0] : "";
  G = null; clearInterval(clockTimer); closeSheet(); board.locked = true;
  show(kind === "daily" ? "daily" : kind === "again" ? "collection" : "home");
}

const ACT = {
  home: () => { closeSheet(); if (G) leave(); show("home"); }, levels: () => show("levels"), collection: () => show("collection"),
  daily: () => { month = selected = null; show("daily"); },
  play: (...a) => play(a.join(":")), fresh: (...a) => play(a.join(":"), true),
  leave, close: closeSheet,
  pick: () => openSheet(`<h2>Pick a difficulty</h2><div class="pick">${Object.entries(DIFF).map(([k, [t, n]]) => `<div><button data-a="play:${k}">${t}<small>${saved(k) ? `${puzzle(saved(k).id).n} × ${puzzle(saved(k).id).n}, in progress` : `${n} × ${n}`}</small></button>${saved(k) ? `<button class="new" data-a="fresh:${k}" aria-label="New ${t} puzzle">New</button>` : ""}</div>`).join("")}</div><button class="quiet" data-a="close">Cancel</button>`),
  detail: (id, ...slot) => {
    const r = S().done[id];
    const p = puzzle(id);
    openSheet(`<canvas data-p="${id}"></canvas><h2>${p.name}</h2><p>${p.n} × ${p.n}${slot[0] === "level" ? `, level ${slot[1]}` : ""}</p>${r ? `<p>Best time ${clock(r.t)}${r.h ? ` with ${plural(r.h, "hint")}` : ""}. Finished ${r.n === 1 ? "once" : r.n + " times"}.</p>` : ""}
      <button class="big main" data-a="play:again:${id}">${saved("again:" + id) ? "Continue replay" : "Play again"}</button><button class="quiet" data-a="close">Close</button>`);
  },
  stats: () => {
    const done = Object.entries(S().done).filter(([id]) => puzzle(id)), by = {};
    for (const [id, r] of done) { const n = puzzle(id).n; (by[n] = by[n] || []).push(r.t); }
    openSheet(`<h2>Your stats</h2><div class="stats"><div><b>${done.length}</b><span>pictures finished</span></div><div><b>${Math.min(S().level - 1, POOLS.levels.length)}</b><span>levels of ${POOLS.levels.length}</span></div>
      ${done.length ? `<table>${Object.keys(by).map(Number).sort((a, b) => a - b).map(n => `<tr><td>${n} × ${n}</td><td>${by[n].length} done</td><td>best ${clock(Math.min(...by[n]))}</td></tr>`).join("")}</table>` : ""}</div><button class="quiet" data-a="close">Close</button>`);
  },
  flip: () => { setOption("look", isDark() ? "light" : "dark"); applyTheme(); show("home"); },
  settings: () => { if (G) keep(); settingsFrom = G ? "game" : screen; show("settings"); },
  "settings-again": () => show("settings"), touch: () => show("touch"),
  "settings-back": () => {
    if (settingsFrom === "game" && G) { page.hidden = true; game.hidden = false; screen = "game"; applyZoom(); board.layout(); hud(); if (G.wrapUp) G.wrapUp(); } else show(SCREENS[settingsFrom] ? settingsFrom : "home");
  },
  set: k => { setOption(k, !S().set[k]); if (k === "sound") sound("fill"); show("settings", true); },
  match: () => { setOption("look", S().set.look === "auto" ? (isDark() ? "dark" : "light") : "auto"); applyTheme(); show("settings", true); },
  look: k => { setOption("look", k); applyTheme(); show("settings", true); },
  theme: k => { setOption("theme", k); applyTheme(); show("settings", true); },
  mode: k => { if (k) setOption("mode", k); show("mode"); },
  transfer: async () => {
    if (G) keep();
    let code = "";
    try { code = await Store.toCode(); } catch (e) { /* very old browser */ }
    openSheet(`<h2>Move or back up progress</h2><p>Copy your code and paste it somewhere safe, or into this game in another place.</p>
      ${code ? `<textarea id="code-out" readonly rows="3" aria-label="Your progress code"></textarea><button class="big main" data-a="copy-code">Copy my code</button>` : "<p>This browser is too old to make a code.</p>"}
      <textarea id="code-in" rows="3" placeholder="Paste a code here" aria-label="Paste a code" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea>
      <p id="code-msg" role="status"></p><button class="big" data-a="use-code">Add this progress</button><button class="quiet" data-a="close">Close</button>`);
    if (code) $("code-out").value = code;
  },
  "copy-code": () => {
    const box = $("code-out"), say = t => { $("code-msg") && ($("code-msg").textContent = t); };
    box.focus(); box.select(); box.setSelectionRange(0, box.value.length);
    const old = () => say(document.execCommand("copy") ? "Copied." : "Press and hold the code, then choose Copy.");
    try { navigator.clipboard.writeText(box.value).then(() => say("Copied."), old); } catch (e) { old(); }
  },
  "use-code": async () => {
    if (!$("code-in").value.trim()) { $("code-msg").textContent = "Paste a code first."; return; }
    try { await Store.useCode($("code-in").value); } catch (e) { $("code-msg").textContent = "That code didn't work. Make sure you copied all of it."; return; }
    G = null; settingsFrom = "home"; applyTheme(); show("settings");
    openSheet(`<h2>Progress added</h2><p>You're on level ${Math.min(S().level, POOLS.levels.length)} with ${plural(Object.keys(S().done).filter(id => puzzle(id)).length, "finished picture")}.</p><button class="big main" data-a="home">Play</button>`);
  },
  "ask-reset": () => openSheet(`<h2>Reset progress?</h2><p>This erases your levels, collection and best times on every device. It can't be undone.</p><button class="big main" style="background:var(--bad)" data-a="reset">Erase everything</button><button class="quiet" data-a="close">Cancel</button>`),
  reset: () => { const set = S().set; Store.data = blankSave(); Store.data.set = set; Store.data.reset = Date.now(); G = null; Store.save(); closeSheet(); show("home"); },
  month: d => { const [y, m] = month.split("-").map(Number); month = dayKey(new Date(y, m - 1 + +d, 1)).slice(0, 7); const t = dayKey(new Date()); selected = month === t.slice(0, 7) ? t : month + "-01"; show("daily", true); },
  day: k => { selected = k; show("daily", true); },
  filter: f => { filter = f; show("collection"); },
  undo: () => G && !G.over && step("undo", "redo", true), redo: () => G && !G.over && step("redo", "undo", false),
  zoom: () => { if (!G || G.over) return; const big = board.zoom <= 1; board.setZoom(big ? 1.7 : 1); if (big && !zoomTip) { zoomTip = true; note("Move the board with two fingers. Pinch to zoom in or out."); } },
  tool: () => setTool(3 - board.tool), hint, check, note: () => noteAction && noteAction(),
  "to-classic": () => { G.mode = "classic"; G.lives = 3; closeSheet(); applyMode(); note("Carrying on in Classic."); keep(); },
};
// Restarting keeps the same puzzle, even in a difficulty where "New" would skip it.
ACT.restart = () => { const s = G.slot; delete S().games[s]; play(s); };

document.addEventListener("click", e => {
  const el = e.target.closest("[data-a]");
  if (!el || !el.dataset.a || el.disabled) return;
  const [name, ...args] = el.dataset.a.split(":");
  if (ACT[name]) ACT[name](...args);
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { if (!sheet.hidden && veil.dataset.a) closeSheet(); return; }
  if (!sheet.hidden || game.hidden || !G) return;
  const k = e.key.toLowerCase();
  if (k === "z") e.shiftKey ? ACT.redo() : ACT.undo(); else if (k === "y") ACT.redo();
  else if (k === "h" && !e.metaKey && !e.ctrlKey) hint(); else return;
  e.preventDefault();
});
document.addEventListener("visibilitychange", () => { if (document.hidden) { if (G && !G.over) keep(); Store.push(); } else settle(); });
addEventListener("pagehide", () => { if (G && !G.over) keep(); });
systemDark.addEventListener("change", () => { applyTheme(); if (!page.hidden) show(screen, true); });

function start(d) {
  Store.load(); applyTheme();
  if (d && d.slot && saved(d.slot)) play(d.slot); else show(d && SCREENS[d.screen] && d.screen !== "mode" && d.screen !== "touch" ? d.screen : "home");
  Store.onchange = () => { applyTheme(); if (!page.hidden && sheet.hidden) show(screen, true); };
  Store.connect(); settle();
  if (window.OFFLINE_COPY) OFFLINE_COPY();
  if (document.fonts) document.fonts.load("600 14px Figtree").then(() => board.layout(), () => {});
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => { if (G && !G.over) keep(); return { slot: G && !G.over ? G.slot : null, screen }; });
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
}
