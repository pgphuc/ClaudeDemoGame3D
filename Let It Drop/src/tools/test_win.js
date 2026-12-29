/* test_win.js — phát lại 1 ván thắng của bot_balance.js bằng pointer event thật, mỗi nét 1 dây -> THẮNG, 0 hạt ngoài hộp. */
window.__runTest = function () {
  var SOL = 'B1-K1 O1-O2 K7-R125 L1206-O1 L872-C1 O10-R1206 L340-B1 SH5-R1105 R851-SH3 F4-X1 X2-SH2 F4-H3 S0-D2 O7-O8 O8-O10 O3-O4 O2-O3 F4-N4 D2-O3 G3-H2 H2-R395 O5-O7 B2-R276 K9-K7 A1-O1 N0-O4 N4-O8 N4-SH2 K6-K7 H3-R493 L676-S0 L552-S0 L450-Y2 Y2-S0 K1-K9 F1-S0 K1-K2 S0-F3 F3-N0 Y2-G1 L103-K1 P1-O5 K9-G2 K2-K4'.split(' ');
  var G = window.__game, s = G.sim, n = 0, maxBelt = 0, steps = 0; G.pause();
  for (var i = 0; i < SOL.length && G.state.phase === 'play'; i++) {
    var j = s.ropes.findIndex(function (q) { return q.id === SOL[i]; }), q = s.ropes[j], ux = q.b.px - q.a.px, uy = q.b.py - q.a.py, L = Math.hypot(ux, uy), ok = false;
    if (!s.live[j]) continue;                                  // dây đếm ngược đã tự đứt
    [.5, .4, .6, .3, .7].forEach(function (t) { if (ok) return; var x = q.a.px + ux * t, y = q.a.py + uy * t, e = 12, p = [x - uy / L * e, y + ux / L * e, x + uy / L * e, y - ux / L * e], h = s.ropesHit(p[0], p[1], p[2], p[3]); if (h.length && h[0].i === j) { ok = true; n += G.swipe([[p[0], p[1]], [p[2], p[3]]]).cuts; } });
    steps += G.settle(300); maxBelt = Math.max(maxBelt, s.beltN);
  }
  for (i = 0; i < 2000 && G.state.phase === 'play'; i++) { G.step(1); steps++; }
  G.step(20); G.anim(1.4); var c = G.counts(); G.showEnd(); G.anim(0.2);
  return { pass: G.state.won && c.box === c.total && G.state.boxes === G.state.total && n === G.state.cuts, won: G.state.won, strokes: n, selfCut: s.ropes.length - s.liveRopes - s.cuts, screwsDropped: s.dropped, simSeconds: Math.round(steps / 30), boxesShown: G.state.boxes + '/' + G.state.total, outsideBoxes: c.total - c.box, maxBeltAfterStroke: maxBelt, counts: c };
};
