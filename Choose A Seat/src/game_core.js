/* =============================================================================
 * Choose A Seat — game_core.js
 * Phần 1: LUẬT + DỮ LIỆU (thuần, không THREE/DOM) — tools/check_levels.js require đúng file này.
 * Phần 2: cảnh 3D, kéo thả, HUD, chuỗi xe chạy, API window.__game.
 * ========================================================================== */
(function () {
'use strict';

/* ======================= PHẦN 1: LUẬT THUẦN ============================== */
var Rules = (function () {
  // [MOD-8] 4 hàng x (2 ghế trái + lối đi + 2 ghế phải). seat = (hàng-1)*4 + cột
  var ROWS = 4, COLS = 4, SEATS = 16;
  function rowOf(s) { return Math.floor(s / COLS) + 1; }   // hàng 1 = đầu xe
  function colOf(s) { return s % COLS; }                    // 0,1 bên trái | 2,3 bên phải
  function sideOf(s) { return colOf(s) < 2 ? 0 : 1; }       // [MOD-10] lối đi chặn mọi ảnh hưởng
  function isWindow(s) { var c = colOf(s); return c === 0 || c === COLS - 1; } // [MOD-11]

  var LATERAL = [], ZONE = []; // bitmask 16 bit theo ghế
  (function () {
    for (var a = 0; a < SEATS; a++) {
      var lat = 0, zone = 0;
      for (var b = 0; b < SEATS; b++) {
        if (a === b || sideOf(a) !== sideOf(b)) continue;
        var dr = Math.abs(rowOf(a) - rowOf(b)), dc = Math.abs(colOf(a) - colOf(b));
        if (dr === 0 && dc === 1) lat |= 1 << b;  // ghế cạnh cùng hàng [MOD-12, MOD-13]
        if (dr <= 1 && dc <= 1) zone |= 1 << b;                               // [MOD-15] 3x3
      }
      LATERAL.push(lat); ZONE.push(zone);
    }
  })();

  function maskToSeats(m) { var r = []; for (var i = 0; i < SEATS; i++) if (m & (1 << i)) r.push(i); return r; }

  /* Một yêu cầu, cho khách đang ngồi ghế `seat`.
   * occ = mask ghế có người; stink = hợp vùng hôi; friendSeat = ghế của <tên> (-1 nếu chưa ngồi). */
  function checkReq(req, seat, occ, stink, friendSeat) {
    if (seat < 0) return false;
    switch (req.t) {
      case 'window':  return isWindow(seat);
      case 'with':    return friendSeat >= 0 && (LATERAL[seat] & (1 << friendSeat)) !== 0;
      case 'alone':   return (LATERAL[seat] & occ) === 0;
      case 'row':     return rowOf(seat) === req.n;          // [MOD-14]
      case 'stink':   return true;                            // [MOD-15] đặc tính, luôn đạt
      case 'nosmell': return (stink & (1 << seat)) === 0;     // [MOD-16]
    }
    throw new Error('Yêu cầu không rõ: ' + req.t);
  }

  function isStinky(g) { return g.reqs.some(function (r) { return r.t === 'stink'; }); }

  function indexByName(guests, name) {
    for (var i = 0; i < guests.length; i++) if (guests[i].name === name) return i;
    return -1;
  }

  /* [MOD-17] tính lại cho MỌI khách. seatOf[i] = ghế hoặc -1 */
  function evaluate(guests, seatOf) {
    var occ = 0, stink = 0;
    guests.forEach(function (g, i) {
      var s = seatOf[i];
      if (s < 0) return;
      occ |= 1 << s;
      if (isStinky(g)) stink |= ZONE[s];
    });
    return guests.map(function (g, i) {
      var reqs = g.reqs.map(function (r) {
        var f = r.t === 'with' ? seatOf[indexByName(guests, r.who)] : -1;
        return checkReq(r, seatOf[i], occ, stink, f);
      });
      return { reqs: reqs, happy: seatOf[i] >= 0 && reqs.every(Boolean) };
    });
  }

  // [MOD-9] mốc sao
  function starsFor(score, max) {
    var p = score / max;
    return p >= 1 ? 3 : p >= 0.75 ? 2 : p >= 0.5 ? 1 : 0;
  }

  /* [MOD-6] 3 đợt 5/6/7 — cố định. shape + color chỉ dùng khi thiếu ảnh nhân vật */
  function G(name, shape, color, reqs) { return { name: name, shape: shape, color: color, reqs: reqs }; }
  var W = { t: 'window' }, A = { t: 'alone' }, ST = { t: 'stink' }, NS = { t: 'nosmell' };
  function R(n) { return { t: 'row', n: n }; }
  function V(who) { return { t: 'with', who: who }; }
  var WAVES = [
    [ G('Lan',  'circle',   0xF2708A, [R(1), W]),
      G('Minh', 'square',   0x4FA8E8, [V('Lan')]),
      G('Hà',   'triangle', 0xF5B83D, [A, R(2)]),
      G('Khoa', 'square',   0x8CCB5E, [W]),
      G('Vy',   'circle',   0xB58AE6, [V('Khoa')]) ],
    [ G('Tâm',  'square',   0xD9885B, [ST, W]),
      G('Quân', 'circle',   0x5FC9C0, [ST, R(3)]),
      G('Vy',   'triangle', 0xF2708A, [NS, R(3)]),
      G('Hà',   'circle',   0xF5B83D, [NS, W]),
      G('Phúc', 'square',   0x7D93F0, [V('Vy'), W]),
      G('Nga',  'triangle', 0x8CCB5E, [A, R(2)]) ],
    [ G('Tâm',  'triangle', 0xD9885B, [ST, R(2)]),
      G('Quân', 'circle',   0xF5E05A, [ST, V('Tâm')]),
      G('Lan',  'square',   0xB58AE6, [NS, W]),
      G('Khoa', 'square',   0x5FC9C0, [NS, R(2)]),
      G('Minh', 'circle',   0xF2708A, [NS, V('Khoa')]),
      G('Nga',  'triangle', 0x4FA8E8, [A, R(3)]),
      G('Dũng', 'circle',   0x8CCB5E, [R(1), A]) ]
  ];

  return { ROWS: ROWS, COLS: COLS, SEATS: SEATS, LATERAL: LATERAL, ZONE: ZONE,
    rowOf: rowOf, colOf: colOf, sideOf: sideOf, isWindow: isWindow, maskToSeats: maskToSeats,
    checkReq: checkReq, isStinky: isStinky, indexByName: indexByName, evaluate: evaluate,
    starsFor: starsFor, WAVES: WAVES };
})();

if (typeof window === 'undefined') { module.exports = Rules; return; }

/* ======================= PHẦN 2: TRÌNH BÀY =============================== */
var CFG = {
  W: 1280, H: 720,          // khung logic 16:9, co giãn bằng CSS scale
  PX: 80,                   // pixel / đơn vị thế giới (camera ortho)
  ELEV: 55 * Math.PI / 180, // góc nhìn chếch [MOD-1]
  CENTER_Z: -0.35,          // z thế giới nằm giữa màn hình
  SEAT_X: [-2.45, -1.2, 1.2, 2.45],
  ROW_Z: [-3.1, -1.5, 0.1, 1.7],   // hàng 1 (đầu xe) ở trên
  SEAT_Y: 0.22,
  WAIT_Z: 4.35, WAIT_DX: 1.28,
  HOLD_Y: 2.6,
  SPRITE: 1.5,              // cạnh ảnh nhân vật (đơn vị thế giới) = khung 240x240 của SVG
  SPRITE_FOOT: 212 / 240,   // mép dưới thân trong khung SVG, đặt trùng điểm neo của khách
  SEAT_DROP: 10,            // px: hạ khách + nhãn khi ngồi cho cân với mặt ghế
  GRIP: 0.34,               // điểm nắm khi cầm, tỉ lệ chiều cao tính từ mép dưới thân
  PICK_HALF_W: 46,          // nửa bề ngang (px) vùng bắt khách; bề cao lấy theo hình
  SEAT_CELL_UP: 24,         // px: tâm ô ghế nằm trên điểm neo của ghế
  SEAT_HALF_W: 50, SEAT_HALF_H: 52, // nửa ô (px) nhận thả vào ghế
  RIDE: { close: 0.6, minDrive: 2.8, perThumb: 0.35, thumbTail: 0.8, leave: 0.9 }
};

var $ = function (id) { return document.getElementById(id); };
var stage = $('stage'), cv = $('cv'), labels = $('labels');
var INK = 0x1c1420;

/* ---------------- renderer + camera ---------------- */
var renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
var scene = new THREE.Scene();
scene.background = new THREE.Color(0xf6e2b8);
var camera = new THREE.OrthographicCamera(-CFG.W / CFG.PX / 2, CFG.W / CFG.PX / 2,
  CFG.H / CFG.PX / 2, -CFG.H / CFG.PX / 2, 0.1, 100);
camera.position.set(0, 30 * Math.sin(CFG.ELEV), CFG.CENTER_Z + 30 * Math.cos(CFG.ELEV));
camera.lookAt(0, 0, CFG.CENTER_Z);
camera.updateMatrixWorld();
scene.add(new THREE.HemisphereLight(0xffffff, 0xb9a890, 0.85));
var sun = new THREE.DirectionalLight(0xffffff, 0.35);
sun.position.set(-3, 8, 5);
scene.add(sun);

var scale = 1;
function resize() {
  scale = Math.min(window.innerWidth / CFG.W, window.innerHeight / CFG.H) || 1;
  stage.style.transform = 'translate(-50%,-50%) scale(' + scale + ')';
  renderer.setPixelRatio(Math.min(2, (window.devicePixelRatio || 1) * scale));
  renderer.setSize(CFG.W, CFG.H, false);
}
window.addEventListener('resize', resize);
resize();

var _v = new THREE.Vector3();
function project(x, y, z) {
  _v.set(x, y, z).project(camera);
  return { x: (_v.x + 1) / 2 * CFG.W, y: (1 - _v.y) / 2 * CFG.H };
}

/* ---------------- ảnh nhúng: window.FBX_TEX (Assets/svg -> PNG) ---------------- */
var TEX = window.FBX_TEX || {}, tex = {}, texPending = 0, texFailed = false;
Object.keys(TEX).forEach(function (key) {
  var img = new Image(), t = new THREE.Texture(img);
  t.premultiplyAlpha = true;  // lọc ảnh trên màu đã nhân alpha: mép không bị viền
  t.minFilter = THREE.LinearMipmapLinearFilter;
  tex[key] = t; texPending++;
  function done() { if (--texPending === 0) texReady(); }
  img.onload = function () { t.needsUpdate = true; done(); };
  img.onerror = function () { delete tex[key]; texFailed = true; done(); };
  img.src = TEX[key];
});
/* ảnh giải mã bất đồng bộ: giấu khung hình tới khi đủ ảnh */
if (texPending) stage.style.visibility = 'hidden';
function texReady() {
  if (texFailed) { // phần nào thiếu ảnh thì dựng lại bằng khối cũ
    parts.forEach(function (p) { if (!haveAll(p.keys)) { scene.remove(p.group); p.group = new THREE.Group(); scene.add(p.group); p.prim(p.group); } });
    reset();
  }
  syncIcons();
  stage.style.visibility = '';
}
function spriteMat(t) {
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
}
/* mặt phẳng vuông góc hướng nhìn; pivotY = điểm trong khung ảnh (0 trên, 1 dưới) đặt ở gốc */
function spriteMesh(t, size, pivotY) {
  var geo = new THREE.PlaneGeometry(size, size);
  geo.translate(0, size * (pivotY - 0.5), 0);
  return new THREE.Mesh(geo, spriteMat(t));
}
/* ---- phần cảnh: vẽ bằng ảnh nếu đủ key, thiếu thì gọi prim() dựng khối cũ ---- */
var parts = [];
function haveAll(keys) { return keys.every(function (k) { return !!tex[k]; }); }
function part(keys, art, prim) {
  var g = new THREE.Group(); scene.add(g);
  parts.push({ keys: keys, group: g, prim: prim });
  (haveAll(keys) ? art : prim)(g);
}
/* z thế giới để điểm ở độ cao y rơi đúng hàng pixel py */
function zAt(py, y) { return CFG.CENTER_Z + ((py - CFG.H / 2) / CFG.PX + y * Math.cos(CFG.ELEV)) / Math.sin(CFG.ELEV); }
/* ảnh nằm phẳng ở độ cao y nhưng kéo dài theo góc nhìn, nên lên màn hình đúng w x h px, tâm (cx, cy) */
function pane(key, cx, cy, w, h, y, order, parent) {
  var geo = new THREE.PlaneGeometry(w / CFG.PX, h / CFG.PX / Math.sin(CFG.ELEV));
  geo.rotateX(-Math.PI / 2);
  var m = new THREE.Mesh(geo, spriteMat(tex[key]));
  m.position.set((cx - CFG.W / 2) / CFG.PX, y, zAt(cy, y)); m.renderOrder = order;
  parent.add(m);
  return m;
}

/* ---------------- dựng cảnh ---------------- */
function mat(color, extra) {
  var p = { color: color };
  if (extra) for (var k in extra) p[k] = extra[k];
  return new THREE.MeshLambertMaterial(p);
}
function box(w, h, d, color, x, y, z, parent) {
  var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  (parent || scene).add(m);
  return m;
}

/* Thứ tự vẽ (renderOrder) của ảnh: đường 0, bến 1, cây 2.x, xe 3, ghế 4, tài xế/cửa 5, vùng hôi 6,
 * khách 10+, mũi tên 200. Ảnh không ghi depth; khối dự phòng vẽ trước như vật đục. */
// đường (bus chạy về phía -z => cảnh trôi về +z)
var scenery = [], roadTex = null, ROAD_TILE = 3; // ô ảnh đường dài 3 đơn vị
function scroller(mesh, parent) { parent.add(mesh); scenery.push(mesh); return mesh; }
var i;
part(['env_road'], function (g) {
  roadTex = tex.env_road;
  roadTex.wrapT = THREE.RepeatWrapping;
  roadTex.repeat.y = CFG.H / (ROAD_TILE * CFG.PX * Math.sin(CFG.ELEV));
  pane('env_road', CFG.W / 2, CFG.H / 2, CFG.W, CFG.H, -0.46, 0, g);
}, function (g) {
  roadTex = null;
  box(9.0, 0.02, 40, 0x8d8a9c, 0, -0.45, 0, g);
  for (i = 0; i < 9; i++) [-3.85, 3.95].forEach(function (x) { scroller(box(0.12, 0.02, 0.9, 0xfff3d0, x, -0.42, -8 + i * 2, g), g); });
});
// cây + vật ven đường: [key, x tâm (px), z chân, rộng, cao (px)], lặp mỗi 18 đơn vị.
// Vỉa hè phải để trống cho biển trạm (đứng yên)
var PROPS = [
  ['env_tree1', 96, -7.6, 130, 160], ['env_bush', 172, -6.2, 96, 62], ['env_tree2', 60, -4.6, 110, 170],
  ['env_lamp', 240, -3.6, 56, 160], ['env_tree3', 128, -2.0, 130, 150], ['env_bench', 160, -0.4, 96, 60],
  ['env_tree1', 70, 1.2, 130, 160], ['env_hydrant', 240, 2.6, 48, 64], ['env_bush', 60, 3.0, 96, 62],
  ['env_tree2', 142, 4.6, 110, 170], ['env_lamp', 240, 5.8, 56, 160], ['env_tree3', 74, 7.4, 130, 150],
  ['env_bush', 176, 8.8, 96, 62],
  ['env_tree2', 1186, -7.0, 110, 170], ['env_tree3', 1150, -4.4, 130, 150], ['env_bush', 1226, -3.2, 96, 62],
  ['env_tree1', 1196, -1.0, 130, 160], ['env_lamp', 1094, 1.8, 56, 160],
  ['env_bench', 1156, 0.6, 96, 60], ['env_tree3', 1208, 2.6, 130, 150], ['env_bush', 1108, 4.0, 96, 62],
  ['env_tree2', 1160, 6.0, 110, 170], ['env_tree1', 1200, 8.4, 130, 160], ['env_lamp', 1094, 7.8, 56, 160]];
var PROP_KEYS = ['env_tree1', 'env_tree2', 'env_tree3', 'env_bush', 'env_lamp', 'env_bench', 'env_hydrant'];
part(PROP_KEYS, function (g) {
  PROPS.forEach(function (d) {
    var foot = new THREE.Group(); foot.position.z = d[2]; // gốc nhóm = chân vật
    var m = pane(d[0], d[1], 0, d[3], d[4], -0.3, 2, foot);
    m.position.z = -(d[4] / 2 - 8) / CFG.PX / Math.sin(CFG.ELEV);
    foot.userData.sprite = m;
    scroller(foot, g);
  });
}, function (g) {
  for (i = 0; i < 6; i++) [-6.6, 6.6].forEach(function (x, side) {
    var tree = new THREE.Group();
    box(0.16, 0.7, 0.16, 0x8a6248, 0, 0.35, 0, tree);
    var crown = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), mat(0x7fb56a));
    crown.position.y = 1.05; tree.add(crown);
    tree.position.set(x + (i % 2 ? 0.35 : -0.35), -0.3, -8 + i * 3 + side * 1.5);
    scroller(tree, g);
  });
});
/* vật đứng thấp hơn trên màn hình che vật ở trên */
function sortProps() {
  scenery.forEach(function (m) { if (m.userData.sprite) m.userData.sprite.renderOrder = 2 + (m.position.z + 10) * 0.01; });
}
sortProps();
function scrollScene(dz) {
  scenery.forEach(function (m) {
    m.position.z += dz;
    if (m.position.z > 10) m.position.z -= 18;
  });
  if (roadTex) roadTex.offset.y = (roadTex.offset.y + dz / ROAD_TILE) % 1;
  sortProps();
}

// bến đón (khu chờ) — mờ đi khi xe chạy
var platMats = [];
function fadeMats(v) {
  platMats.forEach(function (m) { m.opacity = v; if (m.blending === THREE.CustomBlending) m.color.setScalar(v); }); // ảnh đã nhân alpha
}
function faded(m) { m.material.transparent = true; platMats.push(m.material); }
part(['env_platform', 'env_sign'], function (g) {
  faded(pane('env_platform', 640, 654, 848, 132, -0.06, 1, g));
  faded(pane('env_sign', 1030, 462, 70, 150, -0.06, 2.9, g));
}, function (g) {
  faded(box(10.4, 0.1, 1.75, 0xe9cf9c, 0, -0.1, 4.2, g));
  faded(box(10.4, 0.12, 0.1, 0xb99b6b, 0, -0.08, 3.3, g));
});

// thân xe cắt nóc
part(['env_bus'], function (g) {
  pane('env_bus', 640, 298, 600, 548, -0.02, 3, g);
}, function (g) {
  var BUS = 0x8b80d8, BUS_D = 0x6d62bd;
  box(6.4, 0.2, 7.25, 0xd9d3ee, 0, -0.1, -1.1, g);                 // sàn
  box(1.2, 0.02, 6.0, 0xbdb5dd, 0, 0.01, -0.6, g);                 // lối đi
  [-3.15, 3.15].forEach(function (x) {
    box(0.22, 0.3, 7.25, BUS, x, 0.15, -1.1, g);
    for (var r = 0; r < 4; r++) box(0.1, 0.05, 1.2, 0xaee3f5, x, 0.33, CFG.ROW_Z[r] - 0.1, g); // kính cửa sổ
    for (var p = 0; p <= 4; p++) box(0.24, 0.22, 0.14, BUS_D, x, 0.4, -3.9 + p * 1.6, g);
    [-3.4, 1.6].forEach(function (z) { box(0.3, 0.5, 0.9, INK, x * 1.07, -0.15, z, g); });   // bánh
  });
  box(6.52, 0.3, 0.2, BUS, 0, 0.15, -4.75, g);                     // mũi xe
  box(2.4, 0.06, 0.12, 0xaee3f5, 0.6, 0.33, -4.75, g);
  [-2.6, 2.6].forEach(function (x) { box(0.4, 0.14, 0.06, 0xffe27a, x, 0.2, -4.86, g); });
  [-1, 1].forEach(function (s) { box(2.55, 0.35, 0.2, BUS, s * 1.985, 0.17, 2.52, g); });   // đuôi xe, chừa cửa
});
var doors = []; // [trái, phải]; syncView trượt theo x
part(['env_door'], function (g) {
  doors = [-1, 1].map(function (s) {
    var m = pane('env_door', 640, 541, 62, 42, 0.5, 5, g);
    if (s > 0) m.scale.x = -1;
    m.material.side = THREE.DoubleSide;
    return m;
  });
}, function (g) {
  doors = [-1, 1].map(function (s) { return box(0.72, 0.5, 0.14, 0xffc85c, s * 1.06, 0.25, 2.52, g); });
});

// ghế
var SEAT_COLOR = 0x78b393, SEAT_HOVER = 0x4f8fe0;
var setSeatHover, zoneMeshes = [];
function seatPos(s) { return new THREE.Vector3(CFG.SEAT_X[Rules.colOf(s)], CFG.SEAT_Y, CFG.ROW_Z[Rules.rowOf(s) - 1]); }
/* tâm ô ghế trên màn hình (px logic): tâm hình ghế = tâm vùng nhận thả */
function seatScreen(s) {
  var p = seatPos(s), c = project(p.x, p.y, p.z);
  c.y -= CFG.SEAT_CELL_UP;
  return c;
}
function eachSeat(fn) { for (var s = 0; s < Rules.SEATS; s++) fn(s, seatPos(s), seatScreen(s)); }
part(['env_seat', 'env_seat_on'], function (g) {
  var off = [], on = [];
  eachSeat(function (s, p, c) {
    off.push(pane('env_seat', c.x, c.y, 100, 108, 0.1, 4, g));
    on.push(pane('env_seat_on', c.x, c.y, 100, 108, 0.1, 4, g));
  });
  setSeatHover = function (h) { off.forEach(function (m, s) { m.visible = s !== h; on[s].visible = s === h; }); };
}, function (g) {
  var cushions = [];
  eachSeat(function (s, p) {
    cushions.push(box(1.02, CFG.SEAT_Y, 0.82, SEAT_COLOR, p.x, CFG.SEAT_Y / 2, p.z, g));
    box(1.02, 0.42, 0.16, 0x5c9678, p.x, 0.22, p.z - 0.47, g);
  });
  setSeatHover = function (h) { cushions.forEach(function (m, s) { m.material.color.setHex(s === h ? SEAT_HOVER : SEAT_COLOR); }); };
});
// vùng hôi [MOD-20]
function checkerTexture() {
  var c = document.createElement('canvas'); c.width = c.height = 64;
  var g = c.getContext('2d');
  for (var a = 0; a < 8; a++) for (var b = 0; b < 8; b++) {
    g.fillStyle = (a + b) % 2 ? 'rgba(40,120,230,.88)' : 'rgba(150,205,255,.75)';
    g.fillRect(a * 8, b * 8, 8, 8);
  }
  return new THREE.CanvasTexture(c);
}
part(['env_zone'], function (g) {
  zoneMeshes = [];
  eachSeat(function (s, p, c) { zoneMeshes.push(pane('env_zone', c.x, c.y, 100, 105, 0.24, 6, g)); });
}, function (g) {
  var zoneMat = new THREE.MeshBasicMaterial({ map: checkerTexture(), transparent: true, depthWrite: false });
  zoneMeshes = [];
  eachSeat(function (s, p) {
    var zm = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 1.14), zoneMat);
    zm.rotation.x = -Math.PI / 2; zm.position.set(p.x, CFG.SEAT_Y + 0.012, p.z - 0.02); zm.renderOrder = 6;
    g.add(zm); zoneMeshes.push(zm);
  });
});

// tài xế (NPC cố định, không phải ghế)
part(['env_driver'], function (g) {
  pane('env_driver', 640, 88, 86, 86, 0.5, 5, g);
}, function (g) {
  var d = new THREE.Group(); d.position.set(0, 0, -4.35); d.scale.setScalar(0.8);
  box(0.8, 0.2, 0.55, INK, 0, 0.1, 0, d);
  box(0.6, 0.45, 0.35, 0x54618f, 0, 0.42, 0, d);
  var head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), mat(0xf2c7a0)); head.position.y = 0.85; d.add(head);
  box(0.46, 0.14, 0.4, 0xd9534f, 0, 1.08, 0, d);
  [-0.09, 0.09].forEach(function (x) { box(0.05, 0.07, 0.03, INK, x, 0.88, 0.24, d); });
  var wheel = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.05, 8, 24), mat(INK));
  wheel.position.set(0, 0.55, 0.42); wheel.rotation.x = -0.9; d.add(wheel);
  g.add(d);
});

// mũi tên vàng chỉ người được nhắc tên [MOD-12]
var arrow = new THREE.Group();
arrow.visible = false; scene.add(arrow);
part(['fx_arrow'], function () {
  var m = spriteMesh(tex.fx_arrow, 0.46, 0.5);
  m.rotation.x = -CFG.ELEV; m.renderOrder = 200; arrow.add(m);
}, function () {
  arrow.clear();
  var cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.3, 4), new THREE.MeshBasicMaterial({ color: 0xffc400 }));
  var edge = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.37, 4), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }));
  // ảnh nhân vật là lớp trong suốt vẽ sau cùng: mũi tên phải vẽ sau nữa
  [edge, cone].forEach(function (m, n) { m.rotation.x = Math.PI; m.material.transparent = true; m.renderOrder = 200 + n; arrow.add(m); });
});

/* ---------------- nhân vật [MOD-4] ---------------- */
var SIZE = { circle: [0.8, 0.8], square: [0.78, 0.76], triangle: [0.96, 0.84] };
function shapeGeometry(kind) {
  var w = SIZE[kind][0], h = SIZE[kind][1], sh = new THREE.Shape(), b = 0.05;
  w -= 2 * b; h -= 2 * b;
  if (kind === 'circle') sh.absellipse(0, 0, w / 2, h / 2, 0, Math.PI * 2);
  else if (kind === 'square') {
    var x = w / 2, y = h / 2, r = 0.14;
    sh.moveTo(-x + r, -y); sh.lineTo(x - r, -y); sh.quadraticCurveTo(x, -y, x, -y + r);
    sh.lineTo(x, y - r); sh.quadraticCurveTo(x, y, x - r, y); sh.lineTo(-x + r, y);
    sh.quadraticCurveTo(-x, y, -x, y - r); sh.lineTo(-x, -y + r); sh.quadraticCurveTo(-x, -y, -x + r, -y);
  } else {
    var tx = w / 2, ty = h / 2;
    sh.moveTo(-tx + 0.1, -ty); sh.lineTo(tx - 0.1, -ty); sh.quadraticCurveTo(tx, -ty, tx - 0.06, -ty + 0.1);
    sh.lineTo(0.09, ty - 0.08); sh.quadraticCurveTo(0, ty + 0.04, -0.09, ty - 0.08);
    sh.lineTo(-tx + 0.06, -ty + 0.1); sh.quadraticCurveTo(-tx, -ty, -tx + 0.1, -ty);
  }
  var geo = new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 24 });
  geo.translate(0, 0, -0.11);
  return geo;
}
var GEO = { circle: shapeGeometry('circle'), square: shapeGeometry('square'), triangle: shapeGeometry('triangle') };

var faceCache = {};
function faceTexture(mood) {
  if (faceCache[mood]) return faceCache[mood];
  var c = document.createElement('canvas'); c.width = c.height = 128;
  var g = c.getContext('2d');
  g.strokeStyle = g.fillStyle = '#2f2c48'; g.lineWidth = 7; g.lineCap = 'round';
  function line(a, b, d, e) { g.beginPath(); g.moveTo(a, b); g.lineTo(d, e); g.stroke(); }
  function dot(x, y, r, col) { g.fillStyle = col || '#2f2c48'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  if (mood === 'happy') {
    [38, 90].forEach(function (x) { g.beginPath(); g.arc(x, 56, 13, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); });
    g.beginPath(); g.arc(64, 72, 22, 0, Math.PI); g.closePath(); g.fill();
    dot(20, 76, 8, 'rgba(235,80,110,.55)'); dot(108, 76, 8, 'rgba(235,80,110,.55)');
  } else {
    [42, 86].forEach(function (x) {
      dot(x, 54, mood === 'held' ? 17 : 14, '#fff'); g.lineWidth = 3;
      g.beginPath(); g.arc(x, 54, mood === 'held' ? 17 : 14, 0, 7); g.stroke();
      dot(x, mood === 'sad' ? 58 : 55, mood === 'held' ? 6 : 7);
    });
    g.lineWidth = 7;
    if (mood === 'sad') {
      line(24, 30, 54, 42); line(104, 30, 74, 42);
      g.beginPath(); g.arc(64, 102, 20, Math.PI * 1.18, Math.PI * 1.82); g.stroke();
    } else if (mood === 'held') { dot(64, 92, 10); }
    else line(50, 90, 78, 90);
  }
  var t = new THREE.CanvasTexture(c);
  faceCache[mood] = t;
  return t;
}

/* ---------------- ảnh nhân vật (Assets/svg -> PNG -> window.FBX_TEX) ----------------
 * Mỗi người: <key>_<mood> (thân + mặt, không chân) và <key>_legs. Thiếu ảnh => khối cũ. */
var ART = { 'Lan': 'lan', 'Minh': 'minh', 'Hà': 'ha', 'Khoa': 'khoa', 'Vy': 'vy', 'Nga': 'nga',
  'Phúc': 'phuc', 'Dũng': 'dung', 'Tâm': 'tam', 'Quân': 'quan' };
var MOODS = ['idle', 'happy', 'sad', 'held'];
function hasArt(name) {
  var k = ART[name];
  return !!k && !!tex[k + '_legs'] && MOODS.every(function (m) { return !!tex[k + '_' + m]; });
}
function makeSpriteModel(def) {
  var k = ART[def.name], S = CFG.SPRITE;
  var root = new THREE.Group(), face = new THREE.Group();
  face.rotation.x = -CFG.ELEV; root.add(face);
  var tilt = new THREE.Group(); tilt.position.z = 0.4; face.add(tilt); // nhích về camera cho khỏi lún vào ghế
  var legs = new THREE.Group(); legs.position.z = 0.4; face.add(legs);
  var legMesh = spriteMesh(tex[k + '_legs'], S, CFG.SPRITE_FOOT); legs.add(legMesh);
  var body = spriteMesh(tex[k + '_idle'], S, CFG.SPRITE_FOOT); tilt.add(body);
  var cloud = null, meshes = [legMesh, body];
  if (Rules.isStinky(def) && tex.fx_stink) {
    cloud = new THREE.Group(); cloud.position.set(0.43, 0, 0); tilt.add(cloud);
    var puff = spriteMesh(tex.fx_stink, 0.52, 0.5); cloud.add(puff); meshes.push(puff);
  }
  scene.add(root);
  return { root: root, tilt: tilt, legs: legs, cloud: cloud, cloudY: 0.98, h: 1.18, sprite: true, tiltE: CFG.ELEV,
    /* không ghi depth nên thứ tự che do renderOrder: hàng dưới đè hàng trên, người đang cầm trên cùng */
    setOrder: function (o) { meshes.forEach(function (m, n) { m.renderOrder = o + n * 0.01; }); },
    setMood: function (m) { body.material.map = tex[k + '_' + m]; } };
}

function makeGuestModel(def) {
  if (hasArt(def.name)) return makeSpriteModel(def);
  var kind = def.shape, h = SIZE[kind][1];
  var root = new THREE.Group();
  var tilt = new THREE.Group(); tilt.rotation.x = -CFG.ELEV * 0.9; root.add(tilt); // ngửa mặt về camera
  var body = new THREE.Mesh(GEO[kind], mat(def.color, { emissive: new THREE.Color(def.color).multiplyScalar(0.18) }));
  body.position.y = h / 2; tilt.add(body);
  var edge = new THREE.Mesh(GEO[kind], new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }));
  edge.position.y = h / 2; edge.scale.set(1.11, 1.11, 0.9); tilt.add(edge);
  var faceW = kind === 'triangle' ? 0.5 : 0.62;
  var face = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceW),
    new THREE.MeshBasicMaterial({ map: faceTexture('idle'), transparent: true }));
  face.position.set(0, kind === 'triangle' ? h * 0.36 : h * 0.52, 0.18); tilt.add(face);
  var legs = new THREE.Group(); root.add(legs);
  [-0.16, 0.16].forEach(function (x) {
    var leg = new THREE.Group(); leg.position.set(x, 0.02, 0);
    box(0.08, 0.26, 0.08, INK, 0, -0.11, 0, leg);
    box(0.17, 0.07, 0.2, INK, 0, -0.23, 0.05, leg);
    legs.add(leg);
  });
  var cloud = null;
  if (Rules.isStinky(def)) { // đám mây mùi hôi + vệt bẩn
    cloud = new THREE.Group();
    [[-0.2, 0, 0.14], [0, 0.07, 0.19], [0.22, 0, 0.13]].forEach(function (c) {
      var m = new THREE.Mesh(new THREE.SphereGeometry(c[2], 12, 8),
        new THREE.MeshBasicMaterial({ color: 0x86c443, transparent: true, opacity: 0.92 }));
      m.position.set(c[0], c[1], 0); cloud.add(m);
    });
    cloud.position.set(0.3, h + 0.02, 0.15); tilt.add(cloud);
    [[-0.26, 0.17], [0.27, 0.24]].forEach(function (d) {
      var spot = new THREE.Mesh(new THREE.CircleGeometry(0.07, 10), new THREE.MeshBasicMaterial({ color: 0x6b7a3a }));
      spot.position.set(d[0] * (kind === 'triangle' ? 1.1 : 1), d[1], 0.175); tilt.add(spot);
    });
  }
  scene.add(root);
  return { root: root, tilt: tilt, legs: legs, cloud: cloud, cloudY: h + 0.02, h: h, sprite: false, tiltE: CFG.ELEV * 0.9,
    setOrder: function () {}, setMood: function (m) { face.material.map = faceTexture(m); } };
}

/* ---------------- state ---------------- */
var state = {
  wave: 0, phase: 'place', score: 0, stars: 0, time: 0,
  seatOf: [], held: -1, hover: -1, hoverSeat: -1, eval: [], ride: null
};
var guests = []; // {def, model, tag, bubble, pop}
var thumbs = [];
var pointer = { x: -99, y: -99 };

function el(cls, parent) {
  var d = document.createElement('div'); d.className = cls;
  (parent || labels).appendChild(d);
  return d;
}

function clearGuests() {
  guests.forEach(function (g) { scene.remove(g.model.root); g.tag.remove(); g.bubble.remove(); });
  thumbs.forEach(function (t) { t.el.remove(); });
  guests = []; thumbs = [];
}

function loadWave(w) {
  clearGuests();
  state.wave = w; state.phase = 'place'; state.held = state.hover = state.hoverSeat = -1; state.ride = null;
  guests = Rules.WAVES[w].map(function (def) {
    return { def: def, model: makeGuestModel(def), tag: el('tag'), bubble: el('bubble'), pop: 0 };
  });
  state.seatOf = guests.map(function () { return -1; });
  refresh();
}

function reset() { state.score = 0; state.stars = 0; state.time = 0; $('ovEnd').classList.remove('show'); loadWave(0); }

function homePos(i) { return new THREE.Vector3((i - (guests.length - 1) / 2) * CFG.WAIT_DX, 0.2, CFG.WAIT_Z); }

/* vị trí chân khách (thế giới) theo trạng thái */
function guestPos(i) {
  if (state.held === i) {
    var e = CFG.ELEV, sy = pointer.y + guests[i].model.h * CFG.PX * (guests[i].model.sprite ? CFG.GRIP : 0.5);
    var z = CFG.CENTER_Z + ((sy - CFG.H / 2) / CFG.PX + CFG.HOLD_Y * Math.cos(e)) / Math.sin(e);
    return new THREE.Vector3((pointer.x - CFG.W / 2) / CFG.PX, CFG.HOLD_Y, z);
  }
  if (state.seatOf[i] < 0) return homePos(i);
  var p = seatPos(state.seatOf[i]);
  if (guests[i].model.sprite) p.z += CFG.SEAT_DROP / CFG.PX / Math.sin(CFG.ELEV);
  return p;
}
/* tâm thân khách trên màn hình (px logic) */
function guestScreen(i) {
  var p = guestPos(i), m = guests[i].model, e = m.tiltE;
  return project(p.x, p.y + Math.cos(e) * m.h / 2, p.z - Math.sin(e) * m.h / 2);
}
function pickGuest(x, y) {
  var best = -1, bd = 1; // khung chữ nhật quanh hình: thêm chóp mũ/tóc, và chân khi đang đứng
  guests.forEach(function (g, i) {
    var c = guestScreen(i), up = g.model.h * CFG.PX / 2 + 10, down = up - (state.seatOf[i] < 0 ? -2 : 10);
    var d = Math.max(Math.abs(c.x - x) / CFG.PICK_HALF_W, Math.abs(c.y + (down - up) / 2 - y) / ((up + down) / 2));
    if (d <= bd) { bd = d; best = i; }
  });
  return best;
}
function pickSeat(x, y) {
  var best = -1, bd = 1e9;
  for (var s = 0; s < Rules.SEATS; s++) {
    var c = seatScreen(s), dx = Math.abs(c.x - x), dy = Math.abs(c.y - y);
    if (dx <= CFG.SEAT_HALF_W && dy <= CFG.SEAT_HALF_H && dx + dy < bd) { bd = dx + dy; best = s; }
  }
  return best;
}
function guestIndex(g) { return typeof g === 'number' ? g : Rules.indexByName(Rules.WAVES[state.wave], g); }

/* ---------------- luật thả [MOD-19] + quyết định bổ sung 1 ---------------- */
function drop(i, seat, from) {
  // from = ghế cũ của khách (-1 = khu chờ); seat = -1 => thả ra ngoài
  if (seat >= 0) {
    var other = state.seatOf.indexOf(seat);
    if (other >= 0 && other !== i) state.seatOf[other] = from; // đổi chỗ, hoặc đẩy người cũ về khu chờ
  }
  state.seatOf[i] = seat;
  guests[i].pop = 1;
}
function place(g, seat) {
  var i = guestIndex(g);
  if (state.phase !== 'place' || i < 0 || i >= guests.length || !(seat >= -1 && seat < Rules.SEATS)) return false;
  drop(i, seat, state.seatOf[i]);
  refresh();
  return true;
}
function unplace(g) { return place(g, -1); }

var heldFrom = -1, grabAt = null;
function pickUp(i) {
  grabAt = pointer;
  state.held = i; heldFrom = state.seatOf[i]; cv.style.cursor = 'grabbing';
  state.seatOf[i] = -1; // nhấc lên là không còn tính trên ghế
  refresh();
}
function release(x, y) {
  var i = state.held;
  if (i < 0) return;
  // bấm rồi nhả tại chỗ (vd bấm vào mũ, nằm trên ô ghế hàng trước): không đổi chỗ
  if (Math.hypot(x - grabAt.x, y - grabAt.y) < 5) { cancelHold(); return; }
  state.held = -1; state.hoverSeat = -1; cv.style.cursor = '';
  drop(i, pickSeat(x, y), heldFrom);
  state.hover = pickGuest(x, y);
  refresh();
}

function toLogical(ev) {
  var r = cv.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * CFG.W / r.width, y: (ev.clientY - r.top) * CFG.H / r.height };
}
cv.addEventListener('pointerdown', function (ev) {
  if (ev.button !== 0 || state.phase !== 'place' || state.held >= 0) return;
  ev.preventDefault();
  pointer = toLogical(ev);
  var i = pickGuest(pointer.x, pointer.y);
  if (i >= 0) { state.hover = i; pickUp(i); }
});
window.addEventListener('pointermove', function (ev) {
  if (state.phase !== 'place') return;
  pointer = toLogical(ev);
  if (state.held >= 0) {
    var s = pickSeat(pointer.x, pointer.y);
    if (s !== state.hoverSeat) { state.hoverSeat = s; refresh(); } else syncView();
  } else {
    var h = ev.target === cv ? pickGuest(pointer.x, pointer.y) : -1;
    if (h !== state.hover) { state.hover = h; refresh(); }
  }
});
window.addEventListener('pointerup', function (ev) {
  if (ev.button !== 0 || state.held < 0) return;
  pointer = toLogical(ev);
  release(pointer.x, pointer.y);
});
window.addEventListener('pointercancel', cancelHold);
window.addEventListener('blur', cancelHold);
function cancelHold() {
  if (state.held < 0) return;
  var i = state.held;
  state.held = -1; state.hoverSeat = -1; state.seatOf[i] = heldFrom; cv.style.cursor = '';
  refresh();
}

/* ---------------- Confirm + chuỗi xe chạy [MOD-18] + bổ sung 4 ----------- */
function pending() { return state.seatOf.filter(function (s) { return s < 0; }).length; }
function unhappy() { return state.eval.filter(function (e, i) { return state.seatOf[i] >= 0 && !e.happy; }).length; }
function confirm() {
  if (state.phase !== 'place' || state.held >= 0 || pending() > 0) return false;
  var happy = [];
  state.eval.forEach(function (e, i) { if (e.happy) happy.push(i); });
  var R = CFG.RIDE;
  state.phase = 'ride'; state.hover = -1;
  state.ride = { t: 0, happy: happy, next: 0, gone: false,
    drive: Math.max(R.minDrive, happy.length * R.perThumb + R.thumbTail) };
  refresh();
  return true;
}
function stepRide(dt) {
  var r = state.ride, R = CFG.RIDE;
  r.t += dt;
  var drive = r.t - R.close;
  if (drive > 0 && r.t < R.close + r.drive) {
    var speed = 5 * Math.min(1, drive * 2, (r.drive - drive) * 2);
    scrollScene(speed * dt);
  }
  while (r.next < r.happy.length && drive >= 0.2 + r.next * R.perThumb) {
    var t = { g: r.happy[r.next], at: r.t, el: el('thumb') };
    setIcon(t.el, 'fx_thumb', '👍');
    thumbs.push(t);
    state.score++; r.next++;
  }
  if (r.t >= R.close + r.drive + R.leave) {
    if (state.wave + 1 < Rules.WAVES.length) loadWave(state.wave + 1);
    else showResult();
  }
}
function maxScore() { return Rules.WAVES.reduce(function (n, w) { return n + w.length; }, 0); }
function showResult() {
  clearGuests();
  state.phase = 'result'; state.ride = null; state.seatOf = []; state.eval = [];
  state.stars = Rules.starsFor(state.score, maxScore());
  $('endScore').textContent = state.score + '/' + maxScore();
  $('endStars').innerHTML = [0, 1, 2].map(function (n) {
    var k = n < state.stars ? 'fx_star' : 'fx_star_off';
    return tex[k] ? '<span class="icon" style="background-image:url(' + TEX[k] + ')"></span>' :
      '<span class="' + (n < state.stars ? 'on' : '') + '">★</span>';
  }).join('');
  $('endPerfect').style.display = state.score === maxScore() ? 'block' : 'none';
  $('endNote').textContent = ['Chưa đạt sao nào, thử lại nhé!', 'Tạm ổn!', 'Rất khá!', 'Cả xe đều vui!'][state.stars];
  $('ovEnd').classList.add('show');
  refresh();
}

/* ---------------- HUD ---------------- */
function setIcon(e, key, fallback) {
  if (tex[key]) { e.style.backgroundImage = 'url(' + TEX[key] + ')'; e.classList.add('icon'); e.textContent = ''; }
  else { e.style.backgroundImage = ''; e.classList.remove('icon'); e.textContent = fallback; }
}
function syncIcons() { setIcon($('scoreThumb'), 'fx_thumb', '👍'); }
var SHAPE_CHAR = { // khi thiếu ảnh nhân vật
  circle: '●', square: '■', triangle: '▲' };
function hex(c) { return '#' + ('000000' + c.toString(16)).slice(-6); }
function reqText(r) {
  switch (r.t) {
    case 'window': return 'Ngồi cạnh cửa sổ';
    case 'with': return 'Ngồi với <b class="friend">' + r.who + '</b><small>ghế bên cạnh, cùng hàng</small>';
    case 'alone': return 'Ngồi một mình<small>ghế bên cạnh cùng hàng để trống</small>';
    case 'row': return 'Ngồi hàng ' + r.n;
    case 'stink': return 'Quên tắm<small>làm hôi các ghế sát quanh</small>';
    case 'nosmell': return 'Ghét mùi hôi';
  }
}
function complaint(g, ok) {
  for (var j = 0; j < g.reqs.length; j++) {
    if (ok[j]) continue;
    var r = g.reqs[j];
    return { window: 'Muốn ngắm cảnh...', with: r.who + ' đâu rồi?', alone: 'Chật quá...',
      row: 'Nhầm hàng rồi!', nosmell: 'Hôi quá...' }[r.t];
  }
  return '';
}
function focusGuest() { return state.held >= 0 ? state.held : state.hover; }

function syncCard() {
  var i = focusGuest(), card = $('card');
  if (i < 0 || !guests[i]) {
    card.className = 'empty';
    card.innerHTML = 'Rê chuột vào khách để xem yêu cầu.<br>Kéo khách thả vào ghế.';
    return;
  }
  var d = guests[i].def, ev = state.eval[i];
  card.className = '';
  var face = guests[i].model.sprite ? '<span class="portrait" style="background-image:url(' + TEX[ART[d.name] + '_' + guests[i].mood] + ')"></span>' :
    '<i style="color:' + hex(d.color) + '">' + SHAPE_CHAR[d.shape] + '</i>';
  card.innerHTML = '<h3>' + face + d.name + '</h3>' +
    d.reqs.map(function (r, j) {
      return '<div class="req' + (ev.reqs[j] ? ' ok' : '') + '"><em>' + (ev.reqs[j] ? '✓' : '') + '</em><span>' + reqText(r) + '</span></div>';
    }).join('');
}

/* cập nhật mọi thứ phụ thuộc vào xếp chỗ */
function refresh() {
  state.eval = guests.length ? Rules.evaluate(guests.map(function (g) { return g.def; }), state.seatOf) : [];
  var riding = state.phase === 'ride';
  guests.forEach(function (g, i) {
    var seated = state.seatOf[i] >= 0, ok = state.eval[i].happy;
    var mood = state.held === i ? 'held' : !seated ? 'idle' : ok ? 'happy' : 'sad';
    g.mood = mood;
    g.model.setMood(mood);
    g.model.legs.visible = !seated;
    g.tag.innerHTML = (seated ? '<i class="' + (ok ? 'ok">✓' : 'no">!') + '</i>' : '') + g.def.name;
    g.tag.className = 'tag' + (state.held === i ? ' held' : '');
    var msg = seated && !ok && !riding ? complaint(g.def, state.eval[i].reqs) : '';
    g.bubble.textContent = msg;
    g.bubble.style.display = msg ? 'block' : 'none';
  });
  // người được nhắc tên trên thẻ
  var f = focusGuest();
  state.friend = -1;
  if (f >= 0 && guests[f]) guests[f].def.reqs.forEach(function (r) {
    if (r.t === 'with') state.friend = Rules.indexByName(Rules.WAVES[state.wave], r.who);
  });
  if (state.friend >= 0) guests[state.friend].tag.classList.add('friend');
  // [MOD-20] vùng hôi khi đang cầm khách quên tắm
  var zone = state.held >= 0 && state.hoverSeat >= 0 && Rules.isStinky(guests[state.held].def) ?
    Rules.ZONE[state.hoverSeat] : 0;
  state.zone = Rules.maskToSeats(zone);
  zoneMeshes.forEach(function (m, s) { m.visible = !!(zone & (1 << s)); });
  setSeatHover(state.hoverSeat);
  syncHUD();
  syncCard();
  syncView();
}

function syncHUD() {
  var max = maxScore(), wait = guests.length ? pending() : 0, bad = guests.length ? unhappy() : 0;
  $('waveText').textContent = 'Đợt ' + (state.wave + 1) + '/' + Rules.WAVES.length;
  Array.prototype.forEach.call($('dots').children, function (d, n) {
    d.className = n < state.wave || state.phase === 'result' ? 'done' : n === state.wave ? 'cur' : '';
  });
  $('scoreText').textContent = state.score + '/' + max;
  $('scoreFill').style.width = (100 * state.score / max) + '%';
  $('marks').className = state.phase === 'place' ? '' : 'riding'; // ẩn chữ "khách đang chờ"
  var btn = $('btnConfirm'), place_ = state.phase === 'place';
  btn.disabled = !place_ || wait > 0 || state.held >= 0;
  var warn = $('warn');
  warn.className = place_ && !wait && bad ? 'bad' : '';
  warn.textContent = state.phase === 'result' ? 'Hết chuyến!' : !place_ ? 'Xe đang chạy...' :
    wait ? 'Còn ' + wait + ' khách chưa lên ghế' :
    bad ? '⚠ Còn ' + bad + ' khách chưa vui (không được điểm)' : 'Cả xe đều vui!';
}

/* vị trí theo thời gian: nhân vật, nhãn, cửa, ngón cái */
function syncView() {
  var t = state.time, R = CFG.RIDE, r = state.ride;
  var leave = r ? Math.max(0, Math.min(1, (r.t - R.close - r.drive) / R.leave)) : 0;
  var closed = r ? Math.min(1, r.t / R.close) * (1 - Math.min(1, leave * 4)) : 0;
  doors.forEach(function (d, n) { d.position.x = (n ? 1 : -1) * (1.06 - 0.7 * closed); });
  var away = r ? Math.min(1, r.t / R.close) * (1 - leave) : 0;
  fadeMats(1 - away);

  guests.forEach(function (g, i) {
    var p = guestPos(i), m = g.model, held = state.held === i;
    var seated = state.seatOf[i] >= 0;
    m.root.position.copy(p);
    m.setOrder(held ? 100 : 10 + p.z);
    var alpha = 1;
    if (leave > 0) { // khách xuống hết: đi ra phía cửa rồi biến mất
      m.root.position.lerp(new THREE.Vector3(0, 0.2, 3.9), leave);
      alpha = 1 - leave;
      m.legs.visible = true;
    }
    m.root.scale.setScalar(held ? 1.12 : Math.max(0.01, leave > 0.6 ? (1 - leave) / 0.4 : 1));
    var squash = g.pop * 0.18;
    m.tilt.scale.set(1 + squash, 1 - squash, 1);
    m.tilt.rotation.z = held ? Math.sin(t * 9) * 0.09 : 0;
    m.legs.rotation.z = held ? Math.sin(t * 9 + 1) * 0.3 : 0;
    if (m.cloud) m.cloud.position.y = m.cloudY + Math.sin(t * 3 + i) * 0.04;
    var base = project(m.root.position.x, m.root.position.y, m.root.position.z);
    var c = guestScreen(i);
    var tagY = base.y + (m.sprite ? (seated ? -4 : held ? 16 : 12) : seated ? 3 : 20);
    g.tag.style.cssText = 'left:' + base.x + 'px;top:' + tagY + 'px;opacity:' + alpha;
    g.bubble.style.left = base.x + 'px';
    // ảnh nhân vật cao gần bằng bước hàng: thoại nằm trên ngực, ngay dưới miệng
    g.bubble.style.top = (m.sprite ? base.y - 13 : c.y - m.h * CFG.PX / 2 - 9) + 'px';
  });

  arrow.visible = state.friend >= 0 && !!guests[state.friend];
  if (arrow.visible) {
    var fm = guests[state.friend].model, q = fm.root.position, h = fm.h;
    // ảnh nhân vật: mũi tên ngay trên đỉnh đầu; có người ngồi trước thì hạ xuống tóc/mũ cho khỏi khuất sau nhãn của họ
    if (fm.sprite) {
      var fs = state.seatOf[state.friend], up = h + Math.sin(t * 7) * 0.05 + (fs >= Rules.COLS && state.seatOf.indexOf(fs - Rules.COLS) >= 0 ? -0.2 : 0.1);
      arrow.position.set(q.x, q.y + up * Math.cos(CFG.ELEV) + 1, q.z - up * Math.sin(CFG.ELEV) + 1 / Math.tan(CFG.ELEV));
    } else arrow.position.set(q.x, q.y + h * 0.6 + 0.55 + Math.sin(t * 7) * 0.07, q.z - h * 0.75);
  }
  thumbs.forEach(function (th) {
    var age = t - (th.born === undefined ? (th.born = t) : th.born);
    var s = guestScreen(th.g);
    var sp = guests[th.g].model.sprite; // ảnh nhân vật: đặt ngang tay để không che tên người hàng trước
    th.el.style.left = (s.x + (sp ? 43 : 26)) + 'px';
    th.el.style.top = (s.y + (sp ? 30 : -30) - Math.min(10, age * 40)) + 'px';
    th.el.style.transform = 'translate(-50%,-50%) scale(' + Math.min(1, 0.4 + age * 5) + ')';
    th.el.style.opacity = leave > 0 ? 1 - leave : 1;
  });
}

function render() { renderer.render(scene, camera); }
function step(dt) {
  state.time += dt;
  guests.forEach(function (g) { g.pop = Math.max(0, g.pop - dt * 5); });
  if (state.phase === 'ride') { stepRide(dt); if (state.phase === 'ride') syncHUD(); }
  syncView();
}

/* nhãn cố định trong cảnh: đầu xe, số hàng, cửa sổ, lối đi */
(function () {
  function label(cls, text, x, y) { // px logic
    var d = el('mark ' + cls, $('marks'));
    d.textContent = text; d.style.left = x + 'px'; d.style.top = y + 'px';
  }
  CFG.ROW_Z.forEach(function (z, r) {
    var y = seatScreen(r * Rules.COLS).y;
    label('row', 'Hàng ' + (r + 1), 311, y);
    label('win left', 'CỬA SỔ', 379, y); label('win right', 'CỬA SỔ', 901, y); // chữ nằm trên từng ô kính
  });
  label('head', '▲ ĐẦU XE', 790, 60);
  label('aisle', 'LỐI ĐI', 640, 334);
  label('wait', 'KHÁCH ĐANG CHỜ ▼', 640, 500); // trên thảm lối đi: phía dưới cửa là đầu khách
})();

$('btnConfirm').addEventListener('click', confirm);
$('btnReplay').addEventListener('click', reset);

if (!texPending) syncIcons();
reset();

var last = null;
(function loop(now) {
  if (last !== null && now !== undefined) step(Math.min(0.05, Math.max(0, (now - last) / 1000)));
  if (now !== undefined) last = now;
  if (!texPending) render();
  requestAnimationFrame(loop);
})();

window.__game = {
  CFG: CFG, Rules: Rules, WAVES: Rules.WAVES, state: state,
  place: place, unplace: unplace, confirm: confirm, reset: reset, step: step, render: render,
  pending: pending, unhappy: unhappy,
  // toạ độ CLIENT (dùng cho sự kiện pointer thật)
  guestClientPos: function (g) { return toClient(guestScreen(guestIndex(g))); },
  seatClientPos: function (s) { return toClient(seatScreen(s)); },
  guestInfo: function (g) {
    var i = guestIndex(g), x = guests[i];
    return { seat: state.seatOf[i], happy: state.eval[i].happy, mood: x.mood, legs: x.model.legs.visible,
      bubble: x.bubble.textContent, friendMark: x.tag.classList.contains('friend') };
  },
  /* chạy thời gian tới khi hết chuỗi xe chạy, trả về số giây mô phỏng */
  finishRide: function () {
    var t = 0;
    while (state.phase === 'ride' && t < 30) { step(0.05); t += 0.05; }
    return Math.round(t * 100) / 100;
  }
};
function toClient(p) {
  var r = cv.getBoundingClientRect();
  return { x: r.left + p.x * r.width / CFG.W, y: r.top + p.y * r.height / CFG.H };
}
})();
