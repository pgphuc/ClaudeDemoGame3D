/* test_screw.js — ốc không va chạm với cát; hết dây thì rơi, mờ, biến mất; còn dây thì ở lại; chỗ nối 2 dây ở ốc không rỉ cát. */
window.__runTest = function () {
  var G = window.__game, s = G.sim, g = G.game, r = {}, k, i; G.pause();
  function id(n) { return s.ropes.findIndex(function (q) { return q.id === n; }); }
  function scr(n) { return s.screws.find(function (q) { return q.id === n; }); }
  // 1) chưa cắt gì: ô dưới ốc cũng là cát, không hạt nào rỉ qua chỗ nối
  var under = 0; for (i = 0; i < s.n; i++) if (s.screws.some(function (q) { return Math.hypot(q.x - s.hx[i], q.y - s.hy[i]) * s.S < G.CFG.SCREW_R; })) under++;
  G.step(120); r.idle = { sandUnderScrews: under, moved: G.counts().total - G.counts().pic };
  // 2) hạt rơi thẳng qua tâm ốc O4: cắt 1 dây bên trái (ốc còn 2 dây), thả 1 hạt đi sát tâm ốc -> so với chỗ trống không ốc
  function fall(px, py) {            // thả 1 hạt tại (px,py), đo độ lệch ngang và số step rơi 60 px
    s.reset(5); s.ropes.forEach(function (q, j) { if (q.id !== 'K7-B2') s.off(j); }); s.frames.forEach(function (f) { for (var j = f.seg0; j < f.seg1; j++) s.off(j); });
    for (var j = 0; j < s.n; j++) { s.st[j] = 4; s.setOcc(s.pCell[j], 0); }
    var p = s.solver.pool; p.emit(s.px2x(px), s.px2y(py), 0, 0, s.cfg.R, 0, 1); s.poolIdx[0] = 0; s.st[0] = 1; s.x[0] = s.px2x(px); s.y[0] = s.px2y(py);
    var n = 0, y0 = s.y[0], x0 = s.x[0]; while (n < 90 && (y0 - s.y[0]) * s.S < 60) { s.step(); n++; } return { steps: n, dx: +((s.x[0] - x0) * s.S).toFixed(3) };
  }
  var q = scr('X1'); r.through = { overScrew: fall(q.px, q.py - 32), freeAir: fall(q.px, q.py - 32 - 120) };
  // 3) cắt dần dây của ốc B1 (2 dây): còn 1 dây thì ở lại, hết dây thì rơi
  G.newGame(); var b = scr('B1'), m = g.screwMesh.B1; r.ropesOfB1 = b.ropes.length;
  G.cutById(s.ropes[b.ropes[0]].id); G.anim(1.5); r.oneLeft = { visible: m.visible, y: -m.position.y, opacity: m.material.opacity };
  G.cutById(s.ropes[b.ropes[1]].id); G.anim(0.75); r.falling = { visible: m.visible, dy: Math.round(-m.position.y - b.py), opacity: +m.material.opacity.toFixed(2), rot: +m.rotation.z.toFixed(2) };
  G.anim(0.8); r.gone = { visible: m.visible };
  // 4) mở ngăn ngay dưới ốc: không hạt nào đọng ở chỗ ốc đã rơi
  G.newGame(); ['O4-O5', 'O3-O4', 'N0-O4'].forEach(function (n) { G.cutById(n); }); G.settle(900);
  var o4 = scr('O4'), stay = 0; for (i = 0; i < s.n; i++) if (s.st[i] < 3 && Math.hypot(s.x[i] - o4.x, s.y[i] - o4.y) * s.S < 26) stay++;
  r.O4 = { ropesLeft: o4.left, sandLeftAtScrew: stay };
  r.pass = r.idle.moved === 0 && under > 0 && Math.abs(r.through.overScrew.dx) < 0.5 && r.through.overScrew.steps === r.through.freeAir.steps && r.oneLeft.visible && r.oneLeft.y === b.py && r.oneLeft.opacity === 1 &&
    r.falling.visible && r.falling.dy > 20 && r.falling.opacity < 1 && !r.gone.visible && o4.left === 0 && stay === 0;
  return r;
};
