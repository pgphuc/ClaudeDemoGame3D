/* level_check.js — soi 1 level: số liệu + lỗi + ảnh overlay cho người dựng level.
 *   node tools/level_check.js NN [out.svg | out.html | out.png]
 * In: hạt theo màu, số dây/ốc, segment/128, lỗi nạp, cảnh báo, cát tự rơi khi chưa cắt, độ thuần màu từng ngăn (vùng ô cát
 * bị dây/khung/thành bao kín), cắt hết dây có rút sạch 100% không (2 seed). out = lưới màu 800x1200 + dây/ốc/khung/số đếm ngược + lưới tọa độ 100 px.
 * PNG chụp bằng Chrome headless (đường dẫn lấy từ run.sh). */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const levelNumber = +process.argv[2], out = process.argv[3];
const suffix = fs.readdirSync(path.join(__dirname, '..', 'levels')).map(f => (/^lv(\d+)\.js$/.exec(f) || [])[1]).find(s => s && +s === levelNumber);
if (!suffix) { console.error('Dùng: node tools/level_check.js NN [out.svg|png]  (phải có levels/lvNN.js)'); process.exit(1); }
const level = require('../levels/lv' + suffix + '.js'), grid = require('../levels/grid' + suffix + '.js');
const line = (key, value) => console.log(JSON.stringify(key) + ': ' + JSON.stringify(value));

/* ---- overlay: vẽ từ data thô nên vẫn ra ảnh khi level nạp lỗi ---- */
function overlay() {
  const screws = level.screws, at = k => screws[k] || [k[0] === 'L' ? 0 : k[0] === 'R' ? 800 : +k.slice(1), k[0] === 'T' ? 0 : +k.slice(1)];
  const S = [], text = (x, y, t, size, fill) => S.push(`<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" stroke="#000" stroke-width="3" paint-order="stroke" text-anchor="middle" font-family="Arial" font-weight="bold">${t}</text>`);
  grid.rows.forEach((row, gy) => { for (let gx = 0, end; gx < grid.w; gx = end) { for (end = gx + 1; end < grid.w && row[end] === row[gx];) end++;
    S.push(`<rect x="${gx * 12.5}" y="${gy * 12.5}" width="${(end - gx) * 12.5 + 0.3}" height="12.8" fill="${grid.colors[+row[gx]].hex}"/>`); } });
  for (let v = 0; v <= 1200; v += 100) {
    if (v <= 800) { S.push(`<line x1="${v}" y1="0" x2="${v}" y2="1200" stroke="#0c8" stroke-width="1" opacity=".7"/>`); text(v, -12, v, 18, '#0fa'); }
    S.push(`<line x1="0" y1="${v}" x2="800" y2="${v}" stroke="#0c8" stroke-width="1" opacity=".7"/>`); text(-24, v + 6, v, 18, '#0fa');
  }
  (level.frames || []).forEach(f => { const pts = f.pts.map(p => Array.isArray(p) ? p : screws[p]); S.push(`<polygon points="${pts.join(' ')}" fill="none" stroke="#00e5ff" stroke-width="12" opacity=".85"/>`);
    text(pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length, f.id + ' [' + f.pins.join(' ') + ']', 18, '#00e5ff'); });
  const fuses = level.fuses || {};
  level.ropes.forEach(str => str.split('-').forEach((k, j, q) => { if (!j) return; const id = q[j - 1] + '-' + k, a = at(q[j - 1]), b = at(k);
    S.push(`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#000" stroke-width="11"/><line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${fuses[id] ? '#ff3020' : '#f5d79a'}" stroke-width="6"/>`);
    if (fuses[id]) { const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; S.push(`<circle cx="${x}" cy="${y}" r="20" fill="#1d1b26" stroke="#ff3020" stroke-width="3"/>`); text(x, y + 8, fuses[id], 22, '#fff'); } }));
  Object.keys(screws).forEach(k => { const p = screws[k]; S.push(`<circle cx="${p[0]}" cy="${p[1]}" r="13" fill="#cfd7e4" stroke="#000" stroke-width="3"/>`); text(p[0], p[1] - 17, k, 19, '#ff0'); });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1260" viewBox="-50 -40 900 1260"><rect x="-50" y="-40" width="900" height="1260" fill="#333"/>${S.join('')}</svg>`;
}
function writeImage() {
  const svg = overlay(), file = path.resolve(out);
  if (!/\.png$/i.test(file)) { fs.writeFileSync(file, /\.html?$/i.test(file) ? '<!DOCTYPE html><meta charset="utf-8"><body style="margin:0">' + svg : svg, 'utf8'); return line('overlay', file); }
  const chrome = /^CHROME="([^"]+)"/m.exec(fs.readFileSync(path.join(__dirname, 'run.sh'), 'utf8'))[1];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lvcheck-')), page = path.join(dir, 'o.svg');
  fs.writeFileSync(page, svg, 'utf8');
  try {
    execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--user-data-dir=' + path.join(dir, 'u'), '--window-size=900,1260', '--screenshot=' + file, 'file:///' + page.replace(/\\/g, '/')], { stdio: 'ignore', timeout: 20000 });
    line('overlay', fs.existsSync(file) ? file : 'LỖI: Chrome không ghi được ảnh');
  } finally { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch (e) {} }
}
if (out) writeImage();

/* ---- số liệu từ sim thật ---- */
const bars = level.ropes.reduce((a, s) => a + s.split('-').length - 1, 0), edges = (level.frames || []).reduce((a, f) => a + f.pts.length, 0);
line('level', { id: level.id, diff: level.diff, picture: level.picture, tut: level.tut, hintRope: level.hintRope, boxes: level.boxes.map(c => c.length), hidden: level.boxes.flat().filter(c => c.includes('?')).length, locked: level.boxes.flat().filter(c => c.includes('!')).length, fuses: Object.keys(level.fuses || {}).length, frames: (level.frames || []).length });
line('ropes', bars); line('screws', Object.keys(level.screws).length); line('segments', (bars + edges + 5) + '/128');
process.env.LV = String(levelNumber);
let sim;
try { const { CFG, Sim } = require('../game_core.js'); sim = new Sim(CFG); line('loadErrors', []); }
catch (e) {
  line('loadErrors', [e.message]);
  const count = grid.colors.map(() => 0); grid.rows.forEach(r => [...r].forEach(c => count[+c]++));
  line('gridCells (chưa trừ ô bị dây/khung chiếm)', grid.colors.map((c, i) => c.id + ' ' + count[i]).join(', '));
  process.exit(1);
}
line('grains', grid.colors.map((c, i) => c.id + ' ' + sim.colorTotal[i]).join(', ') + ' | total ' + sim.n);

const ropeIds = sim.ropes.map(r => r.id), warnings = [];
if (level.hintRope && !ropeIds.includes(level.hintRope)) warnings.push('hintRope không phải dây nào: ' + level.hintRope);
const has = { fuse: Object.keys(level.fuses || {}).length, frame: (level.frames || []).length, hidden: sim.boxes.some(b => b.hidden), lock: sim.boxes.some(b => b.lock) };
if (level.tut && !has[level.tut]) warnings.push('tut=' + level.tut + ' nhưng level không có mechanic đó');
if (sim.boxes.some(b => b.hidden && !b.row)) warnings.push("hộp '?' ở đầu cột: lộ màu ngay, vô nghĩa");
(level.sol || '').split(' ').filter(Boolean).forEach(id => { if (!ropeIds.includes(id)) warnings.push('sol có dây lạ ' + id); });
if (!level.sol) warnings.push('chưa có sol (test_replay cần)');
line('warnings', warnings);

sim.reset(1); for (let i = 0; i < 150; i++) sim.step();
line('grainsFallingWithoutCut', sim.n - sim.counts().pic);

/* ngăn = thành phần liên thông 4 hướng của ô có cát (ô bị dây/khung chiếm là vách, dải vách rộng hơn 1 ô nên không lọt chéo) */
const seen = new Uint8Array(grid.w * grid.h), compartments = [];
for (let start = 0; start < seen.length; start++) {
  if (seen[start] || sim.cellP[start] < 0) continue;
  const stack = [start], colors = grid.colors.map(() => 0); let cells = 0, sumX = 0, sumY = 0; seen[start] = 1;
  while (stack.length) {
    const k = stack.pop(), x = k % grid.w, y = k / grid.w | 0; cells++; sumX += x; sumY += y; colors[sim.type[sim.cellP[k]]]++;
    [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].forEach(([a, b]) => { const n = b * grid.w + a; if (a >= 0 && a < grid.w && b >= 0 && b < grid.h && !seen[n] && sim.cellP[n] >= 0) { seen[n] = 1; stack.push(n); } });
  }
  const top = colors.indexOf(Math.max(...colors));
  compartments.push({ at: [Math.round((sumX / cells + 0.5) * 12.5), Math.round((sumY / cells + 0.5) * 12.5)], cells, color: grid.colors[top].id, purity: colors[top] / cells });
}
const big = compartments.filter(c => c.cells >= 5).sort((a, b) => b.cells - a.cells);
line('compartments (>=5 ô)', big.length);
big.forEach(c => console.log('  [' + c.at + '] ' + c.cells + ' hạt, ' + c.color + ' ' + Math.round(c.purity * 100) + '%'));
line('purityAverage', Math.round(100 * big.reduce((a, c) => a + c.purity, 0) / big.length) + '% (theo ngăn) | ' + Math.round(100 * big.reduce((a, c) => a + c.purity * c.cells, 0) / big.reduce((a, c) => a + c.cells, 0)) + '% (theo hạt)');

/* cắt hết dây cùng lúc, băng được dọn liên tục: phải rút sạch */
const leftover = [1013, 2026].map(seed => {
  sim.reset(seed); sim.ropes.forEach((r, i) => sim.cut(i, true));
  for (let k = 0; k < 4000 && !(k > 30 && sim.quiet >= 120); k++) { sim.step(); for (let a = 0; a < sim.beltCap; a++) if (sim.slot[a] >= 0) { sim.st[sim.slot[a]] = 4; sim.slot[a] = -1; sim.beltN--; } sim.beltType.fill(0); }
  const c = sim.counts(); return c.pic + c.active + c.rest + c.belt;
});
line('drainAllCut', { leftover, pass: leftover.every(v => v === 0) });
