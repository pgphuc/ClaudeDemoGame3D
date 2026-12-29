/* test_cutrule.js — mọi level: dây đếm ngược không cắt tay được và tự đứt đúng ngưỡng; dây bị cát bao kín không cắt được tới khi cát rơi làm nó lộ;
 * vuốt qua dây không cắt được chỉ rung + tia lửa; viền sáng chỉ có ở dây cắt được, hiện dần. */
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
  g.canStamp = null; g.ropeFx[t].glow = 0; G.anim(0.1); r.glowRising = +(g.ropeFx[t].glow || 0).toFixed(2); G.anim(0.3); r.glowFull = g.ropeFx[t].glow;
  r.buried.cutAfter = s.cut(t); r.buried.cutsAfter = s.cuts;

  // d) input: quẹt đi quẹt lại qua dây bị vùi trong 1 nét = 1 chùm tia lửa, không đứt, không cùn dao
  G.newGame(); G.anim(0.05); var p = stroke(t); g.parts.length = 0;
  g.strokeStart(p[0][0], p[0][1]); g.strokeTo(p[1][0], p[1][1]); g.strokeTo(p[0][0], p[0][1]); g.strokeTo(p[1][0], p[1][1]);
  r.touch = { sparks: g.parts.length, shake: g.ropeFx[t].vib > 0, live: s.live[t], cuts: G.state.cuts, blunt: g.stroke.cut }; g.strokeEnd();

  // viền lúc đầu ván: đúng các dây canCut
  G.newGame(); G.anim(0.3);
  r.glowWrong = s.ropes.filter(function (q, i) { return (g.ropeFx[i].glow === 1) !== s.canCut(i); }).map(function (q) { return q.id; });
  r.pass = r.fuseHand.exposed && !r.fuseHand.canCut && !r.fuseHand.cut && r.fuseHand.cuts === 0 && r.fuseHand.live === 1 && r.fuseBurst === '1:1:0 2:0:1' &&
    !r.buried.cut && r.buried.cuts === 0 && r.buried.live === 1 && !r.buried.beforeFall && r.buried.afterFall && r.buried.steps > 0 && r.glowRising > 0 && r.glowRising < 1 && r.glowFull === 1 && r.buried.cutAfter && r.buried.cutsAfter === 1 &&
    r.touch.sparks === 9 && r.touch.shake && r.touch.live === 1 && r.touch.cuts === 0 && !r.touch.blunt && !r.glowWrong.length;
  return r;
};
