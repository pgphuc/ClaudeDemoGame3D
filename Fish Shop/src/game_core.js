/* game_core.js — vẽ, hoạt hình, thao tác. Luật nằm ở rules.js, vật lý bong bóng ở physics.js. */
(function () {
  'use strict';
  var R = window.Rules, P = window.Physics;

  var CFG = {
    W: 1080, H: 1920,
    CX: [145, 425, 705],                     // tâm 3 khách [ADD-6]
    WATER: { x0: 42, x1: 1038, y0: 650, y1: 858 },
    METER: { x0: 300, x1: 780, y: 850 },
    clipY: 930,                              // bong bóng không bao giờ vẽ lên quầy/bể (vật lý: physics.js)
    launchGap: 0.065, flight: 0.55, apexY: 532,
    deliveryTime: 1.2, killTime: 0.7,
    FONT: "'Segoe UI Black','Segoe UI','Arial Black',Arial,sans-serif"
  };
  var SIZE = P.SIZE;
  var BELLY = { lion: 86, shark: 66 };           // cá no: bụng thòng xuống dưới tâm (px ở cỡ 1)
  var PRED_BAG = [[-20, -24], [22, -8], [-8, 6]];
  var NAME = { clown: 'cá hề', tang: 'cá đuôi gai', puffer: 'cá nóc', lion: 'cá mao tiên', shark: 'cá mập' };
  var CUSTOMERS = ['lan', 'phuc', 'nga', 'dung', 'vy', 'minh', 'ha', 'khoa'];
  var TAG_SCALE = { clown: 0.54, tang: 0.54, puffer: 0.52, lion: 0.4, shark: 0.4 };
  var BAG_SCALE = { clown: 0.5, tang: 0.5, puffer: 0.48, lion: 0.38, shark: 0.38 };

  /* ================= asset ================= */
  var IMG = {};
  Object.keys(window.FBX_TEX || {}).forEach(function (k) { var i = new Image(); i.src = window.FBX_TEX[k]; IMG[k] = i; });
  function has(k) { var i = IMG[k]; return i && i.complete && i.naturalWidth > 0; }

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  function resize() {
    var vw = window.innerWidth || CFG.W, vh = window.innerHeight || CFG.H;
    var k = Math.min(vw / CFG.W, vh / CFG.H), dpr = window.devicePixelRatio || 1;
    var cw = CFG.W * k, ch = CFG.H * k;
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    canvas.style.left = (vw - cw) / 2 + 'px'; canvas.style.top = (vh - ch) / 2 + 'px';
    canvas.width = Math.max(1, Math.round(cw * dpr)); canvas.height = Math.max(1, Math.round(ch * dpr));
  }

  /* ảnh theo góc trên-trái, cỡ mặc định = PNG/2; thiếu ảnh thì vẽ khối thay thế */
  function img(k, x, y, w, h) {
    if (has(k)) { ctx.drawImage(IMG[k], x, y, w || IMG[k].naturalWidth / 2, h || IMG[k].naturalHeight / 2); return; }
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x, y, w || 80, h || 80);
  }
  function mid(k, cx, cy, s, rot, sx, alpha) {
    var w = has(k) ? IMG[k].naturalWidth / 2 : 100, h = has(k) ? IMG[k].naturalHeight / 2 : 80;
    s = s === undefined ? 1 : s;
    ctx.save(); ctx.translate(cx, cy);
    if (alpha !== undefined) ctx.globalAlpha *= Math.max(0, Math.min(1, alpha));
    if (sx !== undefined && sx !== 1) ctx.scale(sx, 1);
    if (rot) ctx.rotate(rot);
    img(k, -w * s / 2, -h * s / 2, w * s, h * s);
    ctx.restore();
  }
  function text(str, x, y, size, o) {
    o = o || {};
    ctx.save();
    ctx.font = '900 ' + size + 'px ' + CFG.FONT;
    if (o.max) {
      var w = ctx.measureText(str).width;
      if (w > o.max) { size = size * o.max / w; ctx.font = '900 ' + size + 'px ' + CFG.FONT; }
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    var ol = size * (o.outline === undefined ? 0.2 : o.outline); ctx.lineWidth = ol; ctx.strokeStyle = o.stroke || '#1b1035';
    if (ol > 0.1) ctx.strokeText(str, x, y);
    ctx.fillStyle = o.fill || '#fff'; ctx.fillText(str, x, y);
    ctx.restore();
  }

  /* ================= âm thanh (WebAudio tổng hợp) ================= */
  var AC = null, muted = false;
  function initAudio() {
    if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
    var C = window.AudioContext || window.webkitAudioContext;
    if (C) try { AC = new C(); } catch (e) { AC = null; }
  }
  function tone(f0, f1, dur, type, vol, delay) {
    if (!AC || muted) return;
    var t = AC.currentTime + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, freq, vol) {
    if (!AC || muted) return;
    var n = Math.floor(AC.sampleRate * dur), buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(AC.destination); s.start();
  }
  var SFX = {
    pop: function () { tone(320, 950, 0.11, 'sine', 0.3); },
    splash: function () { noise(0.22, 900, 0.22); },
    chomp: function () { tone(220, 70, 0.09, 'square', 0.18); tone(180, 60, 0.11, 'square', 0.18, 0.11); },
    ding: function () { tone(880, 880, 0.25, 'sine', 0.22); tone(1320, 1320, 0.35, 'sine', 0.18, 0.09); },
    click: function () { tone(600, 420, 0.06, 'triangle', 0.2); },
    lose: function () { tone(330, 160, 0.5, 'triangle', 0.25); }
  };

  /* ================= trạng thái ================= */
  var G = null, seed = 1, paused = false;
  var ui = { t: 0, menu: false, press: {}, queue: [], toast: null };
  function rand() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function after(delay, fn) {
    var item = { at: G.t + delay, fn: fn, n: G.seq++ };
    G.timeline.push(item);
    G.timeline.sort(function (a, b) { return a.at - b.at || a.n - b.n; });
  }
  function tween(delay, dur, update, done) { G.tweens.push({ t0: G.t + delay, dur: dur, update: update, done: done }); }
  function fx(kind, x, y, dur, o) { var f = { kind: kind, x: x, y: y, t: 0, dur: dur, o: o || {} }; G.fx.push(f); return f; }

  /* ---------- cá trong bể ---------- */
  function tankScale() { return clamp(1 - (G.tank.length - 6) * (0.25 / 6), 0.75, 1); }
  function bounds(sp, x, s, full) {
    var W = CFG.WATER, hw = SIZE[sp][0] * s / 2 * 0.95, hh = SIZE[sp][1] * s / 2 * 0.9;
    var floor = (x > CFG.METER.x0 - hw * 0.6 && x < CFG.METER.x1 + hw * 0.6) ? CFG.METER.y : W.y1;
    var down = hh;
    if (full && BELLY[sp]) { down = BELLY[sp] * s; floor = Math.min(floor, 844); }
    var y0 = W.y0 + hh, y1 = Math.max(y0, floor - down);
    return { x0: W.x0 + hw, x1: W.x1 - hw, y0: y0, y1: y1 };
  }
  function freeSpot(sp, self) {
    var best = null, bd = -1, s = tankScale();
    for (var k = 0; k < 24; k++) {
      var x = lerp(CFG.WATER.x0 + 70, CFG.WATER.x1 - 70, rand()), B = bounds(sp, x, s);
      x = clamp(x, B.x0, B.x1); B = bounds(sp, x, s);
      var y = lerp(B.y0, B.y1, rand()), d = 1e9;
      G.tank.forEach(function (f) { if (f !== self) d = Math.min(d, Math.hypot(f.x - x, (f.y - y) * 1.8)); });
      if (d > bd) { bd = d; best = { x: x, y: y }; }
    }
    return best;
  }
  /* Chia chỗ trong bể: giữ thứ tự trái->phải hiện tại, bề ngang tỉ lệ cỡ cá, hai tầng so le
   * -> cá không chồng lên nhau; mỗi con bơi quanh chỗ của mình. */
  function assignHomes() {
    var list = G.tank.slice().sort(function (a, b) { return a.order - b.order; }), n = list.length;
    var total = 0, cum = 0, x0 = CFG.WATER.x0 + 12, x1 = CFG.WATER.x1 - 12;
    list.forEach(function (f) { total += SIZE[f.sp][0]; });
    var span = Math.min(x1 - x0, total * (n <= 4 ? 2.1 : 1.5)), left = (x0 + x1) / 2 - span / 2;
    list.forEach(function (f, i) {
      f.hx = left + (cum + SIZE[f.sp][0] / 2) / total * span;
      f.row = i % 2;
      cum += SIZE[f.sp][0];
    });
  }
  function tankFish(id) { for (var i = 0; i < G.tank.length; i++) if (G.tank[i].id === id) return G.tank[i]; return null; }
  function addTankFish(id, sp, x, y, dir) {
    var f = { id: id, sp: sp, x: x, y: y, order: x + rand(), vx: dir * 30, vy: 90, dir: dir, face: dir, full: false, bite: false, held: false,
              phase: rand() * 6.28, hx: x, row: 0, ang: rand() * 6.28, popT: -9, puff: 1 + rand() };
    G.tank.push(f);
    return f;
  }
  function preyThreatened(sp) {
    return G.tank.some(function (h) { return !h.full && R.PREY[h.sp] === sp; });
  }
  function updateTank(dt) {
    var s = tankScale(), T = G.tank;
    assignHomes();
    var amp = clamp(260 / Math.max(1, T.length), 16, 90);
    G.swapT += dt;
    if (G.swapT > 3.5 && T.length > 1) {                           // thỉnh thoảng 2 con đổi chỗ
      G.swapT = 0;
      var sorted = T.slice().sort(function (a, b) { return a.order - b.order; });
      var k = Math.floor(rand() * (sorted.length - 1)), tmp = sorted[k].order;
      sorted[k].order = sorted[k + 1].order; sorted[k + 1].order = tmp;
    }
    T.forEach(function (f) {
      if (f.held) return;
      // cá săn mồi đói đi tuần nhanh; no rồi thì trôi chậm, thỉnh thoảng nhả bọt
      var pred = !!R.PREY[f.sp], hungry = pred && !f.full, fed = pred && f.full;
      f.ang += dt * (hungry ? 1.5 : fed ? 0.22 : 0.55);
      var sweep = hungry ? Math.max(amp, 40) * 1.2 : fed ? amp * 0.35 : amp;
      var spring = hungry ? 5 : fed ? 1.2 : 3, top = hungry ? 250 : fed ? 45 : 190;
      var tx = f.hx + Math.sin(f.ang + f.phase) * sweep;
      var B = bounds(f.sp, clamp(tx, CFG.WATER.x0, CFG.WATER.x1), s, f.full);
      var ty = (f.row ? B.y1 - 4 : B.y0 + 4) + Math.cos(ui.t * 0.8 + f.phase) * (fed ? 3 : 6);
      var ax = (clamp(tx, B.x0, B.x1) - f.x) * spring, ay = (clamp(ty, B.y0, B.y1) - f.y) * 4;
      f.vx += ax * dt; f.vy += ay * dt;
      var damp = Math.exp(-2.8 * dt); f.vx *= damp; f.vy *= damp;
      var v = Math.hypot(f.vx, f.vy); if (v > top) { f.vx *= top / v; f.vy *= top / v; }
      f.x += f.vx * dt; f.y += f.vy * dt;
      B = bounds(f.sp, f.x, s, f.full);
      if (f.x < B.x0) { f.x = B.x0; f.vx = Math.abs(f.vx) * 0.3; }
      if (f.x > B.x1) { f.x = B.x1; f.vx = -Math.abs(f.vx) * 0.3; }
      if (f.y < B.y0) { f.y += (B.y0 - f.y) * Math.min(1, dt * 8); f.vy = Math.max(0, f.vy); }
      if (f.y > B.y1) { f.y += (B.y1 - f.y) * Math.min(1, dt * 8); f.vy = Math.min(0, f.vy); }
      if (Math.abs(f.vx) > (fed ? 5 : 12)) f.dir = f.vx > 0 ? 1 : -1;
      if (fed) {
        f.puff -= dt;
        if (f.puff <= 0) { f.puff = 1.6 + rand() * 1.4; fx('bubble', f.x + f.dir * SIZE[f.sp][0] * s * 0.45, f.y, 0.9, { r: 5 + rand() * 4, vy: -45 }); }
      }
    });
    T.forEach(function (f) { f.face += clamp(f.dir - f.face, -dt * 7, dt * 7); });
  }

  /* ---------- màn chơi ---------- */
  /* retry = chơi lại cùng màn (không hiện lại hướng dẫn) */
  function startLevel(n, retry) {
    var li = n - 1;
    var rs = R.createState(R.LEVELS[li]);
    seed = 1000 + n * 77;
    G = { level: n, rs: rs, guide: null, world: P.create(rs, 1000 + n * 77), t: 0, seq: 0, timeline: [], tweens: [], fx: [], flyers: [], tank: [], bubbles: null,
          slots: [], served: 0, busy: false, dialog: null, swapT: 0, wobble: 0, log: [] };
    G.bubbles = G.world.bubbles;
    for (var i = 0; i < 3; i++) G.slots.push(makeSlot(rs.slots[i]));
    ui.menu = false; ui.toast = null; ui.queue = []; ui.press = {};
    if (!retry && (n === 2 || n === 3)) openGuide();   // lần đầu gặp cá săn mồi
  }
  function levelHas(sp) { return R.LEVELS[G.level - 1].bubbles.some(function (b) { return b.indexOf(sp) >= 0; }); }
  function openGuide() { G.guide = { t: ui.t, shark: levelHas('shark') }; }
  function closeGuide() { G.guide = null; }
  function makeSlot(c) {
    if (c === null || c === undefined) return null;
    return { cust: c, who: CUSTOMERS[c % CUSTOMERS.length], want: G.rs.orders[c], off: 0, alpha: 1, bag: [], done: false, happy: false, sadT: 0 };
  }

  function visibleBubbles() { return G.bubbles.filter(P.tappable).map(function (b) { return b.id; }); }

  /* [MOD-3] chạm bong bóng: cả bóng vỡ. [ADD-7] khoá thao tác tới khi diễn xong. */
  function tapBubble(id) {
    if (G.busy || G.dialog || G.guide || ui.menu) return false;
    var b = null;
    for (var i = 0; i < G.bubbles.length; i++) if (G.bubbles[i].id === id) b = G.bubbles[i];
    if (!b || !P.tappable(b)) return false;
    var ev = R.tap(G.rs, id);
    if (!ev.length) return false;
    G.busy = true;
    G.log.push(id);
    play(ev, b);
    return true;
  }

  function play(events, b) {
    var i, landEnd = 0;
    // 1. vỡ bóng, cá phóng lên bể
    b.squash = 1;
    SFX.pop();
    fx('ring', b.x, b.y, 0.5, { r: b.r });
    for (i = 0; i < 12; i++) {
      var a = i / 12 * 6.28 + rand() * 0.4, sp = 180 + rand() * 260;
      fx('drop', b.x + Math.cos(a) * b.r * 0.85, b.y + Math.sin(a) * b.r * 0.85, 0.45 + rand() * 0.2, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, s: 0.45 + rand() * 0.5 });
    }
    var pop = events[0];
    fx('popping', b.x, b.y, 0.09, { r: b.r, fish: b.fish });
    G.bubbles.splice(G.bubbles.indexOf(b), 1);
    var n = pop.fish.length;
    var fishPos = b.fish.slice().sort(function (p, q) { return p.dy - q.dy; });
    var order = fishPos.slice().sort(function (p, q) { return p.dx - q.dx; });
    var targets = [];
    order.forEach(function (f, k) {                  // chỗ đáp chia theo trái->phải để không chồng
      var tx = clamp(b.x + (k - (n - 1) / 2) * 190, CFG.WATER.x0 + 100, CFG.WATER.x1 - 100);
      var p = freeSpot(f.sp, null);
      tx = lerp(tx, p.x, 0.4);
      var B = bounds(f.sp, tx, 0.9);
      targets[f.id] = { x: clamp(tx, B.x0, B.x1), y: clamp(p.y, B.y0, B.y1) };
    });
    fishPos.forEach(function (f, k) {
      var delay = 0.04 + k * CFG.launchGap, to = targets[f.id];
      launch(f.id, f.sp, b.x + f.dx, b.y + f.dy, to.x, to.y, f.s, delay);
      landEnd = Math.max(landEnd, delay + CFG.flight);
    });

    // 2. giao cá
    var slotFree = [0, 0, 0], prevStart = landEnd - 0.05, end = landEnd;
    events.filter(function (e) { return e.t === 'deliver'; }).forEach(function (e) {
      var start = Math.max(prevStart + 0.15, slotFree[e.slot]);
      prevStart = start;
      slotFree[e.slot] = start + CFG.deliveryTime + 0.05;
      end = Math.max(end, start + CFG.deliveryTime);
      after(start, function () { playDelivery(e); });
    });

    // 3. ăn thịt
    var eats = events.filter(function (e) { return e.t === 'eat'; });
    eats.forEach(function (e, k) {
      var start = end + 0.12 + k * CFG.killTime;
      after(start, function () { playEat(e); });
    });
    if (eats.length) end += 0.12 + eats.length * CFG.killTime;

    // 4. kết quả
    var last = events[events.length - 1];
    if (last.t === 'win' || last.t === 'lose') {
      after(end + 0.45, function () {
        G.dialog = { win: last.t === 'win', reason: last.reason || null, t: ui.t };
        if (last.t === 'win') SFX.ding(); else SFX.lose();
        G.busy = false;
      });
    } else after(end, function () { G.busy = false; });
  }

  /* cá bay từ bóng lên bể: phóng nhanh, chậm ở đỉnh, chúc đầu lao xuống nước */
  function launch(id, sp, x0, y0, x1, y1, s0, delay) {
    var fl = { id: id, sp: sp, x: x0, y: y0, a: 0, flip: x1 < x0 ? -1 : 1, s: s0, trail: 0 };
    G.flyers.push(fl);
    var splashed = false, apex = CFG.apexY, up = 0.62;
    var pos = function (p) {
      var y = p < up ? lerp(y0, apex, Math.sin(p / up * Math.PI / 2)) : lerp(apex, y1, Math.pow((p - up) / (1 - up), 2));
      var x = lerp(x0, x1, p * 0.6 + 0.4 * p * p * (3 - 2 * p));
      return [x, y];
    };
    tween(delay, CFG.flight, function (p) {
      var c = pos(p), d = pos(Math.min(1, p + 0.03)), e = pos(Math.max(0, p - 0.03));
      fl.x = c[0]; fl.y = c[1];
      var tilt = Math.atan2(d[1] - e[1], Math.abs(d[0] - e[0]) + 6);
      fl.a = clamp(tilt, -1.35, 1.35);
      fl.s = lerp(s0, tankScale(), p);
      if (p > 0 && rand() < 0.6) fx('bubble', fl.x + (rand() - 0.5) * 20, fl.y + (rand() - 0.5) * 20, 0.4, { r: 4 + rand() * 7, vy: -30 });
      if (!splashed && p > up && fl.y > CFG.WATER.y0) { splashed = true; splash(fl.x, 1); }
    }, function () {
      G.flyers.splice(G.flyers.indexOf(fl), 1);
      if (!splashed) splash(x1, 1);
      addTankFish(id, sp, x1, y1, fl.flip);
    });
  }
  function splash(x, s) {
    SFX.splash();
    fx('splash', x, CFG.WATER.y0 - 8, 0.4, { s: 0.55 * s });
    G.wobble = Math.min(1.5, G.wobble + 0.6);
  }

  function playDelivery(e) {
    var slot = G.slots[e.slot];
    slot.done = true;
    SFX.ding();
    e.fish.forEach(function (id, k) {
      after(0.08 + k * 0.1, function () {
        var f = tankFish(id);
        if (!f) return;
        G.tank.splice(G.tank.indexOf(f), 1);
        var x0 = f.x, y0 = f.y, x1 = CFG.CX[e.slot] + 54 + [-24, 24, -14][k], y1 = 592 + [-16, 0, 22][k], s0 = tankScale();
        var full = f.full;
        if (R.PREY[f.sp]) { x1 = CFG.CX[e.slot] + 54 + PRED_BAG[k][0]; y1 = 592 + PRED_BAG[k][1]; }
        var fl = { id: id, sp: f.sp, full: full, x: x0, y: y0, a: 0, flip: x1 < x0 ? -1 : 1, s: s0 };
        G.flyers.push(fl);
        splash(x0, 0.7);
        tween(0, 0.34, function (p) {
          fl.x = lerp(x0, x1, p);
          fl.y = lerp(y0, y1, p) - Math.sin(p * Math.PI) * 120;
          fl.a = clamp(Math.atan2((y1 - y0) - Math.cos(p * Math.PI) * 377, Math.abs(x1 - x0) + 60), -1.2, 1.2);
          fl.s = lerp(s0, BAG_SCALE[f.sp], p);
        }, function () {
          G.flyers.splice(G.flyers.indexOf(fl), 1);
          slot.bag.push({ sp: f.sp, full: full });
        });
      });
    });
    after(0.62, function () {
      slot.happy = true; slot.sadT = 0;
      for (var k = 0; k < 6; k++) fx('spark', CFG.CX[e.slot] + (rand() - 0.5) * 220, 300 + rand() * 220, 0.5 + rand() * 0.2, { s: 0.7 + rand() * 0.7 });
    });
    after(0.78, function () {
      G.served = Math.max(G.served, e.served);
      var dir = e.slot === 0 ? -1 : 1;
      tween(0, 0.22, function (p) { slot.off = dir * 260 * p * p; slot.alpha = 1 - p * p; });
    });
    after(1.0, function () {
      var ns = makeSlot(e.next);
      G.slots[e.slot] = ns;
      if (!ns) return;
      var dir = e.slot === 0 ? -1 : 1;
      ns.off = dir * 220; ns.alpha = 0;
      tween(0, 0.2, function (p) { var q = 1 - (1 - p) * (1 - p); ns.off = dir * 220 * (1 - q); ns.alpha = q; });
    });
  }

  function playEat(e) {
    var h = tankFish(e.pred), v = tankFish(e.prey);
    if (!h || !v) return;
    h.held = true; v.held = true;
    var side = v.x >= h.x ? 1 : -1;
    h.dir = side;
    fx('warn', h.x, h.y - SIZE[h.sp][1] * 0.42, 0.3, {});
    var x0, y0, x1, y1;
    after(0.17, function () {
      h.bite = true; h.face = side;
      x0 = h.x; y0 = h.y; x1 = v.x - side * SIZE[h.sp][0] * tankScale() * 0.3; y1 = v.y;
      x1 = clamp(x1, CFG.WATER.x0 + 70, CFG.WATER.x1 - 70);
      tween(0, 0.24, function (p) { var q = p * p * (p * 1.6 - 0.6); h.x = lerp(x0, x1, q); h.y = lerp(y0, y1, q); });
    });
    after(0.42, function () {
      SFX.chomp();
      fx('bite', v.x, v.y, 0.34, {});
      for (var k = 0; k < 10; k++) fx('bubble', v.x + (rand() - 0.5) * 80, v.y + (rand() - 0.5) * 50, 0.5 + rand() * 0.3, { r: 5 + rand() * 9, vy: -90 - rand() * 80 });
      var i = G.tank.indexOf(v); if (i >= 0) G.tank.splice(i, 1);
      G.slots.forEach(function (s) { if (s && !s.done && s.want === v.sp) s.sadT = 1.4; });
      h.full = true;
    });
    after(0.62, function () { h.bite = false; h.held = false; h.vx = side * 20; h.vy = 0; h.order = h.x; h.popT = G.t; });
  }

  /* ================= bước thời gian ================= */
  function stepOne(dt) {
    ui.t += dt;
    while (ui.queue.length && ui.queue[0].at <= ui.t) ui.queue.shift().fn();
    if (ui.menu || G.guide) return;                       // mở menu / hướng dẫn thì game tạm dừng
    G.t += dt;
    while (G.timeline.length && G.timeline[0].at <= G.t + 1e-9) G.timeline.shift().fn();
    var i, tw = G.tweens.slice();
    for (i = 0; i < tw.length; i++) {
      var w = tw[i];
      if (G.t < w.t0) continue;
      var p = Math.min(1, (G.t - w.t0) / w.dur);
      w.update(p);
      if (p >= 1) { G.tweens.splice(G.tweens.indexOf(w), 1); if (w.done) w.done(); }
    }
    P.advance(G.world, dt);
    updateTank(dt);
    G.wobble *= Math.exp(-2.2 * dt);
    G.slots.forEach(function (s) { if (s && s.sadT > 0) s.sadT -= dt; });
    for (i = G.fx.length - 1; i >= 0; i--) {
      var f = G.fx[i];
      f.t += dt;
      if (f.o.vx !== undefined) { f.x += f.o.vx * dt; f.o.vy += 700 * dt; f.y += f.o.vy * dt; }
      else if (f.kind === 'bubble') f.y += f.o.vy * dt;
      if (f.t >= f.dur) G.fx.splice(i, 1);
    }
  }
  function step(dt) {
    while (dt > 1e-9) { var h = Math.min(dt, 1 / 60); stepOne(h); dt -= h; }
  }
  function settled() { return G.guide || (!G.busy && P.maxSpeed(G.world) < 12); }
  function fastForward(limit) {
    var t = 0;
    step(0.5);
    while (!settled() && t < (limit || 20)) { step(1 / 30); t += 1 / 30; }
    step(0.3);
  }

  /* ================= nút bấm ================= */
  function buttons() {
    var a = [], n;
    if (G.dialog) {
      var label = !G.dialog.win ? 'Chơi lại' : (G.level < R.LEVELS.length ? 'Màn tiếp' : 'Chơi lại từ đầu');
      a.push({ id: 'main', x: 382, y: 1215, w: 316, h: 124, label: label, act: function () {
        if (!G.dialog.win) startLevel(G.level, true); else startLevel((G.level % R.LEVELS.length) + 1);
      } });
      return a;
    }
    if (G.guide) {
      a.push({ id: 'ok', x: 382, y: 1318, w: 316, h: 124, label: 'Đã hiểu', act: closeGuide });
      return a;
    }
    if (ui.menu) {
      a.push({ id: 'restart', x: 350, y: 740, w: 380, h: 140, label: 'Chơi lại', act: function () { startLevel(G.level, true); } });
      for (n = 1; n <= R.LEVELS.length; n++) (function (n) {
        a.push({ id: 'lv' + n, x: 252 + ((n - 1) % 5) * 118, y: 970 + Math.floor((n - 1) / 5) * 128, w: 104, h: 112, label: String(n), blue: G.level !== n, act: function () { startLevel(n); } });
      })(n);
      a.push({ id: 'mute', x: 350, y: 1248, w: 380, h: 124, label: muted ? 'Âm thanh: Tắt' : 'Âm thanh: Bật', blue: true, act: function () { muted = !muted; } });
      a.push({ id: 'close', x: 402, y: 1394, w: 276, h: 108, label: 'Đóng', blue: true, act: function () { ui.menu = false; } });
      return a;
    }
    if (levelHas('lion')) a.push({ id: 'chalk', x: 842, y: 242, w: 222, h: 298, instant: true, act: openGuide });
    a.push({ id: 'gear', x: 936, y: 30, w: 110, h: 112, instant: true, act: function () { ui.menu = true; } });
    P.CFG.buttons.forEach(function (r, i) {
      a.push({ id: 'boost' + i, x: r.x, y: r.y, w: r.w, h: r.h, act: function () { ui.toast = { msg: 'Vật phẩm chưa mở khoá', t: ui.t }; } });
    });
    return a;
  }

  function handlePointer(x, y) {
    var list = buttons(), i;
    for (i = 0; i < list.length; i++) {
      var b = list[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        if (ui.press[b.id] && ui.t - ui.press[b.id] < 0.2) return b.id;
        ui.press[b.id] = ui.t;
        SFX.click();
        if (b.instant) b.act();
        else {
          ui.queue.push({ at: ui.t + 0.12, fn: b.act });
          ui.queue.sort(function (p, q) { return p.at - q.at; });
        }
        return b.id;
      }
    }
    if (G.dialog || G.guide || ui.menu || G.busy) return null;
    var best = null, bd = 1e9;
    G.bubbles.forEach(function (bb) {
      var d = Math.hypot(x - bb.x, y - bb.y);
      if (d <= bb.r && y >= CFG.clipY && P.tappable(bb) && d / bb.r < bd) { bd = d / bb.r; best = bb; }
    });
    if (best) { tapBubble(best.id); return 'bubble' + best.id; }
    return null;
  }
  function toLogical(cx, cy) {
    var r = canvas.getBoundingClientRect();
    return { x: (cx - r.left) / r.width * CFG.W, y: (cy - r.top) / r.height * CFG.H };
  }
  function toClient(x, y) {
    var r = canvas.getBoundingClientRect();
    return { x: r.left + x / CFG.W * r.width, y: r.top + y / CFG.H * r.height };
  }

  /* ================= vẽ ================= */
  function drawBubble(b) {
    var s = 1 + Math.sin(ui.t * 1.7 + b.id) * 0.004;
    var y = b.y + Math.sin(ui.t * 1.3 + b.id * 1.9) * 2;          // nhấp nhô khi đứng yên (chỉ là hình)
    b.fish.forEach(function (f) {
      var bx = Math.sin(ui.t * 2.1 + f.phase) * 4, by = Math.cos(ui.t * 1.6 + f.phase) * 3.5;
      mid(fishKey(f.sp), b.x + f.dx + bx, y + f.dy + by, f.s, Math.sin(ui.t * 3 + f.phase) * 0.05);
    });
    var d = b.r * 2 * 1.03 * s;
    img('bubble', b.x - d / 2, y - d / 2, d, d);
  }
  function fishKey(sp) { return 'fish_' + sp; }

  function drawChalk() {
    img('chalkboard', 842, 242, 222, 300);
    var hasShark = levelHas('shark'), hasLion = levelHas('lion'), down = has('icon_eats_down') ? 'icon_eats_down' : 'icon_eats';
    if (hasShark && hasLion) {
      mid('fish_shark', 953, 298, 0.66); mid(down, 953, 347, 0.85); mid('fish_lion', 953, 399, 0.46);
      mid(down, 953, 455, 0.85); mid('fish_clown', 953, 501, 0.55);
    } else if (hasLion) {
      mid('fish_lion', 953, 323, 0.68); mid(down, 953, 408, 1.3); mid('fish_clown', 953, 477, 0.85);
    } else {
      text('Hôm nay', 953, 312, 36, { fill: '#f4f1df', outline: 0.08, max: 170 });
      text('cá hiền', 953, 358, 36, { fill: '#f4f1df', outline: 0.08, max: 170 });
      mid('fish_tang', 953, 432, 0.82, Math.sin(ui.t * 2) * 0.06);
      mid('fx_sparkle', 1010, 397, 0.6 + Math.sin(ui.t * 4) * 0.08);
      text('~ ~ ~', 953, 492, 30, { fill: '#9fd0c0', outline: 0 });
    }
    if (hasLion) {                                             // dấu "?" gợi ý chạm để xem lại
      ctx.fillStyle = '#ffb42e'; ctx.strokeStyle = '#1b1035'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(1046, 262, 24 + Math.sin(ui.t * 3) * 1.5, 0, 7); ctx.fill(); ctx.stroke();
      text('?', 1046, 263, 34);
    }
  }

  function drawCustomer(i, s) {
    var mood = s.happy ? 'happy' : s.sadT > 0 ? 'sad' : 'idle';
    var bob = Math.sin(ui.t * 2 + i * 2) * 2.5 - (s.happy ? Math.abs(Math.sin(ui.t * 14)) * 10 : 0);
    ctx.save(); ctx.globalAlpha = Math.max(0, s.alpha);
    img('cust_' + s.who + '_' + mood, CFG.CX[i] - 130 + s.off, 246 + bob, 260, 325);
    ctx.restore();
  }
  function orderCount(s) {
    var n = 0;
    G.tank.forEach(function (f) { if (f.sp === s.want) n++; });
    return Math.min(3, n);
  }
  function drawTag(i, s) {
    var cx = CFG.CX[i];
    ctx.save(); ctx.globalAlpha = Math.max(0, s.alpha);
    img(s.done ? 'ui_order_done' : 'ui_order', cx - 99, 174);
    mid('fish_' + s.want, cx - 34, 211, TAG_SCALE[s.want]);
    text((s.done ? 3 : orderCount(s)) + '/3', cx + 40, 211, 38);
    if (s.done) mid('fx_tick', cx + 93, 184, 0.95);
    ctx.restore();
  }
  function drawBag(i, s) {
    var x = CFG.CX[i] - 28 + s.off;
    ctx.save(); ctx.globalAlpha = Math.max(0, s.alpha);
    img('bag_back', x, 457);
    s.bag.forEach(function (it, k) {
      var sp = it.sp, p = (R.PREY[sp] ? PRED_BAG : [[-24, -16], [24, 0], [-14, 22]])[k] || [0, 0];
      mid(fishImage(it), CFG.CX[i] + 54 + s.off + p[0], 592 + p[1], BAG_SCALE[sp], Math.sin(ui.t * 3 + k) * 0.08, k === 1 ? -1 : 1);
    });
    img('bag_front', x, 457);
    ctx.restore();
  }

  /* cá đã ăn luôn dùng hình no [CLR-6] */
  function fishImage(f) { return 'fish_' + f.sp + (f.full && R.PREY[f.sp] ? '_full' : ''); }

  function drawTank() {
    img('tank_back', 20, 592, 1040, 304);
    var s = tankScale();
    var list = G.tank.slice().sort(function (a, b) { return (a.bite ? 2 : a.held ? 1 : 0) - (b.bite ? 2 : b.held ? 1 : 0) || a.y - b.y; });
    list.forEach(function (f) {
      var key = 'fish_' + f.sp, scared = preyThreatened(f.sp), tx = 0;
      var pp = (G.t - f.popT) / 0.55, belly = pp >= 0 && pp < 1 ? 1 + 0.4 * Math.sin(pp * Math.PI * 1.5) * (1 - pp) : 1;
      if (f.sp === 'lion' || f.sp === 'shark') {
        if (f.bite) key += '_bite'; else if (f.full) key += '_full';
        else if (scared && f.sp === 'lion') key += '_scared';
      } else if (scared && f.sp === 'clown') key += '_scared';
      if (scared && !f.bite) tx = Math.sin(ui.t * 55 + f.phase) * 4;
      var face = Math.abs(f.face) < 0.12 ? (f.dir * 0.12) : f.face;
      var yy = f.y + Math.sin(ui.t * 2.4 + f.phase) * 3;
      mid(key, f.x + tx, yy, (f.bite ? s * 1.18 : s) * belly, clamp(f.vy / 500, -0.18, 0.18) + Math.sin(ui.t * 4 + f.phase) * 0.035, face);
      if (scared) mid('fx_sweat', f.x + tx + face * 30 * s, f.y - SIZE[f.sp][1] * s * 0.36, 0.6 * s);
    });
    img('tank_front', 20, 592, 1040, 304);
    // mặt nước gợn
    var amp = 1.5 + G.wobble * 7;
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath();
    for (var x = 48; x <= 1032; x += 12) {
      var y = 650 + Math.sin(x * 0.045 + ui.t * 6) * amp + Math.sin(x * 0.017 - ui.t * 3) * amp * 0.5;
      if (x === 48) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // cảnh báo nhỏ trên cá săn mồi đang rình
    G.tank.forEach(function (f) {
      if (!f.full && !f.bite && R.PREY[f.sp] && G.tank.some(function (o) { return o.sp === R.PREY[f.sp]; }))
        mid('fx_warning', f.x, f.y - SIZE[f.sp][1] * s * 0.42, 0.42 + Math.sin(ui.t * 8) * 0.03);
    });
  }

  function drawMeter() {
    var n = G.tank.length;
    var flash = n >= 11 && Math.sin(ui.t * 10) > 0;
    img('ui_meter', 322, 848);
    if (n >= 11) {
      ctx.save(); ctx.strokeStyle = 'rgba(255,50,50,' + (flash ? 0.95 : 0.3) + ')'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.roundRect(327, 853, 426, 74, 36); ctx.stroke(); ctx.restore();
    }
    mid('fish_clown', 372, 887, 0.45);
    text(n + '/12', 470, 887, 38, { fill: n >= 11 ? (flash ? '#ff5a5a' : '#ffd0d0') : n >= 9 ? '#ffb42e' : '#fff' });
    for (var i = 0; i < 12; i++) {
      ctx.fillStyle = i < n ? (n >= 11 ? (flash ? '#ff3b3b' : '#b81f35') : n >= 9 ? '#ff9a1f' : '#6fd838') : '#1a2f80';
      ctx.beginPath(); ctx.roundRect(540 + i * 16.5, 871, 12, 28, 5); ctx.fill();
    }
  }

  function drawFlyer(f) {
    ctx.save(); ctx.translate(f.x, f.y); ctx.scale(f.flip, 1); ctx.rotate(f.a);
    mid(fishImage(f), 0, 0, f.s);
    ctx.restore();
  }
  function drawFx(f) {
    var p = f.t / f.dur, o = f.o;
    if (f.kind === 'popping') { ctx.save(); ctx.beginPath(); ctx.rect(0, CFG.clipY, CFG.W, CFG.H - CFG.clipY); ctx.clip(); }
    if (f.kind === 'ring') mid('fx_ring', f.x, f.y, (o.r * 2 / 150) * (0.65 + 0.6 * Math.sqrt(p)), 0, 1, 1 - p * p);
    else if (f.kind === 'popping') {
      var d = o.r * 2 * 1.03, sx = 1 + 0.12 * p, sy = 1 - 0.1 * p;
      ctx.globalAlpha = 1 - p * 0.6; img('bubble', f.x - d * sx / 2, f.y - d * sy / 2, d * sx, d * sy); ctx.restore();
    } else if (f.kind === 'drop') mid('fx_droplet', f.x, f.y, o.s, Math.atan2(o.vy, o.vx) + Math.PI / 2, 1, 1 - p);
    else if (f.kind === 'bubble') {
      ctx.save(); ctx.globalAlpha = 1 - p; ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(f.x, f.y, o.r, 0, 7); ctx.stroke(); ctx.restore();
    } else if (f.kind === 'splash') mid('fx_splash', f.x, f.y - 10 * Math.sin(p * 3.14), o.s * (0.7 + p * 0.5), 0, 1, 1 - p * p);
    else if (f.kind === 'spark') mid('fx_sparkle', f.x, f.y - p * 30, o.s * Math.sin(p * 3.14) * 1.1, p * 1.5);
    else if (f.kind === 'warn') mid('fx_warning', f.x, f.y - 14, 0.75 * Math.min(1, p * 5));
    else if (f.kind === 'bite') mid('fx_bite', f.x, f.y, 0.55 + 0.45 * Math.sin(Math.min(1, p * 2) * 1.57), 0, 1, p > 0.6 ? (1 - p) / 0.4 : 1);
  }

  function pressScale(id) {
    var t = ui.press[id];
    if (t === undefined || ui.t - t > 0.22) return 1;
    return 1 - 0.1 * Math.sin((ui.t - t) / 0.22 * Math.PI);
  }
  function drawButton(b) {
    var s = pressScale(b.id), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy);
    var key = b.blue ? (b.w < 200 ? 'ui_btn_blue' : 'ui_counter') : 'ui_btn_green';
    img(key, b.x, b.y, b.w, b.h);
    text(b.label, cx, cy - 2, b.w < 200 ? 56 : 50, { max: b.w < 200 ? b.w - 30 : b.w - 56 });
    ctx.restore();
  }
  function drawHud() {
    img('ui_counter', 26, 36); mid('icon_customer', 86, 89, 0.95);
    text(G.served + '/' + G.rs.total, 190, 89, 40, { max: 140 });
    img('ui_level', 382, 28); text('Màn ' + G.level, 540, 90, 54);
    var s = pressScale('gear');
    mid('ui_btn_blue', 991, 86, 0.74 * s); mid('icon_gear', 989, 84, 0.9 * s);
    [256, 466, 676].forEach(function (x, i) { mid('ui_booster_locked', x + 74, 1821, pressScale('boost' + i)); });
    if (ui.toast && ui.t - ui.toast.t < 1.3) {
      ctx.save(); ctx.globalAlpha = clamp((1.3 - (ui.t - ui.toast.t)) * 3, 0, 1);
      text(ui.toast.msg, 540, 1700 - Math.min(0.2, ui.t - ui.toast.t) * 100, 44);
      ctx.restore();
    }
  }
  function panel(x, y, w, h, title) {
    ctx.fillStyle = 'rgba(5,10,40,.66)'; ctx.fillRect(0, 0, CFG.W, CFG.H);
    img('ui_panel', x, y, w, h);
    text(title, x + w / 2, y + h * 0.083, 70, { max: w - 100 });
  }
  function drawDialog() {
    var d = G.dialog, p = Math.min(1, (ui.t - d.t) / 0.25), k = 1 + 0.12 * Math.sin(p * Math.PI) - (1 - p) * 0.3;
    ctx.save(); ctx.translate(540, 960); ctx.scale(k, k); ctx.translate(-540, -960);
    panel(124, 521, 832, 878, d.win ? 'Thắng rồi!' : 'Thua rồi!');
    var dark = { fill: '#4a2a63', outline: 0 };
    if (d.win) {
      text('Hết khách rồi!', 540, 745, 66, { max: 700 });
      mid('cust_lan_happy', 330, 955, 0.9); mid('cust_phuc_happy', 540, 955, 0.9); mid('cust_nga_happy', 750, 955, 0.9);
      text('Đã phục vụ ' + G.served + '/' + G.rs.total + ' khách', 540, 1145, 44, dark);
      for (var i = 0; i < 5; i++) mid('fx_sparkle', 230 + i * 155, 815 + (i % 2) * 50, 0.8 + 0.3 * Math.sin(ui.t * 5 + i));
    } else if (d.reason.kind === 'overflow') {
      text('Bể tràn rồi!', 540, 745, 68, { max: 700 });
      mid('cust_dung_sad', 540, 945, 0.95);
      text('Bể chỉ chứa được 12 con,', 540, 1125, 40, dark);
      text('mà đang có tới ' + d.reason.count + ' con.', 540, 1175, 40, dark);
    } else {
      text('Không đủ ' + NAME[d.reason.sp] + ' cho khách!', 540, 745, 56, { max: 710 });
      mid('cust_ha_sad', 410, 945, 0.95); mid('fish_' + d.reason.sp, 675, 955, d.reason.sp === 'lion' || d.reason.sp === 'shark' ? 1 : 1.35);
      text('Các khách còn cần ' + d.reason.need + ' con,', 540, 1125, 40, dark);
      text('tiệm chỉ còn ' + d.reason.have + ' con.', 540, 1175, 40, dark);
    }
    buttons().forEach(drawButton);
    ctx.restore();
  }
  function drawMenu() {
    panel(214, 560, 652, 1040, 'Cài đặt');
    text('Chọn màn', 540, 930, 42, { fill: '#4a2a63', outline: 0 });
    buttons().forEach(drawButton);
  }

  /* hoạt cảnh lặp: cá săn mồi đớp -> mồi biến mất -> thành cá no */
  function drawHunt(pred, prey, y, t) {
    var p = t % 2.8, x = 300, key = 'fish_' + pred, k = 1;
    var ps = pred === 'shark' ? 1.2 : 1.15, vs = prey === 'clown' ? 1.5 : 0.95;
    if (p < 1.15 && has('icon_eats')) mid('icon_eats', 540, y, 1.5 + Math.sin(t * 6) * 0.06);
    if (p < 1.2) mid('fish_' + prey + '_scared', 790 + (p > 0.4 ? Math.sin(t * 50) * 5 : 0), y, vs);
    if (p >= 0.8 && p < 1.45) {
      var q = Math.min(1, (p - 0.8) / 0.4);
      x = lerp(300, 690, q * q); key += '_bite';
    } else if (p >= 1.45) {
      var r = Math.min(1, (p - 1.45) / 0.45);
      x = lerp(690, 300, 1 - (1 - r) * (1 - r)); key += '_full';
      var pp = (p - 1.45) / 0.6;
      if (pp < 1) k = 1 + 0.35 * Math.sin(pp * Math.PI * 1.5) * (1 - pp);
    }
    mid(key, x, y + Math.sin(t * 3) * 4, ps * k);
    if (p >= 1.15 && p < 1.5) mid('fx_bite', 790, y, 0.9, 0, 1, p > 1.38 ? (1.5 - p) / 0.12 : 1);
  }
  function drawGuide() {
    var g = G.guide, t = ui.t - g.t, dark = { fill: '#4a2a63', outline: 0, max: 790 };
    panel(70, 360, 940, 1200, 'Cẩn thận!');
    if (!g.shark) {
      text('Cá mao tiên ăn cá hề!', 540, 615, 62, { max: 800 });
      drawHunt('lion', 'clown', 780, t);
      text('Mỗi con chỉ ăn 1 lần rồi no.', 540, 945, 48, dark);
      mid('fish_lion', 340, 1100, 0.95, 0); mid('fish_lion_full', 740, 1090, 0.95);
      text('Đói', 340, 1232, 56, { fill: '#ff6a5a' }); text('No', 740, 1232, 56, { fill: '#8be04a' });
    } else {
      text('Cá mập ăn cá mao tiên!', 540, 615, 62, { max: 800 });
      drawHunt('shark', 'lion', 780, t);
      mid('fish_shark', 250, 1010, 0.82); mid('icon_eats', 400, 1010, 0.95); mid('fish_lion', 540, 1005, 0.72);
      mid('icon_eats', 680, 1010, 0.95); mid('fish_clown', 830, 1010, 1);
      text('Cá mập', 250, 1100, 36, dark); text('Cá mao tiên', 540, 1100, 36, dark); text('Cá hề', 830, 1100, 36, dark);
      text('Mỗi con chỉ ăn 1 lần rồi no.', 540, 1210, 48, dark);
    }
    buttons().forEach(drawButton);
  }

  function render() {
    var k = canvas.width / CFG.W;
    ctx.setTransform(k, 0, 0, canvas.height / CFG.H, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#0c3c8c'; ctx.fillRect(0, 0, CFG.W, CFG.H);
    img('bg_water', 0, 0, 1080, 1920);
    ctx.save(); ctx.beginPath(); ctx.rect(0, CFG.clipY, CFG.W, CFG.H - CFG.clipY); ctx.clip();
    G.bubbles.forEach(drawBubble);
    ctx.restore();
    img('bg_shop', 0, 170, 1080, 430);
    drawChalk();
    G.slots.forEach(function (s, i) { if (s) drawCustomer(i, s); });
    G.slots.forEach(function (s, i) { if (s) drawTag(i, s); });
    img('counter', 0, 540, 1080, 390);
    drawTank();
    G.slots.forEach(function (s, i) { if (s) drawBag(i, s); });
    drawMeter();
    G.flyers.forEach(drawFlyer);
    G.fx.forEach(drawFx);
    drawHud();
    if (G.dialog) drawDialog();
    else if (ui.menu) drawMenu();
    else if (G.guide) drawGuide();
  }

  /* ================= khởi động ================= */
  resize();
  window.addEventListener('resize', function () { resize(); render(); });
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (e.pointerType === 'mouse') initAudio();    // cảm ứng: trình duyệt chỉ cho bật tiếng ở pointerup
    var p = toLogical(e.clientX, e.clientY);
    handlePointer(p.x, p.y);
  });
  canvas.addEventListener('pointerup', initAudio);
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  startLevel(1);

  var lastTs = null;
  function frame(ts) {
    var dt = lastTs === null ? 0 : Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (!paused && dt > 0) step(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.__game = {
    CFG: CFG, Rules: R, Physics: P, images: IMG, closeGuide: closeGuide,
    get state() { return G; },
    get ui() { return ui; },
    get paused() { return paused; }, set paused(v) { paused = v; },
    startLevel: startLevel, tapBubble: tapBubble, step: step, fastForward: fastForward, render: render,
    visibleBubbles: visibleBubbles, handlePointer: handlePointer, buttons: buttons, toClient: toClient, resize: resize
  };
})();
