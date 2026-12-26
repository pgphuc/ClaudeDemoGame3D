/* render_svg.js — Assets/svg/*.svg -> Assets/<key>.png (nền trong) bằng Chrome headless, rồi ghi
 * danh sách key vào "textures" của asset_map.json.   node src/tools/render_svg.js
 * SVG nhân vật có các lớp: #legs, #back, #face-idle|happy|sad|held, #front
 *   -> <tên>_legs.png và <tên>_<mood>.png (back + 1 mặt + front, không chân).
 * SVG không có #face-idle -> 1 ảnh <tên>.png, cỡ theo data-out="RỘNGxCAO" (không có thì SIZE x SIZE). */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const ASSETS = path.join(__dirname, '..', '..', 'Assets');
const SIZE = 320; // px mỗi cạnh PNG
const MOODS = ['idle', 'happy', 'sad', 'held'];

const jobs = [];
fs.readdirSync(path.join(ASSETS, 'svg')).filter(f => f.endsWith('.svg')).sort().forEach(f => {
  const name = path.basename(f, '.svg'), svg = fs.readFileSync(path.join(ASSETS, 'svg', f), 'utf8');
  if (!svg.includes('id="face-idle"')) { jobs.push({ key: name, svg, show: null }); return; }
  jobs.push({ key: name + '_legs', svg, show: ['legs'] });
  MOODS.forEach(m => jobs.push({ key: name + '_' + m, svg, show: ['back', 'face-' + m, 'front'] }));
});

function page(jobs, SIZE) { // chạy trong Chrome
  Promise.all(jobs.map(j => new Promise((ok, fail) => {
    const doc = new DOMParser().parseFromString(j.svg, 'image/svg+xml');
    if (j.show) [].forEach.call(doc.documentElement.children, g => {
      if (g.tagName !== 'g') return;
      if (j.show.includes(g.id)) g.removeAttribute('display'); else g.setAttribute('display', 'none');
    });
    const [W, H] = (doc.documentElement.getAttribute('data-out') || SIZE + 'x' + SIZE).split('x').map(Number);
    doc.documentElement.setAttribute('width', W); doc.documentElement.setAttribute('height', H);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      c.getContext('2d').drawImage(img, 0, 0, W, H);
      ok(j.key + '=' + c.toDataURL('image/png').split(',')[1]);
    };
    img.onerror = () => fail(new Error('SVG hỏng: ' + j.key));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(doc));
  }))).then(r => { document.getElementById('out').textContent = 'BEGIN|' + r.join('|') + '|END'; },
    e => { document.getElementById('out').textContent = 'ERROR|' + e.message + '|END'; });
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'render_svg_'));
try {
  const html = path.join(tmp, 'r.html');
  fs.writeFileSync(html, '<!DOCTYPE html><meta charset="utf-8"><pre id="out"></pre><script>(' + page + ')(' +
    JSON.stringify(jobs).replace(/</g, '\\u003c') + ',' + SIZE + ')</script>');
  const dom = execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + path.join(tmp, 'p'),
    '--virtual-time-budget=20000', '--dump-dom', 'file:///' + html.replace(/\\/g, '/')],
    { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  const m = dom.match(/<pre id="out">BEGIN\|([^<]*)\|END/);
  if (!m) throw new Error((dom.match(/<pre id="out">ERROR\|([^<]*)\|END/) || [0, 'Chrome không trả kết quả'])[1]);
  let bytes = 0;
  const keys = m[1].split('|').map(s => {
    const n = s.indexOf('='), buf = Buffer.from(s.slice(n + 1), 'base64');
    fs.writeFileSync(path.join(ASSETS, s.slice(0, n) + '.png'), buf); bytes += buf.length;
    return s.slice(0, n);
  });
  const mapFile = path.join(ASSETS, 'asset_map.json'), map = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
  map.textures = keys;
  fs.writeFileSync(mapFile, JSON.stringify(map, null, 1) + '\n');
  console.log(keys.length + ' PNG, ' + (bytes / 1048576).toFixed(2) + ' MB');
} finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* Chrome còn giữ file */ } }
