/* test_stroke.js — luật "1 nét = 1 dây", không giới hạn số nét, bằng pointer event thật. Đường thử đi ngang áo, qua lần lượt nhiều dây.
 * Luật "lộ" được tắt (canCut = mọi dây thường còn sống), luật lộ kiểm ở test_cutrule.js. Dây đếm ngược không cắt tay, chỉ tự đứt. */
window.__runTest = function () {
  var G = window.__game, s = G.sim, g = G.game, cv = document.getElementById('cv'), r = {}; G.pause();
  s.canCut = function (i) { return !!this.live[i] && !this.ropes[i].fuse; };
  var A = [100, 1120], B = [500, 1120];
  function fire(t, p) { var b = cv.getBoundingClientRect(); cv.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: b.left + g.offX + p[0] * g.scale, clientY: b.top + g.offY + p[1] * g.scale })); }
  function cutList() { return s.ropes.filter(function (q, i) { return !s.live[i]; }).map(function (q) { return q.id; }); }
  r.path = s.ropesHit(A[0], A[1], B[0], B[1]).map(function (h) { return s.ropes[h.i].id; });
  var first = r.path[0], last = r.path[r.path.length - 1];
  function run(from, to, jumps) {       // jumps = số pointermove
    G.newGame(); fire('pointerdown', from);
    for (var k = 1; k <= jumps; k++) fire('pointermove', [from[0] + (to[0] - from[0]) * k / jumps, from[1] + (to[1] - from[1]) * k / jumps]);
    fire('pointerup', to); return cutList().join() + ':' + G.state.cuts;
  }
  r.rightMany = run(A, B, 24); r.rightOne = run(A, B, 1); r.leftMany = run(B, A, 24); r.leftOne = run(B, A, 1);
  G.newGame(); fire('pointerdown', A); [B, A, B].forEach(function (p) { fire('pointermove', p); }); fire('pointerup', B);
  r.scrub = cutList().join();                                   // quẹt đi quẹt lại trong 1 nét: vẫn 1 dây
  G.swipe([A, B]); r.second = cutList().length;                 // nhấc tay rồi vuốt nét mới: cắt dây kế
  G.newGame(); r.miss = G.swipe([[60, 380], [160, 380]]).cuts; r.screw = G.swipe([[180, 270], [200, 290]]).cuts;
  // không giới hạn nét: cắt được đủ mọi dây, mỗi dây 1 nét
  G.newGame(); var n = 0, bad = [], auto = 0;
  s.ropes.forEach(function (q, i) {
    if (q.fuse) { auto++; return; }                            // dây đếm ngược tự đứt
    var ux = q.b.px - q.a.px, uy = q.b.py - q.a.py, L = Math.hypot(ux, uy), ok = false;
    [.5, .4, .6, .3, .7].forEach(function (t) { if (ok) return; var x = q.a.px + ux * t, y = q.a.py + uy * t, e = 12, p = [x - uy / L * e, y + ux / L * e, x + uy / L * e, y - ux / L * e], h = s.ropesHit(p[0], p[1], p[2], p[3]); if (h.length === 1 && h[0].i === i) { ok = true; n += G.swipe([[p[0], p[1]], [p[2], p[3]]]).cuts; } });
    if (!ok) bad.push(q.id);
  });
  r.everyRope = { ropes: s.ropes.length, strokesCut: n, selfCut: auto, unreachable: bad, phase: G.state.phase };
  r.pass = r.path.length >= 4 && r.rightMany === first + ':1' && r.rightOne === first + ':1' && r.leftMany === last + ':1' && r.leftOne === last + ':1' && r.scrub === first && r.second === 2 && r.miss === 0 && r.screw === 0 && n + auto === s.ropes.length && s.liveRopes === 0 && G.state.cuts === n && !bad.length;
  return r;
};
