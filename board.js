// The puzzle grid: drawing, touch, zoom and keyboard. Knows nothing about levels or saving.
"use strict";
// A finished line lights up square by square, starting where the finger was: each square grows, holds, then fades (ms).
const SWEEP = { step: 20, grow: 200, hold: 260, fade: 220, settle: 320 };
class Board {
  constructor(canvas, stage, on) {
    this.cv = canvas; this.stage = stage; this.on = on; this.ctx = canvas.getContext("2d");
    this.tool = 1; this.zoom = 1; this.sx = this.sy = 0;
    this.pointers = new Map(); this.stroke = null; this.cursor = null; this.focusLine = null;
    this.targets = new Set(); this.wrong = new Set(); this.pop = 1; this.pal = {}; this.canZoom = true; this.sweeps = [];
    canvas.addEventListener("pointerdown", e => this.down(e));
    canvas.addEventListener("pointermove", e => this.move(e));
    for (const t of ["touchstart", "touchmove"]) canvas.addEventListener(t, e => e.cancelable && e.preventDefault(), { passive: false });   // keep iOS from treating a press as a scroll, zoom or text selection
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(t, e => this.up(e, t));
    canvas.addEventListener("pointerleave", () => { if (!this.stroke && this.hover) { this.hover = null; this.draw(); } });
    canvas.addEventListener("contextmenu", e => e.preventDefault());
    canvas.addEventListener("wheel", e => this.wheel(e), { passive: false });
    canvas.addEventListener("keydown", e => this.key(e));
    canvas.addEventListener("blur", () => { this.cursor = null; this.draw(); });
    this.watch = new ResizeObserver(() => this.layout());
    this.watch.observe(stage);
  }

  open(n, clues, cells) {
    this.n = n; this.clues = clues; this.cells = cells; this.locked = false; this.pop = 1;
    this.zoom = 1; this.sx = this.sy = 0; this.stroke = null; this.cursor = this.hover = null;
    this.pointers.clear(); this.pinch = null; this.sweeps = []; this.wrong.clear(); this.clearMarks(); this.refresh(); this.layout();
  }
  // Light up finished lines: [{axis, i, from}], from = the square to start at. fresh = X's just added, shown as the light reaches them.
  sweep(lines, fresh) {
    if (!lines.length) return;
    const t0 = performance.now(), still = matchMedia("(prefers-reduced-motion:reduce)").matches;
    this.sweeps = this.sweeps.filter(s => !lines.some(l => l.axis === s.axis && l.i === s.i));
    for (const l of lines) this.sweeps.push({ ...l, t0, still, fresh: new Set(fresh), end: (still ? 0 : Math.max(l.from, this.n - 1 - l.from) * SWEEP.step) + SWEEP.grow + SWEEP.hold });
    if (this.sweeping) return;
    this.sweeping = true;
    const step = () => {
      const now = performance.now();
      this.sweeps = this.sweeps.filter(s => now - s.t0 < s.end + SWEEP.settle && this.state[s.axis][s.i].match);
      this.draw();
      if (this.sweeps.length) requestAnimationFrame(step); else this.sweeping = false;
    };
    requestAnimationFrame(step);
  }
  // What each lit square looks like right now: k = size, a = strength, wait = its X has not appeared yet.
  glow() {
    const out = new Map(), now = performance.now(), ease = x => 1 - (1 - x) ** 2, unit = x => Math.max(0, Math.min(1, x));
    for (const s of this.sweeps) for (let p = 0; p < this.n; p++) {
      const at = Engine.cellAt(this.n, s.axis, s.i, p), t = now - s.t0 - (s.still ? 0 : Math.abs(p - s.from) * SWEEP.step);
      const k = s.still ? 1 : ease(unit(t / SWEEP.grow)), a = 1 - unit((t - SWEEP.grow - SWEEP.hold) / SWEEP.fade), old = out.get(at);
      const g = { k: t < 0 ? 0 : k, a, wait: t < 0 && s.fresh.has(at) };
      out.set(at, !old ? g : { ...(g.k * g.a > old.k * old.a ? g : old), wait: g.wait && old.wait });
    }
    return out;
  }
  clearMarks() { this.focusLine = null; this.targets.clear(); }

  // Work out which clue numbers are finished.
  refresh() {
    const { n, cells } = this;
    this.state = [0, 1].map(axis => (axis ? this.clues.cols : this.clues.rows).map((clue, i) => {
      const line = Engine.lineOf(cells, n, axis, i);
      const match = String(Engine.clueOf(line)) === String(clue);   // right numbers in the right order, wherever they sit
      return { match, full: match && !line.includes(0), done: Engine.doneClues(clue, line) };
    }));
  }

  layout() {
    if (!this.n) return;
    const W = this.stage.clientWidth, H = this.stage.clientHeight;
    if (!W || !H) return;
    const { n, ctx } = this, rows = this.clues.rows, cols = this.clues.cols;
    const deep = Math.max(1, ...cols.map(c => c.length));
    let s = Math.min(W, H) / (n * 1.25), f;
    for (let k = 0; k < 6; k++) {
      f = Math.max(10.5, Math.min(20, s * .66));
      ctx.font = this.font(f);
      this.gap = f * .55;                              // clear space between numbers, so 1 13 2 never reads as 1132
      this.gx = Math.ceil(Math.max(...rows.map(c => this.widths(c).reduce((a, b) => a + b, 0) + this.gap * Math.max(0, c.length - 1))) + f * 1.1 + 5);
      this.lh = f * 1.16;
      this.gy = Math.ceil(deep * this.lh + f * .7 + 5);
      s = Math.min((W - this.gx - 2) / n, (H - this.gy - 2) / n, 56);
    }
    this.f = f; this.base = s; this.s = s * this.zoom;
    this.vw = Math.min(n * this.s, W - this.gx - 2);
    this.vh = Math.min(n * this.s, H - this.gy - 2);
    this.clampScroll();
    const w = this.gx + this.vw + 2, h = this.gy + this.vh + 2, r = window.devicePixelRatio || 1;
    this.cv.width = Math.round(w * r); this.cv.height = Math.round(h * r);
    this.cv.style.width = w + "px"; this.cv.style.height = h + "px";
    this.r = r; this.on.zoom(this.zoom);
    this.draw();
  }
  font(f, w = 600) { return `${w} ${f}px Figtree, system-ui, sans-serif`; }
  widths(clue) { return (clue.length ? clue : [0]).map(v => this.ctx.measureText(v).width); }
  clampScroll() {
    const full = this.n * this.s;
    this.sx = Math.max(0, Math.min(full - this.vw, this.sx));
    this.sy = Math.max(0, Math.min(full - this.vh, this.sy));
  }
  setZoom(z, cx = this.vw / 2, cy = this.vh / 2) {
    z = Math.max(1, Math.min(2.6, z));
    const gx = (this.sx + cx) / this.s, gy = (this.sy + cy) / this.s;
    this.zoom = z; this.s = this.base * z;
    this.sx = gx * this.s - cx; this.sy = gy * this.s - cy;
    this.layout();
  }

  draw() {
    if (!this.n || !this.r || !this.vw) return;
    const { ctx, n, s, gx, gy, vw, vh, pal, cells } = this;
    ctx.setTransform(this.r, 0, 0, this.r, 0, 0);
    ctx.clearRect(0, 0, gx + vw + 4, gy + vh + 4);
    const X = i => Math.round((gx + i * s - this.sx) * this.r) / this.r, Y = i => Math.round((gy + i * s - this.sy) * this.r) / this.r;
    const at = this.stroke ? this.stroke.head : this.cursor || this.hover;
    const won = this.locked === "won";

    // clue strips
    ctx.textBaseline = "middle";
    const strip = (axis, i) => {
      const clue = (axis ? this.clues.cols : this.clues.rows)[i], st = this.state[axis][i];
      const hot = at && (axis ? at.c : at.r) === i, hinted = this.focusLine && this.focusLine.axis === axis && this.focusLine.i === i;
      const a = axis ? X(i) : Y(i), pad = Math.min(2, s * .06);
      const sw = this.sweeps.find(w => w.axis === axis && w.i === i), done = sw ? Math.max(0, Math.min(1, (performance.now() - sw.t0 - sw.end) / SWEEP.settle)) : 1;
      ctx.save();
      if (sw && done && !sw.still) {                   // the numbers give a small bounce as the light goes out
        const z = 1 - .2 * Math.sin(done * Math.PI), cx = axis ? a + s / 2 : gx / 2, cy = axis ? gy / 2 : a + s / 2;
        ctx.translate(cx, cy); ctx.scale(z, z); ctx.translate(-cx, -cy);
      }
      ctx.beginPath();
      if (axis) ctx.roundRect(a + pad, 1, s - pad * 2, gy - 5, Math.min(6, s / 4)); else ctx.roundRect(1, a + pad, gx - 5, s - pad * 2, Math.min(6, s / 4));
      ctx.fillStyle = hinted || hot ? pal.hot : st.full ? pal.page : pal.pill;
      ctx.fill();
      if (sw) { ctx.globalAlpha = (1 - done) * .28; ctx.fillStyle = pal.accent; ctx.fill(); ctx.globalAlpha = 1; }
      ctx.lineWidth = hinted ? 2 : 1; ctx.strokeStyle = hinted ? pal.accent : pal.edge; ctx.stroke();
      const nums = clue.length ? clue : [0], w = this.widths(clue);
      if (axis) {
        ctx.textAlign = "center";
        nums.forEach((v, j) => {
          ctx.fillStyle = st.full || st.done[j] ? pal.spent : pal.clue;
          ctx.fillText(v, a + s / 2, gy - 4 - this.f * .3 - this.lh * (nums.length - j - .5));
        });
      } else {
        ctx.textAlign = "right";
        let x = gx - 4 - this.f * .5;
        for (let j = nums.length - 1; j >= 0; j--) {
          ctx.fillStyle = st.full || st.done[j] ? pal.spent : pal.clue;
          ctx.fillText(nums[j], x, a + s / 2 + .5);
          x -= w[j] + this.gap;
        }
      }
      ctx.restore();
    };
    if (!won) {
      ctx.font = this.font(this.f);
      ctx.save(); ctx.beginPath(); ctx.rect(gx, 0, vw + 2, gy); ctx.clip();
      for (let i = 0; i < n; i++) strip(1, i);
      ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(0, gy, gx, vh + 2); ctx.clip();
      for (let i = 0; i < n; i++) strip(0, i);
      ctx.restore();
    }

    // grid
    ctx.save(); ctx.beginPath(); ctx.rect(gx, gy, vw + 1, vh + 1); ctx.clip();
    ctx.fillStyle = pal.cell; ctx.fillRect(gx, gy, vw, vh);
    if (!won) {
      const wash = (axis, i, col) => { ctx.fillStyle = col; axis ? ctx.fillRect(X(i), gy, s, vh) : ctx.fillRect(gx, Y(i), vw, s); };
      if (this.focusLine) wash(this.focusLine.axis, this.focusLine.i, pal.wash);
      if (at) { wash(0, at.r, pal.wash); wash(1, at.c, pal.wash); }
    }
    const glow = this.sweeps.length ? this.glow() : null;
    for (let i = 0; i < n * n; i++) {
      const v = cells[i], g = glow && glow.get(i);
      if (!v && !g) continue;
      const c = i % n, r = (i - c) / n, x = X(c), y = Y(r), w = X(c + 1) - x, h = Y(r + 1) - y;
      const bad = this.wrong.has(i);
      const shine = () => {
        if (!g || !g.k || !g.a || bad) return;
        ctx.globalAlpha = g.a * (v === 1 ? 1 : pal.haze); ctx.fillStyle = v === 1 ? pal.glow : pal.accent;
        ctx.fillRect(x + w * (1 - g.k) / 2, y + h * (1 - g.k) / 2, w * g.k, h * g.k); ctx.globalAlpha = 1;
      };
      if (v !== 1) shine();
      if (!v || g && g.wait) continue;
      if (v === 1) {
        ctx.fillStyle = bad ? pal.bad : pal.fill;
        const k = won ? Math.max(0, Math.min(1, this.pop * 2.2 - (r + c) / (2 * n) * 1.2)) : 1;
        if (k === 1) ctx.fillRect(x, y, w, h);
        else ctx.fillRect(x + w * (1 - k) / 2, y + h * (1 - k) / 2, w * k, h * k);
        shine();
      } else if (!won) {
        const p = s * .3;
        ctx.strokeStyle = bad ? pal.bad : pal.cross; ctx.lineWidth = Math.max(1.4, s * .08); ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(x + p, y + p); ctx.lineTo(x + w - p, y + h - p); ctx.moveTo(x + w - p, y + p); ctx.lineTo(x + p, y + h - p); ctx.stroke();
      }
    }
    if (!won) {
      for (const major of [false, true]) {
        ctx.strokeStyle = major ? pal.major : pal.minor; ctx.lineWidth = major ? 2 : 1; ctx.lineCap = "butt";
        ctx.beginPath();
        for (let i = 0; i <= n; i++) {
          const big = i % 5 === 0 || i === n;
          if (big !== major) continue;
          const o = i === 0 ? 1 : i === n ? -1 : 0, e = major ? o : .5 / this.r;
          ctx.moveTo(X(i) + e, gy); ctx.lineTo(X(i) + e, gy + vh);
          ctx.moveTo(gx, Y(i) + e); ctx.lineTo(gx + vw, Y(i) + e);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = pal.accent; ctx.lineWidth = Math.max(2, s * .11);
      for (const i of this.targets) { const c = i % n, r = (i - c) / n; ctx.strokeRect(X(c) + 1.5, Y(r) + 1.5, s - 3, s - 3); }
      if (this.cursor) { ctx.lineWidth = 3; ctx.strokeRect(X(this.cursor.c) + 1.5, Y(this.cursor.r) + 1.5, s - 3, s - 3); }
    }
    ctx.restore();

    // running count beside the finger
    const k = this.stroke;
    if (k && k.idx.length > 1) {
      const label = String(k.idx.length), fs = 19, w = Math.max(38, label.length * 12 + 22), h = 34;
      ctx.font = this.font(fs, 800);
      const x = Math.max(2, Math.min(gx + vw - w, k.x - w / 2)), y = k.y - 74 < 0 ? k.y + 40 : k.y - 74;
      ctx.fillStyle = pal.accent; ctx.beginPath(); ctx.roundRect(x, Math.min(y, gy + vh - h), w, h, 17); ctx.fill();
      ctx.fillStyle = pal.on; ctx.textAlign = "center"; ctx.fillText(label, x + w / 2, Math.min(y, gy + vh - h) + h / 2 + 1);
    }
  }

  // ---- input
  pos(e) { const b = this.cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }
  cell(p, clamp) {
    let c = Math.floor((p.x - this.gx + this.sx) / this.s), r = Math.floor((p.y - this.gy + this.sy) / this.s);
    if (clamp) { c = Math.max(0, Math.min(this.n - 1, c)); r = Math.max(0, Math.min(this.n - 1, r)); }
    else if (p.x < this.gx || p.y < this.gy || c < 0 || r < 0 || c >= this.n || r >= this.n) return null;
    return { c, r };
  }
  down(e) {
    if (this.locked) return;
    e.preventDefault(); this.cursor = null;
    if (e.pointerType !== "touch") this.cv.focus({ preventScroll: true });
    if (e.isPrimary) {                                 // first finger down: anything still remembered is a lift the phone never reported
      if (this.stroke) this.finish();
      this.pointers.clear(); this.pinch = null;
      if (this.locked) return;
    }
    const p = this.pos(e), tool = e.button === 2 ? 3 - this.tool : this.tool;
    this.pointers.set(e.pointerId, p);
    try { this.cv.setPointerCapture(e.pointerId); } catch (x) {}
    const k = this.stroke;
    if (k && (!this.canZoom || k.axis !== null && e.timeStamp - k.t > 200)) {   // the other hand starts a new mark: keep the first one
      this.finish(); this.pointers.delete(k.id);
      if (this.locked) return;
    }
    if (this.pointers.size === 2 && this.canZoom) {    // second finger: move the board, unless both turn out to be quick taps
      const taps = this.pinch && !this.pinch.moved ? this.pinch.taps : this.stroke ? [{ at: this.stroke.start, tool: this.stroke.tool, p }] : [];
      this.cancel();
      taps.push({ at: this.cell(p), tool, p });
      this.pinch = { from: new Map(this.pointers), taps, t: e.timeStamp, moved: false };
      this.grip();
      return;
    }
    if (this.pointers.size > 2 || this.pinch) return;
    const at = this.cell(p);
    if (!at) return;
    this.begin(at, tool, p, e.pointerId);
    this.stroke.t = e.timeStamp; this.stroke.slop = e.pointerType === "touch" ? Math.min(9, this.s * .5) : 0;
  }
  // Remember where two fingers hold the board, to measure their movement from.
  grip() {
    const [a, b] = [...this.pointers.values()];
    Object.assign(this.pinch, { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), z: this.zoom, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  begin(at, tool, p, id) {
    const from = this.cells[at.r * this.n + at.c];
    this.clearMarks(); this.on.touch();
    this.stroke = { id, tool, x0: p.x, y0: p.y, slop: 0, start: at, head: at, from, to: from === tool ? 0 : tool, idx: [], old: [], x: p.x, y: p.y, axis: null };
    this.extend(at);
  }
  // The stroke is a straight run from where it began, so sliding back shortens it.
  extend(at) {
    const k = this.stroke, n = this.n;
    const dr = at.r - k.start.r, dc = at.c - k.start.c;
    if (!dr && !dc) k.axis = null; else if (k.axis === null) k.axis = Math.abs(dc) >= Math.abs(dr) ? 0 : 1;
    const len = k.axis === null ? 0 : k.axis ? dr : dc, step = Math.sign(len);
    k.idx.forEach((i, j) => this.cells[i] = k.old[j]);
    k.idx = []; k.old = [];
    for (let d = 0; d <= Math.abs(len); d++) {
      const r = k.start.r + (k.axis === 1 ? d * step : 0), c = k.start.c + (k.axis === 0 ? d * step : 0), i = r * n + c;
      if (this.cells[i] === k.from) { k.idx.push(i); k.old.push(this.cells[i]); this.cells[i] = k.to; }
      k.head = { r, c };
    }
    this.refresh(); this.draw();
  }
  move(e) {
    const p = this.pos(e);
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p);
    if (this.pinch && !this.pinch.moved) {
      const o = this.pinch.from.get(e.pointerId);
      if (!o || Math.hypot(p.x - o.x, p.y - o.y) < 10) return;
      this.pinch.moved = true;
      if (this.pointers.size >= 2) this.grip();
      return;
    }
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()], x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
      this.sx -= x - this.pinch.x; this.sy -= y - this.pinch.y; this.pinch.x = x; this.pinch.y = y;
      this.setZoom(this.pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / this.pinch.d, x - this.gx, y - this.gy);
      return;
    }
    const k = this.stroke;
    if (k && k.id === e.pointerId) {
      if (k.slop && Math.hypot(p.x - k.x0, p.y - k.y0) < k.slop) return;   // a fingertip rolls a little; that is still one square
      k.slop = 0; k.x = p.x; k.y = p.y;
      const at = this.cell(p, true), before = k.idx.length, h = k.head;
      const along = k.axis === 0 ? at.c !== h.c : k.axis === 1 ? at.r !== h.r : at.c !== h.c || at.r !== h.r;
      if (along) { this.extend(at); if (k.idx.length !== before) this.on.tick(); } else this.draw();
    } else if (e.pointerType === "mouse" && !this.locked) { this.hover = this.cell(p); this.draw(); }
  }
  up(e, type) {
    if (type === "lostpointercapture" && !this.pointers.has(e.pointerId)) return;   // the usual end of a press, already handled
    this.pointers.delete(e.pointerId);
    if (this.pinch) {
      if (this.pointers.size) return;
      const q = this.pinch;
      this.pinch = null;
      if (type === "pointerup" && !q.moved && e.timeStamp - q.t < 500) for (const { at, tool, p } of q.taps) if (at && !this.locked) { this.begin(at, tool, p, -1); this.finish(); }
      return;
    }
    const k = this.stroke;
    if (!k || k.id !== e.pointerId) return;
    this.finish();
  }
  finish() {
    const k = this.stroke;
    this.stroke = null;
    this.on.stroke(k.idx.map((i, j) => [i, k.old[j], k.to]));
    this.draw();
  }
  cancel() {
    const k = this.stroke;
    if (!k) return;
    k.idx.forEach((i, j) => this.cells[i] = k.old[j]);
    this.stroke = null; this.refresh(); this.draw();
  }
  wheel(e) {
    if (this.locked || !this.canZoom) return;
    e.preventDefault();
    const p = this.pos(e);
    if (e.ctrlKey || e.metaKey || this.zoom === 1) this.setZoom(this.zoom * Math.exp(-e.deltaY * .003), p.x - this.gx, p.y - this.gy);
    else { this.sx += e.deltaX; this.sy += e.deltaY; this.clampScroll(); this.draw(); }
  }
  key(e) {
    if (this.locked || e.ctrlKey || e.metaKey || this.stroke) return;
    const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (d) {
      const c = this.cursor;
      this.cursor = c ? { r: (c.r + d[0] + this.n) % this.n, c: (c.c + d[1] + this.n) % this.n } : { r: 0, c: 0 };
      this.sx = Math.min(this.cursor.c * this.s, Math.max(this.sx, (this.cursor.c + 1) * this.s - this.vw));
      this.sy = Math.min(this.cursor.r * this.s, Math.max(this.sy, (this.cursor.r + 1) * this.s - this.vh));
      this.draw();
    } else if (this.cursor && (e.key === " " || e.key === "Enter" || e.key.toLowerCase() === "x")) {
      this.begin(this.cursor, e.key.toLowerCase() === "x" ? 2 : 1, { x: -99, y: -99 }, -1);
      this.finish();
    } else return;
    e.preventDefault();
  }

  win(done) {
    this.locked = "won"; this.zoom = 1; this.sweeps = []; this.clearMarks(); this.wrong.clear(); this.cursor = this.hover = null;
    this.layout();
    const t0 = performance.now(), ms = matchMedia("(prefers-reduced-motion:reduce)").matches ? 1 : 900;
    const step = t => {
      this.pop = Math.min(1, Math.max(0, (t - t0) / ms)); this.draw();
      this.pop < 1 ? requestAnimationFrame(step) : done();
    };
    requestAnimationFrame(step);
  }
}
