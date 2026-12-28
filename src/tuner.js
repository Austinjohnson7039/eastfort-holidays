// Adaptive sharpness: keeps the walk smooth by drawing fewer pixels when frames run late, and sharpens again when there is room.
export function createTuner({ max, min, start = max, slow = 18.4, cap = max, set }) {
  let dpr = start, acc = 0, cnt = 0, hold = 0, lock = 0, good = 0, fail = 0, from = null, wait = 40;
  const to = (v) => { dpr = v; set(v); hold = 1; };
  return {
    get dpr() { return dpr; },
    tune(ms, moving) {
      if (ms > 1000) { acc = cnt = 0; return; } // the tab was away, not slow
      acc += ms; cnt++; if (cnt < 30 && (acc < 500 || cnt < 5)) return;
      const a = acc / cnt; acc = cnt = 0; if (hold > 0) { hold--; return; } if (lock > 0) { lock--; return; }
      if (a > slow) {
        good = 0; from ??= { a, dpr };
        if (dpr > min + .01) { if (dpr > cap - .02) cap = Math.max(min, dpr * .95); fail = 0; to(Math.max(min, dpr * (a > 30 ? .74 : .87))); }
        else if (a > from.a * .9 && ++fail > 2) { if (from.dpr > dpr) to(from.dpr); lock = wait; wait = Math.min(1e4, wait * 4); fail = 0; from = null; } // fewer pixels did not help (a power-saving limit, say), so keep the sharp picture and try again ever more rarely
        return;
      }
      from = null; fail = 0; wait = 40; if (a > 17.3 || moving) return;
      if (++good > 2 && dpr < cap - .02) { good = 0; to(Math.min(cap, dpr * 1.12)); } else if (good > 20) { good = 0; cap = Math.min(max, cap * 1.06); }
    },
  };
}
