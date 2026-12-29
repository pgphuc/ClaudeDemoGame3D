/* Sự kiện con trỏ thật (chuột + cảm ứng) ở cỡ cửa sổ bất kỳ, nút bấm, hướng dẫn, bảng phấn, hai kiểu thua. */
window.__runTest = function () {
  var g = window.__game, R = g.Rules, P = g.Physics, res = { window: innerWidth + 'x' + innerHeight, dpr: devicePixelRatio, fails: [] };
  g.paused = true;
  function ok(c, m) { if (!c) res.fails.push(m); }
  function press(x, y, type) {
    var p = g.toClient(x, y), el = document.elementFromPoint(p.x, p.y);
    if (!el) { res.fails.push('no element at ' + x + ',' + y); return; }
    el.dispatchEvent(new PointerEvent('pointerdown', { clientX: p.x, clientY: p.y, pointerType: type, bubbles: true, cancelable: true, isPrimary: true }));
  }
  function play(n) { g.startLevel(n); if (g.state.guide) g.closeGuide(); g.fastForward(); }
  var cv = document.getElementById('game').getBoundingClientRect();
  ok(Math.abs(cv.width / cv.height - 1080 / 1920) < 0.01, 'aspect');
  ['mouse', 'touch'].forEach(function (type) {
    var hit = 0, total = 0;
    play(1);
    var count = g.state.bubbles.length;
    for (var k = 0; k < count; k++) {
      play(1);
      var b = g.state.bubbles[k];
      if (!P.tappable(b)) continue;
      total++;
      press(b.x + b.r * 0.4, b.y - b.r * 0.3, type);
      if (g.state.log.length === 1 && g.state.log[0] === b.id) hit++; else res.fails.push(type + ' bubble ' + b.id + ' got ' + g.state.log);
      press(g.state.bubbles[0].x, g.state.bubbles[0].y, type);
      ok(g.state.log.length === 1, 'input lock');
    }
    res[type] = hit + '/' + total + ' bubbles hit';
  });

  // hướng dẫn
  g.startLevel(1); ok(!g.state.guide, 'no guide L1');
  [2, 3].forEach(function (n) {
    g.startLevel(n); ok(g.state.guide, 'guide on entering L' + n);
    var t = g.state.t, y = g.state.bubbles[0].y;
    g.step(1); ok(g.state.t === t && g.state.bubbles[0].y === y, 'paused behind guide');
    ok(!g.tapBubble(g.state.bubbles[0].id), 'no tap behind guide');
    press(540, 1380, 'touch'); g.step(0.4); ok(!g.state.guide, 'guide closes L' + n);
    g.fastForward();
    press(950, 390, 'mouse'); ok(g.state.guide && g.state.guide.shark === (n === 3), 'chalkboard reopens L' + n);
    press(540, 1380, 'mouse'); g.step(0.4);
  });
  play(1); press(950, 390, 'mouse'); ok(!g.state.guide, 'no chalk guide L1');
  play(7); ok(!g.state.guide, 'no auto guide L7'); press(950, 390, 'touch'); ok(g.state.guide && g.state.guide.shark, 'chalk L7');

  // nút booster không làm vỡ bóng phía sau
  var behind = 0;
  for (var n = 1; n <= 10; n++) {
    play(n);
    P.CFG.buttons.forEach(function (r) {
      for (var x = r.x + 8; x < r.x + r.w; x += 30) for (var y = r.y + 8; y < 1896; y += 30) {
        if (g.state.bubbles.some(function (b) { return Math.hypot(x - b.x, y - b.y) <= b.r; })) {
          behind++;
          ok(String(g.handlePointer(x, y)).indexOf('boost') === 0, 'button passes tap through');
          ok(g.state.log.length === 0, 'bubble popped behind button');
        }
      }
    });
    g.step(0.5);
  }
  res.tapsOnButtonOverBubble = behind;

  // menu
  play(1);
  press(990, 85, 'touch'); ok(g.ui.menu, 'gear opens');
  press(540, 1026, 'mouse'); g.step(0.4); ok(g.state.level === 3 && !g.ui.menu && g.state.guide, 'level picker 3 + guide');
  g.closeGuide(); g.step(0.3); press(990, 85, 'mouse'); g.step(0.3);
  ok(g.buttons().filter(function (b) { return /^lv/.test(b.id); }).length === 10, '10 level buttons');
  press(776, 1154, 'touch'); g.step(0.4); ok(g.state.level === 10, 'level picker 10');
  g.step(0.3); press(990, 85, 'mouse'); g.step(0.3); press(540, 1310, 'mouse'); g.step(0.4);
  ok(g.ui.menu && g.buttons().some(function (b) { return b.label.indexOf('Tắt') > 0; }), 'mute');
  press(540, 1448, 'mouse'); g.step(0.4); ok(!g.ui.menu, 'close');
  press(330, 1820, 'touch'); g.step(0.4); ok(g.ui.toast, 'booster feedback');

  // thua (chỉ chạm bóng đang thấy) rồi Chơi lại
  var seed = 5, rnd = function () { return (seed = (seed * 16807) % 2147483647) / 2147483647; };
  [[1, 'overflow'], [2, 'short'], [3, 'overflow'], [8, 'short']].forEach(function (c) {
    var found = false;
    for (var k = 0; k < 40 && !found; k++) {
      play(c[0]);
      for (var i = 0; i < 40 && !g.state.dialog; i++) { var v = g.visibleBubbles(); g.tapBubble(v[rnd() * v.length | 0]); g.fastForward(); }
      g.step(1);
      found = g.state.dialog && !g.state.dialog.win && g.state.dialog.reason.kind === c[1];
    }
    ok(found, 'lose L' + c[0] + ' ' + c[1]);
    if (!found) return;
    res['L' + c[0] + '_' + c[1]] = JSON.stringify(g.state.dialog.reason);
    var b = g.buttons()[0];
    press(b.x + b.w / 2, b.y + b.h / 2, 'mouse'); g.step(0.4);
    ok(!g.state.dialog && g.state.level === c[0] && g.state.rs.served === 0 && !g.state.guide, 'retry: same level, no guide L' + c[0]);
  });

  // thắng -> Màn tiếp (1->2 hiện hướng dẫn); màn 10 -> Chơi lại từ đầu
  function win(n) {
    play(n);
    var dead = new Set();
    for (var i = 0; i < 40 && !g.state.dialog; i++) {
      var v = g.visibleBubbles();
      var id = v.filter(function (id) { var c = R.clone(g.state.rs); R.tap(c, id); return c.status === 'win' || (c.status === 'play' && R.solve(c, dead)); })[0];
      g.tapBubble(id); g.fastForward();
    }
    g.step(1);
  }
  win(1); press(540, 1277, 'touch'); g.step(0.4); ok(g.state.level === 2 && g.state.guide, 'next level button + guide');
  win(10); ok(g.buttons()[0].label === 'Chơi lại từ đầu', 'L10 label'); press(540, 1277, 'mouse'); g.step(0.4); ok(g.state.level === 1, 'back to L1');
  g.render();
  res.errors = window.__errors;
  res.fails = res.fails.slice(0, 15);
  return res;
};
