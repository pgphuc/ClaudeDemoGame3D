/* physics.js — bong bóng NỔI TỪ DƯỚI LÊN (không DOM; chạy được cả Node lẫn browser).
 * [MOD-9] bóng nổi lên từ dưới mép màn, xếp vào trần ngay dưới bể; bóng không đủ chỗ chờ dưới mép. */
(function (root) {
  'use strict';
  var CFG = {
    W: 1080, H: 1920,
    x0: 4, x1: 1076, ceil: 935,               // trần = ngay dưới quầy; không có sàn
    maxTapY: 1875,                            // tâm thấp hơn mức này coi như ẩn dưới mép màn
    buttons: [256, 466, 676].map(function (x) { return { x: x, y: 1745, w: 148, h: 152 }; }),
    buoyancy: 1900, damping: 2.6, maxSpeed: 750, step: 1 / 120, overlap: 0.975,
    bubbleMin: 95, bubbleMax: 160, fishScale: 0.82
  };
  var SIZE = { clown: [132, 100], tang: [132, 100], puffer: [132, 108], lion: [180, 180], shark: [200, 128] };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }

  /* xếp 2-4 cá trong một bóng: không chồng nhau, nằm trọn trong vòng tròn */
  function layout(list, rand) {
    var s = CFG.fishScale;
    var items = list.map(function (f) { return { id: f.id, sp: f.sp }; });
    items.sort(function (a, b) { return SIZE[b.sp][0] - SIZE[a.sp][0]; });
    for (;;) {
      var w = items.map(function (f) { return SIZE[f.sp][0] * s; }), h = items.map(function (f) { return SIZE[f.sp][1] * s; });
      var p, n = items.length, gap = 4;
      if (n === 1) p = [[0, 0]];
      else if (n === 2) p = [[-12, -h[0] / 2 - gap], [12, h[1] / 2 + gap]];
      else if (n === 3) {
        var by = Math.max(h[1], h[2]) / 2 + gap;
        p = [[0, -h[0] / 2 - gap], [-w[1] / 2 - gap, by], [w[2] / 2 + gap, by]];
      } else {
        var top = Math.max(h[0], h[3]) / 2 + gap, bot = Math.max(h[1], h[2]) / 2 + gap;
        p = [[-w[0] / 2 - gap, -top], [-w[1] / 2 - gap, bot], [w[2] / 2 + gap, bot], [w[3] / 2 + gap, -top]];
      }
      var y0 = 1e9, y1 = -1e9, i;
      for (i = 0; i < n; i++) { y0 = Math.min(y0, p[i][1] - h[i] / 2); y1 = Math.max(y1, p[i][1] + h[i] / 2); }
      var rad = 0;
      for (i = 0; i < n; i++) {
        p[i][1] -= (y0 + y1) / 2;
        for (var a = 0; a < 6.3; a += 0.2)
          rad = Math.max(rad, Math.hypot(p[i][0] + Math.cos(a) * w[i] * 0.47, p[i][1] + Math.sin(a) * h[i] * 0.47));
      }
      rad += 10;
      if (rad <= CFG.bubbleMax) {
        items.forEach(function (f, k) { f.dx = p[k][0]; f.dy = p[k][1]; f.s = s; f.phase = rand() * 6.28; });
        return { fish: items, r: Math.max(CFG.bubbleMin, rad) };
      }
      s *= 0.97;
    }
  }

  /* Thế giới bóng của một màn; bóng chỉ số nhỏ nổi lên trước (nằm trên cùng). */
  function create(rs, seed) {
    var P = { rand: rng(seed), bubbles: [], acc: 0, jamT: 0 };
    var y = CFG.H + 90;
    rs.bubbles.forEach(function (b, i) {
      var L = layout(b, P.rand);
      var col = [0.22, 0.76, 0.48][i % 3];
      var x = clamp(col * CFG.W + (P.rand() - 0.5) * 170, CFG.x0 + L.r, CFG.x1 - L.r);
      P.bubbles.push({ id: i, x: x, y: y, vx: 0, vy: 0, r: L.r, fish: L.fish });
      y += L.r * 0.8;
    });
    return P;
  }

  function sub(P, h) {
    var B = P.bubbles, i, j, b, damp = Math.exp(-CFG.damping * h);
    for (i = 0; i < B.length; i++) {
      b = B[i];
      b.ox = b.x; b.oy = b.y;
      b.vy -= CFG.buoyancy * h; b.vx *= damp; b.vy *= damp;
      var sp = Math.hypot(b.vx, b.vy);
      if (sp > CFG.maxSpeed) { b.vx *= CFG.maxSpeed / sp; b.vy *= CFG.maxSpeed / sp; }
      b.x += b.vx * h; b.y += b.vy * h;
    }
    for (var it = 0; it < 5; it++) {
      for (i = 0; i < B.length; i++) for (j = i + 1; j < B.length; j++) {
        var a = B[i], c = B[j], dx = c.x - a.x, dy = c.y - a.y, min = (a.r + c.r) * CFG.overlap;
        if (dy >= min || dy <= -min) continue;
        var d = Math.hypot(dx, dy);
        if (d < min) {
          if (d < 0.01) { dx = 0.1; dy = 1; d = 1; }
          var push = (min - d) * 0.85, ma = a.r * a.r, mc = c.r * c.r, wa = mc / (ma + mc), wc = ma / (ma + mc);
          dx /= d; dy /= d;
          a.x -= dx * push * wa; a.y -= dy * push * wa; c.x += dx * push * wc; c.y += dy * push * wc;
        }
      }
      for (i = 0; i < B.length; i++) {
        b = B[i];
        b.x = clamp(b.x, CFG.x0 + b.r, CFG.x1 - b.r);
        if (b.y < CFG.ceil + b.r) b.y = CFG.ceil + b.r;       // không bao giờ đè lên quầy/bể
      }
    }
    for (i = 0; i < B.length; i++) {
      b = B[i];
      b.vx = (b.x - b.ox) / h; b.vy = (b.y - b.oy) / h;
      var v = Math.hypot(b.vx, b.vy);
      if (v > CFG.maxSpeed) { b.vx *= CFG.maxSpeed / v; b.vy *= CFG.maxSpeed / v; }
    }
  }

  function maxSpeed(P) { return P.bubbles.reduce(function (m, b) { return Math.max(m, Math.hypot(b.vx, b.vy)); }, 0); }

  /* tâm bóng phải thấy được: trên mép dưới và không nằm sau nút booster */
  function tappable(b) {
    if (b.y > CFG.maxTapY) return false;
    return !CFG.buttons.some(function (r) { return b.x >= r.x - 6 && b.x <= r.x + r.w + 6 && b.y >= r.y - 6; });
  }

  /* Chống kẹt: còn bóng ẩn mà vùng chơi thưa thì lay nhẹ để bóng ẩn nổi lên */
  function antiJam(P, dt) {
    P.jamT += dt;
    if (P.jamT < 1.5) return;
    P.jamT = 0;
    var area = 0, hidden = false;
    P.bubbles.forEach(function (b) { if (!tappable(b)) hidden = true; else area += Math.PI * b.r * b.r; });
    if (hidden && maxSpeed(P) < 30 && area < 0.45 * CFG.W * (CFG.maxTapY - CFG.ceil))
      P.bubbles.forEach(function (b) { b.vx += (P.rand() - 0.5) * 500; });
  }

  function advance(P, dt) {
    P.acc += dt;
    while (P.acc >= CFG.step) { sub(P, CFG.step); P.acc -= CFG.step; }
    antiJam(P, dt);
  }

  var Physics = { CFG: CFG, SIZE: SIZE, layout: layout, create: create, advance: advance, maxSpeed: maxSpeed, tappable: tappable };
  if (typeof module !== 'undefined' && module.exports) module.exports = Physics;
  else root.Physics = Physics;
})(typeof window !== 'undefined' ? window : this);
