/* Chơi bừa với vật lý thật (chỉ bóng đang thấy): luôn còn bóng chạm được, không đè lên quầy/bể,
 * không kẹt, không ẩn vĩnh viễn, trạng thái vẽ khớp luật, cá (kể cả cá no) ở trong bể. */
window.__runTest = function () {
  var g = window.__game, seed = 99, res = { games: 0, win: 0, overflow: 0, short: 0, turns: 0, fails: [], maxHidden: 0, maxTurnSec: 0, turnPlainMax: 0 };
  var rnd = function () { return (seed = (seed * 16807) % 2147483647) / 2147483647; };
  g.paused = true;
  for (var n = 1; n <= 10; n++) for (var k = 0; k < 5; k++) {
    g.startLevel(n); if (g.state.guide) g.closeGuide(); g.fastForward(); res.games++;
    var guard = 0;
    while (!g.state.dialog && guard++ < 40) {
      var st = g.state, vis = g.visibleBubbles();
      res.maxHidden = Math.max(res.maxHidden, st.bubbles.length - vis.length);
      st.bubbles.forEach(function (b) { if (b.x - b.r < -1 || b.x + b.r > 1081 || b.y - b.r < 930 || !isFinite(b.x + b.y)) res.fails.push('oob L' + n); });
      if (st.bubbles.length <= 6 && vis.length !== st.bubbles.length) res.fails.push('L' + n + ' hidden with only ' + st.bubbles.length + ' left');
      if (!vis.length) { res.fails.push('L' + n + ' nothing tappable, left ' + st.bubbles.length); break; }
      var id = vis[rnd() * vis.length | 0];
      var cl = g.Rules.clone(st.rs), plain = g.Rules.tap(cl, id).length === 1, t0 = st.t;
      g.tapBubble(id); res.turns++;
      var i = 0; while (g.state.busy && i++ < 2000) g.step(1 / 60);
      var dur = g.state.t - t0; res.maxTurnSec = Math.max(res.maxTurnSec, +dur.toFixed(2));
      if (plain) res.turnPlainMax = Math.max(res.turnPlainMax, +dur.toFixed(2));
      if (!g.state.dialog && g.state.bubbles.length && !g.visibleBubbles().length) res.fails.push('L' + n + ' no tappable bubble right after turn');
      g.fastForward(); g.step(1);
      var rs = g.state.rs;
      if (g.state.tank.length !== rs.tank.length) res.fails.push('L' + n + ' tank desync');
      g.state.tank.forEach(function (f) {
        var r = rs.tank.filter(function (x) { return x.id === f.id; })[0];
        if (!r || r.full !== f.full) res.fails.push('L' + n + ' full desync');
        var low = f.full ? (f.sp === 'lion' ? 83 : 61) : 0;
        if (f.x < 42 || f.x > 1038 || f.y < 645 || f.y > 862 || f.y + low > 866) res.fails.push('fish out ' + f.sp + ' ' + Math.round(f.x) + ',' + Math.round(f.y));
      });
      g.state.slots.forEach(function (s, j) { if ((s ? s.cust : null) !== rs.slots[j]) res.fails.push('L' + n + ' slot desync'); });
    }
    if (!g.state.dialog) res.fails.push('L' + n + ' no result');
    else if (g.state.dialog.win) res.win++; else res[g.state.dialog.reason.kind]++;
  }
  res.fails = res.fails.slice(0, 12); res.errors = window.__errors;
  g.render();
  return res;
};
