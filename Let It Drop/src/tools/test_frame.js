/* test_frame.js — khung: vuốt không đứt; còn 1 ốc ghim thì khung và cát bên trong đứng yên; mất ốc cuối thì khung rơi, cát ra, khung biến mất. */
window.__runTest = function () {
  var G = window.__game, s = G.sim, g = G.game, r = {}; G.pause();
  function inside(f) { var o = []; for (var i = 0; i < s.n; i++) { var x = s.hx[i] * s.S, y = 1200 - s.hy[i] * s.S, h = false; for (var a = 0, b = f.pts.length - 1; a < f.pts.length; b = a++) { var p = f.pts[a], q = f.pts[b]; if ((p[1] > y) !== (q[1] > y) && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) h = !h; } if (h) o.push(i); } return o; }
  function moved(l) { return l.filter(function (i) { return s.st[i] !== 0; }).length; }
  s.frames.forEach(function (f) {
    G.newGame(); var L = inside(f), m = g.frameMesh[f.id], o = r[f.id] = { pins: f.pins.length, sandInside: L.length };
    // vuốt ngang qua viền, tránh ốc và dây: chỉ rung, không mất gì
    var p = f.pts[f.id === 'kinh' ? 0 : 11], q = f.pts[f.id === 'kinh' ? 1 : 12], x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2;
    o.swipeCuts = G.swipe([[x, y - 22], [x, y + 22]]).cuts; o.shake = m.hit > 0; o.liveEdges = 0; for (var k = f.seg0; k < f.seg1; k++) o.liveEdges += s.live[k];
    o.edges = f.seg1 - f.seg0;
    // cắt mọi dây của mọi ốc, trừ ĐÚNG 1 dây của ốc ghim cuối -> khung phải giữ nguyên
    var last = f.pins[f.pins.length - 1], keep = last.ropes[last.ropes.length - 1], bx = s.cfg.JAM_STEPS, sx = s.cfg.STALL_STEPS; s.cfg.JAM_STEPS = s.cfg.STALL_STEPS = 1e9;
    function step(n) { for (var z = 0; z < n; z++) { s.step(); for (var a = 0; a < s.beltCap; a++) if (s.slot[a] >= 0) { s.st[s.slot[a]] = 4; s.slot[a] = -1; s.beltN--; } s.beltType = [0, 0, 0, 0, 0]; } }
    s.ropes.forEach(function (q, i) { if (i !== keep) s.cut(i, true); });
    step(600); G.anim(1.5);
    o.onePin = { pinsLeft: f.left, frameVisible: m.visible, dy: Math.round(-m.position.y - m.home[1]), sandMoved: moved(L) };
    s.cut(keep, true); o.edgesAfter = 0; for (k = f.seg0; k < f.seg1; k++) o.edgesAfter += s.live[k];
    step(30); G.anim(0.7); o.falling = { visible: m.visible, dy: Math.round(-m.position.y - m.home[1]), opacity: +m.material.opacity.toFixed(2), sandMoved: moved(L) };
    step(900); G.anim(0.8); o.end = { visible: m.visible, sandLeft: L.filter(function (i) { return s.st[i] < 3; }).length };
    s.cfg.JAM_STEPS = bx; s.cfg.STALL_STEPS = sx;
    o.ok = o.pins >= 3 && o.swipeCuts === 0 && o.shake && o.liveEdges === o.edges && o.onePin.pinsLeft === 1 && o.onePin.frameVisible && o.onePin.dy === 0 && o.onePin.sandMoved === 0 && o.sandInside > 50 &&
      o.edgesAfter === 0 && o.falling.visible && o.falling.dy > 20 && o.falling.opacity < 1 && o.falling.sandMoved > 0 && !o.end.visible && o.end.sandLeft === 0;
  });
  // luật dựng level: dây nối 2 ốc ghim / khuất sau khung phải bị từ chối; level thật không có dây nào như vậy
  function rejects(rope) { var L = Object.assign({}, G.CFG.LEVEL, { ropes: G.CFG.LEVEL.ropes.concat(rope) }); try { new G.Sim(Object.assign({}, G.CFG, { LEVEL: L })); return ''; } catch (e) { return e.message; } }
  r.level = { ropes: s.ropes.length, screws: s.screws.length, pinToPin: s.ropes.filter(function (q) { return q.a.frame && q.b.frame; }).length,
    pinsWithoutFreeRope: s.screws.filter(function (q) { return q.frame && !q.ropes.some(function (i) { var o = s.ropes[i].a === q ? s.ropes[i].b : s.ropes[i].a; return !o.wall && !o.frame; }); }).map(function (q) { return q.id; }),
    pinToPinRejected: rejects('F1-F3'), hiddenRejected: rejects('G1-N0') };
  var okL = !r.level.pinToPin && !r.level.pinsWithoutFreeRope.length && /2 ốc ghim/.test(r.level.pinToPinRejected) && /khuất sau khung/.test(r.level.hiddenRejected);
  r.pass = okL && s.frames.length === 2 && s.frames.every(function (f) { return r[f.id].ok; }); return r;
};
