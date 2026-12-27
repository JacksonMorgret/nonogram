// Nonogram logic: clues, a line solver, and a whole-puzzle solver.
// Cells are 0 unknown, 1 filled, 2 crossed out. Works in the page and in Node.
(function (root) {
  "use strict";

  // Run lengths in a line, e.g. [1,1,0,1] -> [2,1]. An empty line gives [].
  function clueOf(line) {
    const out = [];
    let run = 0;
    for (const v of line) {
      if (v === 1) run++;
      else if (run) { out.push(run); run = 0; }
    }
    if (run) out.push(run);
    return out;
  }

  // Everything logic can say about one line. Returns null if the marks contradict the clue,
  // otherwise {cells, first, last}: forced cells plus the earliest/latest start of each run.
  function solveLine(clue, line) {
    const n = line.length, k = clue.length;
    // crosses before i / fits: can clue[j] start at i?
    const nextCross = new Int16Array(n + 1);
    nextCross[n] = n;
    for (let i = n - 1; i >= 0; i--) nextCross[i] = line[i] === 2 ? i : nextCross[i + 1];
    const fits = (i, len) => i >= 0 && i + len <= n && nextCross[i] >= i + len;

    // pre[j][i]: the first j runs can be placed in cells [0,i) with everything accounted for
    const W = n + 2;
    const pre = new Uint8Array((k + 1) * W), suf = new Uint8Array((k + 1) * W);
    pre[0] = 1;
    for (let i = 1; i <= n; i++) pre[i] = pre[i - 1] && line[i - 1] !== 1 ? 1 : 0;
    for (let j = 1; j <= k; j++) {
      const L = clue[j - 1];
      for (let i = 1; i <= n; i++) {
        let ok = line[i - 1] !== 1 && pre[j * W + i - 1];
        if (!ok && fits(i - L, L)) {
          const s = i - L;
          if (s === 0) ok = j === 1;
          else ok = line[s - 1] !== 1 && pre[(j - 1) * W + s - 1];
        }
        pre[j * W + i] = ok ? 1 : 0;
      }
    }
    // suf[j][i]: runs j..k-1 can be placed in cells [i,n)
    suf[k * W + n] = 1;
    for (let i = n - 1; i >= 0; i--) suf[k * W + i] = suf[k * W + i + 1] && line[i] !== 1 ? 1 : 0;
    for (let j = k - 1; j >= 0; j--) {
      const L = clue[j];
      for (let i = n - 1; i >= 0; i--) {
        let ok = line[i] !== 1 && suf[j * W + i + 1];
        if (!ok && fits(i, L)) {
          const e = i + L;
          if (e === n) ok = j === k - 1;
          else ok = line[e] !== 1 && suf[(j + 1) * W + e + 1];
        }
        suf[j * W + i] = ok ? 1 : 0;
      }
    }
    if (!pre[k * W + n]) return null;

    const canFill = new Int16Array(n + 1), canCross = new Uint8Array(n);
    const first = [], last = [];
    for (let j = 0; j < k; j++) {
      const L = clue[j];
      first[j] = -1;
      for (let s = 0; s + L <= n; s++) {
        if (!fits(s, L)) continue;
        const e = s + L;
        const left = s === 0 ? j === 0 : line[s - 1] !== 1 && pre[j * W + s - 1];
        const right = e === n ? j === k - 1 : line[e] !== 1 && suf[(j + 1) * W + e + 1];
        if (left && right) {
          if (first[j] < 0) first[j] = s;
          last[j] = s;
          canFill[s]++; canFill[e]--;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      if (line[i] === 1) continue;
      for (let j = 0; j <= k; j++) if (pre[j * W + i] && suf[j * W + i + 1]) { canCross[i] = 1; break; }
    }
    const cells = new Uint8Array(n);
    let cover = 0;
    for (let i = 0; i < n; i++) {
      cover += canFill[i];
      cells[i] = cover && canCross[i] ? 0 : cover ? 1 : 2;
    }
    return { cells, first, last };
  }

  function cluesFor(sol, n) {
    const rows = [], cols = [];
    for (let i = 0; i < n; i++) {
      rows.push(clueOf(lineOf(sol, n, 0, i)));
      cols.push(clueOf(lineOf(sol, n, 1, i)));
    }
    return { rows, cols };
  }

  // axis 0 = row, 1 = column
  const cellAt = (n, axis, line, pos) => axis ? pos * n + line : line * n + pos;
  function lineOf(g, n, axis, i) {
    const out = new Uint8Array(n);
    for (let p = 0; p < n; p++) out[p] = g[cellAt(n, axis, i, p)];
    return out;
  }

  // Solve one line at a time, never guessing. rounds is how many full passes it took.
  function solve(clues, n) {
    const g = new Uint8Array(n * n);
    let rounds = 0, open = n * n, opening = 0;
    for (;;) {
      let changed = false;
      rounds++;
      for (let axis = 0; axis < 2; axis++) for (let i = 0; i < n; i++) {
        const line = lineOf(g, n, axis, i);
        if (!line.includes(0)) continue;
        const r = solveLine(axis ? clues.cols[i] : clues.rows[i], line);
        if (!r) return { ok: false, open, rounds, grid: g, opening };
        for (let p = 0; p < n; p++) if (!line[p] && r.cells[p]) {
          g[cellAt(n, axis, i, p)] = r.cells[p]; open--; changed = true;
        }
      }
      if (rounds === 1) opening = 1 - open / (n * n);
      if (!open) return { ok: true, open, rounds, grid: g, opening };
      if (!changed) return { ok: false, open, rounds, grid: g, opening };
    }
  }

  // Which numbers of a clue can be greyed out. This only reads the player's marks, never what would be correct:
  // walking in from each end, a run counts once crosses (or the edge) close it off with no blank squares before it.
  function doneClues(clue, line) {
    const k = clue.length, done = clue.map(() => false);
    const walk = (cell, want, mark) => {
      let run = 0, j = 0;
      for (let p = 0; p <= line.length; p++) {
        const v = p < line.length ? cell(p) : 2;
        if (v === 1) { run++; continue; }
        if (v === 0) return;                           // a blank: this run and everything past it is still open
        if (run) {
          if (j >= k || want(j) !== run) return;
          mark(j++); run = 0;
        }
      }
    };
    walk(p => line[p], j => clue[j], j => done[j] = true);
    walk(p => line[line.length - 1 - p], j => clue[k - 1 - j], j => done[k - 1 - j] = true);
    return done;
  }

  const api = { clueOf, solveLine, cluesFor, lineOf, cellAt, solve, doneClues };
  if (typeof module !== "undefined") module.exports = api;
  else root.Engine = api;
})(typeof self !== "undefined" ? self : this);
