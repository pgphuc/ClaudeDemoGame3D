/* test_box.js — sức chứa khớp số hạt từng màu; hộp chỉ hút đúng màu, chỉ hộp đầu cột nhận, đầy thì hộp sau lên, không vượt sức chứa. */
window.__runTest = function () {
  var G = window.__game, s = G.sim, r = {}, bad = { color: 0, notHead: 0, over: 0, closing: 0, locked: 0 }, full = []; G.pause();
  var cap = [0, 0, 0, 0, 0], n = [0, 0, 0, 0, 0]; s.boxes.forEach(function (b) { cap[b.type] += b.cap; }); for (var i = 0; i < s.n; i++) n[s.type[i]]++;
  r.grains = n.join('/'); r.capacity = cap.join('/');
  var on = s.onBox, of = s.onBoxFull;
  s.onBox = function (i, b) { var c = s.cols[b.col]; if (s.type[i] !== b.type) bad.color++; if (c.boxes[c.head] !== b) bad.notHead++; if (b.got > b.cap) bad.over++; if (c.close) bad.closing++; if (s.locked(b)) bad.locked++; on(i, b); };
  s.onBoxFull = function (b, c) { full.push(b.col + '.' + b.row); of(b, c); };
  var seq = 'B1-K1 O1-O2 K7-R125 L1206-O1 L872-C1 O10-R1206 L340-B1 SH5-R1105 R851-SH3 F4-X1 X2-SH2 F4-H3 S0-D2 O7-O8 O8-O10 O3-O4 O2-O3 F4-N4 D2-O3 G3-H2 H2-R395 O5-O7 B2-R276 K9-K7 A1-O1 N0-O4 N4-O8 N4-SH2 K6-K7 H3-R493 L676-S0 L552-S0 L450-Y2 Y2-S0 K1-K9 F1-S0 K1-K2 S0-F3 F3-N0 Y2-G1 L103-K1 P1-O5 K9-G2 K2-K4'.split(' ');
  var next = null;
  for (var k = 0; k < seq.length && G.state.phase === 'play'; k++) {
    if (s.live[s.ropes.findIndex(function (q) { return q.id === seq[k]; })]) G.cutById(seq[k]); G.settle(400);
    if (!next && full.length) { var c = s.cols[+full[0][0]]; G.step(40); next = { firstFull: full[0], headNow: c.head, headRow: c.boxes[c.head].row }; }
  }
  for (k = 0; k < 2000 && G.state.phase === 'play'; k++) G.step(1);
  var order = [0, 0, 0, 0], inOrder = full.every(function (f) { return +f[2] === order[+f[0]]++; });
  // chơi lại: hộp, băng, bộ đếm về 0 và đếm lại từ đầu
  G.anim(1.6); var shown = G.state.boxes, f0 = full.length; G.newGame(); r.restart = { boxesShownBefore: shown, afterRestart: G.state.boxes, belt: s.beltN, cuts: s.cuts, dropped: s.dropped, got: s.boxes.reduce(function (a, b) { return a + b.got; }, 0) };
  function nFull() { return s.boxes.filter(function (b) { return b.got === b.cap; }).length; }
  for (k = 0; k < seq.length && !nFull(); k++) { G.cutById(seq[k]); G.settle(400); }
  G.anim(1.6); r.restart.recount = G.state.boxes; r.restart.newlyFull = nFull();
  r.bad = bad; r.next = next; r.fullOrder = full.join(' '); r.inOrder = inOrder; r.boxesDone = full.length;
  r.pass = r.grains === r.capacity && !bad.color && !bad.notHead && !bad.over && !bad.closing && !bad.locked && full.length >= 8 && inOrder && next && next.headNow === 1 &&
    r.restart.boxesShownBefore === f0 && r.restart.afterRestart === 0 && r.restart.belt === 0 && r.restart.cuts === 0 && r.restart.dropped === 0 && r.restart.got === 0 && r.restart.recount === r.restart.newlyFull && r.restart.newlyFull > 0;
  return r;
};
