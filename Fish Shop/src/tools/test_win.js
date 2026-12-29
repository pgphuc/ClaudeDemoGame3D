/* Thắng cả 10 màn bằng tapBubble thật + vật lý thật; chỉ được chạm bóng đang thấy. */
window.__runTest = function () {
  var g = window.__game, R = g.Rules, out = [], fails = [];
  g.paused = true;
  for (var n = 1; n <= R.LEVELS.length; n++) {
    g.startLevel(n);
    if (g.state.guide) g.closeGuide();
    g.fastForward();
    var taps = 0, maxHidden = 0, stuck = null, maxTurn = 0, dead = new Set();
    while (!g.state.dialog && taps < 40) {
      var st = g.state, vis = g.visibleBubbles(), pick = null;
      maxHidden = Math.max(maxHidden, st.bubbles.length - vis.length);
      st.bubbles.forEach(function (b) { if (b.x - b.r < -1 || b.x + b.r > 1081 || b.y - b.r < 930) fails.push('L' + n + ' bubble out ' + Math.round(b.x) + ',' + Math.round(b.y)); });
      for (var i = 0; i < vis.length && pick === null; i++) {
        var c = R.clone(st.rs); R.tap(c, vis[i]);
        if (c.status === 'win' || (c.status === 'play' && R.solve(c, dead))) pick = vis[i];
      }
      if (pick === null) { stuck = { visible: vis, left: st.bubbles.length }; break; }
      if (!g.tapBubble(pick)) { stuck = 'tap refused ' + pick; break; }
      if (g.tapBubble(vis[0])) { stuck = 'input not locked'; break; }
      var t0 = st.t, guard = 0;
      while (g.state.busy && guard++ < 2000) g.step(1 / 60);
      maxTurn = Math.max(maxTurn, g.state.t - t0);
      if (!g.state.dialog && g.state.bubbles.length && !g.visibleBubbles().length) fails.push('L' + n + ' no tappable bubble after turn');
      g.fastForward();
      taps++;
    }
    g.fastForward(2);
    out.push({ level: n, win: !!(g.state.dialog && g.state.dialog.win), taps: taps, served: g.state.served + '/' + g.state.rs.total, maxHidden: maxHidden, maxTurnSec: +maxTurn.toFixed(2), stuck: stuck });
  }
  g.render();
  return { allWin: out.every(function (o) { return o.win; }), levels: out, last: g.buttons()[0].label, fails: fails.slice(0, 10), errors: window.__errors };
};
