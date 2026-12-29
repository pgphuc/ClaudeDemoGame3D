/* test_win.js — phát lại 1 ván thắng của bot_balance.js bằng pointer event thật, mỗi nét 1 dây -> THẮNG, 0 hạt ngoài hộp. */
window.__runTest = function () {
  var G = window.__game, s = G.sim, n = 0, maxBelt = 0, steps = 0; G.pause(); G.newGame();   // reset: bỏ các step vòng lặp game đã chạy trước khi pause (số step không cố định -> kết quả chập chờn)
  var SOL = G.CFG.LEVEL.sol.split(' ');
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
