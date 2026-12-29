/* test_level.js — mọi level: HUD số level + độ khó không đè nhau; bảng hướng dẫn chặn cắt, dừng sim, chạm để đóng, không đè mục tiêu;
 * thắng thì lưu level kế vào localStorage; chơi lại không hiện hướng dẫn. */
window.__KEEP_TUT = true;              // harness không tự skipTut
window.__runTest = function () {
  var G = window.__game, s = G.sim, g = G.game, L = G.CFG.LEVEL, r = { level: G.levelId }, KEY = 'letitdrop.lv';
  function el(id) { return document.getElementById(id); }
  function rect(id) { return el(id).getBoundingClientRect(); }
  function apart(a, b) { return a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5; }
  function inStage(a) { var t = rect('stage'); return a.left >= t.left - 0.5 && a.right <= t.right + 0.5 && a.top >= t.top - 0.5 && a.bottom <= t.bottom + 0.5; }
  // 1) HUD
  var names = ['', 'Easy', 'Hard', 'Super Hard', 'Nightmare'], hud = ['lvName', 'lvDiff', 'boxBox', 'btnRestart'].map(rect);
  r.hud = { text: el('lvName').textContent + ' | ' + el('lvDiff').textContent, noOverlap: hud.every(function (a, i) { return inStage(a) && (!i || hud[i - 1].right <= a.left); }) };
  var hudOk = el('lvName').textContent === 'Level ' + L.id && el('lvDiff').textContent === names[L.diff] && el('lvDiff').classList.contains('d' + L.diff) && r.hud.noOverlap;
  // 2) tutorial: đúng lúc mở trang, rồi ép từng loại level có
  r.onLoad = G.tutOpen; var loadOk = G.tutOpen === !!L.tut;
  var kinds = ['fuse', 'frame', 'hidden', 'lock'].filter(function (k) { return { fuse: s.ropes.some(function (q) { return q.fuse; }), frame: s.frames.length, hidden: s.boxes.some(function (b) { return b.hidden; }), lock: s.boxes.some(function (b) { return b.lock; }) }[k]; });
  if (L.tut) kinds.sort(function (a, b) { return (b === L.tut) - (a === L.tut); });     // loại của level kiểm trước, lúc bảng mở sẵn
  function cutOne() {                                   // vuốt thật ngang 1 dây còn sống, trả số nhát
    for (var i = 0; i < s.ropes.length; i++) { if (!s.canCut(i)) continue; var q = s.ropes[i], ux = q.b.px - q.a.px, uy = q.b.py - q.a.py, len = Math.hypot(ux, uy), x = q.a.px + ux / 2, y = q.a.py + uy / 2, p = [x - uy / len * 12, y + ux / len * 12, x + uy / len * 12, y - ux / len * 12];
      var h = s.ropesHit(p[0], p[1], p[2], p[3]); if (h.length && h[0].i === i) return G.swipe([[p[0], p[1]], [p[2], p[3]]]).cuts; }
    return 0;
  }
  function run(sec) { var before = s.stepNo; for (var t = 0; t < sec; t += 0.05) g.frame(g.last + 50); return s.stepNo - before; }
  function tap() { ['pointerdown', 'pointerup'].forEach(function (t) { el('tut').dispatchEvent(new PointerEvent(t, { pointerId: 9, pointerType: 'touch', bubbles: true, cancelable: true })); }); }
  var paused = g.paused; g.paused = false; if (!g.last) g.last = 1;
  r.tut = kinds.map(function (k) {
    G.newGame(); var o = { kind: k, shown: G.showTut(k) && G.tutOpen };
    var card = rect('tutCard'), hole = rect('tutHole'), hand = el('tutPointer').querySelector('svg').getBoundingClientRect();
    o.layout = apart(card, hole) && apart(card, hand) && inStage(card) && inStage(hole) && hole.width > 10 && hole.height > 10;
    o.title = el('tutTitle').textContent;
    o.blockedCuts = cutOne(); o.stepsWhileOpen = run(0.5);
    tap(); o.closed = !G.tutOpen; o.cutsByTap = G.state.cuts; o.cutsAfter = cutOne(); o.stepsAfter = run(0.5);
    o.ok = o.shown && o.layout && o.blockedCuts === 0 && o.stepsWhileOpen === 0 && o.closed && o.cutsByTap === 0 && o.cutsAfter === 1 && o.stepsAfter > 5;
    return o;
  });
  g.paused = paused; G.pause();
  // 3) thắng: lưu level kế; thua: không đổi, không có nút qua level
  var ids = G.levelIds, expected = ids[(ids.indexOf(L.id) + 1) % ids.length];
  G.newGame(); try { localStorage.removeItem(KEY); } catch (e) {}
  G.forceEnd(false); r.lose = { saved: localStorage.getItem(KEY), nextShown: el('btnNext').style.display !== 'none' };
  G.newGame(); r.replayTut = G.tutOpen;
  G.forceEnd(true); G.showEnd(); r.win = { saved: localStorage.getItem(KEY), next: G.nextId, button: el('btnNext').textContent, replay: el('btnReplay').textContent };
  var endOk = r.lose.saved === null && !r.lose.nextShown && !r.replayTut && G.nextId === expected && r.win.saved === String(expected) &&
    el('btnNext').style.display !== 'none' && r.win.button === (L.id === ids[ids.length - 1] ? 'Chơi lại từ đầu' : 'Level tiếp theo') && inStage(rect('btnNext')) && inStage(rect('btnReplay'));
  r.pass = hudOk && loadOk && r.tut.every(function (o) { return o.ok; }) && endOk;
  return r;
};
