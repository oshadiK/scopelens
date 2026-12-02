// Compare two versions' requirements by wording similarity (ids are not stable between runs)
const tok = (s) => new Set(String(s).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter((w) => w.length > 2));
const sim = (a, b) => {
  const A = tok(a), B = tok(b); let n = 0;
  A.forEach((x) => B.has(x) && n++);
  return n / (A.size + B.size - n || 1);
};
export function diffReqs(prev = [], cur = []) {
  const used = new Set(), added = [], changed = [];
  for (const c of cur) {
    let best = -1, score = 0;
    prev.forEach((p, i) => { if (!used.has(i)) { const s = sim(p.title, c.title); if (s > score) { score = s; best = i; } } });
    if (score >= 0.55) {
      used.add(best);
      const p = prev[best];
      if (p.title !== c.title || p.priority !== c.priority) changed.push({ from: p, to: c });
    } else added.push(c);
  }
  return { added, changed, removed: prev.filter((_, i) => !used.has(i)) };
}
