/* test_stall.js — thua vì nghẽn: băng đầy, lác đác vài hạt đúng màu (jam cứ về 0) thì vẫn thua sau STALL_STEPS; chảy đều thì không; băng gần đầy nhưng không có cát dồn chờ (người chơi đang nghĩ) thì không. */
window.__runTest = function () {
  var G = window.__game, s = G.sim, g = G.game, r = {}; G.pause();
  function put(want, n) {               // xếp n hạt lên chỗ trống của băng (lấy từ tranh); want = khớp hộp đang mở hay không
    var open = {}; s.cols.forEach(function (c) { var b = s.headBox(c); if (b) open[b.type] = 1; });
    for (var a = 0, i = 0; a < s.beltCap && n > 0; a++) { if (s.slot[a] >= 0) continue; while (i < s.n && !(s.st[i] === 0 && !!open[s.type[i]] === want)) i++; if (i >= s.n) return; s.setOcc(s.pCell[i], 0); s.st[i] = 3; s.slot[a] = i; s.beltN++; s.beltType[s.type[i]]++; n--; }
  }
  function start(n) { G.newGame(); g.hintOff = true; s.cols.forEach(function (c, j) { if (j) c.head = c.boxes.length; }); put(false, n); }   // chỉ để cột 1 mở
  function run(every, steps) {          // cát luôn dồn chờ (waitT), nhưng cứ every step mới có 1 hạt khớp màu lọt vào chỗ trống
    var tip = '', jam = 0, k = 0; start(s.beltCap - 1); put(true, 1);
    for (; k < steps && G.state.phase === 'play'; k++) { G.step(1); jam = Math.max(jam, s.jam); if (s.stall === 150) { g.syncBelt(); tip = document.getElementById('tip').textContent; } s.waitT = 30; if (s.beltN < s.beltCap && k % every === 0) put(true, 1); }
    return { phase: G.state.phase, steps: k, stall: s.stall, maxJam: jam, boxed: s.boxed, tip: tip };
  }
  r.trickle = run(50, 1500); r.flow = run(1, 700);
  start(s.beltCap - 10); G.step(1500); r.thinking = { phase: G.state.phase, belt: s.beltN, stall: s.stall };
  G.newGame(); r.reset = s.stall === 0;
  r.pass = r.trickle.phase === 'lost' && r.trickle.stall >= G.CFG.STALL_STEPS && r.trickle.boxed > 0 && /nghẽn/.test(r.trickle.tip) && r.flow.phase === 'play' && r.flow.boxed > r.trickle.boxed && r.thinking.phase === 'play' && r.reset;
  return r;
};
