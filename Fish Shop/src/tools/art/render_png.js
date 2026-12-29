/* render_png.js — Assets/svg/*.svg -> Assets/<key>.png (cỡ theo data-out="RỘNGxCAO") bằng Chrome headless,
 * rồi ghi asset_map.json.   node render_png.js
 * Đặt biến môi trường CHROME nếu Chrome nằm chỗ khác. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const ASSETS = path.join(__dirname, '..', '..', '..', 'Assets');
const jobs = fs.readdirSync(path.join(ASSETS, 'svg')).filter(f => f.endsWith('.svg')).sort()
  .map(f => ({ key: path.basename(f, '.svg'), svg: fs.readFileSync(path.join(ASSETS, 'svg', f), 'utf8') }));

function page(jobs) { // chạy trong Chrome
  Promise.all(jobs.map(j => new Promise((ok, fail) => {
    const doc = new DOMParser().parseFromString(j.svg, 'image/svg+xml');
    const [W, H] = doc.documentElement.getAttribute('data-out').split('x').map(Number);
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

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'render_png_'));
try {
  const html = path.join(tmp, 'r.html');
  fs.writeFileSync(html, '<!DOCTYPE html><meta charset="utf-8"><pre id="out"></pre><script>(' + page + ')(' + JSON.stringify(jobs).replace(/</g, '\\u003c') + ')</script>');
  const dom = execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + path.join(tmp, 'p'),
    '--virtual-time-budget=60000', '--dump-dom', 'file:///' + html.replace(/\\/g, '/')], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  const m = dom.match(/<pre id="out">BEGIN\|([^<]*)\|END/);
  if (!m) throw new Error((dom.match(/<pre id="out">ERROR\|([^<]*)\|END/) || [0, 'Chrome không trả kết quả'])[1]);
  let bytes = 0;
  const keys = m[1].split('|').map(s => {
    const n = s.indexOf('='), buf = Buffer.from(s.slice(n + 1), 'base64');
    fs.writeFileSync(path.join(ASSETS, s.slice(0, n) + '.png'), buf); bytes += buf.length;
    return s.slice(0, n);
  });
  fs.writeFileSync(path.join(ASSETS, 'asset_map.json'), JSON.stringify({ fbx: {}, textures: keys }, null, 1) + '\n');
  console.log(keys.length + ' PNG, ' + (bytes / 1048576).toFixed(2) + ' MB');
} finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* Chrome còn giữ file */ } }
