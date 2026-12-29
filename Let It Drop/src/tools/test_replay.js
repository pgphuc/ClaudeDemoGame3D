/* test_replay.js — mọi level: phát lại thứ tự cắt LEVEL.sol (bot_balance.js in ra) bằng pointer event thật, mỗi nét 1 dây -> THẮNG, 0 hạt ngoài hộp. */
window.__runTest = function () {
  var G = window.__game, s = G.sim, n = 0, maxBelt = 0, steps = 0, missed = []; G.pause(); G.newGame();   // reset: bỏ các step vòng lặp game đã chạy trước khi pause (số step không cố định -> kết quả chập chờn)
  var SOL = (G.CFG.LEVEL.sol || '').split(' ').filter(Boolean);
  if (!SOL.length) return { pass: false, level: G.levelId, error: 'level chưa có sol' };
  for (var i = 0; i < SOL.length && G.state.phase === 'play'; i++) {
    var j = s.ropes.findIndex(function (q) { return q.id === SOL[i]; }); if (j < 0) return { pass: false, level: G.levelId, error: 'sol có dây lạ ' + SOL[i] };
    if (!s.live[j]) continue;                                  // dây đã đứt (đếm ngược)
    var q = s.ropes[j], ux = q.b.px - q.a.px, uy = q.b.py - q.a.py, L = Math.hypot(ux, uy), ok = false;
    [.5, .4, .6, .3, .7, .2, .8].forEach(function (t) { if (ok) return; var x = q.a.px + ux * t, y = q.a.py + uy * t, e = 12, p = [x - uy / L * e, y + ux / L * e, x + uy / L * e, y - ux / L * e], h = s.ropesHit(p[0], p[1], p[2], p[3]); if (h.length && h[0].i === j) { ok = true; n += G.swipe([[p[0], p[1]], [p[2], p[3]]]).cuts; } });
    if (!ok) missed.push(SOL[i]);
    steps += G.settle(300); maxBelt = Math.max(maxBelt, s.beltN);
  }
  for (i = 0; i < 2000 && G.state.phase === 'play'; i++) { G.step(1); steps++; }
  G.step(20); G.anim(1.4); var c = G.counts(); G.showEnd(); G.anim(0.2);
  return { pass: G.state.won && c.box === c.total && G.state.boxes === G.state.total && n === G.state.cuts && !missed.length, level: G.levelId, won: G.state.won, strokes: n, missed: missed, selfCut: s.ropes.length - s.liveRopes - s.cuts, simSeconds: Math.round(steps / 30), boxesShown: G.state.boxes + '/' + G.state.total, outsideBoxes: c.total - c.box, maxBeltAfterStroke: maxBelt };
};
