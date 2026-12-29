/* test_select.js — bảng chọn level: đủ thẻ, đánh dấu level đang chơi, đúng độ khó; mở thì sim dừng, không cắt được; X/nền/Escape đóng;
 * thẻ nằm trong stage, không đè nhau; màn kết quả không bật đè lên; chọn level khác thì lưu + tải trang (stub loadPage). */
window.__runTest = function () {
  var G = window.__game, s = G.sim, g = G.game, r = { level: G.levelId }, KEY = 'letitdrop.lv';
  function el(id) { return document.getElementById(id); }
  function rect(e) { return e.getBoundingClientRect(); }
  function apart(a, b) { return a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5; }
  function inStage(a) { var t = rect(el('stage')); return a.left >= t.left - 0.5 && a.right <= t.right + 0.5 && a.top >= t.top - 0.5 && a.bottom <= t.bottom + 0.5; }
  function shown(id) { return el(id).classList.contains('show'); }
  function run(sec) { var before = s.stepNo; for (var t = 0; t < sec; t += 0.05) g.frame(g.last + 50); return s.stepNo - before; }
  function cutOne() {                                   // vuốt thật ngang 1 dây còn sống, trả số nhát
    for (var i = 0; i < s.ropes.length; i++) { if (!s.canCut(i)) continue; var q = s.ropes[i], ux = q.b.px - q.a.px, uy = q.b.py - q.a.py, len = Math.hypot(ux, uy), x = q.a.px + ux / 2, y = q.a.py + uy / 2, p = [x - uy / len * 12, y + ux / len * 12, x + uy / len * 12, y - ux / len * 12];
      var h = s.ropesHit(p[0], p[1], p[2], p[3]); if (h.length && h[0].i === i) return G.swipe([[p[0], p[1]], [p[2], p[3]]]).cuts; }
    return 0;
  }
  var saved = localStorage.getItem(KEY), ids = G.levelIds, names = ['', 'Easy', 'Hard', 'Super Hard', 'Nightmare'];
  var cards = Array.prototype.slice.call(document.querySelectorAll('#selGrid .lvCard'));
  document.querySelectorAll('.ov .card').forEach(function (c) { c.style.transition = 'none'; });   // đo rect cuối, không đo giữa animation
  // 1) HUD: nút bấm được, chữ đúng; trường hợp dài nhất không đè nhau
  var name = el('lvName');
  r.button = name.tagName === 'BUTTON' && getComputedStyle(name).pointerEvents === 'auto' && name.textContent === 'Level ' + G.levelId;
  r.hudWorst = [3, 4].every(function (diff) {
    name.textContent = 'Level 10'; el('lvDiff').textContent = names[diff]; el('boxes').textContent = '16/16';
    var hud = ['lvName', 'lvDiff', 'boxBox', 'btnRestart'].map(function (id) { return rect(el(id)); });
    return hud.every(function (a, i) { return inStage(a) && (!i || hud[i - 1].right <= a.left + 0.5); }) && name.scrollWidth <= name.clientWidth + 1;
  });
  g.syncHUD();
  // 2) thẻ level
  name.click(); r.openByHud = G.selectOpen && shown('ovSelect');
  r.cards = cards.length;
  r.current = cards.filter(function (c) { return c.classList.contains('cur') && c.textContent.indexOf('Đang chơi') >= 0; }).map(function (c) { return +c.getAttribute('data-level'); });
  r.labels = cards.every(function (c, i) {
    var diff = window.LEVELS[ids[i]].diff, label = c.querySelector('span');
    return c.querySelector('b').textContent === 'Level ' + ids[i] && label.textContent === names[diff] && label.className === 'd' + diff && c.querySelector('img').src.indexOf('data:image/png') === 0 && label.scrollWidth <= label.clientWidth + 1;
  });
  var boxes = cards.map(rect), dialog = rect(el('ovSelect').querySelector('.card'));
  r.layout = inStage(dialog) && inStage(rect(el('selClose'))) && boxes.every(function (a, i) {
    return inStage(a) && a.width > 10 && boxes.every(function (b, j) { return i === j || apart(a, b); }) && apart(a, rect(el('selClose')));
  });
  G.closeSelect();
  // 3) đang mở: sim dừng, không cắt; nét đang dở bị hủy
  var paused = g.paused; g.paused = false; if (!g.last) g.last = 1;
  G.newGame(); G.openSelect();
  r.stepsWhileOpen = run(0.5); r.cutsWhileOpen = cutOne(); r.pausedUntouched = g.paused === false;
  G.closeSelect(); r.cutsAfter = cutOne(); r.stepsAfter = run(0.5);
  G.newGame(); g.strokeStart(10, 10); G.openSelect(); r.strokeCancelled = g.stroke === null; G.closeSelect();
  // 4) các cách đóng
  function opened() { G.openSelect(); return G.selectOpen; }
  opened(); el('ovSelect').querySelector('.card').click(); r.cardBodyKeeps = G.selectOpen;
  el('selClose').click(); r.closeX = !G.selectOpen && !shown('ovSelect');
  r.closeBackdrop = opened() && (el('ovSelect').click(), !G.selectOpen);
  r.closeEscape = opened() && (window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })), !G.selectOpen);
  // 5) màn kết quả: hẹn giờ không bật đè lên bảng; nút trong màn kết quả mở bảng ở trên, đóng thì về lại
  G.newGame(); G.forceEnd(false); G.openSelect(); run(2); r.endHeld = !shown('ovEnd');
  G.closeSelect(); run(0.1); r.endAfterClose = shown('ovEnd');
  el('btnSelect').click(); var first = rect(cards[0]), hit = document.elementFromPoint(first.left + first.width / 2, first.top + first.height / 2);
  r.openByEnd = G.selectOpen && !!hit && cards[0].contains(hit) && inStage(rect(el('btnSelect')));
  el('selClose').click(); r.backToEnd = !G.selectOpen && shown('ovEnd');
  g.paused = paused; G.pause();
  // 6) chọn level: level đang chơi chỉ đóng; level khác lưu + tải trang
  var loaded = [], realLoadPage = g.loadPage; g.loadPage = function (query) { loaded.push(query); };
  var other = ids[(ids.indexOf(G.levelId) + 1) % ids.length];
  localStorage.removeItem(KEY); G.newGame(); G.openSelect(); cards[ids.indexOf(G.levelId)].click();
  r.pickCurrent = !G.selectOpen && !loaded.length && localStorage.getItem(KEY) === null;
  G.openSelect(); cards[ids.indexOf(other)].click(); r.pickOther = { loaded: loaded, saved: localStorage.getItem(KEY), expected: other };
  g.loadPage = realLoadPage; G.closeSelect();
  if (saved === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, saved);
  r.pass = r.button && r.hudWorst && r.openByHud && r.cards === ids.length && r.current.join() === String(G.levelId) && r.labels && r.layout &&
    r.stepsWhileOpen === 0 && r.cutsWhileOpen === 0 && r.pausedUntouched && r.cutsAfter === 1 && r.stepsAfter > 5 && r.strokeCancelled &&
    r.cardBodyKeeps && r.closeX && r.closeBackdrop && r.closeEscape && r.endHeld && r.endAfterClose && r.openByEnd && r.backToEnd &&
    r.pickCurrent && loaded.join() === '?lv=' + other && r.pickOther.saved === String(other);
  return r;
};
