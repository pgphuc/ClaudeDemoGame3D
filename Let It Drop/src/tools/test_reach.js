/* test_reach.js — dùng cho mọi level: lúc bàn còn nguyên, mỗi dây đều có 1 nét vuốt ngắn trúng đúng nó (không dính dây bên cạnh, không trúng ốc);
 * nét đó cắt được dây nếu canCut, còn lại (chưa lộ / đếm ngược) thì không cắt gì. */
window.__runTest = function () {
  var G = window.__game, s = G.sim, bad = []; G.pause();
  s.ropes.forEach(function (q, i) {
    var ux = q.b.px - q.a.px, uy = q.b.py - q.a.py, L = Math.hypot(ux, uy);
    var ok = [.5, .4, .6, .3, .7].some(function (t) {
      var x = q.a.px + ux * t, y = q.a.py + uy * t, e = 12, a = [x - uy / L * e, y + ux / L * e], b = [x + uy / L * e, y - ux / L * e], h = s.ropesHit(a[0], a[1], b[0], b[1]);
      if (h.length !== 1 || h[0].i !== i) return false;
      G.newGame(); var can = s.canCut(i); return G.swipe([a, b]).cuts === (can ? 1 : 0) && !!s.live[i] !== can;
    });
    if (!ok) bad.push(q.id);
  });
  return { level: G.LEVEL && G.LEVEL.id, ropes: s.ropes.length, unreachable: bad, pass: !bad.length };
};
