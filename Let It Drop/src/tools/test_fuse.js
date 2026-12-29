/* test_fuse.js — dây đếm ngược: đếm đúng, tự đứt đúng lúc, tự đứt không trừ dây khác, không cắt tay được, kéo theo ốc/khung/cát, chơi lại thì reset.
 * Luật "lộ" được tắt ở đây (canCut chỉ còn loại dây đếm ngược) để cắt theo thứ tự bất kỳ; luật lộ kiểm ở test_cutrule.js. */
window.__runTest = function () {
  var G = window.__game, s = G.sim, g = G.game, r = {}; G.pause();
  function anyPlain(i) { return !!this.live[i] && !this.ropes[i].fuse; }
  s.canCut = anyPlain;
  var F = s.ropes.filter(function (q) { return q.fuse; }).sort(function (a, b) { return a.fuse - b.fuse; }), plain = s.ropes.filter(function (q) { return !q.fuse; }).sort(function (a, b) { return a.a.py + a.b.py - b.a.py - b.b.py; });
  r.fuses = F.map(function (q) { return q.id + '=' + q.fuse; }).join(' ');
  function left() { return F.map(function (q) { return s.fuseLeft(q); }); }
  function shown() { G.anim(0.05); return g.fuses.map(function (f) { return f.mesh.visible ? f.shown : -1; }).sort(function (a, b) { return a - b; }); }
  // 1) mỗi nhát cắt trừ đúng 1; đứt đúng ở nhát thứ x, không sớm không muộn; các dây khác không bị trừ thêm
  var bad = [], when = {};
  plain.forEach(function (q, k) {
    if (!s.live[q.idx]) return; G.cutById(q.id); var c = G.state.cuts;
    F.forEach(function (f) { if (s.live[f.idx] !== (c < f.fuse ? 1 : 0)) bad.push(f.id + '@' + c); if (!s.live[f.idx] && !when[f.id]) when[f.id] = c; if (c < f.fuse && s.fuseLeft(f) !== f.fuse - c) bad.push('dem ' + f.id + '@' + c); });
  });
  r.burstAt = when; r.wrong = bad; r.cutsCounted = G.state.cuts === plain.length && s.cuts === plain.length;
  // 2) chơi lại: số về như cũ, thẻ số hiện đúng
  G.newGame(); r.reset = { left: left().join(), live: F.every(function (q) { return s.live[q.idx]; }), shown: shown().join() };
  // 3) vuốt ngang dây đếm ngược: không đứt, không tính nhát, không dây đếm nào giảm
  var q = F[0], ux = q.b.px - q.a.px, uy = q.b.py - q.a.py, L = Math.hypot(ux, uy), x = q.a.px + ux * 0.3, y = q.a.py + uy * 0.3;
  r.early = { cuts: G.swipe([[x - uy / L * 14, y + ux / L * 14], [x + uy / L * 14, y - ux / L * 14]]).cuts, live: s.live[q.idx], others: left().slice(1).join() };
  r.early.ok = r.early.cuts === 0 && !!r.early.live && s.cuts === 0 && r.early.others === F.slice(1).map(function (f) { return f.fuse; }).join();
  // 4) tự đứt thì cát sập như bị cắt: so với gỡ thẳng cùng dây, cùng seed
  function run(hand) { G.newGame(); s.seed = 777; var f = F[0], n = 0; plain.forEach(function (p) { if (n < f.fuse - (hand ? 1 : 0)) { G.cutById(p.id); n++; } }); if (hand) s.cut(f.idx, true); var c0 = G.counts().pic; for (var k = 0; k < 90; k++) G.step(1); return c0 - G.counts().pic; }
  r.sandFallen = { self: run(false), byHand: run(true) };
  // 5) kéo theo ốc và khung: level thử, dây cuối cùng của ốc ghim cuối là dây đếm ngược
  var pinRope = {}; pinRope['F4-X1'] = 5; var S2 = new G.Sim(Object.assign({}, G.CFG, { LEVEL: Object.assign({}, G.CFG.LEVEL, { fuses: pinRope }) })), fr = S2.frames.find(function (f) { return f.id === 'mat'; }), ev = [];
  S2.canCut = anyPlain; S2.onFrame = function (f) { ev.push('khung ' + f.id); }; S2.onFuse = function (f) { ev.push('dut ' + f.id); };
  var id = function (n) { return S2.ropes.findIndex(function (p) { return p.id === n; }); }, pin = [];
  fr.pins.forEach(function (p) { p.ropes.forEach(function (i) { if (i !== id('F4-X1')) pin.push(i); }); }); pin.forEach(function (i) { S2.cut(i, true); });
  var d0 = S2.dropped, held = fr.left; ['L340-B1', 'L103-K1', 'K1-T225', 'K2-T415', 'K6-T440'].forEach(function (n) { S2.cut(id(n)); });
  r.chain = { pinsBefore: held, pinsAfter: fr.left, edgesLive: Array.prototype.slice.call(S2.live, fr.seg0, fr.seg1).reduce(function (a, b) { return a + b; }, 0), events: ev.join(', '), cuts: S2.cuts, screwsDropped: S2.dropped - d0 };
  r.pass = F.length >= 3 && !bad.length && r.cutsCounted && Object.keys(when).length === F.length && F.every(function (f) { return when[f.id] === f.fuse; }) && r.reset.live && r.reset.left === F.map(function (f) { return f.fuse; }).join() && r.reset.shown === r.reset.left &&
    r.early.ok && r.sandFallen.self > 20 && r.sandFallen.byHand > 20 && r.chain.pinsBefore === 1 && r.chain.pinsAfter === 0 && r.chain.edgesLive === 0 && r.chain.cuts === 5;
  return r;
};
