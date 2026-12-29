/* test_cutrule.js — mọi level: dây đếm ngược không cắt tay được và tự đứt đúng ngưỡng; dây bị cát bao kín không cắt được tới khi cát rơi làm nó lộ;
 * vuốt qua dây không cắt được chỉ rung + tia lửa; viền sáng chỉ có ở dây cắt được, hiện dần.
 * Độ trễ CFG.EXPOSE_DELAY: phải lộ liên tục đủ X step mới cắt được, bị vùi là mất ngay; cát đang bay cũng là vùi. */
window.__runTest = function () {
  var G = window.__game, s = G.sim, g = G.game, r = { level: G.levelId }; G.pause();
  function eat(S) { for (var a = 0; a < S.beltCap; a++) if (S.slot[a] >= 0) { S.st[S.slot[a]] = 4; S.slot[a] = -1; S.beltN--; } S.beltType = [0, 0, 0, 0, 0]; }   // dọn băng cho cát chảy hết cỡ
  function cuttable(S) { return S.ropes.map(function (_, i) { return i; }).filter(function (i) { return S.canCut(i); }); }
  function stroke(i) {                  // nét ngắn chỉ trúng đúng dây i
    var q = s.ropes[i], ux = q.b.px - q.a.px, uy = q.b.py - q.a.py, L = Math.hypot(ux, uy), found = null;
    [.5, .4, .6, .3, .7].forEach(function (t) { if (found) return; var x = q.a.px + ux * t, y = q.a.py + uy * t, e = 12, p = [[x - uy / L * e, y + ux / L * e], [x + uy / L * e, y - ux / L * e]], h = s.ropesHit(p[0][0], p[0][1], p[1][0], p[1][1]); if (h.length === 1 && h[0].i === i) found = p; });
    return found;
  }
  G.newGame();
  var open = cuttable(s), buried = s.ropes.map(function (_, i) { return i; }).filter(function (i) { return !s.ropes[i].fuse && !s.canCut(i) && stroke(i); })
    .sort(function (a, b) { return s.ropes[a].a.py + s.ropes[a].b.py - s.ropes[b].a.py - s.ropes[b].b.py; });
  r.atStart = { cuttable: open.map(function (i) { return s.ropes[i].id; }).join(' '), buried: buried.length };
  if (!open.length || !buried.length) { r.pass = false; return r; }

  function fused(i) {                   // Sim riêng: chỉ dây i là dây đếm ngược x=2
    var fuses = {}; fuses[s.ropes[i].id] = 2;
    return new G.Sim(Object.assign({}, G.CFG, { LEVEL: Object.assign({}, G.CFG.LEVEL, { fuses: fuses }) }));
  }
  // a) đang lộ nhưng là dây đếm ngược: không cắt tay được
  var f = open[0], S = fused(f);
  r.fuseHand = { exposed: S.exposed(f), canCut: S.canCut(f), cut: S.cut(f), cuts: S.cuts, live: S.live[f] };
  // c) tự đứt đúng ở nhát thường thứ 2 (dây đếm ngược = dây vùi thấp nhất, để đầu ván còn dây cho người chơi cắt)
  var x = buried[buried.length - 1], bursts = 0, trace = [], idle = 0; S = fused(x); S.onFuse = function () { bursts++; };
  while (S.cuts < 2 && idle < 2000) { var c = cuttable(S)[0]; if (c === undefined) { S.step(); eat(S); idle++; continue; } S.cut(c); trace.push(S.cuts + ':' + S.live[x] + ':' + bursts); }
  r.fuseBurst = trace.join(' ');

  // b) dây bị vùi: gỡ mọi dây khác nhưng cát chưa rơi thì vẫn kín; step tới khi cát rơi thì lộ
  var t = buried[0]; G.newGame(); G.anim(0.05);
  r.buried = { rope: s.ropes[t].id, cut: s.cut(t), cuts: s.cuts, live: s.live[t] };
  s.ropes.forEach(function (_, i) { if (i !== t) s.cut(i, true); });
  r.buried.beforeFall = s.canCut(t);
  var k = 0; for (; k < 1500 && !s.canCut(t); k++) { s.step(); eat(s); }
  r.buried.steps = k; r.buried.afterFall = s.canCut(t);
  g.ropeFx[t].glow = 0; G.anim(0.1); r.glowRising = +(g.ropeFx[t].glow || 0).toFixed(2); G.anim(0.3); r.glowFull = g.ropeFx[t].glow;
  r.buried.cutAfter = s.cut(t); r.buried.cutsAfter = s.cuts;

  // e) độ trễ: vừa lộ chưa cắt được, đúng step thứ X mới được; bị vùi (giả lập: mọi ô đều có cát) thì mất ngay và đếm lại từ 0
  var delay = s.openDelay, wall = new Uint8Array(s.GW * s.GH).fill(1);
  G.newGame(); r.delay = { steps: delay, startNoWait: open.every(function (i) { return s.stepNo === 0 && s.canCut(i); }) };
  s.ropes.forEach(function (_, i) { if (i !== t) s.cut(i, true); });
  for (k = 0; k < 1500 && !s.exposed(t); k++) { s.step(); eat(s); }
  r.delay.justExposed = { canCut: s.canCut(t), cut: s.cut(t) };
  G.newGame(); s.ropes.forEach(function (_, i) { if (i !== t) s.cut(i, true); });
  for (k = 0; k < 1500 && !s.canCut(t); k++) { s.step(); eat(s); }
  function bury() { s.sandCover = function () { return wall; }; s.step(); delete s.sandCover; }
  function until() { var n = 0; while (!s.canCut(t) && n < 100) { s.step(); n++; } return n; }
  bury(); r.delay.afterBury = { canCut: s.canCut(t), cut: s.cut(t) };
  r.delay.recount = until(); bury(); for (k = 0; k < delay - 1; k++) s.step(); r.delay.oneShort = s.canCut(t); s.step(); r.delay.full = s.canCut(t);
  // cát đang bay (ACTIVE, still = 0) cũng che ô nó đang ở
  G.newGame(); s.ropes.forEach(function (_, i) { s.cut(i, true); });
  var flying = -1; for (k = 0; k < 200 && flying < 0; k++) { s.step(); for (var p0 = 0; p0 < s.n; p0++) if (s.st[p0] === 1 && s.still[p0] === 0 && s.y[p0] < s.H - s.D && s.y[p0] > s.D) { flying = p0; break; } }
  s.coverStep = -1; r.delay.flyingCovers = flying >= 0 && s.sandCover()[Math.round((s.H - s.y[flying]) / s.D - 0.5) * s.GW + Math.round(s.x[flying] / s.D - 0.5)] === 1;

  // f) tái hiện lỗi "nháy": chơi theo sol, theo dõi từng step; dây hé ra ngắn hơn X giữa 2 lần bị vùi không được cắt được lúc nào
  G.newGame();
  var runs = s.ropes.map(function (_, i) { return s.exposed(i) ? delay : 0; }), sinceBuried = s.ropes.map(function () { return false; }), blips = 0, wrong = 0, sol = G.CFG.LEVEL.sol.split(' ');
  function watch() {
    s.step();
    s.ropes.forEach(function (q, i) {
      if (q.fuse || !s.live[i]) return;
      var open = s.exposed(i);
      if (!open) { if (sinceBuried[i] && runs[i] > 0 && runs[i] < delay) blips++; sinceBuried[i] = true; runs[i] = 0; } else runs[i]++;
      if (s.canCut(i) !== (runs[i] >= delay)) wrong++;
    });
  }
  for (var n = 0; n < sol.length && blips < 3 && !s.won() && !s.jammed(); n++) {
    var j = s.ropes.findIndex(function (q) { return q.id === sol[n]; }); if (!s.live[j]) continue;
    s.cut(j); for (k = 0; k < 300 && !s.won() && !s.jammed(); k++) { watch(); if (s.isSettled()) break; }
  }
  r.flicker = { shortBlips: blips, wrongSteps: wrong, strokes: n };

  // d) input: quẹt đi quẹt lại qua dây bị vùi trong 1 nét = 1 chùm tia lửa, không đứt, không cùn dao
  G.newGame(); G.anim(0.05); var p = stroke(t); g.parts.length = 0;
  g.strokeStart(p[0][0], p[0][1]); g.strokeTo(p[1][0], p[1][1]); g.strokeTo(p[0][0], p[0][1]); g.strokeTo(p[1][0], p[1][1]);
  r.touch = { sparks: g.parts.length, shake: g.ropeFx[t].vib > 0, live: s.live[t], cuts: G.state.cuts, blunt: g.stroke.cut }; g.strokeEnd();

  // viền lúc đầu ván: đúng các dây canCut
  G.newGame(); G.anim(0.3);
  r.glowWrong = s.ropes.filter(function (q, i) { return (g.ropeFx[i].glow === 1) !== s.canCut(i); }).map(function (q) { return q.id; });
  r.pass = r.fuseHand.exposed && !r.fuseHand.canCut && !r.fuseHand.cut && r.fuseHand.cuts === 0 && r.fuseHand.live === 1 && r.fuseBurst === '1:1:0 2:0:1' &&
    !r.buried.cut && r.buried.cuts === 0 && r.buried.live === 1 && !r.buried.beforeFall && r.buried.afterFall && r.buried.steps > 0 && r.glowRising > 0 && r.glowRising < 1 && r.glowFull === 1 && r.buried.cutAfter && r.buried.cutsAfter === 1 &&
    r.touch.sparks === 9 && r.touch.shake && r.touch.live === 1 && r.touch.cuts === 0 && !r.touch.blunt && !r.glowWrong.length &&
    delay > 1 && r.delay.startNoWait && !r.delay.justExposed.canCut && !r.delay.justExposed.cut && !r.delay.afterBury.canCut && !r.delay.afterBury.cut && r.delay.recount === delay && !r.delay.oneShort && r.delay.full && r.delay.flyingCovers &&
    r.flicker.shortBlips > 0 && r.flicker.wrongSteps === 0;
  return r;
};
