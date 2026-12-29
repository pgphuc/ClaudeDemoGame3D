/* =============================================================================
 * bake_level.js — đọc Assets/LV_224.png, phân loại màu từng ô cát, ghi src/level_grid.js
 *   node tools/bake_level.js            (chạy lại khi đổi tranh hoặc đổi cỡ lưới)
 * Mỗi ô = 1 ký tự 0..4 theo thứ tự PALETTE. Mỗi pixel trong ô bầu cho màu gần nhất, màu nhiều phiếu nhất thắng,
 * nên pixel viền răng cưa luôn quy về 1 trong 5 màu. KHÔNG dùng npm package.
 * ========================================================================== */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..'), GW = 64, GH = 96;
const PALETTE = [['trang', 'trắng', '#F7F7F7'], ['than', 'tím than', '#281535'], ['tim', 'tím', '#5F2F7F'], ['cam', 'da cam', '#F5AF78'], ['do', 'đỏ', '#C5282B']];
const RGB = PALETTE.map(p => [1, 3, 5].map(i => parseInt(p[2].substr(i, 2), 16)));

const b = fs.readFileSync(path.join(ROOT, 'Assets', 'LV_224.png'));
const W = b.readUInt32BE(16), H = b.readUInt32BE(20), bpp = { 2: 3, 6: 4 }[b[25]];
if (b[24] !== 8 || !bpp || b[28]) throw new Error('chỉ đọc PNG 8 bit RGB/RGBA không interlace');
const idat = []; for (let o = 8; o < b.length;) { const n = b.readUInt32BE(o); if (b.toString('latin1', o + 4, o + 8) === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + n)); o += 12 + n; }
const raw = zlib.inflateSync(Buffer.concat(idat)), st = W * bpp, px = Buffer.alloc(st * H);
for (let y = 0; y < H; y++) { const f = raw[y * (st + 1)]; for (let i = 0; i < st; i++) {
  const a = i >= bpp ? px[y * st + i - bpp] : 0, u = y ? px[(y - 1) * st + i] : 0, c = i >= bpp && y ? px[(y - 1) * st + i - bpp] : 0; let p = 0;
  if (f === 1) p = a; else if (f === 2) p = u; else if (f === 3) p = (a + u) >> 1; else if (f === 4) { const q = a + u - c, A = Math.abs(q - a), B = Math.abs(q - u), C = Math.abs(q - c); p = A <= B && A <= C ? a : B <= C ? u : c; }
  px[y * st + i] = raw[y * (st + 1) + 1 + i] + p; } }
const rows = [], tot = [0, 0, 0, 0, 0];
for (let gy = 0; gy < GH; gy++) { let r = ''; for (let gx = 0; gx < GW; gx++) { const v = [0, 0, 0, 0, 0];
  for (let y = Math.floor(gy * H / GH); y < (gy + 1) * H / GH; y++) for (let x = Math.floor(gx * W / GW); x < (gx + 1) * W / GW; x++) {
    const o = y * st + x * bpp; let k = 0, d = 1e9; RGB.forEach((c, j) => { const e = (c[0] - px[o]) ** 2 + (c[1] - px[o + 1]) ** 2 + (c[2] - px[o + 2]) ** 2; if (e < d) { d = e; k = j; } }); v[k]++; }
  const k = v.indexOf(Math.max(...v)); tot[k]++; r += k; } rows.push(r); }
fs.writeFileSync(path.join(__dirname, '..', 'level_grid.js'), `/* AUTO-GENERATED bởi tools/bake_level.js từ Assets/LV_224.png — KHÔNG sửa tay. */
(function (root) {
var G = { w: ${GW}, h: ${GH}, colors: ${JSON.stringify(PALETTE.map(p => ({ id: p[0], name: p[1], hex: p[2] })))}, rows: [
${rows.map(r => "'" + r + "'").join(',\n')}
] };
if (typeof module !== 'undefined' && module.exports) module.exports = G; else root.LEVEL_GRID = G;
})(this);
`, 'utf8');
console.log('OK level_grid.js ' + W + 'x' + H + ' -> ' + GW + 'x' + GH + '  ' + PALETTE.map((p, i) => p[0] + ' ' + tot[i]).join(', '));
