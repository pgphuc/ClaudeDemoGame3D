/* test_lose.js — cắt bừa từ dưới lên bằng pointer event: băng đầy, không hộp nào nhận được -> THUA (luật kẹt hoặc luật nghẽn, cái nào đến trước tùy level), cát dồn lại trong phễu chứ không mất. */
window.__runTest = function () {
  var G = window.__game, s = G.sim, n = 0; G.pause();
  var list = s.ropes.map(function (_, i) { return i; }).sort(function (a, b) { return Math.max(s.ropes[b].a.py, s.ropes[b].b.py) - Math.max(s.ropes[a].a.py, s.ropes[a].b.py); });
  list.forEach(function (i) { if (G.state.phase !== 'play') return; var q = s.ropes[i], ux = q.b.px - q.a.px, uy = q.b.py - q.a.py, L = Math.hypot(ux, uy), x = (q.a.px + q.b.px) / 2, y = (q.a.py + q.b.py) / 2; n += G.swipe([[x - uy / L * 12, y + ux / L * 12], [x + uy / L * 12, y - ux / L * 12]]).cuts; G.settle(200); });
  for (var w = 0; w < 1500 && G.state.phase === 'play'; w++) G.step(1);
  var match = s.beltMatch(), extra = G.swipe([[425, 250], [425, 240]]).cuts, jam = s.jam;
  G.step(60); var c = G.counts(); G.anim(0.5); G.showEnd(); G.anim(0.2);
  return { pass: G.state.lost && !G.state.won && c.belt === s.beltCap && match === 0 && (jam >= G.CFG.JAM_STEPS || s.stall >= s.stallMax) && extra === 0 && c.pic + c.active + c.rest + c.belt + c.box === c.total && c.active + c.rest > 0,
    lost: G.state.lost, strokes: n, belt: c.belt + '/' + s.beltCap, matchOnBelt: match, jamSteps: jam, stallSteps: s.stall, waitingAbove: c.active + c.rest, boxes: G.state.boxes, counts: c };
};
