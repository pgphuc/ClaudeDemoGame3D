/* test_hidden.js — hộp "?": trong hàng đợi mọi hộp ẩn vẽ giống hệt nhau (không lộ màu, không lộ số), lên đầu cột mới lật lộ màu, chơi lại thì ẩn lại. */
window.__runTest = function () {
  var G = window.__game, s = G.sim, g = G.game, r = {}; G.pause();
  var H = s.boxes.filter(function (b) { return b.hidden; }), img = H.map(function (b) { return g.vis[b.idx].mask.material.map.image.toDataURL(); });
  r.hidden = H.map(function (b) { return 'cot ' + (b.col + 1) + ' hop ' + (b.row + 1); }).join(', '); r.sameTexture = img.every(function (x) { return x === img[0]; }); r.atStartHead = H.filter(function (b) { return b.row === 0; }).length;
  function look(b) { var v = g.vis[b.idx]; return ['mask', 'wait', 'lock', 'front', 'back', 'seal'].filter(function (k) { return v[k].visible; }).join('+'); }
  G.anim(0.5); r.queued = H.map(look); r.inText = document.getElementById('stage').textContent.indexOf('?') >= 0 && !g.hintOff;
  r.reveal = H.map(function (b) {
    G.newGame(); G.anim(0.3); var c = s.cols[b.col], o = {}; c.head = b.row - 1; G.anim(0.8); o.oneBefore = look(b) + '/' + s.secret(b);
    c.head = b.row; G.anim(0.05); o.arriving = look(b); var t = 0; while (look(b).indexOf('front') < 0 && t < 3) { G.anim(0.02); t += 0.02; if (look(b) !== 'mask' && look(b).indexOf('front') < 0) o.leak = look(b); } G.anim(0.5); o.sec = +t.toFixed(2); o.shown = look(b); o.secret = s.secret(b); return o;
  });
  G.newGame(); G.anim(0.3); r.again = H.map(look);
  function all(a, v) { return a.every(function (x) { return x === v; }); }
  r.pass = H.length >= 3 && r.sameTexture && !r.atStartHead && all(r.queued, 'mask') && all(r.again, 'mask') && !r.inText && r.reveal.every(function (o) { return o.oneBefore === 'mask/true' && o.arriving === 'mask' && !o.leak && o.shown === 'front+back' && !o.secret && o.sec < 1.5; });
  return r;
};
