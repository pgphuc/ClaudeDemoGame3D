/* test_lock.js — hộp khóa: thiếu ốc thì không hút dù ở đầu cột và đúng màu; đủ ốc thì mở ngay (kể cả đang xếp hàng) và hút; băng đầy thì có thêm thời gian; chơi lại thì khóa lại. */
window.__runTest = function () {
  var G = window.__game, s = G.sim, g = G.game, r = {}; G.pause();
  var K = s.boxes.filter(function (b) { return b.lock; }).sort(function (a, b) { return a.lock - b.lock; }), b = K[0], col = s.cols[b.col];
  r.locks = K.map(function (q) { return 'cot ' + (q.col + 1) + ' hop ' + (q.row + 1) + ' x=' + q.lock; }).join(', '); r.hiddenAndLocked = K.filter(function (q) { return q.hidden; }).length;
  function put(types, n) {              // xếp n hạt đúng màu lên băng (lấy từ tranh)
    for (var a = 0, i = 0; a < s.beltCap && n > 0; a++) { if (s.slot[a] >= 0) continue; while (i < s.n && !(s.st[i] === 0 && types(s.type[i]))) i++; if (i >= s.n) return n; s.setOcc(s.pCell[i], 0); s.st[i] = 3; s.slot[a] = i; s.beltN++; s.beltType[s.type[i]]++; n--; } return n;
  }
  function drop(n) { for (var i = 0; i < s.ropes.length && s.dropped < n; i++) s.cut(i, true); }
  // 1) khóa ở đầu cột: 100 hạt đúng màu chạy qua 3 vòng mà không hạt nào vào
  s.cols.forEach(function (c) { if (c !== col) c.head = c.boxes.length; }); col.head = b.row;
  put(function (t) { return t === b.type; }, 100); var room = s.beltN; G.step(240); G.anim(0.3);
  r.shut = { onBelt: room, got: b.got, stillOnBelt: s.beltN, lockShown: g.vis[b.idx].lock.visible, count: g.vis[b.idx].lockShown };
  // 2) đủ ốc: thiếu 1 thì vẫn khóa, đủ thì mở và hút
  var near = null; for (var i = 0; i < s.ropes.length && s.locked(b); i++) { near = { dropped: s.dropped, locked: s.locked(b), got: b.got }; s.cut(i, true); }   // near = ngay trước nhát mở khóa
  r.opened = { before: near, dropped: s.dropped, locked: s.locked(b) }; for (i = 0; i < 80; i++) s.step(); G.anim(0.8);
  r.opened.got = b.got; r.opened.lockShown = g.vis[b.idx].lock.visible;
  // 3) mở ngay cả khi còn trong hàng đợi
  G.newGame(); var q = K[K.length - 1]; r.relocked = K.every(function (z) { return s.locked(z); }) && s.dropped === 0; drop(q.lock); r.inQueue = { head: s.cols[q.col].head, row: q.row, locked: s.locked(q) };
  // 4) băng đầy cát màu của hộp khóa: không thua sau 2 giây mà sau JAM_LOCK_STEPS, có báo trên màn hình; đủ ốc thì thoát kẹt
  function jam() { G.newGame(); s.cols.forEach(function (c) { if (c !== col) c.head = c.boxes.length; }); col.head = b.row; var n = put(function (t) { return t === b.type; }, s.beltCap); g.hintOff = true; return n; }
  jam(); var filled = s.beltN; put(function (t) { return t !== b.type; }, s.beltCap - s.beltN); r.jam = { matching: filled, belt: s.beltN };
  G.step(G.CFG.JAM_STEPS + 30); g.syncBelt(); r.jam.after3s = G.state.phase; r.jam.tip = document.getElementById('tip').textContent;
  for (i = 0; i < 1000 && G.state.phase === 'play'; i++) G.step(1); r.jam.lostAtStep = s.jam;
  jam(); put(function (t) { return t !== b.type; }, s.beltCap - s.beltN); G.step(200); drop(b.lock); G.step(60); r.rescue = { phase: G.state.phase, got: b.got, jam: s.jam };
  // 5) băng đầy màu KHÔNG hộp nào cần, kể cả hộp khóa: vẫn thua sau 2 giây như cũ
  G.newGame(); s.cols.forEach(function (c) { if (c !== col) c.head = c.boxes.length; }); col.head = b.row; put(function (t) { return t !== b.type; }, s.beltCap); for (i = 0; i < 400 && G.state.phase === 'play'; i++) G.step(1); r.plainJam = { phase: G.state.phase, steps: s.jam };
  var B = [].concat.apply([], G.CFG.LEVEL.boxes), nLock = B.filter(function (x) { return x.indexOf('!') >= 0; }).length;
  r.pass = nLock >= 1 && K.length === nLock && r.hiddenAndLocked === 0 && r.shut.got === 0 && r.shut.stillOnBelt === room && r.shut.lockShown && r.shut.count === b.lock && near.locked && near.dropped < b.lock && s.boxes.length === B.length && r.opened.dropped >= b.lock && !r.opened.locked && r.opened.got > 50 && !r.opened.lockShown && r.relocked && r.inQueue.head < r.inQueue.row && !r.inQueue.locked &&
    r.jam.after3s === 'play' && /mở khóa/.test(r.jam.tip) && r.jam.lostAtStep === G.CFG.JAM_LOCK_STEPS && r.rescue.phase === 'play' && r.rescue.got > 50 && r.plainJam.phase === 'lost' && r.plainJam.steps === G.CFG.JAM_STEPS;
  return r;
};
