/* =============================================================================
 * game_core.js — LET IT DROP (demo cát). Toàn bộ logic: CFG -> SIM -> GAME/RENDER.
 * Phần SIM không đụng DOM nên require() được trong Node (dùng cho tools/bot_balance.js).
 *
 * LÕI VẬT LÝ CÁT KHÔNG NẰM Ở ĐÂY: dùng code gốc của SandScratch_Playable trong sand_solver.js
 * (window.SandSolver, sinh từ solver_src/*.ts bằng tools/build_solver.js).
 * File này chỉ có phần repo không có: mất điểm tựa theo dây, đóng băng/đánh thức hạt, dựng
 * dây/khung/thành/phễu thành segment cho solver, băng chuyền, hộp, luật chơi, render three.js.
 *
 * Nhiều level: levels/lvNN.js + gridNN.js, chọn khi nạp (khối LEVEL_IDS bên dưới). Mechanic nào level không có thì bỏ trống.
 *
 * Áp dụng delta:
 *  [ADD-1] cát PBD fixed-step 30 Hz ......... SandSolver.step() (code repo), gọi từ Sim.step()
 *  [ADD-2] tranh -> lưới ô cát .............. levels/gridNN.js (tools/bake_level.js) + Sim.reset()
 *  [ADD-3] ốc hết dây thì rơi ............... Sim.cut() -> onScrew; ốc KHÔNG va chạm với cát
 *  [ADD-4] khung cố định ghim bởi ốc ........ CFG.LEVEL.frames, Sim.dropScrew()
 *  [MOD-3] [MOD-5] vuốt cắt, 1 nét = 1 dây .. Game.strokeStart/strokeTo/strokeEnd; chỉ dây lộ: Sim.canCut()/exposed()
 *  [MOD-6] dây bám nét tranh ................ CFG.LEVEL.screws/ropes
 *  [MOD-7] băng chuyền + hộp theo màu ....... Sim.stepBelt()
 *  [MOD-8] dây không nối 2 ốc ghim ......... checkRopes()
 *  [ADD-5] hộp ẩn màu '?' ................... LEVEL.boxes, Sim.secret(), Game.drawBoxes()
 *  [ADD-6] dây đếm ngược .................... LEVEL.fuses, Sim.cut(), Game.drawFuses()
 *  [ADD-7] hộp khóa ......................... LEVEL.boxes, Sim.locked(), JAM_LOCK_STEPS
 *  [DEL-1..4] không home / booster / xu / giới hạn nét
 * ========================================================================== */
(function (root) {
'use strict';
var NODE = typeof document === 'undefined';
var SS = NODE ? require('./sand_solver.js') : root.SandSolver, ST = SS.SAND_TUNING;

/* Chọn level 1 LẦN khi nạp (đổi level = tải lại trang) nên GRID/HEX/CFG là hằng module.
 * Level = levels/lvNN.js (viết tay) + levels/gridNN.js (bake_level.js). Browser: window.__LV | ?lv=N -> localStorage -> level đầu. Node: env LV, mặc định 10. */
var LV_KEY = 'letitdrop.lv', LEVEL_IDS, LEVEL, GRID;
(function () {
  var byNumber = function (a, b) { return a - b; }, wanted, id;
  if (NODE) {
    var fs = require('fs'), dir = __dirname + '/levels/', suffix = {};
    fs.readdirSync(dir).forEach(function (f) { var m = /^lv(\d+)\.js$/.exec(f); if (m) suffix[+m[1]] = m[1]; });
    LEVEL_IDS = Object.keys(suffix).map(Number).sort(byNumber);
    wanted = +(process.env.LV || 10); id = suffix[wanted] ? wanted : LEVEL_IDS[0];
    if (!fs.existsSync(dir + 'grid' + suffix[id] + '.js')) throw new Error('LEVEL: chưa có grid' + suffix[id] + '.js, chạy node tools/bake_level.js ' + id);
    LEVEL = require(dir + 'lv' + suffix[id] + '.js'); GRID = require(dir + 'grid' + suffix[id] + '.js');
    return;
  }
  var levels = root.LEVELS || {}, grids = root.GRIDS || {};
  LEVEL_IDS = Object.keys(levels).map(Number).filter(function (n) { return grids[n]; }).sort(byNumber);
  wanted = root.__LV !== undefined ? root.__LV : new URLSearchParams(location.search).get('lv');
  if (wanted === null) try { wanted = localStorage.getItem(LV_KEY); } catch (e) {}
  id = LEVEL_IDS.indexOf(+wanted) >= 0 ? +wanted : LEVEL_IDS[0];
  LEVEL = levels[id]; GRID = grids[id];
})();

/* ============================== CFG ======================================= */
var CFG = {
  PICTURE: LEVEL.picture,
  HINT_ROPE: LEVEL.hintRope,   // dây mà bàn tay gợi ý vuốt lúc mở màn (null = không gợi ý)

  /* --- lưới cát (2:3) --- 1 ô = 1 hạt, ô vuông cạnh = đường kính hạt */
  GRID_W: GRID.w, GRID_H: GRID.h,

  /* --- sim: mọi hằng vật lý lấy từ SAND_TUNING của repo; ở đây chỉ có phần thêm --- */
  DT: 1 / 30, MAX_STEPS_PER_FRAME: ST.grainMaxSolverStepsPerFrame,
  EXPOSE_DELAY: 0.5,         // giây: dây thường phải lộ LIÊN TỤC chừng này mới cắt được (cát đang đổ làm exposed() nháy theo từng step)
  R: ST.grainParticleRadius,
  OCC_SUB: 2, OCC_DILATE: 1,  // mỗi ô cát = 2x2 ô occupancy (0.12 wu, repo 0.1025), dilate 1 ô = bán kính hạt
  CONTACT_ITERS: 5, CONTACT_PUSH: 0.12,   // repo 3 và 0.06: đủ cho dòng chảy, không đủ cho đống sâu 25 hạt đứng trên dây
  /* --- đóng băng / tỉnh (viết mới, repo không có) --- */
  SLEEP_MOVE: 0.02, SLEEP_STEPS: 6, SLEEP_LAX_STEPS: 40,
  PIN_FEW: 60, PIN_CHECK: 45, PIN_DIST: 0.15, PIN_STEPS: 90,  // còn < PIN_FEW hạt động: hạt rung tại chỗ (net < PIN_DIST sau PIN_CHECK step) bị ghim PIN_STEPS step rồi thử lại
  CROWD: 0.72,              // hạt cách hạt khác dưới CROWD x đường kính thì chưa được ngủ
  KICK: 0.8,
  WAKE_CHANCE: 0.55,        // xác suất tỉnh mỗi step: mép sập lởm chởm thay vì rơi đều từng hàng

  /* --- vật cản (px ảnh). Ốc không phải vật cản: SCREW_R chỉ để vẽ và để vuốt trúng ốc thì không cắt --- */
  ROPE_R: 4.5, FRAME_R: 6, SCREW_R: 17,

  /* --- phễu, băng chuyền, hộp (px ảnh, y hướng xuống, mép dưới tranh = 1200) --- */
  FUNNEL: { y0: 1206, y1: 1272, x0: 72, x1: 728 },           // y1 = sàn phễu = mặt trên băng
  BELT: { x0: 30, x1: 770, yTop: 1298, yBot: 1372,            // tâm nhánh trên / nhánh dưới
    LANES: 4, PITCH: 12.9, LANE_GAP: 10.6, SPEED: 20 },       // sức chứa = số cột x LANES; SPEED = px mỗi step
  BOX: { x: [100, 300, 500, 700], w: 176, h: 96, y: 1406, peek: 31,
    MOUTH: 62, TAKE: 14, CLOSE_STEPS: 26 },                   // nửa bề ngang vùng hút, số hạt hút tối đa mỗi step, thời gian đóng nắp + dồn
  JAM_STEPS: 60,            // băng đầy mà không hạt nào khớp hộp đang mở, kéo dài chừng này step -> THUA
  STALL_FULL: 0.95, STALL_STEPS: 300, STALL_GAIN: 15,   // băng >= 95% và cát còn dồn chờ trên sàn phễu, mà 10 giây hộp nhận chưa tới 15 hạt -> THUA (chờ JAM_LOCK_STEPS nếu còn mở được hộp khóa)
  JAM_LOCK_STEPS: 360,      // như trên nhưng cột đầu còn hộp khóa đúng màu cát trên băng: cho 12 giây để cắt thêm dây, làm rơi ốc mở khóa

  /* --- LEVEL (object của levels/lvNN.js): { id, diff 1..4, picture, palette [[id,tên,hex] x tối đa 5], tut null|'fuse'|'frame'|'hidden'|'lock', hintRope, sol,
   *     ốc [x,y] (px ảnh); dây = chuỗi id nối bằng '-', mỗi đoạn giữa 2 id là 1 dây.
   *     'Lyyy'/'Ryyy'/'Txxx' = neo trên thành trái/phải/mép trên.
   *     frames: đa giác kín; pins = ốc ghim (>= 3), phải nằm trên đỉnh đa giác. Dây không được nối 2 ốc ghim
   *     hay khuất sau viền khung (checkRopes báo lỗi ngay khi dựng).
   *     fuses: dây đếm ngược { id: x } = KHÔNG cắt tay được, chỉ tự đứt khi người chơi đã cắt x dây thường (đếm từ đầu ván).
   *     Dây thường chỉ cắt được khi "lộ" (có ít nhất 1 phía không chạm cát, Sim.exposed) liên tục đủ CFG.EXPOSE_DELAY.
   *     boxes: 4 cột, đầu mảng = hộp ra trước. 'tim?' = ẩn màu tới khi lên đầu cột; 'than!14' = khóa tới khi 14 ốc đã rơi. Sức chứa KHÔNG khai ở đây: tính từ số hạt thật (Sim.buildBoxes) --- */
  LEVEL: LEVEL
};

/* ============================== SIM ======================================= */
/* Trạng thái hạt. Mỗi ô cát = đúng 1 hạt, id cố định suốt ván -> không thể mất cát.
 *  PIC     ô tĩnh, còn nằm nguyên trong tranh
 *  ACTIVE  đang được solver PBD tính
 *  REST    đã rời tranh, đã lắng và đóng băng (vẫn là vật cản, tự tỉnh khi mất điểm tựa)
 *  BELT    đang nằm trên băng chuyền (chiếm 1 chỗ trong belt.slot)
 *  BOX     đã vào hộp                                                           */
var PIC = 0, ACTIVE = 1, REST = 2, BELT = 3, BOX = 4;

function Sim(cfg) {
  this.cfg = cfg;
  var GW = cfg.GRID_W, GH = cfg.GRID_H, D = 2 * cfg.R;
  this.GW = GW; this.GH = GH; this.D = D;
  this.W = GW * D; this.H = GH * D;
  this.S = 800 / this.W;                       // wu -> px ảnh
  this.build();
  this.reset();
}
Sim.prototype.px2x = function (px) { return px / this.S; };
Sim.prototype.px2y = function (py) { return this.H - py / this.S; };

/* [MOD-8] dây không nối 2 ốc ghim, không khuất sau / chạy sát viền khung. Ngoài 45 px quanh ốc ghim, mép dây phải hở khỏi mép khung. */
function checkRopes(ropes, frames) {
  var bad = [];
  ropes.forEach(function (r) {
    if (r.a.frame && r.b.frame) { bad.push('dây ' + r.id + ' nối 2 ốc ghim'); return; }
    for (var k = 0; k <= 40; k++) {
      var x = r.a.px + (r.b.px - r.a.px) * k / 40, y = r.a.py + (r.b.py - r.a.py) * k / 40;
      if ([r.a, r.b].some(function (e) { return e.frame && Math.hypot(e.px - x, e.py - y) < 45; })) continue;
      for (var f = 0; f < frames.length; f++) for (var j = 0, P = frames[f].pts; j < P.length; j++) {
        var q = P[(j + 1) % P.length];
        if (segDist(x, y, [P[j][0], P[j][1], q[0], q[1]], 0) < 20) { bad.push('dây ' + r.id + ' khuất sau khung ' + frames[f].id); return; }
      }
    }
  });
  return bad;
}

/* Dựng vật cản: dây + cạnh khung (capsule), 2 mặt phễu, sàn; danh sách theo tile làm broad-phase.
 * Thứ tự segment: [dây][cạnh khung][phễu trái, phễu phải, sàn] — chỉ số này dùng chung cho sg/sgThr/live/segThr. */
Sim.prototype.build = function () {
  var c = this.cfg, L = c.LEVEL, self = this;
  this.screws = [];
  var pt = {};
  Object.keys(L.screws).forEach(function (k) {
    var p = L.screws[k];
    var s = { id: k, px: p[0], py: p[1], x: self.px2x(p[0]), y: self.px2y(p[1]), ropes: [], frame: null };
    pt[k] = s; self.screws.push(s);
  });
  function anchor(k) {
    if (pt[k]) return pt[k];
    var v = +k.slice(1), px = k[0] === 'L' ? 0 : k[0] === 'R' ? 800 : v, py = k[0] === 'T' ? 0 : v;
    if (!/^[LRT]\d+$/.test(k)) throw new Error('LEVEL: không có ốc ' + k);
    return (pt[k] = { id: k, px: px, py: py, x: self.px2x(px), y: self.px2y(py), wall: k[0] });
  }
  this.ropes = [];
  L.ropes.forEach(function (str) {
    str.split('-').forEach(function (k, j, q) {
      if (!j) return;
      var r = { id: q[j - 1] + '-' + k, idx: self.ropes.length, a: anchor(q[j - 1]), b: anchor(k) };
      self.ropes.push(r); [r.a, r.b].forEach(function (e) { if (!e.wall) e.ropes.push(r.idx); });
    });
  });
  this.anchors = Object.keys(pt).filter(function (k) { return pt[k].wall; }).map(function (k) { return pt[k]; });
  var seg = [], thr = [], NR = this.ropes.length;
  this.ropes.forEach(function (r) {
    var e = [r.a, r.b].map(function (q) { return [q.x + (q.wall === 'L' ? -0.5 : q.wall === 'R' ? 0.5 : 0), q.y + (q.wall === 'T' ? 0.5 : 0)]; });   // kéo dài qua thành để không hở mép
    seg.push(e[0][0], e[0][1], e[1][0], e[1][1]); thr.push(c.ROPE_R / self.S + c.R);
  });
  this.frames = (L.frames || []).map(function (f) {
    var fr = { id: f.id, seg0: thr.length, pins: f.pins.map(function (k) { pt[k].frame = f.id; return pt[k]; }), pts: f.pts.map(function (p) { return Array.isArray(p) ? p : L.screws[p]; }) };
    if (fr.pins.length < 3) throw new Error('LEVEL: khung ' + f.id + ' cần >= 3 ốc ghim');
    fr.pts.forEach(function (p, j) {
      var q = fr.pts[(j + 1) % fr.pts.length];
      seg.push(self.px2x(p[0]), self.px2y(p[1]), self.px2x(q[0]), self.px2y(q[1])); thr.push(c.FRAME_R / self.S + c.R);
    });
    fr.seg1 = thr.length; return fr;
  });
  var bad = checkRopes(this.ropes, this.frames); if (bad.length) throw new Error('LEVEL: ' + bad.join('; '));
  Object.keys(L.fuses || {}).forEach(function (id) {
    var r = self.ropes.find(function (q) { return q.id === id; }); if (!r) throw new Error('LEVEL: dây đếm ngược lạ ' + id); r.fuse = L.fuses[id];
  });
  this.screws.forEach(function (q) { if (!q.ropes.length) throw new Error('LEVEL: ốc ' + q.id + ' không có dây nào'); });
  this.nBar = thr.length;                              // số segment có thể mất (dây + khung)
  var F = c.FUNNEL, m = (F.y1 - F.y0) / F.x0, fl = this.floorY = this.px2y(F.y1);
  seg.push(this.px2x(-40), this.px2y(F.y0 - 40 * m), this.px2x(F.x0), fl); thr.push(c.R + 0.02);
  seg.push(this.px2x(840), this.px2y(F.y0 - 40 * m), this.px2x(F.x1), fl); thr.push(c.R + 0.02);
  seg.push(this.px2x(F.x0 - 20), fl, this.px2x(F.x1 + 20), fl); thr.push(c.R + 0.02);
  var n = this.nSeg = thr.length, i;
  this.sg = Float64Array.from(seg); this.sgThr = Float64Array.from(thr); this.live = new Uint8Array(n);

  // tile
  var T = this.T = 1.2;
  this.tx = Math.ceil(this.W / T); this.ty0 = -3; this.ty = Math.ceil(this.H / T) + 4;
  this.far = []; this.near = [];
  var hd = T * Math.SQRT1_2;
  for (var ty = 0; ty < this.ty; ty++) for (var tx = 0; tx < this.tx; tx++) {
    var cx = (tx + 0.5) * T, cy = (ty + this.ty0 + 0.5) * T, f = [], ne = [];
    for (i = 0; i < n; i++) {
      var d = segDist(cx, cy, this.sg, i * 4) - this.sgThr[i] - hd;
      if (d < 0.8) f.push(i);
      if (d < 0.12) ne.push(i);
    }
    this.far.push(Int32Array.from(f)); this.near.push(Int32Array.from(ne));
  }

  // ô -> hạt. Ô bị dây/khung chiếm chỗ: không có hạt, nhớ MỌI vật chiếm (hết vật chiếm còn sống thì ô là khe trống)
  var N = this.GW * this.GH, hx = [], hy = [], ty_ = [];
  this.cellP = new Int32Array(N).fill(-1);
  this.cellB = new Array(N).fill(null);
  for (var gy = 0; gy < this.GH; gy++) for (var gx = 0; gx < this.GW; gx++) {
    var x = (gx + 0.5) * this.D, y = this.H - (gy + 0.5) * this.D, k = gy * this.GW + gx, b = [];
    for (i = 0; i < this.nBar; i++) if (segDist(x, y, this.sg, i * 4) < this.sgThr[i]) b.push(i);
    if (b.length) this.cellB[k] = b;
    else { this.cellP[k] = hx.length; hx.push(x); hy.push(y); ty_.push(+GRID.rows[gy][gx]); }
  }
  this.type = Uint8Array.from(ty_);                    // màu hộp của hạt, cố định cả ván
  this.n = hx.length;
  this.hx = Float32Array.from(hx); this.hy = Float32Array.from(hy);
  this.pCell = new Int32Array(this.n);
  for (i = 0; i < N; i++) if (this.cellP[i] >= 0) this.pCell[this.cellP[i]] = i;
  this.buildRopeRim();
  this.cover = new Uint8Array(N);                      // cache của sandCover()
  this.openDelay = Math.round(c.EXPOSE_DELAY / c.DT);  // EXPOSE_DELAY đổi ra step
  this.openSteps = new Uint16Array(this.ropes.length); // số step liên tục dây i đang lộ, chặn trần openDelay (updateOpen)

  this.buildSolver();
  this.buildBoxes();
  this.buildBelt();

  // cấp phát 1 lần (mảng theo id hạt; solver giữ bản riêng theo index pool)
  n = this.n;
  var f64 = function () { return new Float64Array(n); };
  this.x = f64(); this.y = f64(); this.ox = f64(); this.oy = f64();
  this.vx = f64(); this.vy = f64(); this.blend = f64();
  this.st = new Uint8Array(n); this.still = new Uint16Array(n); this.lax = new Uint8Array(n);
  this.poolIdx = new Int32Array(n); this.nAct = 0;
  this.loose = new Uint8Array(n);
  this.pin = new Int32Array(n); this.ax = f64(); this.ay = f64();
  // lưới lân cận: cạnh ô = 2r, vòng 1
  this.ngw = this.GW + 4; this.ngh = this.GH + 14;
  this.cs = new Int32Array(this.ngw * this.ngh + 2);
  this.ci = new Int32Array(n); this.ent = new Int32Array(n);
};

function perColor() { return GRID.colors.map(function () { return 0; }); }      // mảng đếm theo màu của level

/* Viền mỗi dây cho exposed(): ropeRim[i] = [gx, gy, dx, dy, ...] = mọi ô kề 4 hướng với dải ô dây i chiếm, kèm hướng đi ra.
 * Xét cả dải dưới mép tranh (gy >= GH) để dây nằm sát/dưới đáy có ô kề hở. Ngoài thành trái/phải/trần thì bỏ luôn (không bao giờ hở).
 * Bỏ ô kề ở đoạn đầu dây bị ốc che (chiếu lên dây cách đầu có ốc <= SCREW_R, như ropesHit): nếu không, dây bị vùi kín vẫn "lộ"
 * chỉ vì đầu dây ở ốc sát đáy thò ra khỏi tranh. */
Sim.prototype.buildRopeRim = function () {
  var GW = this.GW, GH = this.GH, D = this.D, H = this.H, S = this.S, sg = this.sg, thr = this.sgThr, screwRadius = this.cfg.SCREW_R;
  this.ropeRim = this.ropes.map(function (rope, i) {
    var ux = rope.b.px - rope.a.px, uy = rope.b.py - rope.a.py, length = Math.hypot(ux, uy);
    var from = rope.a.wall ? -Infinity : screwRadius, to = rope.b.wall ? Infinity : length - screwRadius;
    function inBand(gx, gy) { return segDist((gx + 0.5) * D, H - (gy + 0.5) * D, sg, i * 4) < thr[i]; }
    function underScrew(gx, gy) {
      var along = (((gx + 0.5) * D * S - rope.a.px) * ux + ((gy + 0.5) * D * S - rope.a.py) * uy) / length;
      return along <= from || along >= to;
    }
    var rim = [];
    for (var gy = 0; gy < GH + 8; gy++) for (var gx = 0; gx < GW; gx++) {
      if (!inBand(gx, gy)) continue;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (dir) {
        var nx = gx + dir[0], ny = gy + dir[1];
        if (nx >= 0 && nx < GW && ny >= 0 && !inBand(nx, ny) && !underScrew(nx, ny)) rim.push(nx, ny, dir[0], dir[1]);
      });
    }
    return Int16Array.from(rim);
  });
};
/* Ô lưới đang bị hạt ĐÃ RỜI TRANH đè: hạt REST (nằm chất đống) và ACTIVE (kể cả đang bay: cát đang đổ lên dây cũng là đang vùi dây).
 * Hạt đã lên băng / vào hộp không tính.
 * Hạt phủ mọi ô có tâm cách nó < 0.8 ô. Hạt còn PIC không ghi ở đây (xét thẳng qua cellP). Tính lười 1 lần mỗi stepNo. */
Sim.prototype.sandCover = function () {
  var cover = this.cover;
  if (this.coverStep === this.stepNo) return cover;
  this.coverStep = this.stepNo; cover.fill(0);
  var GW = this.GW, GH = this.GH, D = this.D, H = this.H, st = this.st;
  for (var i = 0; i < this.n; i++) {
    if (st[i] !== ACTIVE && st[i] !== REST) continue;
    var u = this.x[i] / D - 0.5, v = (H - this.y[i]) / D - 0.5, u0 = Math.floor(u), v0 = Math.floor(v);
    for (var gy = v0; gy <= v0 + 1; gy++) for (var gx = u0; gx <= u0 + 1; gx++)
      if (gx >= 0 && gx < GW && gy >= 0 && gy < GH && (gx - u) * (gx - u) + (gy - v) * (gy - v) < 0.64) cover[gy * GW + gx] = 1;
  }
  return cover;
};
/* Dây i "lộ" = có ít nhất 1 ô viền không có cát. Với mỗi ô viền, đi ra xa dây theo (dx,dy):
 *  dưới mép tranh -> hở | ngoài thành/trần -> kín | ô có hạt: hở nếu hạt đã rời tranh và không hạt rơi nào đè
 *  | ô dây/khung còn sống -> kín | ô của dây/khung đã đứt (khe 1-3 ô, hình vẫn phủ cát bên cạnh): nhìn xuyên qua như cellSide. */
Sim.prototype.exposed = function (i) {
  var rim = this.ropeRim[i], cover = this.sandCover(), GW = this.GW, GH = this.GH;
  for (var a = 0; a < rim.length; a += 4) {
    for (var q = 0, gx = rim[a], gy = rim[a + 1]; q < 4; q++, gx += rim[a + 2], gy += rim[a + 3]) {
      if (gy >= GH) return true;
      if (gx < 0 || gx >= GW || gy < 0) break;
      var k = gy * GW + gx, p = this.cellP[k];
      if (p >= 0) { if (this.st[p] !== PIC && !cover[k]) return true; break; }
      if (this.cellHeld(k) || cover[k]) break;
    }
  }
  return false;
};
/* Cuối mỗi step() (kể cả step không có hạt động): lộ thì đếm lên, bị vùi thì về 0 ngay. Chỉ step()/reset() ghi openSteps nên tất định,
 * không phụ thuộc frame hay việc vẽ. */
Sim.prototype.updateOpen = function () {
  for (var i = 0; i < this.ropes.length; i++) {
    if (!this.live[i] || this.ropes[i].fuse) continue;
    this.openSteps[i] = this.exposed(i) ? Math.min(this.openDelay, this.openSteps[i] + 1) : 0;
  }
};
/* Luật cắt tay, dùng bởi cut(), Game.strokeTo/drawRopes/drawHint, tools/bot_balance.js. Dây đếm ngược không bao giờ cắt tay được. */
Sim.prototype.canCut = function (i) { return !!this.live[i] && !this.ropes[i].fuse && this.openSteps[i] >= this.openDelay; };

/* Hộp: mỗi màu chia ĐỀU số hạt thật của màu đó cho các hộp cùng màu -> tổng sức chứa = tổng số hạt, từng màu một. */
Sim.prototype.buildBoxes = function () {
  var self = this, names = GRID.colors.map(function (q) { return q.id; }), total = this.colorTotal = perColor(), num = perColor(), seen = perColor(), cap = perColor(), i;
  for (i = 0; i < this.n; i++) total[this.type[i]]++;
  var B = this.cfg.LEVEL.boxes;
  var spec = function (c) { var m = /^(\w+?)(\?|!(\d+))?$/.exec(c) || [], x = +m[3] || 0; if (x > self.screws.length) throw new Error('LEVEL: hộp ' + c + ' đòi nhiều ốc hơn số ốc có'); return { t: names.indexOf(m[1]), hidden: m[2] === '?', lock: x }; };
  B.forEach(function (col) { col.forEach(function (c) { var t = spec(c).t; if (t < 0) throw new Error('LEVEL: màu hộp lạ ' + c); num[t]++; }); });
  this.cols = B.map(function (col, j) {
    return { idx: j, head: 0, close: 0, boxes: col.map(function (c, q) {
      var o = spec(c), t = o.t, k = seen[t]++, full = Math.floor(total[t] * (k + 1) / num[t]) - Math.floor(total[t] * k / num[t]);
      cap[t] += full; return { col: j, row: q, type: t, cap: full, got: 0, hidden: o.hidden, lock: o.lock };
    }) };
  });
  this.boxes = [].concat.apply([], this.cols.map(function (c) { return c.boxes; }));
  total.forEach(function (v, t) { if (v !== cap[t]) throw new Error('LEVEL sai: màu ' + GRID.colors[t].name + ' có ' + v + ' hạt nhưng hộp chứa ' + cap[t]); });
  self.colorCap = cap;
};

/* Băng chuyền = đường ray kín có sẵn từng chỗ (cột x làn), cả vòng trôi đều. Không dùng vortex của repo: vành của repo cao
 * bằng 1/3 tranh và sức chứa chỉ là ngưỡng đếm; ở đây cần băng dẹt và sức chứa chính xác để tính luật thua. */
Sim.prototype.buildBelt = function () {
  var B = this.cfg.BELT, r = this.beltR = (B.yBot - B.yTop) / 2, run = this.beltRun = B.x1 - B.x0 - 2 * r;
  this.beltLen = 2 * run + 2 * Math.PI * r;
  var M = this.beltCols = Math.floor(this.beltLen / B.PITCH); this.beltPitch = this.beltLen / M;
  this.beltCap = M * B.LANES;
  this.slot = new Int32Array(this.beltCap);
  this.bx = new Float64Array(M); this.by = new Float64Array(M); this.bnx = new Float64Array(M); this.bny = new Float64Array(M);
};
/* điểm trên tâm băng tại quãng đường d (px): 0 = đầu trái nhánh trên, chạy sang phải; ghi vào out [x,y,nx,ny], n hướng ra ngoài */
Sim.prototype.beltAt = function (d, out) {
  var B = this.cfg.BELT, r = this.beltR, run = this.beltRun, L = this.beltLen, a;
  d %= L; if (d < 0) d += L;
  if (d < run) { out[0] = B.x0 + r + d; out[1] = B.yTop; out[2] = 0; out[3] = -1; }
  else if ((d -= run) < Math.PI * r) { a = d / r; out[2] = Math.sin(a); out[3] = -Math.cos(a); out[0] = B.x1 - r + r * out[2]; out[1] = B.yTop + r + r * out[3]; }
  else if ((d -= Math.PI * r) < run) { out[0] = B.x1 - r - d; out[1] = B.yBot; out[2] = 0; out[3] = 1; }
  else { a = (d - run) / r; out[2] = -Math.sin(a); out[3] = Math.cos(a); out[0] = B.x0 + r + r * out[2]; out[1] = B.yTop + r + r * out[3]; }
  return out;
};
Sim.prototype.locked = function (b) { return b.lock > this.dropped; };                             // [ADD-7] còn thiếu ốc rơi
Sim.prototype.secret = function (b) { return b.hidden && b.row > this.cols[b.col].head; };         // [ADD-5] người chơi chưa được biết màu
Sim.prototype.fuseLeft = function (r) { return r.fuse ? Math.max(0, r.fuse - this.cuts) : 0; };     // [ADD-6]
Sim.prototype.headBox = function (c) { var b = c.close ? null : c.boxes[c.head]; return b && !this.locked(b) ? b : null; };   // hộp đang nhận của cột (null = đang đóng/dồn, còn khóa hoặc hết hộp)
var _q = [0, 0, 0, 0];
Sim.prototype.stepBelt = function () {
  var c = this.cfg, B = c.BELT, X = c.BOX, M = this.beltCols, K = B.LANES, S = this.S, H = this.H, st = this.st, i, j, k, m, self = this;
  this.beltOff = (this.beltOff + B.SPEED) % this.beltLen;
  for (m = 0; m < M; m++) { this.beltAt(m * this.beltPitch + this.beltOff, _q); this.bx[m] = _q[0]; this.by[m] = _q[1]; this.bnx[m] = _q[2]; this.bny[m] = _q[3]; }

  /* hộp: chỉ hộp đầu cột, chỉ đúng màu, chỉ hạt trên nhánh dưới trước miệng hộp, không vượt sức chứa */
  this.closing = 0;
  this.cols.forEach(function (col) {
    if (col.close) { if (--col.close === 0) { col.head++; if (self.onBoxShift) self.onBoxShift(col); } else { self.closing++; return; } }
    var b = self.headBox(col); if (!b) return;
    var room = Math.min(X.TAKE, b.cap - b.got), cx = X.x[col.idx];
    for (m = 0; m < M && room > 0; m++) {
      if (self.bny[m] < 0.9 || Math.abs(self.bx[m] - cx) > X.MOUTH) continue;
      for (k = 0; k < K && room > 0; k++) {
        i = self.slot[m * K + k]; if (i < 0 || self.type[i] !== b.type) continue;
        self.slot[m * K + k] = -1; self.beltN--; self.beltType[b.type]--; st[i] = BOX; b.got++; self.boxed++; room--;
        if (self.onBox) self.onBox(i, b);
      }
    }
    if (b.got === b.cap) { col.close = X.CLOSE_STEPS; self.closing++; if (self.onBoxFull) self.onBoxFull(b, col); }
  });

  /* hạt trên băng trôi theo chỗ của nó */
  for (m = 0; m < M; m++) for (k = 0; k < K; k++) {
    i = this.slot[m * K + k]; if (i < 0) continue;
    var o = (k - (K - 1) / 2) * B.LANE_GAP, tx = (this.bx[m] + this.bnx[m] * o) / S, ty = H - (this.by[m] + this.bny[m] * o) / S;
    var e = this.blend[i] = Math.min(1, this.blend[i] + 0.2);
    this.ox[i] = this.x[i]; this.oy[i] = this.y[i];
    this.x[i] += (tx - this.x[i]) * e; this.y[i] += (ty - this.y[i]) * e;
  }

  /* phễu -> băng: hạt ở 2 lớp sát sàn rơi vào chỗ trống ngay dưới nó. Hết chỗ thì sàn giữ lại, cát tự dồn lên trong phễu */
  var waiting = this.beltN >= this.beltCap;             // còn hạt nằm chờ trên sàn phễu vì băng hết chỗ
  if (!waiting) {
    var pool = this.solver.pool, P = pool.positions, lim = this.floorY + 3.2 * c.R;
    for (k = 0; k < pool.count && this.beltN < this.beltCap;) {
      if (P[k * 2 + 1] > lim) { k++; continue; }
      i = pool.colorIds[k];
      var m0 = Math.round((P[k * 2] * S - B.x0 - this.beltR - this.beltOff) / this.beltPitch), hit = -1;
      for (j = 0; j < 5 && hit < 0; j++) { m = (((m0 + (j + 1 >> 1) * (j & 1 ? 1 : -1)) % M) + M) % M; for (var q = 0; q < K; q++) if (this.slot[m * K + q] < 0) { hit = m * K + q; break; } }
      if (hit < 0) { waiting = true; k++; continue; }
      this.slot[hit] = i; this.beltN++; this.beltType[this.type[i]]++; st[i] = BELT; this.blend[i] = 0;
      this.ox[i] = this.x[i]; this.oy[i] = this.y[i];
      pool.removeAt(k); if (k < pool.count) this.poolIdx[pool.colorIds[k]] = k;
    }
  }

  /* THUA: băng đầy, không hộp nào đang đóng/dồn, không hạt nào trên băng khớp hộp đang mở (hộp còn khóa coi như không nhận) */
  var jam = this.beltN >= this.beltCap && !this.closing && !this.beltMatch();
  this.jam = jam ? this.jam + 1 : 0;
  /* băng đầy nhưng mở được hộp khóa thì thoát: cho thêm thời gian */
  var openable = this.liveRopes > 0 && this.cols.some(function (q) { var b = q.boxes[q.head]; return b && self.locked(b) && self.beltType[b.type] > 0; });
  this.grace = jam && openable;
  /* THUA vì nghẽn: băng gần đầy, cát dồn chờ, hộp chỉ nhận lác đác. Không có luật này thì vài hạt đúng màu lọt xuống cứ đưa jam về 0, ván hỏng kéo dài nhiều phút */
  this.waitT = waiting ? 30 : Math.max(0, this.waitT - 1);
  if (this.closing || !this.waitT || this.beltN < this.beltCap * c.STALL_FULL || this.boxed - this.stallBox >= c.STALL_GAIN) { this.stall = 0; this.stallBox = this.boxed; } else this.stall++;
  this.stallMax = openable ? c.JAM_LOCK_STEPS : c.STALL_STEPS;
};
Sim.prototype.beltMatch = function () {        // số hạt trên băng mà hộp đang mở nhận được
  var n = 0, seen = 0;
  for (var j = 0; j < this.cols.length; j++) { var b = this.headBox(this.cols[j]); if (b && !(seen & 1 << b.type)) { seen |= 1 << b.type; n += this.beltType[b.type]; } }
  return n;
};
Sim.prototype.won = function () { return this.boxed === this.n; };
Sim.prototype.jammed = function () { return this.jam >= (this.grace ? this.cfg.JAM_LOCK_STEPS : this.cfg.JAM_STEPS) || this.stall >= this.stallMax; };

/* Nối vào solver gốc: dây + khung + thành + phễu thành mảng segment, tranh thành occupancy field.
 * Tham số dựng y như AdRoot.makeSolverParams() của repo, trừ băng chuyền/cửa trượt/escape-guard = tắt. */
Sim.prototype.buildSolver = function () {
  var c = this.cfg, R = c.R, i, k, seg = [], thr = [];
  for (i = 0; i < this.nBar; i++) { seg.push(this.sg[i * 4], this.sg[i * 4 + 1], this.sg[i * 4 + 2], this.sg[i * 4 + 3]); thr.push(this.sgThr[i]); }
  var back = 0.4, W = this.W, H = this.H;                                                       // thành dày, mặt trong đúng mép
  seg.push(-back, -1.2, -back, H + 3); thr.push(back + R); seg.push(W + back, -1.2, W + back, H + 3); thr.push(back + R);
  for (i = this.nBar; i < this.nSeg; i++) {                                                     // phễu + sàn, lùi ra sau 'back'
    k = i * 4; var ax = this.sg[k], ay = this.sg[k + 1], bx = this.sg[k + 2], by = this.sg[k + 3], L = Math.hypot(bx - ax, by - ay);
    var nx = -(by - ay) / L, ny = (bx - ax) / L; if (ny > 0) { nx = -nx; ny = -ny; }
    seg.push(ax + nx * back, ay + ny * back, bx + nx * back, by + ny * back); thr.push(back + R);
  }
  this.segThr0 = Float32Array.from(thr); this.segThr = this.segThr0.slice();
  var segs = Float32Array.from(seg), FAR = 1e9;
  var sdf = { worldToLocal: SS.mat4Identity(), localToWorld: SS.mat4Identity(),
    halfBody: 0, rIn: -FAR, rOut: FAR, gapHalf: FAR,           // không có vành băng chuyền: clampInner/clampOuter luôn trả false
    edgeRadius: c.ROPE_R / this.S, radiusLocal: R, doorThr: 0, beltHalfX: -1, beltTopY: -1, segmentCount: thr.length,
    respawnLocalX: 0, respawnLocalY: 0, chuteInHalf: 0, wallX: 0, chuteTopY: 0, funnelTopY: 0, wallTop: 0, hasTopWall: 0, bboxHalfX: 0,
    segThr: this.segThr, maxThr: Math.max.apply(null, thr) };
  var g = SS.buildWallGrid(sdf, segs, thr.length);
  if (!g.grid.maskValid) throw new Error('LEVEL: ' + thr.length + ' segment, quá trần ' + 32 * SS.WALL_MASK_WORDS + ' của bitmask wall-grid');

  var U = c.OCC_SUB, ow = this.GW * U, oh = this.GH * U, inv = U / this.D;
  var occ = this.occ = { worldOriginX: 0, worldOriginY: H, invRow0X: inv, invRow0Y: 0, invRow1X: 0, invRow1Y: -inv,
    pxAxisWorldX: 1, pxAxisWorldY: 0, pyAxisWorldX: 0, pyAxisWorldY: -1,
    occWidth: ow, occHeight: oh, occCellPixels: 1, pictureWidth: ow, pictureHeight: oh,
    pushStrength: ST.grainOccupancyPushStrength, maxStep: ST.grainOccupancyMaxStep, smoothRadius: ST.grainOccupancySmoothRadius,
    dilateCells: c.OCC_DILATE, edgeApronCells: 0, ejectSearchCells: ST.grainOccupancyEjectSearchCells,
    creepWindow: ST.grainSurfaceCreepWindow, creepSpeed: 0,   /* repo 10: ép hạt dồn vào góc giữa tranh và dây tới khi xẹp thành 1 điểm */  creepSlopeMin: ST.grainSurfaceCreepSlopeMin, creepLateralMax: ST.grainCreepLateralMax,
    colScrollPy: new Float32Array(4), colCount: 1, colWidthPx: ow, viewportRows: 0 };
  this.occRaw = new Uint8Array(ow * oh); this.occDil = c.OCC_DILATE > 0 ? new Uint8Array(ow * oh) : this.occRaw;
  this.occNrm = new Float32Array(ow * oh * 2);
  var zero = new Float32Array(4), dt = c.DT, wgi = g.grid.enabled && g.grid.maskValid ? 1 : 0;
  this.params = {
    iterations: c.CONTACT_ITERS, subdiv: ST.grainNeighborGridSubdiv, cellSize: 2 * R,
    hasSdf: 0,                       // = tắt escapeGuard (gắn với hình phễu/băng chuyền của repo); tường vẫn bật ở integrate/apply
    killBelowY: -Infinity,           // không bao giờ xoá hạt
    integrate: { gravityX: 0, gravityY: ST.grainGravityY, dt: dt, substeps: ST.grainSubsteps, hasSdf: 1, sdf: sdf, segments: segs,
      restitution: ST.grainWallRestitution, frictionKeep: Math.pow(1 - ST.grainWallFriction, 1 / ST.grainSubsteps),
      beltSpeed: 0, beltCoupling: 0, beltRadialDamping: 0, beltTopRelease: 0, beltTopReleaseStart: 0, beltTopTangentDamp: 0,
      beltSpeedUp: 0, beltCouplingUp: 0, beltRadialDampingUp: 0, beltTopReleaseUp: 0, beltTopReleaseStartUp: 0, beltTopTangentDampUp: 0,
      enforceOneWay: 0, hasDoor: 0, door: zero, gapBeltTopY: -1,
      hasOcc: 1, occ: occ, occSnapshot: this.occDil, occSnapshotRaw: this.occRaw, occNormals: this.occNrm, occSlip: ST.grainOccupancySlip,
      wgiEnabled: wgi, wallGrid: g.grid, wallCellMask: g.cellMask },
    ccd: { dt: dt, ccdGate: ST.grainGrainCcdGate, ccdMaxPull: ST.grainGrainCcdMaxPull, uniformRadius: R },
    accumulate: { stiffness: ST.grainContactStiffness, softness: ST.grainContactSoftness, maxPush: c.CONTACT_PUSH, heightBias: 1,
      intruderBias: ST.grainContactIntruderBias, uniformRadius: R },
    apply: { dt: dt, hasOcc: 1, occ: occ, occSnapshot: this.occDil, occSnapshotRaw: this.occRaw, occNormals: this.occNrm,
      hasSdf: 1, sdf: sdf, segments: segs, hasDoor: 0, door: zero, wallCompliance: ST.grainWallCompliance,
      wallGrid: g.grid, wallCellStart: g.cellStart, wallCellItems: g.cellItems },
    posFriction: { frictionPosMu: ST.grainFrictionPosMu, uniformRadius: R },
    finalize: { dt: dt, damping: ST.grainContactDamping, absorbCapMul: ST.grainContactAbsorbCapMul, frictionVelocity: ST.grainFrictionVelocity,
      frictionSurfaceDrag: ST.grainFrictionSurfaceDrag, frictionPos: ST.grainFrictionPosMu, settleDamping: ST.grainContactSettleDamping,
      gravityX: 0, gravityY: ST.grainGravityY, hasOcc: 1, occ: occ, occSnapshot: this.occDil, occSnapshotRaw: this.occRaw, occNormals: this.occNrm,
      occSlip: ST.grainOccupancySlip, hasSdf: 1, sdf: sdf, uniformRadius: R } };
  this.solver = new SS.SandSolver();
  this.solver.alloc(this.n);         // pool = đúng số ô cát -> không bao giờ đầy, không thể mất cát
};
Sim.prototype.setOcc = function (cell, v) {       // bật/tắt 1 ô cát trong lưới occupancy
  var U = this.cfg.OCC_SUB, w = this.GW * U, gx = cell % this.GW, gy = (cell / this.GW) | 0;
  for (var j = 0; j < U; j++) for (var i = 0; i < U; i++) this.occRaw[(gy * U + j) * w + gx * U + i] = v;
  this.occDirty = true;
};

function segDist(px, py, s, o) {
  var ax = s[o], ay = s[o + 1], ux = s[o + 2] - ax, uy = s[o + 3] - ay;
  var t = ((px - ax) * ux + (py - ay) * uy) / (ux * ux + uy * uy);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - ax - t * ux, py - ay - t * uy);
}

Sim.prototype.reset = function (seed) {
  this.seed = (seed || 12345) >>> 0;
  this.live.fill(1);
  this.x.set(this.hx); this.y.set(this.hy); this.ox.set(this.hx); this.oy.set(this.hy);
  this.vx.fill(0); this.vy.fill(0); this.st.fill(PIC); this.still.fill(0); this.lax.fill(0); this.pin.fill(0); this.loose.fill(0);
  this.screws.forEach(function (s) { s.left = s.ropes.length; }); this.frames.forEach(function (f) { f.left = f.pins.length; });
  this.cols.forEach(function (c) { c.head = c.close = 0; c.boxes.forEach(function (b) { b.got = 0; }); });
  this.slot.fill(-1); this.blend.fill(0); this.beltOff = 0; this.beltN = 0; this.beltType = perColor(); this.boxed = 0; this.closing = 0; this.jam = 0; this.grace = false; this.stall = this.stallBox = this.waitT = 0; this.stallMax = this.cfg.STALL_STEPS;
  this.cuts = 0; this.dropped = 0; this.liveRopes = this.ropes.length;
  this.nAct = 0; this.stepNo = 0; this.quiet = 0; this.coverStep = -1;
  this.solver.pool.killAll(); this.segThr.set(this.segThr0); this.guarded = 0;
  this.occRaw.fill(0); for (var i = 0; i < this.n; i++) this.setOcc(this.pCell[i], 1);
  this.maxAct = 0;
  for (i = 0; i < this.ropes.length; i++) this.openSteps[i] = this.exposed(i) ? this.openDelay : 0;   // đầu ván: dây lộ sẵn cắt được ngay
};
Sim.prototype.rnd = function () {               // xorshift32: chạy lại được y hệt
  var s = this.seed; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.seed = s >>> 0;
  return this.seed / 4294967296;
};
Sim.prototype.off = function (i) { this.live[i] = 0; this.segThr[i] = 0; };       // segment thôi va chạm, thôi đỡ
/* auto = dây đếm ngược tự đứt (hoặc test/bot gỡ dây bỏ qua luật): xử lý y như bị cắt nhưng không tính là 1 lần cắt.
 * !auto = người chơi cắt: chỉ dây canCut (thường + lộ), nên this.cuts chỉ đếm dây thường do người chơi cắt. */
Sim.prototype.cut = function (i, auto) {
  if (!this.live[i] || (!auto && !this.canCut(i))) return false;
  this.off(i); this.liveRopes--; this.pin.fill(0); this.quiet = 0;
  var r = this.ropes[i], self = this;
  [r.a, r.b].forEach(function (s) { if (!s.wall && --s.left === 0) self.dropScrew(s); });
  if (!auto) {
    this.cuts++;
    this.ropes.forEach(function (q) { if (q.fuse && q.fuse <= self.cuts && self.cut(q.idx, true) && self.onFuse) self.onFuse(q); });
  }
  return true;
};
/* [ADD-3] ốc hết dây thì rơi (chỉ là hình ảnh); [ADD-4] ốc ghim cuối cùng rơi thì khung mất va chạm ngay */
Sim.prototype.dropScrew = function (s) {
  var n = ++this.dropped, self = this;
  this.boxes.forEach(function (b) { if (b.lock === n && self.onUnlock) self.onUnlock(b); });
  if (this.onScrew) this.onScrew(s);
  if (!s.frame) return;
  var f = this.frames.find(function (q) { return q.id === s.frame; });
  if (--f.left) return;
  for (var k = f.seg0; k < f.seg1; k++) this.off(k);
  if (this.onFrame) this.onFrame(f);
};

Sim.prototype.buildGrid = function () {
  var n = this.n, cs = this.cs, ci = this.ci, st = this.st, x = this.x, y = this.y;
  var iD = 1 / this.D, w = this.ngw, hmax = this.ngh - 2, i, c;
  cs.fill(0);
  for (i = 0; i < n; i++) {
    if (st[i] >= BELT) { ci[i] = -1; continue; }
    var cx = (x[i] * iD + 2) | 0, cy = (y[i] * iD + 12) | 0;
    if (cx < 1) cx = 1; else if (cx > w - 2) cx = w - 2;
    if (cy < 1) cy = 1; else if (cy > hmax) cy = hmax;
    c = cy * w + cx; ci[i] = c; cs[c + 1]++;
  }
  var m = w * this.ngh;
  for (i = 0; i < m; i++) cs[i + 1] += cs[i];
  // cs[c+1] đang là cuối ô c; điền ngược rồi trả về đầu
  var ent = this.ent;
  for (i = n - 1; i >= 0; i--) { c = ci[i]; if (c >= 0) ent[--cs[c + 1]] = i; }
  // sau vòng trên cs[c+1] = đầu ô c -> start(c)=cs[c+1], end(c)=cs[c+2]
};

/* ---- điểm tựa của 1 hạt đang đứng yên ----
 * trả 1 = vững; 0 = mất điểm tựa. this.kick = hướng nên trượt (-1/0/+1).
 * Bên dưới phải có vật đỡ, và phải bị chặn ở cả 2 bên (đỡ chéo, hạt bên cạnh, thành).
 * "Đỡ" luôn nằm THẤP hơn hạt nên chuỗi đỡ luôn dẫn tới dây/ốc/ô tĩnh: không có mảng lơ lửng. */
Sim.prototype.cellHeld = function (k) { for (var b = this.cellB[k], a = 0; a < b.length; a++) if (this.live[b[a]]) return true; return false; };
Sim.prototype.cellSolid = function (gx, gy) {   // ô tranh còn là chỗ tựa?
  var GW = this.GW;
  for (; gy < this.GH; gy++) {
    var k = gy * GW + gx, p = this.cellP[k];
    if (p >= 0) return this.st[p] === PIC;
    if (this.cellHeld(k)) return true;           // dây còn căng hoặc khung còn ghim
    // dây đã cắt: khe trống mỏng coi như liền, xét tiếp ô ngay dưới
  }
  return false;
};
Sim.prototype.cellSide = function (gx, gy, dir) {  // bên cạnh có gì chặn? khe dây đã cắt (dày 1-3 ô) thì nhìn xuyên qua
  for (var q = 0, x = gx; q < 4; q++, x += dir) {
    if (x < 0 || x >= this.GW) return true;
    var k = gy * this.GW + x, p = this.cellP[k];
    if (p >= 0) return this.st[p] === PIC;
    if (this.cellHeld(k)) return true;
  }
  return this.cellSolid(gx, gy);
};
Sim.prototype.supported = function (i, solidOnly) {
  if (this.pin[i] > this.stepNo) return 1;
  var below = false, l = false, r = false, st = this.st;
  if (st[i] === PIC) {
    var c = this.pCell[i], gx = c % this.GW, gy = (c / this.GW) | 0;
    below = this.cellSolid(gx, gy + 1); l = this.cellSide(gx - 1, gy, -1); r = this.cellSide(gx + 1, gy, 1);
    if (below && l && r) return 1;
  }
  var x = this.x, y = this.y, xi = x[i], yi = y[i], R = this.cfg.R;
  if (xi < R + 0.03) l = true;
  if (xi > this.W - R - 0.03) r = true;
  // dây, khung, phễu
  var T = this.T, tx = (xi / T) | 0, ty = Math.floor(yi / T) - this.ty0;
  if (ty < 0) ty = 0; if (ty >= this.ty) ty = this.ty - 1; if (tx >= this.tx) tx = this.tx - 1;
  var ls = this.near[ty * this.tx + tx], sg = this.sg, a, k, d, ex, ey;
  for (a = 0; a < ls.length; a++) {
    k = ls[a]; if (!this.live[k]) continue;
    var o = k * 4, ax = sg[o], ay = sg[o + 1], ux = sg[o + 2] - ax, uy = sg[o + 3] - ay;
    var t = ((xi - ax) * ux + (yi - ay) * uy) / (ux * ux + uy * uy); t = t < 0 ? 0 : t > 1 ? 1 : t;
    ex = ax + t * ux - xi; ey = ay + t * uy - yi; d = Math.sqrt(ex * ex + ey * ey);
    if (d > this.sgThr[k] + 0.03 || d < 1e-9) continue;
    ex /= d; ey /= d;
    if (ey < -0.25) { below = true; if (ex > -0.2 && ex < 0.2) return 1; }   // dây gần ngang: đứng được
    if (ey < 0.35) { if (ex < 0) l = true; else r = true; }
  }
  if (below && l && r) return 1;
  // hạt kề
  var lim = this.D * 1.1; lim *= lim;
  var w = this.ngw, ci = this.ci[i], cs = this.cs, ent = this.ent;
  for (var row = ci - w; row <= ci + w; row += w) {
    for (var e = cs[row], e1 = cs[row + 3]; e < e1; e++) {
      var j = ent[e]; if (j === i) continue;
      ex = x[j] - xi; ey = y[j] - yi; d = ex * ex + ey * ey;
      if (d > lim || d < 1e-9) continue;
      if (st[j] === ACTIVE && solidOnly) continue;
      d = Math.sqrt(d); ex /= d; ey /= d;
      if (ey < -0.25) { below = true; if (ex < -0.3) l = true; else if (ex > 0.3) r = true; }
      else if (ey < 0.35) { if (ex < 0) l = true; else r = true; }
    }
  }
  if (below && l && r) { if (!this.arch(i)) return 1; this.kick = 0; return 0; }
  this.kick = l === r ? 0 : (l ? 1 : -1);
  return below && this.lax[i] && (l || !this.cliff(i, -1)) && (r || !this.cliff(i, 1)) ? 1 : 0;   // nằm yên lâu trên sườn thoai thoải: cho ngủ; mép vách thì không
};

/* phía dir ngay dưới hạt có gì đỡ tiếp không? Không có = mép vách dựng đứng. Mặt phễu không tính là chỗ đỡ để cát không đọng ở góc. */
Sim.prototype.cliff = function (i, dir) {
  var D = this.D, x = this.x, y = this.y, xi = x[i], yi = y[i], w = this.ngw, ci = this.ci[i], cs = this.cs, ent = this.ent, k;
  for (var row = ci; row >= ci - 2 * w && row > w; row -= w) for (var e = cs[row - 1], e1 = cs[row + 4]; e < e1; e++) {
    var j = ent[e], dx = (x[j] - xi) * dir, dy = yi - y[j]; if (dx > 0.3 * D && dx < 1.7 * D && dy > 0.1 * D && dy < 1.7 * D) return false;
  }
  var ls = this.far[this.tile(xi + dir * D, yi - D)];
  for (k = 0; k < ls.length; k++) if (ls[k] < this.nBar && this.live[ls[k]] && segDist(xi + dir * D, yi - 0.8 * D, this.sg, ls[k] * 4) < this.sgThr[ls[k]] + 0.4 * D) return false;
  return true;
};

/* Vòm: hạt gác lên 2 hạt chéo mà ngay dưới nó (0,5 - 2,3 đường kính) rỗng thì không tính là đứng vững, nếu không cát bắc cầu
 * bịt kín khe hẹp giữa 2 đầu dây và ngăn không bao giờ xả hết. */
Sim.prototype.arch = function (i) {
  var D = this.D, x = this.x, y = this.y, xi = x[i], yi = y[i], w = this.ngw, ci = this.ci[i], cs = this.cs, ent = this.ent, row, e, e1, k;
  for (row = ci; row >= ci - 3 * w && row > w; row -= w) for (e = cs[row], e1 = cs[row + 3]; e < e1; e++) {
    var j = ent[e], dy = yi - y[j]; if (j !== i && dy > 0.5 * D && dy < 2.3 * D && Math.abs(x[j] - xi) < 0.55 * D) return false;
  }
  var ls = this.far[this.tile(xi, yi - D)];
  for (k = 0; k < ls.length; k++) if (this.live[ls[k]] && segDist(xi, yi - 0.9 * D, this.sg, ls[k] * 4) < this.sgThr[ls[k]] + 0.4 * D) return false;
  return true;
};

/* hạt còn chồng sâu lên hạt khác thì chưa được đóng băng, nếu không đống cát xẹp thành 1 cục */
Sim.prototype.crowded = function (i) {
  var x = this.x, y = this.y, xi = x[i], yi = y[i], lim = this.D * this.cfg.CROWD, w = this.ngw, ci = this.ci[i], cs = this.cs, ent = this.ent; lim *= lim;
  for (var row = ci - w; row <= ci + w; row += w) for (var e = cs[row], e1 = cs[row + 3]; e < e1; e++) {
    var j = ent[e], ex = x[j] - xi, ey = y[j] - yi; if (j !== i && this.st[j] < BELT && ex * ex + ey * ey < lim) return true;
  }
  return false;
};

/* Lưới an toàn cuối: đoạn đầu step -> cuối step có cắt dây/khung CÒN SỐNG không (repo không có vật mảnh nên không cần).
 * Có thì trả hạt về chỗ cũ, vận tốc 0. Đếm vào this.guarded. */
Sim.prototype.crossesLive = function (ax, ay, bx, by) {
  var ls = this.far[this.tile((ax + bx) / 2, (ay + by) / 2)], sg = this.sg;
  for (var a = 0; a < ls.length; a++) {
    var k = ls[a]; if (!this.live[k] || k >= this.nBar) continue;
    var o = k * 4, sx = sg[o], sy = sg[o + 1], ux = sg[o + 2] - sx, uy = sg[o + 3] - sy;
    var s0 = ux * (ay - sy) - uy * (ax - sx), s1 = ux * (by - sy) - uy * (bx - sx);
    if ((s0 > 0) === (s1 > 0)) continue;
    var t = s0 / (s0 - s1), d = ((ax + t * (bx - ax) - sx) * ux + (ay + t * (by - ay) - sy) * uy) / (ux * ux + uy * uy);
    if (d >= 0 && d <= 1) return true;
  }
  return false;
};
/* Ô tranh sát điểm (px,py), cùng phía dây, bị ép tơi -> tỉnh ở step sau */
Sim.prototype.loosen = function (px, py) {
  var D = this.D, gx = (px / D) | 0, gy = ((this.H - py) / D) | 0;
  for (var j = Math.max(0, gy - 1); j <= Math.min(this.GH - 1, gy + 1); j++) for (var i = Math.max(0, gx - 1); i <= Math.min(this.GW - 1, gx + 1); i++) {
    var p = this.cellP[j * this.GW + i];
    if (p >= 0 && this.st[p] === PIC && !this.crossesLive(px, py, this.hx[p], this.hy[p])) this.loose[p] = 1;
  }
};
Sim.prototype.tile = function (x, y) {
  var tx = (x / this.T) | 0, ty = Math.floor(y / this.T) - this.ty0;
  if (tx < 0) tx = 0; else if (tx >= this.tx) tx = this.tx - 1;
  if (ty < 0) ty = 0; else if (ty >= this.ty) ty = this.ty - 1;
  return ty * this.tx + tx;
};

Sim.prototype.step = function () {
  var c = this.cfg, n = this.n, st = this.st, x = this.x, y = this.y, ox = this.ox, oy = this.oy;
  var pool = this.solver.pool, i, k, m = 0, pend = 0;
  this.stepNo++;
  this.stepBelt();
  /* 1. mất điểm tựa: ô tranh -> emit vào pool; hạt đóng băng -> tỉnh */
  this.buildGrid();
  for (i = 0; i < n; i++) {
    var s = st[i]; if (s >= BELT) continue;
    ox[i] = x[i]; oy[i] = y[i];
    if (s === ACTIVE) { m++; continue; }
    if (!this.loose[i] && this.supported(i, false)) continue;
    if (this.rnd() > c.WAKE_CHANCE) { pend++; continue; }
    var kx = (this.kick + (this.rnd() - 0.5) * 1.2) * c.KICK, ky = -2 * this.rnd();
    if (s === PIC) {
      this.setOcc(this.pCell[i], 0);                             // xoá ô TRƯỚC, emit SAU (spec 9.4h)
      this.poolIdx[i] = pool.count;
      pool.emit(x[i], y[i], kx, ky, c.R, i, 1);                  // colorId = id hạt (màu lấy từ ảnh ở shader)
      if (this.onWake) this.onWake(i);
    } else { k = this.poolIdx[i]; pool.rest[k] = 0; pool.velocities[k * 2] = kx; pool.velocities[k * 2 + 1] = ky; }
    st[i] = ACTIVE; this.still[i] = 0; this.lax[i] = 0; this.loose[i] = 0; m++;
  }
  this.nAct = m; if (m > this.maxAct) this.maxAct = m;
  if (!m) { if (pend) this.quiet = 0; else this.quiet++; this.updateOpen(); return; }
  this.quiet = 0;

  /* 2. solver gốc của repo */
  if (this.occDirty) { SS.refreshOccupancy(this.occ, this.occRaw, this.occDil, this.occNrm); this.occDirty = false; }
  this.solver.step(this.params);

  /* 3. đọc kết quả: lưới an toàn, đóng băng */
  var P = pool.positions, V = pool.velocities;
  var chk = m < c.PIN_FEW && this.stepNo % c.PIN_CHECK === 0;
  for (k = 0; k < pool.count;) {
    if (pool.rest[k]) { k++; continue; }
    i = pool.colorIds[k];
    var px = P[k * 2], py = P[k * 2 + 1];
    if (!(px >= 0 && px <= this.W && py > this.floorY && py <= this.H + 1) || this.crossesLive(ox[i], oy[i], px, py)) {
      px = P[k * 2] = ox[i]; py = P[k * 2 + 1] = oy[i]; V[k * 2] = V[k * 2 + 1] = 0; this.guarded++;
      if (++this.still[i] > c.SLEEP_STEPS) this.pin[i] = this.stepNo + c.PIN_STEPS;
      this.loosen(ox[i], oy[i]);                                 // hạt bị ép giữa ô tranh và dây: ô tranh đó bở ra
    }
    x[i] = px; y[i] = py; this.vx[i] = V[k * 2]; this.vy[i] = V[k * 2 + 1];
    if (chk) {
      if (py > 0 && Math.abs(px - this.ax[i]) + Math.abs(py - this.ay[i]) < c.PIN_DIST) { this.pin[i] = this.stepNo + c.PIN_STEPS; this.still[i] = c.SLEEP_STEPS; }
      this.ax[i] = px; this.ay[i] = py;
    }
    var ex = px - ox[i], ey = py - oy[i];
    if (this.pin[i] > this.stepNo || ex * ex + ey * ey < c.SLEEP_MOVE * c.SLEEP_MOVE && py > 0) {
      if (++this.still[i] >= c.SLEEP_STEPS) {
        if (this.still[i] > c.SLEEP_LAX_STEPS) this.lax[i] = 1;
        if ((this.lax[i] || !this.crowded(i)) && this.supported(i, true)) { st[i] = REST; pool.rest[k] = 1; V[k * 2] = V[k * 2 + 1] = 0; }
      }
    } else if (this.still[i] > 0) this.still[i] = this.still[i] > 2 ? this.still[i] - 2 : 0;
    k++;
  }
  this.updateOpen();
};
/* cát trong tranh/phễu đã nằm yên và băng không còn hạt nào sắp vào hộp */
Sim.prototype.isSettled = function () { return this.quiet >= 20 && !this.closing && !this.beltMatch(); };
Sim.prototype.counts = function () {
  var o = [0, 0, 0, 0, 0]; for (var i = 0; i < this.n; i++) o[this.st[i]]++;
  return { pic: o[0], active: o[1], rest: o[2], belt: o[3], box: o[4], pool: this.solver.pool.count, total: this.n };
};

/* Hình học nét vuốt: các dây (còn căng) mà đoạn (x0,y0)->(x1,y1) px cắt qua, bỏ phần bị ốc che */
Sim.prototype.ropesHit = function (x0, y0, x1, y1) {
  var out = [];
  for (var i = 0; i < this.ropes.length; i++) {
    if (!this.live[i]) continue;
    var r = this.ropes[i], ux = r.b.px - r.a.px, uy = r.b.py - r.a.py, dx = x1 - x0, dy = y1 - y0;
    var den = dx * uy - dy * ux; if (Math.abs(den) < 1e-9) continue;
    var t = ((r.a.px - x0) * uy - (r.a.py - y0) * ux) / den, s = ((r.a.px - x0) * dy - (r.a.py - y0) * dx) / den;
    var L = Math.hypot(ux, uy), k = this.cfg.SCREW_R / L;
    if (t >= 0 && t <= 1 && s > (r.a.wall ? 0 : k) && s < 1 - (r.b.wall ? 0 : k)) out.push({ i: i, t: t, s: s });
  }
  return out.sort(function (a, b) { return a.t - b.t; });
};

if (typeof document === 'undefined') { module.exports = { CFG: CFG, Sim: Sim, GRID: GRID, LEVEL_IDS: LEVEL_IDS }; return; }

/* ============================== GAME ====================================== */
var $ = function (id) { return document.getElementById(id); };
var PW = 800, PH = 1200;                          // khung tranh, px ảnh
var VIEW = { x0: -40, x1: 840, y0: -28, y1: 1612 };  // vùng luôn phải nhìn thấy
var FLY_STEPS = 10;                               // số step hạt bay từ băng vào hộp
var WARN = 0.75;                                  // băng đầy từ mức này thì cảnh báo
var HEX = GRID.colors.map(function (c) { return c.hex; });
/* pha màu hex với xám 'target' (0 = đen, 255 = trắng) theo tỉ lệ k */
function mixHex(hex, target, k) { return '#' + [1, 3, 5].map(function (i) { var v = parseInt(hex.substr(i, 2), 16); return (Math.round(v + (target - v) * k) + 256).toString(16).slice(1); }).join(''); }
/* kiểu vẽ hộp theo từng màu (Game.paintBox): suy từ hex nên level nào cũng dùng được. light = nền sáng, pale = gần trắng */
var LOOK = HEX.map(function (hex) {
  var c = [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16); }), light = (c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114) / 255 > 0.6, pale = Math.min(c[0], c[1], c[2]) > 200;
  return { light: light, pale: pale, rim: mixHex(hex, 255, 0.45), ink: !light ? '#ffffff' : pale ? '#2a1d5c' : mixHex(hex, 0, 0.7) };
});
var DIFF_NAMES = ['', 'Easy', 'Hard', 'Super Hard', 'Nightmare'];   // index = LEVEL.diff, màu = CSS .d1..d4
var TUTORIALS = {                                                   // key = LEVEL.tut -> [tiêu đề, nội dung]
  fuse: ['Dây tự đứt', 'Không tự cắt được dây này. Mỗi lần bạn cắt 1 dây thường, số giảm 1. Về 0 là nó tự đứt, cát đổ xuống.'],
  frame: ['Khung ghim', 'Không cắt được khung. Cắt hết dây nối vào các ốc ghim thì khung rơi, cát bên trong đổ ra.'],
  hidden: ['Hộp bí ẩn', 'Hộp "?" giấu màu. Lên đầu hàng nó mới lộ màu.'],
  lock: ['Hộp khóa', 'Hộp khóa chưa nhận cát. Làm rơi đủ số ốc ghi trên ổ khóa thì hộp mở.']
};
function saveLevel(id) { try { localStorage.setItem(LV_KEY, id); } catch (e) {} }

function hash(n) { var s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }

function Game() {
  this.sim = new Sim(CFG);
  this.acc = 0; this.alpha = 0; this.last = 0; this.time = 0; this.paused = false;
  this.timing = { sum: 0, n: 0, max: 0 };
  this.state = {};
  this.trail = []; this.parts = [];
  this.stroke = null; this.tut = null;                        // tut != null: bảng hướng dẫn đang mở, sim dừng, không cắt được
  this.selecting = false;                                     // bảng chọn level đang mở: sim dừng, không cắt được (tách khỏi paused)
  this.hintRope = this.sim.ropes.find(function (r) { return r.id === CFG.HINT_ROPE; });
  this.hintOff = !this.hintRope;
  this.nextId = LEVEL_IDS[(LEVEL_IDS.indexOf(LEVEL.id) + 1) % LEVEL_IDS.length];   // level cuối -> quay về level đầu
  this.initGL();
  this.bindUI();
  this.newGame();
  this.resize();
  if (LEVEL.tut) this.showTut(LEVEL.tut);                   // chỉ lúc mở trang, newGame() không gọi lại
}

/* ---------- luật chơi ---------- */
Game.prototype.newGame = function () {
  var sim = this.sim, self = this, i;
  sim.reset((Math.random() * 1e9) | 0 || 1);
  sim.onWake = function (i) { self.unpaint(i); };
  sim.onScrew = function (q) { self.fall.push({ m: self.screwMesh[q.id], t: 0, wait: 0.22, vx: (hash(q.px) - 0.5) * 90, vr: (hash(q.py) - 0.5) * 9 }); };
  sim.onFrame = function (f) { self.fall.push({ m: self.frameMesh[f.id], t: 0, wait: 0.3, vx: 14, vr: 0.32, frame: true }); };
  sim.onBox = function (i, b) { self.enterBox(i, b); };
  sim.onFuse = function (r) { self.snapRope(r.idx, 0.5, 0, 1, true); };
  sim.onUnlock = function (b) { self.vis[b.idx].unlock = 0.001; };
  sim.onBoxFull = function (b) { self.vis[b.idx].leave = 0; };
  this.hideTut();
  this.state = { phase: 'play', won: false, lost: false, boxes: 0, total: sim.boxes.length, cuts: 0 };
  this.stroke = null; this.trail.length = 0; this.parts.length = 0; this.flying = []; this.fall = [];
  this.endAt = 0;
  this.maskData.set(this.maskInit); this.maskTex.needsUpdate = true;
  for (i = 0; i < this.ropeFx.length; i++) this.ropeFx[i] = { cut: false, vib: 0, vt: 0 };
  sim.screws.forEach(function (q) { self.resetMesh(self.screwMesh[q.id], q.px, q.py); });
  sim.frames.forEach(function (f) { var m = self.frameMesh[f.id]; self.resetMesh(m, m.home[0], m.home[1]); m.hit = 0; });
  this.fuses.forEach(function (f) { f.shown = -1; f.pop = 0; });
  this.vis.forEach(function (v) { v.leave = -1; v.flip = 0; v.unlock = 0; v.lockShown = -1; v.mask.scale.x = v.front.scale.x = v.back.scale.x = 1; v.sealedAt = v.counted = 0; v.y = null; v.grains = []; v.shown = -1; });
  this.aDraw.fill(0); this.aSpeed.fill(0);
  for (i = 0; i < sim.n; i++) { this.aScale[i * 2] = this.aScale[i * 2 + 1] = 1; }
  this.pushGrains(); this.pushGrains();
  $('ovEnd').classList.remove('show');
  this.syncHUD();
};
/* 1 bước sim đồng bộ + cập nhật luật. Test gọi thẳng hàm này. */
Game.prototype.stepOnce = function () {
  var t0 = performance.now(), sim = this.sim, st = this.state;
  sim.step();
  var ms = performance.now() - t0, tm = this.timing;
  tm.sum += ms; tm.n++; if (ms > tm.max) tm.max = ms;
  this.stepFly();
  this.pushGrains();
  if (st.phase === 'play') { if (sim.won()) this.finish(true); else if (sim.jammed()) this.finish(false); }
};
Game.prototype.finish = function (won) {
  var st = this.state; st.phase = won ? 'won' : 'lost'; st.won = won; st.lost = !won;
  this.stroke = null;
  $('endTitle').textContent = won ? 'Đầy hết hộp rồi!' : 'Băng chuyền kẹt!';
  $('endSub').textContent = won
    ? 'Đủ ' + st.total + ' hộp, không sót hạt cát nào, với ' + st.cuts + ' nhát cắt.'
    : 'Băng đã đầy mà không hộp nào đang mở nhận được màu cát trên đó. Hãy nhìn màu các hộp trước khi cắt dây.';
  $('ovEnd').className = 'ov ' + (won ? 'win' : 'lose');
  if (won) saveLevel(this.nextId);                            // lưu ngay: đóng trang ở màn thắng vẫn qua level
  $('btnNext').style.display = won ? '' : 'none';
  $('btnNext').textContent = LEVEL.id === LEVEL_IDS[LEVEL_IDS.length - 1] ? 'Chơi lại từ đầu' : 'Level tiếp theo';
  $('btnReplay').className = won ? 'btn small' : 'btn';
  this.endAt = this.time + (won ? 1.6 : 0.6);
  if (won) this.confetti();
  this.syncHUD();
};
Game.prototype.showEnd = function () { this.endAt = 0; $('ovEnd').classList.add('show'); };

/* ---------- vuốt cắt [MOD-3] ---------- */
Game.prototype.strokeStart = function (x, y) {
  if (this.state.phase !== 'play' || this.tut || this.selecting) return;
  this.stroke = { x: x, y: y, cut: false, hit: {} };
  this.trail.length = 0; this.trail.push({ x: x, y: y, t: this.time });
};
Game.prototype.strokeTo = function (x, y) {
  var s = this.stroke; if (!s) return;
  var dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy);
  if (s.cut) {                                 // lưỡi dao đã cùn: chỉ còn vệt mờ theo tay, không cắt
    s.x = x; s.y = y; this.trail.push({ x: x, y: y, t: this.time, dull: true }); return;
  }
  if (d < 0.5) return;
  this.touchFrames(s.x, s.y, x, y);
  // hits đã xếp theo thứ tự dọc đường đi -> 1 pointermove nhảy qua nhiều dây vẫn chỉ cắt dây CẮT ĐƯỢC gặp đầu tiên;
  // dây không cắt được đứng trước nó chỉ rung + tia lửa, dao không cùn
  var hits = this.sim.ropesHit(s.x, s.y, x, y), h = null;
  for (var n = 0; n < hits.length && !h; n++) {
    if (this.sim.canCut(hits[n].i)) h = hits[n];
    else this.touchRope(hits[n].i, s.x + dx * hits[n].t, s.y + dy * hits[n].t);
  }
  if (h) {                                     // vệt sáng dừng đúng chỗ cắt, phần còn lại của đoạn là vệt cùn
    s.cut = true; this.cutRope(h.i, h.s, dx, dy);
    var hx = s.x + dx * h.t, hy = s.y + dy * h.t;
    this.trail.push({ x: hx, y: hy, t: this.time }, { x: hx, y: hy, t: this.time, dull: true }, { x: x, y: y, t: this.time, dull: true });
  } else this.trail.push({ x: x, y: y, t: this.time });
  s.x = x; s.y = y;
};
/* vuốt qua khung: không đứt, chỉ rung + lóe tia lửa ở chỗ chạm (mỗi nét 1 lần cho mỗi khung) */
Game.prototype.touchFrames = function (x0, y0, x1, y1) {
  var stk = this.stroke, self = this;
  this.sim.frames.forEach(function (f) {
    if (!f.left || stk.hit[f.id]) return;
    for (var k = 0; k < f.pts.length; k++) {
      var p = f.pts[k], q = f.pts[(k + 1) % f.pts.length], ux = q[0] - p[0], uy = q[1] - p[1], dx = x1 - x0, dy = y1 - y0, den = dx * uy - dy * ux;
      if (Math.abs(den) < 1e-9) continue;
      var t = ((p[0] - x0) * uy - (p[1] - y0) * ux) / den, u = ((p[0] - x0) * dy - (p[1] - y0) * dx) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      stk.hit[f.id] = 1; self.frameMesh[f.id].hit = 1;
      self.sparks(x0 + dx * t, y0 + dy * t);
      return;
    }
  });
};
/* vuốt qua dây không cắt được (chưa lộ / đếm ngược): rung + tia lửa, mỗi nét 1 lần cho mỗi dây. Gọi từ strokeTo */
Game.prototype.touchRope = function (i, x, y) {
  var key = 'rope' + i; if (this.stroke.hit[key]) return;
  this.stroke.hit[key] = 1; this.ropeFx[i].vib = 5; this.ropeFx[i].vt = 0;
  this.sparks(x, y);
};
/* chùm tia lửa "không đứt được" tại (x,y) px ảnh */
Game.prototype.sparks = function (x, y) {
  for (var a = 0; a < 9; a++) { var an = Math.random() * 6.283, sp = 90 + Math.random() * 200;
    this.parts.push({ x: x, y: y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, g: 300, life: 0.3, age: 0, w: 11, h: 11, rot: 0, vr: 0, c: [1, 0.9, 0.55], round: 1 }); }
};
Game.prototype.strokeEnd = function () { this.stroke = null; };
Game.prototype.cutRope = function (i, s, dx, dy) {
  var sim = this.sim;
  if (!sim.cut(i)) return;
  this.state.cuts++;
  this.hintOff = true;
  this.snapRope(i, s, dx, dy);
  this.syncHUD();
};
/* phần hình của 1 dây vừa đứt (do cắt, hoặc do đếm về 0 = boom) */
Game.prototype.snapRope = function (i, s, dx, dy, boom) {
  var sim = this.sim, r = sim.ropes[i], fx = this.ropeFx[i], d = Math.hypot(dx, dy) || 1;
  fx.cut = true; fx.age = 0; fx.halves = [];
  var cx = r.a.px + (r.b.px - r.a.px) * s, cy = r.a.py + (r.b.py - r.a.py) * s, L = Math.hypot(r.b.px - r.a.px, r.b.py - r.a.py);
  for (var h = 0; h < 2; h++) {
    var e = h ? r.b : r.a, len = L * (h ? 1 - s : s), pts = [];
    var ux = (cx - e.px) / (len || 1), uy = (cy - e.py) / (len || 1);
    for (var k = 0; k < 9; k++) {
      var f = k / 8, X = e.px + ux * len * f, Y = e.py + uy * len * f;
      // vận tốc đầu: giật về phía ốc + hất theo hướng dao
      var vx = (-ux * 620 + dx / d * 260) * f * f, vy = (-uy * 620 + dy / d * 260 - 180) * f * f;
      pts.push({ x: X, y: Y, ox: X - vx / 60, oy: Y - vy / 60 });
    }
    fx.halves.push({ root: e.wall ? null : this.screwMesh[e.id], pts: pts, seg: len / 8, u0: h ? L : 0, dir: h ? -1 : 1 });
  }
  // dây lân cận rung
  for (var j = 0; j < sim.ropes.length; j++) {
    var q = sim.ropes[j];
    if (sim.live[j] && (q.a === r.a || q.b === r.a || q.a === r.b || q.b === r.b)) { this.ropeFx[j].vib = 5; this.ropeFx[j].vt = 0; }
  }
  if (boom) for (k = 0; k < 34; k++) {
    an = Math.random() * 6.283; sp = 140 + Math.random() * 420;
    this.parts.push({ x: cx, y: cy, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, g: 200, drag: 3, life: 0.35 + Math.random() * 0.4, age: 0, w: k % 2 ? 20 : 11, h: k % 2 ? 20 : 11, rot: an, vr: 5, c: k % 3 ? [1, 0.55, 0.15] : [1, 0.95, 0.6], round: 1 });
  }
  for (k = 0; k < 14; k++) {
    var an = Math.random() * 6.283, sp = 60 + Math.random() * 240;
    this.parts.push({ x: cx, y: cy, vx: Math.cos(an) * sp + dx / d * 120, vy: Math.sin(an) * sp - 60, g: 700, life: 0.35 + Math.random() * 0.3, age: 0,
      w: 2 + Math.random() * 2, h: 7 + Math.random() * 6, rot: an, vr: 8 - Math.random() * 16, c: k % 3 ? [0.96, 0.87, 0.7] : [0.62, 0.41, 0.2], round: 0 });
  }
};

/* ---------- hộp: hạt rời băng bay vào đúng chỗ của nó trong hộp ---------- */
Game.prototype.enterBox = function (i, b) {
  var X = CFG.BOX, k = b.got - 1, v = this.vis[b.idx], w = X.w - 26, h = X.h - 38, sc = Math.min(1.7, Math.sqrt(w * h * 1.55 / (b.cap * 156)));
  v.grains.push(i);
  this.flying.push({ i: i, n: 0, sc: sc, x0: this.sim.x[i] * this.sim.S, y0: PH - this.sim.y[i] * this.sim.S,
    x1: X.x[b.col] - w / 2 + 4 + hash(k + 0.5) * (w - 8), y1: X.y + 6 + h - (k + hash(k + 0.2) * 4) / b.cap * (h - 5), d: FLY_STEPS + (hash(i + 0.3) * 5 | 0) });
};
Game.prototype.stepFly = function () {
  var F = this.flying, S = this.sim, m = 0;
  for (var a = 0; a < F.length; a++) {
    var f = F[a], t = ++f.n / f.d; if (t > 1) t = 1;
    S.ox[f.i] = S.x[f.i]; S.oy[f.i] = S.y[f.i];
    S.x[f.i] = (f.x0 + (f.x1 - f.x0) * Math.min(1, t * 1.5)) / S.S;
    S.y[f.i] = (PH - (f.y0 + (f.y1 - f.y0) * t * t + 14 * Math.sin(t * 6.283))) / S.S;
    this.aScale[f.i * 2] = this.aScale[f.i * 2 + 1];
    this.aScale[f.i * 2 + 1] = 1 + (f.sc - 1) * t;
    if (f.n <= f.d + 1) F[m++] = f; else { S.ox[f.i] = S.x[f.i]; S.oy[f.i] = S.y[f.i]; }
  }
  F.length = m;
};
/* vị trí / hình của 16 hộp mỗi frame. Hộp chờ thò mép dưới có ghi sức chứa; hộp đầy đậy nắp, nhún rồi bay lên ô tiến độ */
Game.prototype.drawBoxes = function (dt) {
  var self = this, X = CFG.BOX, sim = this.sim, hud = $('boxBox').getBoundingClientRect(), cv = $('cv').getBoundingClientRect();
  var gx = (hud.left + hud.width / 2 - cv.left - this.offX) / this.scale, gy = (hud.top + hud.height / 2 - cv.top - this.offY) / this.scale;
  sim.boxes.forEach(function (b) {
    var v = self.vis[b.idx], col = sim.cols[b.col], q = b.row - col.head, cx = X.x[b.col], cy = X.y + X.h / 2;
    if (v.leave >= 0) {                                         // đậy nắp -> bay đi
      v.leave += dt; var t = v.leave;
      if (!v.sealedAt && t > 0.42) { v.sealedAt = 1; v.grains.forEach(function (i) { self.aDraw[i] = 0; }); self.sparkle(cx, X.y + 20, b.type); }
      if (!v.counted && t > 1.25) { v.counted = 1; self.state.boxes++; self.syncHUD(1); }
      v.mask.visible = v.lock.visible = false; v.back.visible = v.front.visible = t < 0.42; v.wait.visible = false; v.seal.visible = t < 1.25;
      var lid = Math.min(1, Math.max(0, (t - 0.18) / 0.24)), e = Math.max(0, (t - 0.55) / 0.7); e = e * e * (3 - 2 * e); if (e > 1) e = 1;
      var pop = 1 + 0.13 * Math.sin(Math.min(1, Math.max(0, (t - 0.38) / 0.2)) * Math.PI), z = pop * (1 - 0.72 * e);
      if (t < 0.42) { v.seal.visible = lid > 0; v.seal.material.opacity = lid; v.seal.position.set(cx, -(cy - 46 * (1 - lid)), 0); v.seal.scale.set(1, 1, 1); }
      else { v.seal.material.opacity = e > 0.85 ? (1 - e) / 0.15 : 1; v.seal.position.set(cx + (gx - cx) * e, -(cy + (gy - cy) * e - 60 * Math.sin(e * Math.PI)), 0); v.seal.scale.set(z, z, 1); v.seal.rotation.z = Math.sin(e * Math.PI) * 0.25; }
      return;
    }
    if (q < 0) { v.mask.visible = v.lock.visible = false; v.back.visible = v.front.visible = v.wait.visible = v.seal.visible = false; return; }
    if (q !== 0 || sim.secret(b)) v.flip = 0;
    var ty = cy + q * X.peek - (q ? 1 : 0); if (v.y === null) v.y = ty; else v.y += (ty - v.y) * (1 - Math.exp(-14 * dt)); if (Math.abs(ty - v.y) < 0.4) v.y = ty;
    var here = q === 0 && v.y === ty && !col.close, lock = sim.locked(b), open = here && !lock, z = 1;
    if (b.hidden && v.flip < 1) {                               // hộp "?": tới đầu cột mới lật, nửa đầu còn là "?", nửa sau mới lộ màu
      if (here) v.flip = Math.min(1, v.flip + dt / 0.45);
      if (v.flip < 0.5) open = false;
      z = Math.max(0.02, Math.abs(Math.cos(v.flip * Math.PI)));
    }
    var mask = b.hidden && v.flip < 0.5;
    v.mask.visible = mask; v.mask.scale.x = v.back.scale.x = v.front.scale.x = z;
    v.back.visible = v.front.visible = open; v.wait.visible = !open && !mask && !lock; v.seal.visible = false;
    [v.back, v.front, v.wait, v.mask, v.lock].forEach(function (m) { m.position.set(cx, -v.y, 0); });
    if (v.unlock > 0 && v.unlock < 1) {                         // vừa đủ ốc: ổ khóa phóng to rồi tan
      if (v.unlock === 0.001) { self.sparkle(cx, v.y, b.type); self.paintBox(v.lock.material.map.image, b, 'lock'); v.lock.material.map.needsUpdate = true; }
      v.unlock = Math.min(1, v.unlock + dt / 0.5); v.lock.visible = v.unlock < 1; v.lock.material.opacity = 1 - v.unlock; v.lock.scale.setScalar(1 + 0.35 * v.unlock); v.lock.renderOrder = 12;
    } else {
      v.lock.visible = lock; v.lock.material.opacity = 1; v.lock.scale.setScalar(1); v.lock.renderOrder = here ? 6.6 : v.lock.order;
      var need = b.lock - sim.dropped;
      if (lock && v.lockShown !== need) { v.lockShown = need; self.paintBox(v.lock.material.map.image, b, 'lock'); v.lock.material.map.needsUpdate = true; }
    }
    if (open && v.shown !== b.got) { v.shown = b.got; self.paintBox(v.front.material.map.image, b, 'front'); v.front.material.map.needsUpdate = true; }
  });
};
Game.prototype.sparkle = function (x, y, t) {
  var c = new THREE.Color(HEX[t]);
  for (var k = 0; k < 22; k++) { var a = -Math.PI * Math.random(), sp = 120 + Math.random() * 320;
    this.parts.push({ x: x + (Math.random() - 0.5) * 120, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 700, life: 0.4 + Math.random() * 0.3, age: 0, w: k % 3 ? 9 : 14, h: k % 3 ? 9 : 14, rot: a, vr: 6, c: k % 3 ? [c.r * 0.8 + 0.2, c.g * 0.8 + 0.2, c.b * 0.8 + 0.2] : [1, 0.93, 0.6], round: k % 3 ? 0 : 1 }); }
};
/* 6 kiểu hình: 'mask' hộp ẩn (giống hệt nhau, không màu không số) | 'lock' hộp khóa + số ốc còn thiếu | 'wait' hộp chờ | 'back' lòng hộp | 'front' kính + thanh số | 'seal' hộp đã đậy nắp */
Game.prototype.paintBox = function (cv, b, kind) {
  var X = CFG.BOX, w = X.w, h = X.h, g = cv.getContext('2d'), c = HEX[b.type], look = LOOK[b.type], rim = look.rim, ink = look.ink;
  g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w + 12, h + 12); g.translate(6, 6);
  function rr(x, y, W, H, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + W, y, x + W, y + H, r); g.arcTo(x + W, y + H, x, y + H, r); g.arcTo(x, y + H, x, y, r); g.arcTo(x, y, x + W, y, r); g.closePath(); }
  function num(txt) { g.font = '800 22px "Segoe UI",Roboto,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink; g.fillText(txt, w / 2, h - 15); }
  if (kind === 'back') { rr(2, 2, w - 4, h - 4, 12); g.fillStyle = look.pale ? '#3d3778' : '#8682bd'; g.fill(); g.globalAlpha = 0.25; g.fillStyle = c; g.fill(); g.globalAlpha = 1; return; }
  if (kind === 'front') {
    g.fillStyle = c; g.beginPath(); g.moveTo(3, h - 30); g.lineTo(w - 3, h - 30); g.lineTo(w - 3, h - 14); g.arcTo(w - 3, h - 3, w - 14, h - 3, 11); g.lineTo(14, h - 3); g.arcTo(3, h - 3, 3, h - 14, 11); g.closePath(); g.fill();
    g.globalAlpha = 0.28; g.fillStyle = look.pale ? '#8f86c9' : '#fff'; g.fillRect(6, h - 30, (w - 12) * b.got / b.cap, 27); g.globalAlpha = 1;
    g.fillStyle = 'rgba(255,255,255,.16)'; rr(9, 8, 10, h - 46, 5); g.fill();
    rr(3, 3, w - 6, h - 6, 12); g.lineWidth = 7; g.strokeStyle = c; g.stroke(); rr(1, 1, w - 2, h - 2, 13); g.lineWidth = 2.5; g.strokeStyle = rim; g.stroke();
    num(b.got + '/' + b.cap); return;
  }
  if (kind === 'mask') { c = '#8b93a3'; rim = '#e8ecf4'; ink = '#ffffff'; }
  rr(1, 1, w - 2, h - 2, 13); g.fillStyle = c; g.fill();
  var q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,255,255,.18)'); q.addColorStop(1, 'rgba(0,0,30,.16)'); g.fillStyle = q; g.fill();
  g.lineWidth = 2.5; g.strokeStyle = rim; g.stroke();
  if (kind === 'wait') { num('' + b.cap); return; }
  if (kind === 'mask') { g.fillStyle = 'rgba(30,34,60,.35)'; g.fillRect(4, h - 31, w - 8, 27); num('?'); g.font = '800 50px "Segoe UI",Roboto,Arial,sans-serif'; g.fillText('?', w / 2, 36); return; }
  if (kind === 'lock') {                                        // dải dưới (phần thò ra khi xếp hàng): ổ khóa nhỏ + số ốc | sức chứa
    var pad = function (x, y, k) { g.save(); g.translate(x, y); g.scale(k, k); g.lineWidth = 3.6; g.strokeStyle = look.light ? '#5b6480' : '#e9edf5'; g.beginPath(); g.arc(0, -4, 5.5, Math.PI, 0); g.lineTo(5.5, 0); g.moveTo(-5.5, -4); g.lineTo(-5.5, 0); g.stroke(); rr(-9, -1, 18, 14, 3); g.fillStyle = '#f2b632'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = '#5a3a06'; g.stroke(); g.fillStyle = '#5a3a06'; g.beginPath(); g.arc(0, 5, 2.3, 0, 7); g.fill(); g.restore(); };
    var n = Math.max(0, b.lock - this.sim.dropped);
    g.lineWidth = 7; g.strokeStyle = 'rgba(12,10,40,.55)'; g.beginPath(); g.moveTo(6, 8); g.lineTo(w - 6, h - 36); g.moveTo(w - 6, 8); g.lineTo(6, h - 36); g.stroke();
    g.lineWidth = 3; g.strokeStyle = '#c9d0de'; g.setLineDash([7, 4]); g.stroke(); g.setLineDash([]);
    pad(w / 2, 30, 2.1);
    g.fillStyle = '#17123f'; rr(4, h - 31, 96, 27, 9); g.fill(); pad(18, h - 21, 1);
    g.save(); g.translate(82, h - 17.5); g.fillStyle = '#cfd7e4'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill(); g.fillStyle = '#2b3145'; g.fillRect(-5.5, -1.4, 11, 2.8); g.fillRect(-1.4, -5.5, 2.8, 11); g.restore();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 23px "Segoe UI",Roboto,Arial,sans-serif'; g.fillStyle = '#ffe27a'; g.fillText(n, 49, h - 16);
    g.font = '800 20px "Segoe UI",Roboto,Arial,sans-serif'; g.fillStyle = ink; g.fillText(b.cap, w - 38, h - 16); return;
  }
  rr(-4, -4, w + 8, 24, 9); g.fillStyle = c; g.fill(); g.fillStyle = 'rgba(255,255,255,.22)'; g.fill(); g.lineWidth = 2.5; g.stroke();
  g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = ink; g.beginPath(); g.moveTo(w / 2 - 20, 58); g.lineTo(w / 2 - 5, 73); g.lineTo(w / 2 + 23, 42); g.stroke();
};

/* ---------- [ADD-6] dây đếm ngược: thẻ số giữa dây, còn 1-2 thì đỏ, đập và tóe lửa ---------- */
Game.prototype.drawFuses = function (dt) {
  var self = this, sim = this.sim;
  this.fuses.forEach(function (f) {
    var r = f.rope, m = f.mesh, live = !!sim.live[r.idx]; m.visible = live; if (!live) return;
    var n = sim.fuseLeft(r), hot = n <= 2;
    if (f.shown !== n) { if (f.shown > n) f.pop = 1; f.shown = n; self.paintFuse(m.material.map.image, n, hot); m.material.map.needsUpdate = true; }
    f.pop = f.pop > 0.02 ? f.pop * Math.exp(-7 * dt) : 0;
    m.scale.setScalar(1 + 0.35 * f.pop + (hot ? 0.13 * (1 + Math.sin(self.time * 11)) : 0));
    if (hot && dt && Math.random() < dt * 22) { var a = Math.random() * 6.283; self.parts.push({ x: m.position.x, y: -m.position.y, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130 - 60, g: 380, life: 0.4, age: 0, w: 11, h: 11, rot: 0, vr: 0, c: [1, 0.75, 0.3], round: 1 }); }
  });
};
Game.prototype.paintFuse = function (cv, n, hot) {
  var g = cv.getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 60, 60); g.translate(30, 30);
  g.shadowColor = 'rgba(8,0,30,.8)'; g.shadowBlur = 8; g.shadowOffsetY = 4; g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fillStyle = '#ffffff'; g.fill(); g.shadowColor = 'transparent';
  g.beginPath(); g.arc(0, 0, 18.5, 0, 7); g.fillStyle = hot ? '#d81f2a' : '#1d1b26'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = hot ? '#ffd34d' : '#e8412f'; g.stroke();
  g.font = '800 ' + (n > 9 ? 22 : 26) + 'px "Segoe UI",Roboto,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(n, 0, 1.5);
};

/* ---------- ốc và khung rơi: rung nhẹ, rơi xoay, mờ dần ---------- */
Game.prototype.resetMesh = function (m, x, y) { m.position.set(x, -y, 0); m.rotation.z = 0; m.material.opacity = 1; m.visible = true; m.renderOrder = m.order; m.home = [x, y]; };
Game.prototype.drawFall = function (dt) {
  var F = this.fall, n = 0, self = this;
  for (var a = 0; a < F.length; a++) {
    var f = F[a], m = f.m; f.t += dt; var t = f.t - f.wait, h = m.home;
    if (t < 0) { m.position.x = h[0] + Math.sin(f.t * 85) * 3; F[n++] = f; continue; }
    m.renderOrder = 9 + m.order * 0.01;
    m.position.set(h[0] + f.vx * t, -(h[1] - 60 * t + 750 * t * t), 0); m.rotation.z = f.vr * t;
    m.material.opacity = Math.max(0, Math.min(1, 1 - (t - 0.3) / 0.6));
    if (t < 0.9) F[n++] = f; else m.visible = false;
  }
  F.length = n;
  this.sim.frames.forEach(function (f) {
    var m = self.frameMesh[f.id]; if (!f.left) return;
    m.hit = m.hit > 0.02 ? m.hit * Math.exp(-7 * dt) : 0;
    m.position.x = m.home[0] + Math.sin(self.time * 95) * 4 * m.hit; m.material.uniforms.glow.value = m.hit;
  });
};

/* ---------- đồng bộ sang GPU ---------- */
Game.prototype.unpaint = function (i) {
  for (var a = this.ownStart[i], e = this.ownStart[i + 1]; a < e; a++) this.maskData[this.ownList[a] * 4] = 0;
  this.maskTex.needsUpdate = true; this.aDraw[i] = 1;
};
Game.prototype.pushGrains = function () {
  var s = this.sim, n = s.n, P = this.aPos, V = this.aSpeed, S = s.S;
  for (var i = 0, o = 0; i < n; i++, o += 4) {
    P[o] = s.ox[i] * S; P[o + 1] = s.oy[i] * S - PH; P[o + 2] = s.x[i] * S; P[o + 3] = s.y[i] * S - PH;
    var v = s.st[i] === ACTIVE ? Math.min(1, Math.sqrt(s.vx[i] * s.vx[i] + s.vy[i] * s.vy[i]) / 14) : 0;
    V[i] += (v - V[i]) * 0.5;
  }
  for (var k = 0; k < this.gAttr.length; k++) this.gAttr[k].needsUpdate = true;
};

/* ---------- three.js ---------- */
var GLSL_GRAIN = [
  'float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}',
  'float Hash13(vec3 p3){p3=fract(p3*.1031);p3+=dot(p3,p3.zyx+31.32);return fract((p3.x+p3.y)*p3.z);}',
  'float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}'].join('\n');

Game.prototype.initGL = function () {
  var self = this, sim = this.sim, n = sim.n, i, k;
  var R = this.renderer = new THREE.WebGLRenderer({ canvas: $('cv'), antialias: true, alpha: false, powerPreference: 'high-performance' });
  R.setClearColor(0x2a2466, 1); R.autoClear = true;
  this.scene = new THREE.Scene();
  this.cam = new THREE.OrthographicCamera(0, 1, 0, -1, -100, 100);
  var add = function (o, order) { o.frustumCulled = false; o.renderOrder = order; self.scene.add(o); return o; };
  var flat = { depthTest: false, depthWrite: false, transparent: true };

  // ảnh tranh
  var tex = this.picTex = new THREE.Texture();
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  var img = new Image();
  img.onload = function () {
    // hạ về đúng 800x1200, tránh phụ thuộc cỡ file gốc
    tex.image = img; tex.needsUpdate = true; self.picReady = true;
  };
  img.src = GRID.tex;

  // mặt nạ phần tranh còn nguyên: mỗi texel thuộc về ô cát gần nhất
  var MW = sim.GW * 4, MH = sim.GH * 4, own = new Int32Array(MW * MH), cnt = new Int32Array(n + 1);
  for (var my = 0; my < MH; my++) for (var mx = 0; mx < MW; mx++) {
    var fx = (mx + 0.5) / 4, fy = (my + 0.5) / 4, gx = fx | 0, gy = fy | 0, b = sim.cellP[gy * sim.GW + gx];
    if (b < 0) {
      var bd = 1e9;
      for (var y = Math.max(0, gy - 4); y <= Math.min(sim.GH - 1, gy + 4); y++) for (var x = Math.max(0, gx - 4); x <= Math.min(sim.GW - 1, gx + 4); x++) {
        var p = sim.cellP[y * sim.GW + x]; if (p < 0) continue;
        var d = (x + 0.5 - fx) * (x + 0.5 - fx) + (y + 0.5 - fy) * (y + 0.5 - fy); if (d < bd) { bd = d; b = p; }
      }
    }
    own[my * MW + mx] = b; if (b >= 0) cnt[b + 1]++;
  }
  for (i = 0; i < n; i++) cnt[i + 1] += cnt[i];
  this.ownStart = cnt; this.ownList = new Int32Array(MW * MH);
  var cur = cnt.slice(); this.maskInit = new Uint8Array(MW * MH * 4);
  for (i = 0; i < own.length; i++) if (own[i] >= 0) { this.ownList[cur[own[i]]++] = i; this.maskInit[i * 4] = 255; }
  this.maskData = this.maskInit.slice();
  this.maskTex = new THREE.DataTexture(this.maskData, MW, MH, THREE.RGBAFormat);
  this.maskTex.minFilter = this.maskTex.magFilter = THREE.LinearFilter; this.maskTex.needsUpdate = true;

  // lớp tĩnh vẽ bằng canvas 2D
  function layer(order) {
    var cv = document.createElement('canvas'), t = new THREE.CanvasTexture(cv);
    t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.premultiplyAlpha = true;
    var m = new THREE.MeshBasicMaterial({ map: t, transparent: order > 0, depthTest: false, depthWrite: false, premultipliedAlpha: true });
    return { cv: cv, tex: t, mesh: add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m), order) };
  }
  this.back = layer(0); this.front = layer(8);

  // tranh nguyên
  var pg = new THREE.PlaneGeometry(PW, PH); pg.translate(PW / 2, -PH / 2, 0);
  this.picMat = new THREE.ShaderMaterial(Object.assign({
    uniforms: { map: { value: tex }, mask: { value: this.maskTex } },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'precision highp float;varying vec2 u;uniform sampler2D map,mask;\n' + GLSL_GRAIN + `
      float sand(vec2 p){                  // hạt li ti: ô Worley, mỗi hạt 1 độ sáng + khối nhẹ
        vec2 g=floor(p),f=p-g;float b=9.,s=0.;
        for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){
          vec2 o=vec2(float(i),float(j));float h=h21(g+o);
          vec2 d=o+.5+(vec2(h,fract(h*57.3))-.5)*.9-f;float l=dot(d,d);
          if(l<b){b=l;s=(fract(h*91.7)-.5)*.17+dot(d,vec2(.55,-.8))*.13;}
        }
        return s-.10*smoothstep(.12,.6,b);
      }
      void main(){
        vec2 px=vec2(u.x*800.,u.y*1200.);
        float h=h21(floor(px/3.));
        float m=texture2D(mask,vec2(u.x,1.-u.y)+(vec2(h,fract(h*9.))-.5)*vec2(.006,.004)).r;
        if(m<.5)discard;
        vec3 c=texture2D(map,u).rgb;
        c=c*(1.035+sand(px/4.6))+.022;
        gl_FragColor=vec4(c,1.);
      }` }, flat));
  add(new THREE.Mesh(pg, this.picMat), 1);

  // hạt: 1 instance/hạt; lớp nền (1 đĩa to) + 5 hạt con; màu = màu hộp nhận hạt đó, pha chút màu tranh
  this.aPos = new Float32Array(n * 4); this.aScale = new Float32Array(n * 2).fill(1);
  this.aDraw = new Float32Array(n); this.aSpeed = new Float32Array(n);
  var home = new Float32Array(n * 3), tint = new Float32Array(n * 3), pal = HEX.map(function (h) { return new THREE.Color(h); });
  for (i = 0; i < n; i++) pal[sim.type[i]].toArray(tint, i * 3);
  for (i = 0; i < n; i++) { home[i * 3] = sim.hx[i] * sim.S; home[i * 3 + 1] = sim.hy[i] * sim.S - PH; home[i * 3 + 2] = i; }
  var A = function (arr, sz, dyn) { var a = new THREE.InstancedBufferAttribute(arr, sz); if (dyn) a.setUsage(THREE.DynamicDrawUsage); return a; };
  var at = { home: A(home, 3), tint: A(tint, 3), pos: A(this.aPos, 4, 1), scl: A(this.aScale, 2, 1), draw: A(this.aDraw, 1, 1), spd: A(this.aSpeed, 1, 1) };
  this.gAttr = [at.pos, at.scl, at.draw, at.spd];
  this.gU = { map: { value: tex }, al: { value: 0 }, time: { value: 0 } };
  var r = sim.cfg.R * sim.S;
  var sub = [[0, 0]]; for (k = 0; k < 5; k++) sub.push([Math.cos(k * 1.2566 + 0.5) * 0.62, Math.sin(k * 1.2566 + 0.5) * 0.62]);
  function cluster(from, to) {
    var g = new THREE.InstancedBufferGeometry(), v = [], ix = [], c = 0;
    for (var s = from; s < to; s++) {
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { v.push(q[0], q[1], s); });
      ix.push(c, c + 1, c + 2, c, c + 2, c + 3); c += 4;
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    for (var nm in at) g.setAttribute(nm, at[nm]);
    g.instanceCount = n; return g;
  }
  var vs = 'attribute vec3 home,tint;attribute vec4 pos;attribute vec2 scl;attribute float draw,spd;uniform float al,time;uniform sampler2D map;' +
    'varying vec2 q;varying vec3 col;varying vec4 hh;\n' + GLSL_GRAIN + `
    const float R=` + r.toFixed(4) + `;
    void main(){
      if(draw<.5){gl_Position=vec4(2.,2.,2.,1.);return;}
      float s=position.z,a=h11(home.z+.37)*6.2831,big=step(s,.5);
      vec2 o=vec2(0.);
      if(big<.5){float an=(s-1.)*1.2566+(a+h11(home.z*.9+s*4.7))*1.6;o=vec2(cos(an),sin(an))*R*(.25+.75*sqrt(h11(home.z*1.7+s*3.1)));}
      float sc=mix(scl.x,scl.y,al);
      o*=1.+spd*vec2(.9,1.7);                        // đang rơi: tơi ra thành hạt nhỏ
      float rad=mix(R*(.36+.22*h11(home.z*2.3+s))*(1.-.12*spd),R*1.16*(1.-spd*.75),big);
      vec2 c=mix(pos.xy,pos.zw,al)+o*sc;
      vec2 uvp=(home.xy+o)/vec2(800.,1200.)+vec2(0.,1.);
      col=mix(tint,texture2D(map,clamp(uvp,.002,.998)).rgb,.12)*mix(1.,.86,big);   // hạt mang màu hộp nhận nó, pixel viền răng cưa không lộ màu lạ
      q=position.xy;
      // jitter theo grain-instanced-3d.effect của repo; seed = id hạt (cố định) thay vì vị trí để hạt đứng yên không nhấp nháy
      vec3 sd=vec3(home.z,s*7.3,1.7);
      float h1=Hash13(sd),h2=Hash13(sd+17.),h3=Hash13(sd+43.);
      float tw=step(h2,.2)*(1.-big);                                      // glintChance .2
      tw*=max(step(.35,fract(h3*7.+time*(2.+3.*h1)))*spd,.22*step(h2,.07)); // rơi thì lấp lánh, nằm yên chỉ còn ít hạt sáng
      hh=vec4((vec2(h1,h3)*2.-1.)*.15,1.+(h3*2.-1.)*.15,tw);              // grainTilt .15, brightJitter .15
      gl_Position=projectionMatrix*modelViewMatrix*vec4(c+position.xy*rad*sc,0.,1.);
    }`;
  var fs = `precision highp float;varying vec2 q;varying vec3 col;varying vec4 hh;
    void main(){
      float r2=dot(q,q);if(r2>1.)discard;
      // công thức fragment gốc của grain-instanced-3d.effect. colorBrightness 1.5 -> 1.02 để khớp màu với phần tranh chưa sập
      vec3 N=normalize(vec3(q+hh.xy,sqrt(clamp(1.-r2,0.,1.))));
      vec3 L=normalize(vec3(-.5,.7,.6)),V=vec3(0.,0.,1.);
      float ndl=dot(N,L)*.5+.5,diff=ndl*ndl;
      float lit=clamp(.386+diff,0.,1.)*hh.z;
      float spec=pow(clamp(dot(N,normalize(L+V)),0.,1.),24.)*.528*hh.w;
      vec3 c=col*1.02*lit+spec+.02;
      gl_FragColor=vec4(c,1.);
    }`;
  var gm = new THREE.ShaderMaterial(Object.assign({ uniforms: this.gU, vertexShader: vs, fragmentShader: fs }, flat));
  add(new THREE.Mesh(cluster(0, 1), gm), 2);
  add(new THREE.Mesh(cluster(1, 6), gm), 3);

  // dây: 1 buffer cho mọi dải; bóng đổ dùng chung geometry
  this.ropeFx = sim.ropes.map(function () { return {}; });
  this.ropeStrip = new Strip(sim.ropes.length * 20);
  var ropeVS = 'attribute vec3 uva;varying vec3 u;uniform vec2 off;void main(){u=uva;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy+off,0.,1.);}';
  add(new THREE.Mesh(this.ropeStrip.geo, new THREE.ShaderMaterial(Object.assign({
    uniforms: { off: { value: new THREE.Vector2(4, -8) } }, vertexShader: ropeVS,
    fragmentShader: 'precision highp float;varying vec3 u;void main(){float e=1.-abs(u.y);gl_FragColor=vec4(.05,.02,.12,smoothstep(0.,.75,e)*.55*u.z);}' }, flat))), 4);
  add(new THREE.Mesh(this.ropeStrip.geo, new THREE.ShaderMaterial(Object.assign({
    uniforms: { off: { value: new THREE.Vector2(0, 0) } }, vertexShader: ropeVS,
    fragmentShader: `precision highp float;varying vec3 u;
    void main(){
      float v=u.y*1.18,a=abs(v);if(a>1.)discard;
      float bend=asin(clamp(v,-1.,1.))*4.2;
      float s=(u.x+bend)/11.,id=mod(floor(s),2.),f=fract(s);
      float strand=sin(f*3.14159);
      vec3 c=mix(vec3(.98,.90,.73),vec3(.74,.50,.27),id);
      c*=.52+.60*pow(strand,.55);
      c*=.62+.46*sqrt(max(0.,1.-v*v))+.16*v;
      c+=vec3(.22)*smoothstep(.30,.0,abs(v-.38))*strand;
      c=mix(c,vec3(.20,.10,.05),smoothstep(.78,.95,a));
      gl_FragColor=vec4(c,u.z);
    }` }, flat))), 5);

  // viền sáng quanh dây cắt được: dải riêng rộng hơn dây, nằm trên bóng (4) dưới thân dây (5); u.z = độ hiện 0..1
  this.glowStrip = new Strip(sim.ropes.length * 11);
  add(new THREE.Mesh(this.glowStrip.geo, new THREE.ShaderMaterial(Object.assign({
    uniforms: { off: { value: new THREE.Vector2(0, 0) } }, vertexShader: ropeVS,
    fragmentShader: 'precision highp float;varying vec3 u;void main(){float a=abs(u.y);vec3 c=mix(vec3(.10,.92,1.),vec3(.92,1.,1.),smoothstep(.62,.40,a));gl_FragColor=vec4(c,(1.-smoothstep(.55,1.,a))*u.z);}' }, flat))), 4.5);

  // dây đếm ngược: dải riêng, sọc đỏ đen, lõi cháy chạy dọc dây; u.z > 1 = sắp nổ
  this.fuseStrip = new Strip(this.sim.ropes.length * 6);
  add(new THREE.Mesh(this.fuseStrip.geo, new THREE.ShaderMaterial(Object.assign({
    uniforms: { off: { value: new THREE.Vector2(4, -8) } }, vertexShader: ropeVS,
    fragmentShader: 'precision highp float;varying vec3 u;void main(){float e=1.-abs(u.y);gl_FragColor=vec4(.05,.02,.12,smoothstep(0.,.75,e)*.55*min(1.,u.z));}' }, flat))), 4);
  this.fuseU = { off: { value: new THREE.Vector2(0, 0) }, time: { value: 0 } };
  add(new THREE.Mesh(this.fuseStrip.geo, new THREE.ShaderMaterial(Object.assign({
    uniforms: this.fuseU, vertexShader: ropeVS,
    fragmentShader: `precision highp float;varying vec3 u;uniform float time;
    void main(){
      float a=abs(u.y),hot=step(1.5,u.z);if(a>.98)discard;
      float s=step(.5,fract((u.x+u.y*7.)/22.));
      vec3 c=mix(vec3(.10,.08,.12),vec3(.90,.16,.13),s);
      c*=.55+.6*sqrt(1.-a*a);
      float run=pow(.5+.5*sin(u.x*.05-time*(3.+7.*hot)),6.);
      c+=vec3(1.,.62,.18)*smoothstep(.42,.0,a)*(.18+run*(.55+.5*hot));
      c=mix(c,vec3(1.,.93,.80),smoothstep(.76,.84,a)*.9);
      gl_FragColor=vec4(c,min(1.,u.z));
    }` }, flat))), 5);

  // vệt dao
  this.trailStrip = new Strip(64);
  add(new THREE.Mesh(this.trailStrip.geo, new THREE.ShaderMaterial(Object.assign({
    uniforms: { off: { value: new THREE.Vector2(0, 0) } }, vertexShader: ropeVS,
    fragmentShader: `precision highp float;varying vec3 u;
    void main(){float a=abs(u.y);vec3 g=vec3(.25,.75,1.);
      float core=smoothstep(.5,.3,a);
      gl_FragColor=vec4(mix(g,vec3(1.),core),(core+.6*(1.-a)*(1.-core))*u.z);}` }, flat))), 10);

  // ốc, khung, hộp: mỗi cái 1 tấm phẳng có texture canvas riêng (nét gấp đôi px ảnh)
  function sprite(w, h, order, cv, mat) {
    var t = new THREE.CanvasTexture(cv); t.minFilter = THREE.LinearMipmapLinearFilter; t.premultiplyAlpha = !!mat; t.anisotropy = 4;
    var m = add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat ? mat(t) : new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true })), order);
    m.order = order; return m;
  }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; return c; }
  this.screwMesh = {}; this.frameMesh = {};
  sim.screws.forEach(function (q, j) { var c = canvas(56, 56); drawScrew(c.getContext('2d'), j); self.screwMesh[q.id] = sprite(56, 56, 7, c); });
  sim.frames.forEach(function (f, j) {
    var xs = f.pts.map(function (p) { return p[0]; }), ys = f.pts.map(function (p) { return p[1]; }), pad = 24;
    var x0 = Math.min.apply(0, xs) - pad, y0 = Math.min.apply(0, ys) - pad, w = Math.max.apply(0, xs) + pad - x0, h = Math.max.apply(0, ys) + pad - y0, c = canvas(w, h);
    drawFrame(c.getContext('2d'), f.pts, x0, y0);
    var m = self.frameMesh[f.id] = sprite(w, h, 6 - j * 0.1, c, function (t) {        // lóe sáng khi bị vuốt trúng
      var k = new THREE.ShaderMaterial(Object.assign({ uniforms: { map: { value: t }, glow: { value: 0 }, op: { value: 1 } },
        vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'precision highp float;varying vec2 u;uniform sampler2D map;uniform float glow,op;void main(){vec4 c=texture2D(map,u);gl_FragColor=vec4(mix(c.rgb,vec3(c.a),glow*.7),c.a)*op;}' }, flat, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
      Object.defineProperty(k, 'opacity', { get: function () { return k.uniforms.op.value; }, set: function (v) { if (k.uniforms) k.uniforms.op.value = v; } });
      return k;
    });
    m.home = [x0 + w / 2, y0 + h / 2];
  });
  this.fuses = sim.ropes.filter(function (r) { return r.fuse; }).map(function (r) {
    var m = sprite(60, 60, 7.4, canvas(60, 60)); m.position.set((r.a.px + r.b.px) / 2, -(r.a.py + r.b.py) / 2, 0); return { rope: r, mesh: m, shown: -1, pop: 0 };
  });
  this.vis = sim.boxes.map(function (b, j) {
    b.idx = j; var v = {}, X = CFG.BOX;
    [['wait', 1.5 - b.row * 0.1], ['mask', 1.5 - b.row * 0.1], ['lock', 1.5 - b.row * 0.1], ['back', 1.6], ['front', 6.5], ['seal', 12]].forEach(function (q) { var c = canvas(X.w + 12, X.h + 12); self.paintBox(c, b, q[0]); v[q[0]] = sprite(X.w + 12, X.h + 12, q[1], c); });
    return v;
  });

  // mảnh vụn / lấp lánh / giấy màu
  var PN = this.PN = 420, g2 = new THREE.InstancedBufferGeometry();
  g2.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g2.setIndex([0, 1, 2, 0, 2, 3]);
  this.pA = new Float32Array(PN * 4); this.pB = new Float32Array(PN * 4); this.pC = new Float32Array(PN * 2);
  this.pAt = [A(this.pA, 4, 1), A(this.pB, 4, 1), A(this.pC, 2, 1)];
  g2.setAttribute('pa', this.pAt[0]); g2.setAttribute('pb', this.pAt[1]); g2.setAttribute('pc', this.pAt[2]);
  this.pGeo = g2; g2.instanceCount = 0;
  add(new THREE.Mesh(g2, new THREE.ShaderMaterial(Object.assign({
    vertexShader: 'attribute vec4 pa,pb;attribute vec2 pc;varying vec2 q;varying vec4 c;varying float rd;void main(){q=position.xy;c=pb;rd=pc.y;vec2 p=position.xy*pa.zw*.5;float s=sin(pc.x),k=cos(pc.x);p=vec2(k*p.x-s*p.y,s*p.x+k*p.y)+pa.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,0.,1.);}',
    fragmentShader: 'precision highp float;varying vec2 q;varying vec4 c;varying float rd;void main(){float a=c.a;if(rd>.5){vec2 t=abs(q);a*=max(0.,1.-length(q))+smoothstep(.12,.0,min(t.x,t.y))*(1.-max(t.x,t.y));}gl_FragColor=vec4(c.rgb,min(1.,a));}'
  }, flat))), 11);
};

/* Dải ruy băng: gom nhiều polyline vào 1 geometry */
function Strip(maxPts) {
  this.max = maxPts; this.p = new Float32Array(maxPts * 6); this.u = new Float32Array(maxPts * 6);
  this.ix = new Uint16Array(maxPts * 6); this.n = 0; this.ni = 0;
  var g = this.geo = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('uva', new THREE.BufferAttribute(this.u, 3));
  g.setIndex(new THREE.BufferAttribute(this.ix, 1));
}
Strip.prototype.begin = function () { this.n = 0; this.ni = 0; };
Strip.prototype.add = function (pts, half, u0, dir, alphaFn) {     // pts: [{x,y}] px ảnh
  var len = u0, n0 = this.n, m = pts.length; if (n0 + m > this.max) return;
  for (var i = 0; i < m; i++) {
    var a = pts[i ? i - 1 : 0], b = pts[i < m - 1 ? i + 1 : i], tx = b.x - a.x, ty = b.y - a.y, d = Math.hypot(tx, ty) || 1; tx /= d; ty /= d;
    if (i) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) * dir;
    var w = typeof half === 'function' ? half(i, m) : half, al = alphaFn ? alphaFn(i, m) : 1;
    for (var s = 0; s < 2; s++) {
      var q = (n0 + i) * 2 + s, v = s ? -1 : 1;
      if (tx < 0) v = -v;                                       // phía sáng luôn ở trên
      this.p[q * 3] = pts[i].x + ty * w * (s ? -1 : 1); this.p[q * 3 + 1] = -pts[i].y + tx * w * (s ? -1 : 1);
      this.u[q * 3] = len; this.u[q * 3 + 1] = v; this.u[q * 3 + 2] = al;
    }
    if (i) { var c = (n0 + i) * 2; this.ix.set([c - 2, c - 1, c, c, c - 1, c + 1], this.ni); this.ni += 6; }
  }
  this.n += m;
};
Strip.prototype.end = function () {
  this.geo.setDrawRange(0, this.ni); this.geo.attributes.position.needsUpdate = true; this.geo.attributes.uva.needsUpdate = true; this.geo.index.needsUpdate = true;
};

/* ---------- hình ốc và khung ---------- */
function drawScrew(g, n) {
  var r = CFG.SCREW_R; g.setTransform(2, 0, 0, 2, 56, 56); g.save();
  g.shadowColor = 'rgba(8,0,30,.75)'; g.shadowBlur = 12; g.shadowOffsetX = 4; g.shadowOffsetY = 7;
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = '#3c4256'; g.fill(); g.shadowColor = 'transparent';
  var q = g.createLinearGradient(-r, -r, r, r); q.addColorStop(0, '#fbfdff'); q.addColorStop(0.45, '#a9b3c6'); q.addColorStop(1, '#5b647b');
  g.beginPath(); g.arc(0, 0, r - 1.6, 0, 7); g.fillStyle = q; g.fill();
  q = g.createLinearGradient(-r, -r, r, r); q.addColorStop(0, '#8d97ac'); q.addColorStop(0.5, '#cfd7e4'); q.addColorStop(1, '#eef3fa');
  g.beginPath(); g.arc(0, 0, r - 4.5, 0, 7); g.fillStyle = q; g.fill();
  g.rotate(hash(n + 3) * 1.57);
  var a = r * 0.56, b = r * 0.15;
  [[1.4, '#ffffff'], [0, '#2b3145']].forEach(function (z) {
    g.fillStyle = z[1]; g.beginPath(); g.rect(-a + z[0], -b + z[0], 2 * a, 2 * b); g.rect(-b + z[0], -a + z[0], 2 * b, 2 * a); g.fill();
  });
  g.restore();
  g.beginPath(); g.ellipse(-r * 0.36, -r * 0.52, r * 0.30, r * 0.15, -0.65, 0, 7); g.fillStyle = 'rgba(255,255,255,.9)'; g.fill();
}
/* khung thép xanh có đinh tán: khác hẳn dây thừng và viền đồng */
function drawFrame(g, pts, x0, y0) {
  g.setTransform(2, 0, 0, 2, -x0 * 2, -y0 * 2); g.lineJoin = 'round';
  [[21, '#0b2a33', 0], [17, '#2f7f8c', 0], [11, '#63bcc6', -1], [5, '#b9eef0', -2.4]].forEach(function (s, n) {
    g.beginPath(); pts.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p[0] + s[2] * 0.5, p[1] + s[2]); }); g.closePath();
    g.lineWidth = s[0]; g.strokeStyle = s[1];
    if (!n) { g.shadowColor = 'rgba(5,0,30,.75)'; g.shadowBlur = 12; g.shadowOffsetY = 7; } else g.shadowColor = 'transparent';
    g.stroke();
  });
  pts.forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], 3.6, 0, 7); g.fillStyle = '#0f3b45'; g.fill(); g.beginPath(); g.arc(p[0] - 0.8, p[1] - 1, 1.7, 0, 7); g.fillStyle = '#e6ffff'; g.fill(); });
}

/* ---------- lớp tĩnh: nền vải, viền tranh, phễu, băng chuyền ---------- */
Game.prototype.resize = function () {
  var vw = window.innerWidth, vh = window.innerHeight, w = Math.min(vw, vh * 0.5625), h = Math.min(vh, w * 2.3);
  var st = $('stage'); st.style.width = w + 'px'; st.style.height = h + 'px';
  st.style.setProperty('--u', (w / 540) + 'px');
  this.w = w; this.h = h;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
  var hud = 62 * w / 540, vwpx = VIEW.x1 - VIEW.x0, vhpx = VIEW.y1 - VIEW.y0;
  var s = this.scale = Math.min(w / vwpx, (h - hud) / vhpx);
  this.offX = (w - vwpx * s) / 2 - VIEW.x0 * s;
  this.offY = hud + (h - hud - vhpx * s) * 0.45 - VIEW.y0 * s;
  var c = this.cam; c.left = -this.offX / s; c.right = (w - this.offX) / s; c.top = this.offY / s; c.bottom = -(h - this.offY) / s;
  c.updateProjectionMatrix();
  this.drawStatic(dpr);
  var B = CFG.BELT, el = $('beltTxt'), tip = $('tip');
  el.style.left = this.offX + 400 * s + 'px'; el.style.top = this.offY + (B.yTop + B.yBot) / 2 * s + 'px';
  tip.style.top = this.offY + 34 * s + 'px';
  this.syncBelt(true);
  this.layoutTut();
};
Game.prototype.drawStatic = function (dpr) {
  var self = this, W = Math.round(this.w * dpr), H = Math.round(this.h * dpr), k = this.scale * dpr, ox = this.offX * dpr, oy = this.offY * dpr;
  [this.back, this.front].forEach(function (L) {
    L.cv.width = W; L.cv.height = H; L.tex.dispose();
    L.mesh.scale.set(self.w / self.scale, self.h / self.scale, 1);
    L.mesh.position.set((self.cam.left + self.cam.right) / 2, (self.cam.top + self.cam.bottom) / 2, 0);
    L.tex.needsUpdate = true;
  });
  var F = CFG.FUNNEL, B = CFG.BELT, i;
  /* --- sau --- */
  var g = this.back.cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#342E75'); gr.addColorStop(1, '#241D5C'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.05; g.fillStyle = '#fff'; for (i = 0; i < W; i += 4) g.fillRect(i, 0, 1, H);
  g.fillStyle = '#000'; for (i = 0; i < H; i += 4) g.fillRect(0, i, W, 1); g.globalAlpha = 1;
  g.setTransform(k, 0, 0, k, ox, oy);
  g.strokeStyle = 'rgba(150,140,230,.35)'; g.lineWidth = 2.5; g.setLineDash([12, 9]);
  g.strokeRect(-30, -20, 860, 1624); g.setLineDash([]);
  function hopper(c) { c.beginPath(); c.moveTo(-6, -6); c.lineTo(-6, F.y0); c.lineTo(F.x0, F.y1); c.lineTo(F.x1, F.y1); c.lineTo(806, F.y0); c.lineTo(806, -6); c.closePath(); }
  hopper(g); gr = g.createLinearGradient(0, 0, 0, 1290); gr.addColorStop(0, '#4A44A0'); gr.addColorStop(1, '#3A348A'); g.fillStyle = gr; g.fill();
  g.save(); g.clip(); g.strokeStyle = 'rgba(190,182,255,.14)'; g.lineWidth = 2; g.setLineDash([10, 10]);
  for (i = -1200; i < 900; i += 100) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 1300, 1300); g.stroke(); g.beginPath(); g.moveTo(i + 1300, 0); g.lineTo(i, 1300); g.stroke(); }
  g.setLineDash([]); g.shadowColor = 'rgba(15,8,50,.7)'; g.shadowBlur = 40 * k; g.lineWidth = 20; g.strokeStyle = '#1d1650'; hopper(g); g.stroke(); g.restore();
  function pill(c, x0, y0, x1, y1) { var r = (y1 - y0) / 2; c.beginPath(); c.arc(x0 + r, y0 + r, r, Math.PI / 2, -Math.PI / 2); c.arc(x1 - r, y0 + r, r, -Math.PI / 2, Math.PI / 2); c.closePath(); }
  // băng chuyền: thân tối, rãnh giữa chứa thanh mức đầy
  var hw = B.LANES * B.LANE_GAP / 2 + 4;
  pill(g, B.x0 - hw, B.yTop - hw, B.x1 + hw, B.yBot + hw); g.fillStyle = '#7570ad'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#1a1550'; g.stroke(); g.lineWidth = 2; g.strokeStyle = '#a9a2e6'; g.stroke();
  pill(g, B.x0 + hw, B.yTop + hw, B.x1 - hw, B.yBot - hw); g.fillStyle = '#1a1550'; g.fill();

  /* --- trước --- */
  g = this.front.cv.getContext('2d'); g.setTransform(k, 0, 0, k, ox, oy);
  // khung đồng: khác hẳn dây thừng
  function rail(pts) {
    [[20, '#3b2308', 0], [15, '#a8742a', 0], [10, '#d9a850', -1], [5, '#f3d48a', -2], [1.6, '#fff6d8', -3]].forEach(function (s, n) {
      g.beginPath(); pts.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p[0] + s[2], p[1] + s[2]); });
      g.lineWidth = s[0]; g.strokeStyle = s[1]; g.lineJoin = 'round'; g.lineCap = 'round';
      if (n === 0) { g.shadowColor = 'rgba(5,0,30,.7)'; g.shadowBlur = 10 * k; g.shadowOffsetY = 4 * k; } else { g.shadowColor = 'transparent'; }
      g.stroke();
    }); g.shadowColor = 'transparent';
  }
  rail([[F.x0 - 12, F.y1 - 8], [-10, F.y0 + 4], [-10, -10], [810, -10], [810, F.y0 + 4], [F.x1 + 12, F.y1 - 8]]);
  // neo trên thành
  this.sim.anchors.forEach(function (a) {
    var x = a.wall === 'L' ? -8 : a.wall === 'R' ? 808 : a.px, y = a.wall === 'T' ? -8 : a.py; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fillStyle = '#5a3a12'; g.fill();
    g.beginPath(); g.arc(x - 1, y - 1.5, 8.5, 0, 7); g.fillStyle = '#e2b660'; g.fill();
    g.beginPath(); g.arc(x, y, 3.6, 0, 7); g.fillStyle = '#4a2d0c'; g.fill();
  });
};

/* ---------- vẽ mỗi frame ---------- */
Game.prototype.drawRopes = function (dt) {
  var R = this.ropeStrip, Z = this.fuseStrip, G = this.glowStrip, S, sim = this.sim, ropes = sim.ropes, half = CFG.ROPE_R * 1.95; R.begin(); Z.begin(); G.begin();
  for (var i = 0; i < ropes.length; i++) {
    var r = ropes[i], f = this.ropeFx[i], k, pts; S = r.fuse ? Z : R;
    if (!f.cut) {
      f.vt += dt; if (f.vib > 0.05) f.vib *= Math.exp(-5 * dt); else f.vib = 0;
      pts = []; var L = Math.hypot(r.b.px - r.a.px, r.b.py - r.a.py), nx = -(r.b.py - r.a.py) / L, ny = (r.b.px - r.a.px) / L;
      for (k = 0; k < 11; k++) { var t = k / 10, w = f.vib * Math.sin(Math.PI * t) * Math.sin(f.vt * 55); pts.push({ x: r.a.px + (r.b.px - r.a.px) * t + nx * w, y: r.a.py + (r.b.py - r.a.py) * t + ny * w }); }
      S.add(pts, r.fuse ? half * 1.12 : half, 0, 1, r.fuse && this.sim.fuseLeft(r) <= 2 ? function () { return 2; } : null);
      // viền sáng: f.glow tiến về 1 (cắt được) / 0 trong 0.2s; frame đầu của ván thì đặt thẳng
      var want = sim.canCut(i) ? 1 : 0;
      f.glow = f.glow === undefined ? want : f.glow + Math.max(-dt / 0.2, Math.min(dt / 0.2, want - f.glow));
      if (f.glow > 0) G.add(pts, half * 2.3, 0, 1, function () { return f.glow; });
    } else if (f.age < 1.25) {
      f.age += dt; f.acc = Math.min((f.acc || 0) + dt, 0.05);
      f.halves.forEach(function (h) { if (h.root) { h.pts[0].x = h.root.position.x; h.pts[0].y = -h.root.position.y; } });   // ốc rơi thì mẩu dây rơi theo
      while (f.acc > 0) { f.acc -= 1 / 60; f.halves.forEach(verlet); }
      var al = f.age < 0.6 ? 1 : 1 - (f.age - 0.6) / 0.65; if (al < 0) al = 0;
      f.halves.forEach(function (h) { S.add(h.pts, half, h.u0, h.dir, function (i, m) { return i === m - 1 ? al * 0.4 : al; }); });
    }
  }
  R.end(); Z.end(); G.end();
};
function verlet(h) {
  var p = h.pts, i, n = p.length;
  for (i = 1; i < n; i++) { var q = p[i], vx = (q.x - q.ox) * 0.975, vy = (q.y - q.oy) * 0.975; q.ox = q.x; q.oy = q.y; q.x += vx; q.y += vy + 1500 / 3600; }
  for (var it = 0; it < 6; it++) for (i = 1; i < n; i++) {
    var a = p[i - 1], b = p[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, e = (d - h.seg) / d;
    if (i === 1) { b.x -= dx * e; b.y -= dy * e; } else { e *= 0.5; a.x += dx * e; a.y += dy * e; b.x -= dx * e; b.y -= dy * e; }
  }
}
Game.prototype.drawFx = function (dt) {
  var now = this.time, tr = this.trail, S = this.trailStrip, LIFE = 0.17;
  while (tr.length && now - tr[0].t > LIFE) tr.shift();
  S.begin();
  if (tr.length > 1) { var q = tr.length > 60 ? tr.slice(-60) : tr;
    S.add(q, function (i, m) { return 13 * Math.pow(i / (m - 1), 0.7) * (i === m - 1 ? 0.35 : 1) * (q[i].dull ? 0.4 : 1); }, 0, 1, function (i) { return (1 - (now - q[i].t) / LIFE) * (q[i].dull ? 0.3 : 1); }); }
  S.end();
  var P = this.parts, m = 0;
  for (var i = 0; i < P.length; i++) {
    var p = P[i]; p.age += dt; if (p.age > p.life) continue;
    p.vy += p.g * dt; if (p.drag) { p.vx *= Math.exp(-p.drag * dt); p.vy *= Math.exp(-p.drag * dt); }
    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; P[m++] = p;
  }
  P.length = m; m = Math.min(m, this.PN);
  for (i = 0; i < m; i++) {
    p = P[i]; var a = Math.min(1, (1 - p.age / p.life) * 2.2);
    this.pA.set([p.x, -p.y, p.w * (p.flip ? Math.cos(p.age * p.flip) : 1), p.h], i * 4); this.pB.set([p.c[0], p.c[1], p.c[2], a], i * 4);
    this.pC[i * 2] = p.rot; this.pC[i * 2 + 1] = p.round;
  }
  this.pGeo.instanceCount = m; this.pAt.forEach(function (x) { x.needsUpdate = true; });
};
Game.prototype.confetti = function () {
  var C = [[1, 0.78, 0.2], [0.98, 0.35, 0.4], [0.55, 0.85, 1], [0.7, 0.5, 1], [1, 1, 1]];
  for (var i = 0; i < 130; i++) this.parts.push({ x: 400 + (Math.random() - 0.5) * 420, y: 1300, vx: (Math.random() - 0.5) * 1500, vy: -1100 - Math.random() * 1700, g: 900, drag: 1.1,
    life: 2.2 + Math.random() * 1.4, age: 0, w: 13, h: 20, rot: Math.random() * 6, vr: Math.random() * 8 - 4, flip: 5 + Math.random() * 6, c: C[i % 5], round: 0 });
};
/* gợi ý bàn tay: vuốt NGANG QUA dây CFG.HINT_ROPE (vị trí, góc bất kỳ) */
Game.prototype.drawHint = function () {
  var h = $('hand'), on = !this.hintOff && this.state.phase === 'play' && !this.stroke && !this.tut && !this.selecting && this.sim.canCut(this.hintRope.idx);   // không gợi ý dây không cắt được
  h.style.display = on ? 'block' : 'none'; if (!on) return;
  var t = (this.time % 1.9) / 1.9, e = t < 0.18 ? 0 : t > 0.62 ? 1 : (t - 0.18) / 0.44; e = e * e * (3 - 2 * e);
  var r = this.hintRope, len = Math.hypot(r.b.px - r.a.px, r.b.py - r.a.py), ux = (r.b.px - r.a.px) / len, uy = (r.b.py - r.a.py) / len;
  if (ux < 0 || (ux === 0 && uy < 0)) { ux = -ux; uy = -uy; }
  var nx = -uy, ny = ux, mx = (r.a.px + r.b.px) / 2, my = (r.a.py + r.b.py) / 2;     // n = pháp tuyến, hướng vuốt; dây ngang -> đi xuống
  var sx = mx - nx * 106, sy = my - ny * 106;
  if (sx < 20 || sx > 780 || sy < 20 || sy > 1290) { nx = -nx; ny = -ny; }           // điểm bắt đầu lọt ra ngoài khung: vuốt chiều ngược
  var along = -16 + e * 32, across = -106 + e * 150, x = mx + ux * along + nx * across, y = my + uy * along + ny * across;
  h.style.opacity = t < 0.12 ? t / 0.12 : t > 0.75 ? Math.max(0, 1 - (t - 0.75) / 0.15) : 1;
  h.style.transform = 'translate(' + (this.offX + x * this.scale) + 'px,' + (this.offY + y * this.scale) + 'px)';
  if (t > 0.18 && t < 0.62) this.trail.push({ x: x, y: y, t: this.time, dull: across > 0 });  // qua dây rồi thì dao cùn
};

/* ---------- hướng dẫn mechanic: làm tối màn, khoét sáng quanh mục tiêu, thẻ chữ ---------- */
/* mục tiêu của từng loại, px ảnh: khung {x0,y0,x1,y1} + đầu ngón tay (fx,fy; fyFlipped = khi tay chỉ từ trên xuống). null = level không có mechanic đó */
Game.prototype.tutTarget = function (kind) {
  var sim = this.sim, X = CFG.BOX;
  function around(x0, y0, x1, y1, fx, fy) { return { x0: x0, y0: y0, x1: x1, y1: y1, fx: fx === undefined ? (x0 + x1) / 2 : fx, fy: fy === undefined ? (y0 + y1) / 2 : fy }; }
  if (kind === 'fuse') {
    var id = Object.keys(LEVEL.fuses || {})[0], r = sim.ropes.find(function (q) { return q.id === id; }); if (!r) return null;
    var mx = (r.a.px + r.b.px) / 2, my = (r.a.py + r.b.py) / 2;                       // thẻ số nằm giữa dây
    var tag = around(Math.min(r.a.px, r.b.px, mx - 24) - 10, Math.min(r.a.py, r.b.py, my - 24) - 10, Math.max(r.a.px, r.b.px, mx + 24) + 10, Math.max(r.a.py, r.b.py, my + 24) + 10, mx + 14, my + 14);
    tag.fyFlipped = my - 18; return tag;                                              // không che số trên thẻ
  }
  if (kind === 'frame') {
    var f = sim.frames[0]; if (!f) return null;
    var xs = f.pts.map(function (p) { return p[0]; }), ys = f.pts.map(function (p) { return p[1]; });
    return around(Math.min.apply(0, xs) - 22, Math.min.apply(0, ys) - 22, Math.max.apply(0, xs) + 22, Math.max.apply(0, ys) + 22);
  }
  var list = sim.boxes.filter(function (b) { return kind === 'hidden' ? b.hidden : kind === 'lock' && b.lock; }).sort(function (a, b) { return (a.row === 0) - (b.row === 0) || a.row - b.row || a.col - b.col; });
  var b = list[0]; if (!b) return null;
  // hộp xếp hàng bị hộp trước che, chỉ hở dải dưới cao BOX.peek
  var bottom = X.y + X.h + b.row * X.peek, top = b.row ? bottom - X.peek : X.y;
  return around(X.x[b.col] - X.w / 2 - 8, top - 4, X.x[b.col] + X.w / 2 + 8, bottom + 6);
};
Game.prototype.showTut = function (kind) {
  var target = TUTORIALS[kind] && this.tutTarget(kind); if (!target) return false;
  this.tut = target; this.stroke = null;
  $('tutTitle').textContent = TUTORIALS[kind][0]; $('tutText').textContent = TUTORIALS[kind][1];
  $('tut').className = 'show';
  this.layoutTut();
  return true;
};
Game.prototype.hideTut = function () { this.tut = null; $('tut').className = ''; };
/* đặt lỗ sáng, ngón tay, thẻ theo kích thước stage hiện tại (gọi lại khi resize). Thẻ nằm dưới hoặc trên, không đè mục tiêu/ngón tay */
Game.prototype.layoutTut = function () {
  var T = this.tut; if (!T) return;
  var s = this.scale, u = this.w / 540, left = Math.max(4 * u, this.offX + T.x0 * s), top = Math.max(4 * u, this.offY + T.y0 * s),
    right = Math.min(this.w - 4 * u, this.offX + T.x1 * s), bottom = Math.min(this.h - 4 * u, this.offY + T.y1 * s), hole = $('tutHole').style;
  hole.left = left + 'px'; hole.top = top + 'px'; hole.width = (right - left) + 'px'; hole.height = (bottom - top) + 'px';
  var fx = this.offX + T.fx * s, fy = this.offY + T.fy * s, flip = fy > this.h * 0.7; if (flip && T.fyFlipped !== undefined) fy = this.offY + T.fyFlipped * s;
  var pointer = $('tutPointer');   // mục tiêu sát đáy: tay chỉ từ trên xuống
  pointer.style.left = fx + 'px'; pointer.style.top = fy + 'px'; pointer.className = flip ? 'flip' : '';
  var card = $('tutCard'), cardH = card.offsetHeight, margin = 8 * u,
    below = Math.max(bottom + 18 * u, flip ? 0 : fy + 68 * u), above = Math.min(top - 18 * u, flip ? fy - 68 * u : this.h);
  var y = below + cardH <= this.h - margin ? below : above - cardH >= margin ? above - cardH : this.h - below > above ? this.h - margin - cardH : margin;
  card.style.top = y + 'px';
};

Game.prototype.frame = function (now) {
  var dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0; this.last = now; this.time += dt;
  if (!this.paused && !this.tut && !this.selecting) {
    this.acc = Math.min(this.acc + dt, CFG.DT * CFG.MAX_STEPS_PER_FRAME);
    while (this.acc >= CFG.DT) { this.acc -= CFG.DT; this.stepOnce(); }
    this.alpha = this.acc / CFG.DT;
  } else this.alpha = 1;
  if (this.endAt && this.time >= this.endAt && !this.selecting) this.showEnd();   // màn kết quả chờ đóng bảng chọn level
  this.render(dt);
};
Game.prototype.render = function (dt) { this.tickFx(dt); this.renderer.render(this.scene, this.cam); };
Game.prototype.tickFx = function (dt) {      // cập nhật phần hình, chưa vẽ
  this.gU.al.value = this.alpha; this.gU.time.value = this.time % 100;
  this.drawHint(); this.drawRopes(dt); this.drawFall(dt); this.drawFuses(dt); this.drawBoxes(dt); this.fuseU.time.value = this.time % 100; this.drawFx(dt); this.syncBelt();
};

/* ---------- chọn level (#ovSelect): mọi level đều mở ---------- */
/* gọi 1 lần từ bindUI: mỗi id trong LEVEL_IDS thành 1 nút (tranh root.GRIDS[id].tex, số, độ khó) */
Game.prototype.buildSelect = function () {
  var self = this, grid = $('selGrid');
  LEVEL_IDS.forEach(function (id) {
    var card = document.createElement('button'), current = id === LEVEL.id, diff = root.LEVELS[id].diff;
    card.type = 'button'; card.className = current ? 'lvCard cur' : 'lvCard'; card.setAttribute('data-level', id);
    if (current) card.setAttribute('aria-current', 'true');
    card.innerHTML = '<img alt="" src="' + root.GRIDS[id].tex + '"><b>Level ' + id + '</b><span class="d' + diff + '">' + DIFF_NAMES[diff] + '</span>' + (current ? '<i>Đang chơi</i>' : '');
    card.addEventListener('click', function () { if (current) self.closeSelect(); else self.goLevel(id); });
    grid.appendChild(card);
  });
};
/* nút #lvName, #btnSelect, __game.openSelect. Hủy nét đang vuốt; bảng hướng dẫn đang mở thì bỏ qua */
Game.prototype.openSelect = function () {
  if (this.tut) return;
  this.selecting = true; this.stroke = null;
  $('ovSelect').classList.add('show');
};
Game.prototype.closeSelect = function () { this.selecting = false; $('ovSelect').classList.remove('show'); };
/* đổi level = lưu rồi tải lại trang (btnNext, thẻ level). loadPage tách riêng để test stub */
Game.prototype.goLevel = function (id) { saveLevel(id); this.loadPage('?lv=' + id); };
Game.prototype.loadPage = function (query) { location.search = query; };

/* ---------- HUD + input ---------- */
Game.prototype.syncHUD = function (pop) {
  var st = this.state, b = $('boxBox');
  $('lvName').textContent = 'Level ' + LEVEL.id;
  $('lvDiff').textContent = DIFF_NAMES[LEVEL.diff]; $('lvDiff').className = 'pill d' + LEVEL.diff;
  $('boxes').textContent = st.boxes + '/' + st.total;
  if (pop) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
};
Game.prototype.syncBelt = function (force) {
  var s = this.sim, n = s.beltN, f = n / s.beltCap, hot = f >= WARN, el = $('beltTxt'), tip = $('tip');
  if (force || this.beltShown !== n) {
    this.beltShown = n; el.textContent = 'Băng ' + n + '/' + s.beltCap; el.classList.toggle('hot', hot);
    $('beltBar').style.transform = 'scaleX(' + Math.min(1, f) + ')'; $('beltBar').className = f >= 0.95 ? 'full' : hot ? 'hot' : '';
    var B = CFG.BELT, k = this.scale, w = $('beltWrap').style;
    if (force) { w.left = this.offX + (B.x0 + 40) * k + 'px'; w.width = (B.x1 - B.x0 - 80) * k + 'px'; w.top = this.offY + (B.yTop + B.yBot) / 2 * k - 9 * k + 'px'; w.height = 18 * k + 'px'; }
  }
  var t = this.state.phase !== 'play' ? '' : !this.hintOff ? 'Vuốt ngang 1 dây để thả cát đúng màu hộp đang mở' : s.grace && s.jam > 15 ? this.graceText() :
    s.stall > 90 ? 'Băng nghẽn! Thả màu hộp đang cần: ' + Math.max(0, Math.ceil((s.stallMax - s.stall) * CFG.DT)) + ' giây' :
    hot ? (s.beltMatch() ? 'Băng chuyền sắp đầy!' : 'Băng sắp đầy: thả màu hộp đang cần!') : '';
  if (tip.textContent !== t) { tip.textContent = t; tip.className = t ? (hot && this.hintOff ? 'on hot' : 'on') : ''; }
};
Game.prototype.graceText = function () {       // băng đầy nhưng còn mở được hộp khóa: báo số ốc còn thiếu và thời gian còn lại
  var s = this.sim, n = 99; s.cols.forEach(function (c) { var b = c.boxes[c.head]; if (b && s.locked(b) && s.beltType[b.type] > 0) n = Math.min(n, b.lock - s.dropped); });
  return 'Băng đầy! Rơi thêm ' + n + ' ốc để mở khóa: ' + Math.max(0, Math.ceil((CFG.JAM_LOCK_STEPS - s.jam) * CFG.DT)) + ' giây';
};
Game.prototype.bindUI = function () {
  var self = this, cv = $('cv'), pid = null;
  function pt(e) { var r = cv.getBoundingClientRect(); return [(e.clientX - r.left - self.offX) / self.scale, (e.clientY - r.top - self.offY) / self.scale]; }
  cv.addEventListener('pointerdown', function (e) {
    if (pid !== null || (e.button && e.pointerType === 'mouse')) return; e.preventDefault(); pid = e.pointerId;
    try { cv.setPointerCapture(pid); } catch (x) {}
    var p = pt(e); self.strokeStart(p[0], p[1]);
  });
  cv.addEventListener('pointermove', function (e) {
    if (e.pointerId !== pid) return; e.preventDefault();
    var l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; if (!l.length) l = [e];
    for (var i = 0; i < l.length; i++) { var p = pt(l[i]); self.strokeTo(p[0], p[1]); }
  });
  var up = function (e) { if (e.pointerId === pid) { pid = null; self.strokeEnd(); } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  $('btnRestart').addEventListener('click', function () { self.newGame(); });
  $('btnReplay').addEventListener('click', function () { self.newGame(); });
  $('btnNext').addEventListener('click', function () { self.goLevel(self.nextId); });
  // chọn level: đóng bằng X, chạm nền tối, hoặc Escape
  this.buildSelect();
  var openSelect = function () { self.openSelect(); };
  $('lvName').addEventListener('click', openSelect); $('btnSelect').addEventListener('click', openSelect);
  $('selClose').addEventListener('click', function () { self.closeSelect(); });
  $('ovSelect').addEventListener('click', function (e) { if (e.target === this) self.closeSelect(); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && self.selecting) self.closeSelect(); });
  // bảng hướng dẫn phủ kín stage nên cú chạm đóng nó không tới canvas -> không cắt dây
  var tutPid = null, tutBox = $('tut');
  tutBox.addEventListener('pointerdown', function (e) { e.preventDefault(); tutPid = e.pointerId; });
  tutBox.addEventListener('pointerup', function (e) { if (e.pointerId === tutPid) { tutPid = null; self.hideTut(); } });
  window.addEventListener('resize', function () { self.resize(); });
};

/* ============================== KHỞI ĐỘNG + API DEBUG ===================== */
function boot() {
  var g = new Game();
  window.__game = {
    CFG: CFG, Sim: Sim, game: g, sim: g.sim, get state() { return g.state; },
    levelId: LEVEL.id, levelIds: LEVEL_IDS, nextId: g.nextId, get tutOpen() { return !!g.tut; },
    skipTut: function () { g.hideTut(); }, showTut: function (kind) { return g.showTut(kind); },
    openSelect: function () { g.openSelect(); }, closeSelect: function () { g.closeSelect(); }, get selectOpen() { return g.selecting; },
    forceEnd: function (won) { g.finish(won); },             // test: ép kết thúc ván
    pause: function (v) { g.paused = v !== false; },
    step: function (n) { for (var i = 0; i < (n || 1); i++) g.stepOnce(); return g.sim.counts(); },
    settle: function (max) { var k = 0; for (max = max || 1500; k < max && g.state.phase === 'play'; k++) { g.stepOnce(); if (g.sim.isSettled()) break; } return k; },
    /* chạy phần hình (rơi, đậy nắp, bay) thêm sec giây ảo, không cần chờ frame thật */
    anim: function (sec) { for (var t = 0; t < sec; t += 1 / 60) { g.time += 1 / 60; g.tickFx(1 / 60); } g.pushGrains(); g.render(0); },
    cutById: function (id) { var i = g.sim.ropes.findIndex(function (r) { return r.id === id; }); g.cutRope(i, 0.5, 0, 1); },
    /* vuốt bằng pointer event thật; pts = [[x,y],...] px ảnh */
    swipe: function (pts) {
      var cv = $('cv'), r = cv.getBoundingClientRect(), c0 = g.state.cuts;
      var fire = function (t, p) { cv.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: r.left + g.offX + p[0] * g.scale, clientY: r.top + g.offY + p[1] * g.scale })); };
      fire('pointerdown', pts[0]);
      for (var i = 1; i < pts.length; i++) for (var k = 1; k <= 8; k++) fire('pointermove', [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k / 8, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k / 8]);
      fire('pointerup', pts[pts.length - 1]);
      return { cuts: g.state.cuts - c0 };
    },
    counts: function () { return g.sim.counts(); }, timing: g.timing,
    newGame: function () { g.newGame(); }, showEnd: function () { g.showEnd(); }
  };
  (function loop(t) { requestAnimationFrame(loop); if (t) g.frame(t); })(0);
}
try { boot(); } catch (e) { $('tip').textContent = 'Lỗi mở màn: ' + e.message; $('tip').className = 'on hot'; $('tip').style.top = '40%'; throw e; }

})(this);
