// Progress: kept in this browser straight away, and copied to the player's private
// online storage when the page has it, so another device can pick it up.
"use strict";
const SAVE_KEY = "nonogram.save.v1";
const blankSave = () => ({
  v: 1, reset: 0, level: 1,          // level = the first one not finished yet
  path: 2, old: 0,                   // which level path this save follows, and how many levels were finished on the first one
  set: { at: 0, look: "auto", theme: "classic", mode: "classic", autoX: true, autoNext: true, timer: true, zoom: true, sound: false, buzz: true },
  done: {},                          // puzzle id -> {t: best seconds, n: times finished, at: first finished, h: hints on best run}
  games: {},                         // slot -> unfinished game, or {gone: 1} once finished
  days: {},                          // "2026-12-27" -> 1 when that daily is finished
  next: { easy: 0, medium: 0, hard: 0, expert: 0 },
});

// Saves from before every puzzle became 5, 10, 15 or 20 wide: keep the level number and remember which levels were
// finished on the old path. A puzzle that was started can still be finished; one with nothing filled in is dropped.
function upgradeSave(x) {
  if (!x || x.path === 2) return x;
  const s = JSON.parse(JSON.stringify(x)), g = s.games = s.games || {}, begun = k => g[k] && !g[k].gone && /1/.test(g[k].c);
  s.level = s.level || 1;
  for (const k of ["level:" + s.level, "easy", "medium", "hard", "expert"]) if (g[k] && !g[k].gone && !begun(k)) delete g[k];
  s.old = s.level - (begun("level:" + s.level) ? 0 : 1);
  const { easy, medium } = g;                         // Easy used to be 10 x 10, which is Medium now
  delete g.easy; delete g.medium;
  if (easy) g.medium = easy;
  if (medium) g.easy = medium;
  s.next = {}; s.path = 2;
  return s;
}

const Store = {
  data: blankSave(), cloud: null, status: "local", onchange: null, _timer: 0,

  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (raw && raw.v === 1) this.data = this.merge(blankSave(), raw);
    } catch (e) { /* storage blocked or empty: start fresh */ }
  },

  // Combine two saves without losing anything finished on either.
  merge(a, b) {
    a = upgradeSave(a); b = upgradeSave(b);
    if ((a.reset || 0) !== (b.reset || 0)) {
      const win = (a.reset || 0) > (b.reset || 0) ? a : b;
      const m = Object.assign(blankSave(), JSON.parse(JSON.stringify(win)));
      m.set = Object.assign(blankSave().set, m.set);   // a setting added since that save keeps its default
      return m;
    }
    const m = blankSave();
    m.reset = a.reset || 0;
    m.level = Math.max(a.level || 1, b.level || 1);
    m.old = Math.max(a.old || 0, b.old || 0);
    const sa = a.set || {}, sb = b.set || {};
    Object.assign(m.set, (sa.at || 0) > (sb.at || 0) ? sa : sb);
    for (const s of [a.done || {}, b.done || {}]) for (const id in s) {
      const x = m.done[id], y = s[id];
      m.done[id] = !x ? { ...y } : {
        t: Math.min(x.t, y.t), h: x.t <= y.t ? x.h : y.h,
        n: Math.max(x.n, y.n), at: Math.min(x.at, y.at),
      };
    }
    const old = Date.now() - 45 * 864e5;
    for (const s of [a.games || {}, b.games || {}]) for (const k in s) {
      if (s[k].gone && s[k].at < old) continue;
      if (!m.games[k] || s[k].at > m.games[k].at) m.games[k] = { ...s[k] };
    }
    Object.assign(m.days, a.days, b.days);
    for (const d in m.next) m.next[d] = Math.max((a.next || {})[d] || 0, (b.next || {})[d] || 0);
    return m;
  },

  save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) { /* keep playing */ }
    if (this.cloud) { clearTimeout(this._timer); this._timer = setTimeout(() => this.push(), 3000); }
  },

  async push() {
    clearTimeout(this._timer); this._timer = 0;
    if (!this.cloud || this._busy) { this._again = !!this.cloud; return; }
    this._busy = true;
    const text = JSON.stringify(this.data);
    try {
      if (text !== this._sent) { await this.cloud.set({ save: text }); this._sent = text; }
      this.status = "synced";
    } catch (e) { this.status = "local"; }
    this._busy = false;
    if (this._again) { this._again = false; this.save(); }
  },

  // A save squeezed into text, to move between places or keep as a backup.
  async toCode() {
    const zip = new Blob([JSON.stringify(this.data)]).stream().pipeThrough(new CompressionStream("gzip"));
    const bytes = new Uint8Array(await new Response(zip).arrayBuffer());
    let s = "";
    for (const b of bytes) s += String.fromCharCode(b);
    return "NONO1-" + btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  // Adds a code's progress to what is here. Throws if the text isn't a whole, valid code.
  async useCode(text) {
    text = text.replace(/\s+/g, "");
    if (!text.startsWith("NONO1-")) throw new Error("not a code");
    const raw = atob(text.slice(6).replace(/-/g, "+").replace(/_/g, "/"));
    const zip = new Blob([Uint8Array.from(raw, c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("gzip"));
    const save = this.clean(JSON.parse(await new Response(zip).text()));
    save.reset = this.data.reset = Math.max(save.reset, this.data.reset || 0);   // adding never erases
    this.data = this.merge(this.data, save);
    this.save();
  },
  // Keep only the fields and shapes this game writes itself.
  clean(x) {
    if (!x || x.v !== 1) throw new Error("not a save");
    const out = blankSave(), num = v => Number.isFinite(+v) ? Math.max(0, +v) : 0, key = k => /^[\w:~-]{1,80}$/.test(k);
    const each = (o, f) => { for (const k of Object.keys(o || {})) if (key(k) && o[k]) f(k, o[k]); };
    out.reset = num(x.reset); out.level = Math.max(1, Math.floor(num(x.level)));
    out.path = x.path === 2 ? 2 : 1; out.old = Math.floor(num(x.old));
    const s = x.set || {};
    for (const k in out.set) if (typeof s[k] === typeof out.set[k] && (typeof s[k] !== "string" || key(s[k]))) out.set[k] = s[k];
    each(x.done, (k, d) => out.done[k] = { t: num(d.t) || 1, n: num(d.n) || 1, at: num(d.at), h: num(d.h) });
    each(x.games, (k, g) => {
      if (g.gone) out.games[k] = { gone: 1, at: num(g.at) };
      else if (key(String(g.id)) && /^[012]{1,400}$/.test(g.c)) out.games[k] = { id: String(g.id), c: g.c, t: num(g.t), h: num(g.h), l: Math.min(3, num(g.l)), m: g.m === "standard" ? "standard" : "classic", at: num(g.at) };
    });
    each(x.days, k => { if (/^\d{4}-\d\d-\d\d$/.test(k)) out.days[k] = 1; });
    for (const d in out.next) out.next[d] = Math.floor(num((x.next || {})[d]));
    return upgradeSave(out);
  },

  async connect() {
    if (!window.claude || !window.claude.use) return;
    try {
      const [db, user] = await Promise.all([window.claude.use("db"), window.claude.use("user")]);
      const id = db && user && await user.id();
      if (!id) return;
      const doc = db.doc("data/users/" + id + "/progress");
      doc.onSnapshot(snap => {
        const fromCache = snap.metadata && snap.metadata.fromCache;
        if (!snap.exists && fromCache) return;        // not a real answer yet
        if (snap.exists) {
          const text = snap.data().save;
          if (text !== this._sent) {
            try { this.data = this.merge(this.data, JSON.parse(text)); } catch (e) { return; }
            this._sent = text;
            try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) {}
            if (this.onchange) this.onchange();
          }
        }
        if (fromCache) return;
        const first = !this.cloud;
        this.cloud = doc; this.status = "synced";
        if (first) this.save();                        // send up anything only this device has
      }, () => { this.status = "local"; });
    } catch (e) { /* offline or not offered: this browser still has everything */ }
  },
};
