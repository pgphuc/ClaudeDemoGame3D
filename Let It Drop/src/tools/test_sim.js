/* test_sim.js — cát đứng yên khi chưa cắt, bảo toàn hạt, không ra ngoài khung, không lọt dây, thời gian step. */
window.__runTest = function () {
  var G = window.__game, s = G.sim, r = {}, i, k; G.pause();
  function inv(o) {
    var c = G.counts(), b = 0; s.boxes.forEach(function (q) { b += q.got; if (q.got > q.cap) o.over++; });
    if (c.pic + c.active + c.rest + c.belt + c.box !== c.total || c.active + c.rest !== c.pool || c.belt !== s.beltN || c.box !== b) o.lost++;
    for (var i = 0; i < s.n; i++) if (s.st[i] < 3 && !(s.x[i] >= 0 && s.x[i] <= s.W && s.y[i] > s.floorY && s.y[i] <= s.H + 0.01)) o.outside++;
  }
  function eat() { for (var a = 0; a < s.beltCap; a++) if (s.slot[a] >= 0) { s.st[s.slot[a]] = 4; s.slot[a] = -1; s.beltN--; } s.beltType = [0, 0, 0, 0, 0]; }   // dọn băng để cát chảy hết cỡ
  // 1) 5 giây không cắt: không hạt nào nhúc nhích
  G.step(150);
  var mv = 0; for (i = 0; i < s.n; i++) mv = Math.max(mv, Math.abs(s.x[i] - s.hx[i]), Math.abs(s.y[i] - s.hy[i]));
  r.idle = { maxMove: mv, active: G.counts().active };
  // 2) chơi thật: cắt lần lượt từ dưới lên tới khi thua, kiểm bất biến mỗi step
  var o = { lost: 0, outside: 0, over: 0 }, list = s.ropes.slice().sort(function (a, b) { return b.a.py + b.b.py - a.a.py - a.b.py; });
  G.timing.sum = G.timing.n = G.timing.max = 0;
  list.forEach(function (q) { if (G.state.phase === 'play') { G.cutById(q.id); for (k = 0; k < 45; k++) { G.step(1); inv(o); } } });
  r.play = { phase: G.state.phase, steps: G.timing.n, avgMs: +(G.timing.sum / G.timing.n).toFixed(2), worstMs: +G.timing.max.toFixed(2) };
  // 3) (chỉ lv10, theo tên dây) rút sạch phần dưới vành mũ: phần trên không lọt qua dây/khung
  G.newGame(); var up = 0, leak = 0;
  if (G.levelId === 10) {
  var keep = 'L340-B1 B1-K1 K1-K9 K9-K7 K7-B2 B2-R276'.split(' ');
  s.ropes.forEach(function (q, i) { if (keep.indexOf(q.id) < 0 && Math.max(q.a.py, q.b.py) > 320) s.cut(i, true); });
  for (k = 0; k < 1200 && s.quiet < 40; k++) { s.step(); eat(); }
  for (i = 0; i < s.n; i++) { var X = s.hx[i] * s.S, Y = 1200 - s.hy[i] * s.S; if (Y < 230) { up++; if (s.st[i] > 2 || s.y[i] * s.S < 1200 - 330) leak++; } }
  r.hold = { above: up, leaked: leak, guarded: s.guarded };
  }
  // 4) ca nặng nhất: cắt hết dây cùng lúc, băng chỉ thoát từng đợt nên cát dồn lại
  G.newGame(); var tm = [];
  s.ropes.forEach(function (q, i) { s.cut(i, true); });
  for (k = 0; k < 1500 && s.quiet < 40; k++) { var t = performance.now(); s.step(); tm.push([performance.now() - t, s.nAct]); if (s.beltN > 300) eat(); }
  var sum = 0, w = [0, 0]; tm.forEach(function (t) { sum += t[0]; if (t[0] > w[0]) w = t; });
  var busy = tm.filter(function (t) { return t[1] > 1500; }), bs = 0; busy.forEach(function (t) { bs += t[0]; });
  r.heavy = { steps: tm.length, avgMs: +(sum / tm.length).toFixed(2), avgMsOver1500: +(bs / Math.max(1, busy.length)).toFixed(2), worstMs: +w[0].toFixed(2), worstAtActive: w[1], maxActive: s.maxAct };
  r.conserve = o; r.total = s.n;
  r.pass = mv === 0 && r.idle.active === 0 && o.lost === 0 && o.outside === 0 && o.over === 0 && leak === 0 && (G.levelId !== 10 || up > 0);
  return r;
};
