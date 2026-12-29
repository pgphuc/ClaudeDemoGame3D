/* =============================================================================
 * bake_level.js — đọc Assets/<picture>.png của levels/lvNN.js, phân loại màu từng ô cát theo palette của level, ghi levels/gridNN.js
 *   node tools/bake_level.js [NN ...]     (không tham số = bake mọi level; chạy lại khi đổi tranh, palette hoặc cỡ lưới)
 * gridNN.js = { w, h, colors, tex (data URL của PNG, game dùng làm ảnh tranh), rows }. Mỗi ô = 1 ký tự = chỉ số màu trong palette.
 * Mỗi pixel trong ô bầu cho màu gần nhất, màu nhiều phiếu nhất thắng, nên pixel viền răng cưa luôn quy về màu palette.
 * PNG: 8 bit, không interlace, colour type 2 (RGB), 6 (RGBA), 3 (palette); cỡ bất kỳ. KHÔNG dùng npm package.
 * ========================================================================== */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..'), LEVELS = path.join(__dirname, '..', 'levels'), GW = 64, GH = 96;

/* -> { W, H, rgb(x, y) } */
function readPng(file) {
  const b = fs.readFileSync(file);
  const W = b.readUInt32BE(16), H = b.readUInt32BE(20), colorType = b[25], bpp = { 2: 3, 3: 1, 6: 4 }[colorType];
  if (b[24] !== 8 || !bpp || b[28]) throw new Error(file + ': chỉ đọc PNG 8 bit RGB/RGBA/palette không interlace');
  const idat = []; let plte = null;
  for (let o = 8; o < b.length;) { const n = b.readUInt32BE(o), type = b.toString('latin1', o + 4, o + 8), body = b.subarray(o + 8, o + 8 + n); if (type === 'IDAT') idat.push(body); if (type === 'PLTE') plte = body; o += 12 + n; }
  const raw = zlib.inflateSync(Buffer.concat(idat)), st = W * bpp, px = Buffer.alloc(st * H);
  for (let y = 0; y < H; y++) { const f = raw[y * (st + 1)]; for (let i = 0; i < st; i++) {   // gỡ filter từng dòng
    const a = i >= bpp ? px[y * st + i - bpp] : 0, u = y ? px[(y - 1) * st + i] : 0, c = i >= bpp && y ? px[(y - 1) * st + i - bpp] : 0; let p = 0;
    if (f === 1) p = a; else if (f === 2) p = u; else if (f === 3) p = (a + u) >> 1; else if (f === 4) { const q = a + u - c, A = Math.abs(q - a), B = Math.abs(q - u), C = Math.abs(q - c); p = A <= B && A <= C ? a : B <= C ? u : c; }
    px[y * st + i] = raw[y * (st + 1) + 1 + i] + p; } }
  const rgb = colorType === 3 ? (x, y) => { const o = px[y * st + x] * 3; return [plte[o], plte[o + 1], plte[o + 2]]; }
    : (x, y) => { const o = y * st + x * bpp; return [px[o], px[o + 1], px[o + 2]]; };
  return { W, H, rgb, bytes: b };
}

function bake(suffix) {
  const level = require(path.join(LEVELS, 'lv' + suffix + '.js'));
  const palette = level.palette, targets = palette.map(p => [1, 3, 5].map(i => parseInt(p[2].substr(i, 2), 16)));
  if (palette.length > 5) throw new Error('lv' + suffix + ': palette tối đa 5 màu');
  const { W, H, rgb, bytes } = readPng(path.join(ROOT, 'Assets', level.picture + '.png'));
  const rows = [], tot = palette.map(() => 0);
  for (let gy = 0; gy < GH; gy++) { let r = ''; for (let gx = 0; gx < GW; gx++) { const v = palette.map(() => 0);
    for (let y = Math.floor(gy * H / GH); y < (gy + 1) * H / GH; y++) for (let x = Math.floor(gx * W / GW); x < (gx + 1) * W / GW; x++) {
      const c = rgb(x, y); let k = 0, d = 1e9; targets.forEach((t, j) => { const e = (t[0] - c[0]) ** 2 + (t[1] - c[1]) ** 2 + (t[2] - c[2]) ** 2; if (e < d) { d = e; k = j; } }); v[k]++; }
    const k = v.indexOf(Math.max(...v)); tot[k]++; r += k; } rows.push(r); }
  fs.writeFileSync(path.join(LEVELS, 'grid' + suffix + '.js'), `/* AUTO-GENERATED bởi tools/bake_level.js từ Assets/${level.picture}.png — KHÔNG sửa tay. */
(function (root) {
var G = { w: ${GW}, h: ${GH}, colors: ${JSON.stringify(palette.map(p => ({ id: p[0], name: p[1], hex: p[2] })))}, rows: [
${rows.map(r => "'" + r + "'").join(',\n')}
], tex: 'data:image/png;base64,${bytes.toString('base64')}' };
if (typeof module !== 'undefined' && module.exports) module.exports = G; else (root.GRIDS = root.GRIDS || {})[${level.id}] = G;
})(this);
`, 'utf8');
  console.log('OK levels/grid' + suffix + '.js  ' + level.picture + ' ' + W + 'x' + H + ' -> ' + GW + 'x' + GH + '  ' + palette.map((p, i) => p[0] + ' ' + tot[i]).join(', '));
}

const all = fs.readdirSync(LEVELS).map(f => (/^lv(\d+)\.js$/.exec(f) || [])[1]).filter(Boolean);
const wanted = process.argv.slice(2);
(wanted.length ? wanted.map(n => all.find(s => +s === +n) || (() => { throw new Error('không có levels/lv' + n + '.js'); })()) : all).forEach(bake);
