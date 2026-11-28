/* „Fahrtstrecken rechts/links“ – Kategorie des offiziellen Assessment-Trainers (bundeswehrkarriere.de, geprüft 28.11.2026)
   und als „Wegfiguren-Test“ in der Bundeswehr-Literatur beschrieben: Einer Strecke in Fahrtrichtung folgen und
   zählen, wie oft nach rechts bzw. links abgebogen wird. Darstellung wie im Trainer: weiße Linie auf dunklem Grund, 4 Zahlen-Antworten. */
(function (C) {
  const { int, pick, shuffle } = C.R;
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // oben, rechts, unten, links (Bildschirm)
  C.register('wege', 'wege', 'Fahrtstrecken rechts/links', (L) => {
    const turns = [[4, 6], [6, 8], [7, 10], [9, 12], [11, 15]][L - 1];
    const nTurns = int(turns[0], turns[1]);
    for (let tries = 0; tries < 200; tries++) {
      let x = 0, y = 0, d = 0; // Start: fährt nach oben
      const pts = [[0, 0]], seen = new Set(['0,0']);
      const seq = [];
      let ok = true;
      for (let i = 0; i <= nTurns && ok; i++) {
        const len = int(1, 2);
        for (let k = 0; k < len; k++) {
          x += DIRS[d][0]; y += DIRS[d][1];
          const key = x + ',' + y;
          if (seen.has(key)) { ok = false; break; }
          seen.add(key);
        }
        pts.push([x, y]);
        if (i < nTurns) { const t = pick(['R', 'L']); seq.push(t); d = (d + (t === 'R' ? 1 : 3)) % 4; }
      }
      if (!ok) continue;
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      if (maxX - minX > 7 || maxY - minY > 7) continue;
      const ask = pick(['R', 'L']);
      const ans = seq.filter((t) => t === ask).length;
      const u = 28, pad = 22, W = (maxX - minX) * u + 2 * pad, H = (maxY - minY) * u + 2 * pad;
      const P = (p) => [(p[0] - minX) * u + pad, (p[1] - minY) * u + pad];
      const path = pts.map((p, i) => (i ? 'L' : 'M') + P(p).join(' ')).join('');
      const [sx, sy] = P(pts[0]), [ex, ey] = P(pts[pts.length - 1]);
      const svg = `<svg viewBox="0 0 ${W} ${H + 18}" width="${Math.min(300, W * 1.2)}" style="background:#0b2a44;border-radius:10px">` +
        `<path d="${path}" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>` +
        `<circle cx="${sx}" cy="${sy}" r="7" fill="#f6b400"/><text x="${sx}" y="${sy + 22}" text-anchor="middle" font-size="12" font-weight="700" fill="#f6b400">Start</text>` +
        `<rect x="${ex - 6}" y="${ey - 6}" width="12" height="12" fill="#fff"/></svg>`;
      const opts = [...new Set([ans, ans + 1, ans - 1, ans + 2, ans - 2].filter((v) => v >= 0))].slice(0, 4);
      while (opts.length < 4) opts.push(Math.max(...opts) + 1);
      return C.mc({
        stem: `Fahre die Strecke vom Start (gelb) bis zum Ziel. Wie oft biegst du ${ask === 'R' ? 'RECHTS' : 'LINKS'} ab?`,
        html: `<div class="center">${svg}</div>`, correct: ans, distractors: opts.filter((v) => v !== ans), fmt: (v) => String(v),
        explain: `Abbiegungen in Fahrtrichtung: ${seq.map((t) => (t === 'R' ? 'rechts' : 'links')).join(', ')} → ${ans}× ${ask === 'R' ? 'rechts' : 'links'}. Tipp: Bei Fahrt nach unten sind rechts und links vertauscht – Blatt gedanklich mitdrehen.`,
      });
    }
    return null;
  }, { weight: 1 });
})(window.CAT);
