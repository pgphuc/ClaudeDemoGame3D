/* test_drain.js — cắt hết dây, mọi màu đều được nhận: phải rút sạch 100% hạt, 8 seed x 2 kiểu cắt (cùng lúc / từ trên xuống). */
window.__runTest = function () {
  var G = window.__game, s = G.sim, out = []; G.pause();
  function go(seed, all) {
    s.reset(seed); var o = s.ropes.map(function (_, i) { return i; }).sort(function (a, b) { return s.ropes[a].a.py + s.ropes[a].b.py - s.ropes[b].a.py - s.ropes[b].b.py; }), k = 0;
    function step() { s.step(); for (var a = 0; a < s.beltCap; a++) if (s.slot[a] >= 0) { s.st[s.slot[a]] = 4; s.slot[a] = -1; s.beltN--; } s.beltType = [0, 0, 0, 0, 0]; k++; }
    o.forEach(function (i) { s.cut(i, true); if (!all) for (var q = 0; q < 8; q++) step(); });
    while (s.quiet < 120 && k < 4000) step();
    var c = G.counts(); return c.pic + c.active + c.rest + c.belt;
  }
  for (var q = 1; q <= 8; q++) out.push(go(q * 1013, true), go(q * 1013, false));
  var fr = s.frames.every(function (f) { return f.left === 0; }), sc = s.screws.every(function (f) { return f.left === 0; });
  return { pass: out.every(function (v) { return v === 0; }) && fr && sc, seeds: 8, leftover: out.join(','), framesGone: fr, screwsGone: sc, total: s.n };
};
