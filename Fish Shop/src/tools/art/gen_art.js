/* gen_art.js — sinh toàn bộ nguồn SVG vào Fish Shop/Assets/svg/.   node gen_art.js
 * Sau đó: node render_png.js  (SVG -> PNG 2x + asset_map.json).
 * Đơn vị trong viewBox = px trên màn 1080x1920 (trừ khách: đơn vị của SVG gốc, hiển thị x1.3).
 * Khách lấy từ "Choose A Seat/Assets/svg" (chỉ đọc). */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const OUT = path.join(ROOT, 'Assets', 'svg');
const SRC = path.join(ROOT, '..', 'Choose A Seat', 'Assets', 'svg');
fs.mkdirSync(OUT, { recursive: true });

const INK = '#111018', OL = '#1b1035';
let count = 0;
// w,h: cỡ hiển thị; scale: PNG = cỡ hiển thị * scale
function emit(key, w, h, body, { vb, scale = 2 } = {}) {
  fs.writeFileSync(path.join(OUT, key + '.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb || `0 0 ${w} ${h}`}" width="${w}" height="${h}" data-out="${Math.round(w * scale)}x${Math.round(h * scale)}">${body}</svg>\n`);
  count++;
}
const lg = (id, ...c) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${c.map((v, i) => `<stop offset="${i / (c.length - 1)}" stop-color="${v}"/>`).join('')}</linearGradient>`;
const rg = (id, stops, at = '') => `<radialGradient id="${id}" ${at}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`;
const P = (d, fill, stroke = 'none', sw = 0, x = '') => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round" ${x}/>`;
const line = (d, sw = 3, c = INK, x = '') => P(d, 'none', c, sw, x);
const rr = (x, y, w, h, r, f, s = 'none', sw = 0, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" stroke="${s}" stroke-width="${sw}" ${extra}/>`;
const circ = (x, y, r, f, s = 'none', sw = 0, x2 = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="${sw}" ${x2}/>`;
const clip = (id, d, inner) => `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`;
const f1 = v => v.toFixed(1);

/* ======================= CÁ (nhìn ngang, quay phải) ======================= */
// part = [d, fill, mức viền]; 'b' = thân (viền đậm), 'f' = vây (viền nhẹ), 's' = gai (viền rất mảnh)
const EDGE = { b: { white: 14, ink: 8, c: INK }, f: { white: 10, ink: 4.6, c: INK }, s: { white: 7, ink: 2.8, c: null } };
function sticker(parts, k, spineInk) {
  const col = e => e.c || spineInk;
  const layer = (key, color) => parts.map(([d, , lv = 'b']) => { const e = EDGE[lv]; return P(d, color || col(e), color || col(e), e[key] / k); }).join('');
  return layer('white', '#fff') + layer('ink') + parts.map(([d, fill, lv = 'b']) => P(d, fill, col(EDGE[lv]), (lv === 's' ? 1.2 : 2.4) / k)).join('');
}
const hi = d => line(d, 4, '#fff', 'opacity=".75"');
const eyeDot = (x, y, r) => circ(x, y, r + 1.8, '#fff') + circ(x, y, r, INK) + circ(x + 1.6, y - 1.6, r * .3, '#fff');
// mặt theo trạng thái: normal | scared | bite | full
function eye(state, x, y, r) {
  if (state === 'scared') return circ(x, y, r + 4, '#fff', INK, 2.4) + circ(x + 1, y + 1, r * .55, INK) + line(`M${x - 9} ${y - 8}L${x + 6} ${y - 15}`, 3.4);
  if (state === 'full') return circ(x, y, r + 3, '#fff') + line(`M${x - 6} ${y + 2}Q${x} ${y - 7} ${x + 6} ${y + 2}`, 3.6);
  if (state === 'bite') return eyeDot(x, y, r) + line(`M${x - 10} ${y - 12}L${x + 8} ${y - 4}`, 3.8);
  return eyeDot(x, y, r);
}
const oMouth = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="3.6" ry="5" fill="#4a0712" stroke="${INK}" stroke-width="2.4" transform="rotate(-20 ${x} ${y})"/>`;

function clown(st) {
  const body = 'M50 3C49 -13 32 -24 8 -24C-13 -24 -26 -13 -35 -8L-35 9C-26 15 -13 24 8 24C32 24 47 15 50 3Z';
  return sticker([
    ['M-31 -8C-40 -22 -55 -22 -55 -8C-58 -1 -58 5 -53 17C-45 23 -36 15 -31 9Z', '#ff7a18', 's'],
    ['M-24 -19C-22 -34 -10 -37 -4 -28C0 -40 22 -36 27 -20Z', '#ff8a2a', 's'],
    ['M-20 18C-20 35 -2 36 4 22Z', '#ff8a2a', 's'], ['M8 21C9 36 23 35 24 20Z', '#ff8a2a', 's'], [body, '#ff7a18', 'b']], 1, '#5a2304')
    + clip('cl', body, `<path d="M-60 9C-10 22 20 20 60 6V40H-60Z" fill="#d85408"/><g fill="#fff" stroke="${INK}" stroke-width="3"><path d="M16 -34C25 -14 25 14 16 34H27C35 14 35 -14 27 -34Z"/><path d="M-9 -34C-6 -18 -2 -10 6 -4C8 2 4 8 -3 12C-5 20 -7 27 -9 34H4C7 22 9 16 15 9C20 1 18 -9 10 -14C7 -20 5 -27 4 -34Z"/><path d="M-31 -30C-26 -10 -26 10 -31 30H-23C-18 10 -18 -10 -23 -30Z"/></g>`)
    + P('M14 5C0 0 -5 17 6 19C13 19 18 11 14 5Z', '#ff9a3c', INK, 2.4)
    + (st === 'scared' ? oMouth(44, 11) : line('M49 6Q45 10 40 9', 2.6))
    + eye(st, 39, -6, 4) + hi('M10 -19Q24 -19 31 -15') + line('M-50 -9L-40 -3M-51 6L-40 5', 2);
}
function tang() {
  const body = 'M51 3C45 -10 31 -30 4 -31C-19 -31 -30 -15 -36 -6L-36 6C-30 15 -19 30 4 31C28 31 43 17 51 3Z';
  return sticker([['M-34 -5L-55 -21C-50 -8 -50 8 -55 21L-34 5Z', '#ffd21c', 'f'], ['M30 -22C18 -43 -22 -42 -35 -9L-18 -14Z', '#1b3c96', 'f'],
    ['M26 23C12 43 -20 40 -35 9L-18 13Z', '#1b3c96', 'f'], [body, '#2272ee', 'b']], 1)
    + clip('tg', body, `<path d="M-60 12C-10 26 24 24 60 8V40H-60Z" fill="#1553bd"/><path d="M36 -10C22 -27 -12 -26 -20 -13C-28 -2 -36 -6 -40 -4V7C-28 8 -17 6 -13 -2C-9 -10 -2 -8 -3 -2C-4 8 -17 7 -14 14C-6 22 14 16 16 4C18 -8 27 -10 36 -10Z" fill="#101a55"/>`)
    + P('M17 5C2 1 -6 14 -2 19C6 20 15 15 17 5Z', '#ffd21c', INK, 2.4) + line('M51 5Q46 8 42 8', 2.6) + eye('normal', 33, -6, 4.2) + hi('M4 -26Q22 -26 32 -17');
}
function puffer() {
  const parts = [['M-30 -3L-55 -16C-50 -5 -50 7 -55 17L-30 6Z', '#f2a81d', 'f']], R = 33;
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * 6.2832 + .09; if (Math.abs(a - 3.14) < .35 || a < .45 || a > 6) continue;
    const q = (ang, r) => f1(6 + Math.cos(ang) * r) + ' ' + f1(Math.sin(ang) * r);
    parts.push([`M${q(a - .14, R)}L${q(a, R + 12)}L${q(a + .14, R)}Z`, '#ffc21e', 's']);
  }
  const body = 'M6 -34C25 -34 39 -20 40 -5Q46 -2 46 4Q46 10 39 12C36 25 23 34 6 34C-14 34 -28 19 -28 0C-28 -19 -14 -34 6 -34Z';
  parts.push([body, '#ffd62e', 'b']);
  return sticker(parts, 1, '#8a5306')
    + clip('pf', body, `<path d="M-40 9Q6 22 50 2V40H-40Z" fill="#fff6d8"/><path d="M-40 -40H0C-26 -20 -30 10 -16 40H-40Z" fill="#efaa14" opacity=".6"/><g fill="#8a4b12"><circle cx="-8" cy="-19" r="4.5"/><circle cx="7" cy="-24" r="3.4"/><circle cx="-16" cy="-4" r="3.6"/><circle cx="1" cy="-9" r="2.8"/></g>`)
    + P('M11 5C-2 -1 -7 15 3 18C10 17 14 11 11 5Z', '#f2a81d', INK, 2.4) + line('M45 4Q41 5 39 3', 2.6) + eye('normal', 24, -10, 4.6) + hi('M10 -28Q24 -26 31 -18');
}
/* Cá săn mồi có 2 trạng thái phải khác nhau ngay ở HÌNH BÓNG (không chỉ màu):
 *   ĐÓI (normal / bite / scared): thân thon, bụng hóp, mày xếch, mắt vàng con ngươi dọc, nhe răng, nhỏ dãi.
 *   NO  (full): bụng tròn to, mắt nhắm cười, miệng cười khép, má hồng, màu dịu; sư tử biển cụp gai ra sau. */
const huntEye = (x, y, r) => circ(x, y, r + 1.8, '#fff') + circ(x, y, r, '#ffe04a', INK, 2.4) + `<ellipse cx="${x + 1.5}" cy="${y}" rx="${r * .3}" ry="${r * .82}" fill="${INK}"/>` + circ(x + 3, y - 3, r * .2, '#fff');
const brow = (x, y) => P(`M${x - 15} ${y - 16}L${x + 13} ${y - 5}L${x + 11} ${y}L${x - 15} ${y - 8}Z`, INK, INK, 2.5);
const happyEye = (x, y) => line(`M${x - 9} ${y + 3}Q${x} ${y - 11} ${x + 9} ${y + 3}`, 7.5, '#fff') + line(`M${x - 9} ${y + 3}Q${x} ${y - 11} ${x + 9} ${y + 3}`, 4.2);
const cheek = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="8.5" ry="5.5" fill="#ff5f9e" opacity=".75"/>`;
const drool = (x, y) => P(`M${x} ${y}C${x + 2} ${y + 6} ${x + 6} ${y + 9} ${x + 6} ${y + 14}C${x + 6} ${y + 22} ${x - 6} ${y + 22} ${x - 6} ${y + 14}C${x - 6} ${y + 9} ${x - 2} ${y + 6} ${x} ${y}Z`, '#d9f6ff', '#1f7fc4', 2.4) + circ(x - 2, y + 13, 1.8, '#fff');

const LK = 1.2;
function lion(st) {
  const bite = st === 'bite', full = st === 'full', scared = st === 'scared';
  const body = full ? 'M50 4C46 -10 28 -23 4 -22C-18 -20 -30 -10 -37 -6L-37 8C-37 36 -18 61 10 61C40 61 60 36 50 4Z'
    : bite ? 'M54 -20C42 -28 24 -26 4 -22C-18 -19 -30 -8 -37 -5L-37 5C-22 5 -8 6 4 11C14 24 34 36 52 33L14 4Z'
      : 'M53 2C46 -14 26 -25 4 -22C-18 -20 -30 -8 -37 -5L-37 5C-22 5 -8 6 4 12C16 22 36 24 47 16Z';
  const spine = (bx, by, tx, ty) => { const dx = tx - bx, dy = ty - by, l = Math.hypot(dx, dy), nx = -dy / l * 3.6, ny = dx / l * 3.6; return `M${f1(bx + nx)} ${f1(by + ny)}L${tx} ${ty}L${f1(bx - nx)} ${f1(by - ny)}Z`; };
  const spines = (full
    ? [[22, -17, -8, -36], [10, -20, -24, -35], [-2, -21, -39, -30], [-13, -18, -50, -23], [-22, -14, -56, -14]]
    : [[24, -18, 36, -55], [14, -20, 18, -66], [3, -21, -3, -68], [-9, -19, -25, -63], [-18, -15, -43, -52]]).map(a => spine(...a));
  const tail = 'M-34 -6C-46 -22 -62 -22 -64 -12C-70 -4 -70 6 -63 14C-62 24 -46 22 -34 7Z';
  const anal = full ? 'M-26 30L-44 40L-32 44L-38 54L-20 50Z' : 'M-26 4L-44 24L-30 17L-32 30L-16 8Z';
  // vây ngực: đói = xoè nhọn quét ra sau (để lộ bụng hóp); no = vây nhỏ đặt trên bụng tròn
  const fan = full ? 'M8 20C-2 22 -14 24 -20 34L-10 35L-13 45L0 39L3 48L9 38C13 32 13 24 8 20Z'
    : 'M4 0C-8 4 -24 6 -42 16L-28 20L-40 34L-20 28L-18 42L-7 26L2 34L7 14C9 7 8 2 4 0Z';
  const red = full ? '#ee7f74' : '#d8332f', fin = full ? '#f49a86' : '#e8463a', fanFill = full ? '#f8ab94' : '#ee5a4a', edge = full ? '#a8454a' : '#7c161c';
  return `<g transform="scale(${LK})">`
    + sticker([[tail, full ? '#fbeae0' : '#f4ded3', 'f'], ...spines.map(d => [d, fin, 's']), [anal, fin, 'f'], [body, red, 'b']], LK, edge)
    + clip('ls', spines.join(''), `<g fill="none" stroke="#fff" stroke-width="6"><circle cx="2" cy="-12" r="33"/><circle cx="2" cy="-12" r="48"/></g>`)
    + `<g fill="${full ? '#e0746c' : '#c92a2a'}"><circle cx="-52" cy="-9" r="3.5"/><circle cx="-57" cy="3" r="3.5"/><circle cx="-47" cy="10" r="3"/><circle cx="-44" cy="-1" r="3"/></g>`
    + clip('lb', body, (full
      ? '<path d="M-60 26Q-8 4 66 20V80H-60Z" fill="#ffe0cc"/><g stroke="#fff6ee" stroke-width="6" fill="none"><path d="M14 -30Q6 -6 12 14"/><path d="M-3 -30Q-11 -6 -7 16"/><path d="M-20 -30Q-28 -4 -24 20"/></g>'
      + line('M-24 38Q8 50 44 36M-12 49Q10 56 30 50', 2.4, '#e8a08a') + circ(18, 44, 2.6, '#c9786a')
      : '<path d="M-50 2Q10 16 60 4V50H-50Z" fill="#9c1d24"/><g stroke="#fff6ee" stroke-width="6" fill="none"><path d="M14 -30Q6 0 14 40"/><path d="M-2 -30Q-10 -4 -2 30"/><path d="M-17 -30Q-24 -4 -16 24"/><path d="M-29 -30Q-34 0 -28 20"/></g>'))
    + (bite ? P('M54 -20L14 4L52 33C43 20 43 -5 54 -20Z', '#4a0712', INK, 2.8)
      + '<g fill="#fff"><path d="M50 -17L46 -1L39 -9Z"/><path d="M36 -9L33 3L26 -3Z"/><path d="M49 30L45 16L39 22Z"/><path d="M35 21L32 9L26 13Z"/></g>' + P('M28 17Q38 13 46 25', '#e8606a') : '')
    + P(fan, fanFill, edge, 1.8) + clip('lf', fan, `<g fill="none" stroke="#fff6ee" stroke-width="4"><circle cx="${full ? 8 : 4}" cy="${full ? 20 : 2}" r="17"/><circle cx="${full ? 8 : 4}" cy="${full ? 20 : 2}" r="32"/></g>`)
    + line(full ? 'M6 22L-12 33M7 23L-6 39M8 24L3 43' : 'M3 2L-33 17M3 3L-31 30M3 4L-17 36M4 4L0 29', 1.6, edge)
    + (full ? cheek(36, 9) + line('M50 9Q41 21 28 15', 3.6) + line('M28 15l-2 -5', 3) + happyEye(30, -7)
      : (bite ? '' : P('M54 2L28 9L45 18Z', '#4a0712', INK, 2.6) + '<g fill="#fff"><path d="M51 3L47 11L43 5Z"/><path d="M42 5.5L38 13L34 8Z"/><path d="M44 17L42 9.5L37 14Z"/></g>')
      + (scared ? eye('scared', 31, -7, 5) : huntEye(31, -6, 7) + brow(31, -6)) + drool(bite ? 40 : 44, bite ? 31 : 18))
    + (full || scared ? '' : line('M27 -22Q27 -33 36 -38', 3.6, '#7c161c'))
    + '</g>';
}
function shark(st) {
  const bite = st === 'bite', full = st === 'full';
  const body = full ? 'M87 5C76 -9 48 -24 14 -24C-20 -24 -46 -11 -62 -5L-62 5C-50 14 -42 51 6 52C52 53 80 29 87 5Z'
    : bite ? 'M83 -14C70 -24 46 -24 16 -23C-20 -23 -46 -11 -62 -4L-62 3C-44 3 -24 3 -6 7C10 20 48 38 72 37L32 6Z'
      : 'M88 4C76 -11 48 -23 16 -23C-20 -23 -46 -11 -62 -4L-62 3C-44 3 -24 3 -6 7C10 22 46 24 76 16Z';
  const main = full ? '#9dbcd6' : '#7d9ab5', fin = full ? '#8aaac6' : '#6f8ba6', dark = full ? '#84a5c2' : '#5d7894';
  return sticker([
    ['M-57 -5C-68 -14 -76 -32 -91 -42C-84 -23 -79 -10 -77 0C-79 8 -82 16 -87 27C-75 22 -65 12 -57 5Z', fin, 'f'],
    [full ? 'M20 -21C10 -36 -6 -46 -24 -43C-16 -36 -14 -29 -15 -21Z' : 'M19 -20C11 -37 -4 -54 -20 -57C-12 -43 -11 -32 -15 -20Z', fin, 'f'],
    ['M-34 -12C-38 -19 -43 -23 -49 -24C-46 -19 -46 -13 -47 -8Z', fin, 'f'],
    [full ? 'M-30 36C-34 44 -40 47 -48 47C-43 41 -43 34 -42 28Z' : 'M-30 4C-34 14 -40 19 -48 21C-43 14 -43 8 -43 2Z', fin, 'f'], [body, main, 'b']], 1)
    + clip('sh', body, (full
      ? '<path d="M95 6C68 14 44 4 20 14C-4 26 -34 14 -70 2V70H95Z" fill="#fbfdff"/>'
      : '<path d="M95 0C70 5 46 -2 24 3C2 9 -30 0 -70 0V50H95Z" fill="#fbfdff"/>') + `<path d="M-70 -30H95V-9C50 -17 0 -17 -70 2Z" fill="${dark}"/>`)
    + line('M22 -9Q16 0 21 9M31 -9Q25 0 30 9M40 -9Q34 0 39 8', 2.6)
    + P(full ? 'M22 27C18 39 8 47 -6 49C1 42 4 36 5 29Z' : 'M20 12C13 30 -2 44 -20 47C-11 37 -7 26 -6 12Z', dark, INK, 3)
    + (full
      ? line('M-20 42Q6 52 40 45', 2.4, '#a9c4da') + circ(14, 41, 2.6, '#7f9bb4') + cheek(60, 15) + line('M84 13Q72 28 52 19', 3.8) + line('M52 19l-3 -5', 3) + happyEye(58, -5)
      : (bite ? P('M83 -14L32 6L72 37C62 22 64 -2 83 -14Z', '#4a0712', INK, 3)
        + '<g fill="#fff"><path d="M79 -11L75 8L68 -4Z"/><path d="M66 -6L62 10L55 0Z"/><path d="M53 -2L49 11L43 3Z"/><path d="M71 35L68 19L60 28Z"/><path d="M57 25L54 12L46 17Z"/></g>'
        : P('M86 6C72 6 58 6 46 8C56 20 70 20 80 14Z', '#4a0712', INK, 3) + '<g fill="#fff"><path d="M84 6.5L79 14L75 7Z"/><path d="M74 7L69 15L65 7.5Z"/><path d="M64 7.5L59 14L55 8Z"/><path d="M78 15L74 9L70 17Z"/><path d="M68 17L64 10L60 16Z"/></g>')
      // xương sườn lộ trên bụng hóp
      + line('M2 6q-4 4 -2 8M-9 4q-4 3 -3 7', 2.2, '#7f9bb4')
      + huntEye(58, -9, 7) + brow(58, -9) + drool(bite ? 58 : 66, bite ? 31 : 20))
    + hi('M28 -17Q42 -18 52 -16');
}
// key, cỡ hiển thị [w,h], dịch hình để tâm thân nằm giữa ảnh, hàm vẽ
const FISH = [
  ['clown', 132, 100, [3, 0], clown, ['scared']], ['tang', 132, 100, [2, 0], tang, []], ['puffer', 132, 108, [4, 0], puffer, []],
  ['lion', 180, 180, [10, 3], lion, ['scared', 'bite', 'full']], ['shark', 200, 128, [2, 2], shark, ['bite', 'full']]];
FISH.forEach(([sp, w, h, [dx, dy], draw, vars]) => ['normal', ...vars].forEach(st =>
  emit('fish_' + sp + (st === 'normal' ? '' : '_' + st), w, h, `<g transform="translate(${dx} ${dy})">${draw(st)}</g>`, { vb: `${-w / 2} ${-h / 2} ${w} ${h}` })));

/* ======================= KHÁCH ======================= */
// màu phần thân kéo dài xuống sau quầy
const CUST = { lan: '#e8475a', phuc: '#f2b62a', nga: '#9b55c9', ha: '#27a86c', khoa: '#34284a', minh: '#ff8a1f', vy: '#4a3a78', dung: '#2f6b48' };
const DARK = '#1c1420';
function arm(d, color) { return line(d, 25, DARK) + line(d, 17, color) + line(d, 5, '#fff', 'opacity=".22"'); }
Object.entries(CUST).forEach(([name, hem]) => {
  const src = fs.readFileSync(path.join(SRC, name + '.svg'), 'utf8').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title>.*?<\/title>/, '');
  const ids = ['legs', 'back', 'face-idle', 'face-happy', 'face-sad', 'face-held', 'front'];
  const at = ids.map(id => src.indexOf(`<g id="${id}"`));
  if (at.some(i => i < 0)) throw new Error(name + ': thiếu lớp');
  const layer = Object.fromEntries(ids.map((id, i) => [id, src.slice(at[i], i + 1 < ids.length ? at[i + 1] : src.length).replace(' display="none"', '')]));
  // bỏ 2 tay giơ sẵn: đoạn từ tay áo trái tới trước thân áo
  const back = layer.back;
  const sleeveAt = back.search(/<path d="M9[24] 14[46] C/), torsoAt = back.search(/<path d="M8[28] 144 C102/);
  if (sleeveAt < 0 || torsoAt < 0) throw new Error(name + ': không tìm được tay');
  const groupStart = i => back.lastIndexOf('<g fill="#1c1420"', i);
  const noArms = back.slice(0, groupStart(sleeveAt)) + back.slice(groupStart(torsoAt));
  const sleeve = back.slice(sleeveAt).match(/fill="(#(?!1c1420)[0-9a-f]{6})"/)[1];
  const skinAt = back.search(/<path d="M44 158 C38/);
  const skin = back.slice(skinAt).match(/fill="(#(?!1c1420)[0-9a-f]{6})"/)[1];
  const sleeveLight = { phuc: '#e8eeff', khoa: '#eef2ff', lan: '#fff0e0' }[name] || sleeve;
  const skirt = P('M76 194L164 194L174 262L66 262Z', hem, DARK, 6);
  const restArm = arm('M86 160Q64 176 66 200', sleeveLight) + circ(67, 207, 10, skin, DARK, 4.5);
  // tay phải gập ra trước, nắm cổ túi tại (160,196)
  const gripArm = arm('M154 160Q190 172 188 192Q184 206 166 198', sleeveLight)
    + P('M148 190C148 183 156 182 162 184C170 183 175 189 173 197C175 204 169 210 161 209C152 211 146 205 148 198Z', skin, DARK, 4.5)
    + line('M150 193Q158 191 164 194M149 200Q157 199 163 201', 2.6, DARK) + P('M162 185C154 183 149 188 153 192C158 194 164 191 166 188Z', skin, DARK, 3);
  ['idle', 'happy', 'sad'].forEach(mood =>
    emit(`cust_${name}_${mood}`, 260, 325, skirt + noArms + layer['face-' + mood] + layer.front + restArm + gripArm, { vb: '20 0 200 250' }));
});

/* ======================= TÚI (điểm nắm = 80,44) ======================= */
const GX = 80, GY = 44;
const BAG = 'M72 58C66 70 40 78 28 100C16 122 14 146 28 158C40 169 58 163 76 167C96 171 122 170 136 157C150 143 146 118 133 100C120 82 94 74 89 58Z';
const WATER = 'M24 108Q42 101 62 107T102 106T142 104C150 126 148 146 136 157C122 170 96 171 76 167C58 163 40 169 28 158C16 148 16 128 24 108Z';
const TUFT = 'M74 30C68 22 58 20 52 8C62 12 66 6 70 3C72 12 76 12 80 2C84 12 90 10 94 4C94 12 102 10 110 9C102 20 94 22 87 30Z';
const bagDefs = `<defs>${lg('bw', '#8fe4ff', '#35a8e0')}</defs>`;
emit('bag_back', 160, 180, bagDefs + P(BAG, '#eafaff', 'none', 0, 'fill-opacity=".34"') + P(WATER, 'url(#bw)', 'none', 0, 'fill-opacity=".62"')
  + line('M76 62C62 92 44 100 36 130M86 62C98 90 118 100 126 128', 3, '#fff', 'opacity=".35"') + P(TUFT, '#eafaff', '#4d8fb8', 2.5, 'fill-opacity=".65"'));
emit('bag_front', 160, 180,
  // nước + mặt nước
  P(WATER, '#4cc4f4', 'none', 0, 'fill-opacity=".14"') + line('M24 108Q42 101 62 107T102 106T142 104', 3.2, '#f2ffff')
  // nếp gấp nylon toả từ cổ túi
  + line('M74 62C70 74 58 80 52 92M79 62C78 76 72 86 72 96M85 62C88 76 98 82 100 94M88 61C98 74 112 80 120 92', 2.4, '#fff', 'opacity=".9"')
  + line('M30 150Q40 152 44 162M132 154Q122 156 120 165M26 122Q34 126 34 136', 2, '#2f6d99', 'opacity=".55"')
  + line(BAG, 4.2, '#1d4f7a') + line(BAG, 1.6, '#fff')
  + line('M32 112C24 130 24 146 36 154', 7, '#fff', 'opacity=".85"') + line('M128 100C136 112 140 122 139 132', 4, '#fff', 'opacity=".8"')
  + circ(122, 146, 4.5, 'none', '#fff', 2) + circ(112, 156, 2.6, 'none', '#fff', 1.6)
  // chùm nylon trên tay nắm + cổ buộc dưới tay
  + P(TUFT, '#f4fdff', '#1d4f7a', 3, 'fill-opacity=".45"') + line('M70 10Q74 20 77 28M92 10Q87 20 83 28', 2, '#fff')
  + P('M70 57Q80 62 91 57L90 64Q80 69 71 64Z', '#ff5a68', '#7c1622', 2.4) + line('M88 63q10 6 9 15M86 65q2 8 -2 14', 3, '#ff5a68'));

/* ======================= BONG BÓNG + FX ======================= */
emit('bubble', 256, 256, `<defs>${rg('a', [[0, '#8fe0ff', .02], [.65, '#5cc4ff', .1], [1, '#b8f2ff', .5]], 'cx=".45" cy=".4" r=".62"')}${rg('b', [[.74, '#9ee8ff', 0], [.93, '#c9a8ff', .2], [1, '#e8ffff', .5]])}</defs>`
  + circ(128, 128, 125, 'url(#a)') + circ(128, 128, 125, 'url(#b)') + circ(128, 128, 123, 'none', '#d9f8ff', 4) + circ(128, 128, 115, 'none', '#7fe4ff', 7, 'opacity=".25"')
  + line('M20 112A110 110 0 0 1 100 22', 9, '#fff', 'opacity=".8"') + circ(19, 146, 5, '#fff') + line('M233 170A114 114 0 0 1 175 231', 6, '#bff4ff', 'opacity=".75"') + circ(188, 46, 7, '#fff', 'none', 0, 'opacity=".8"'));
{
  let o = circ(96, 96, 66, 'none', '#fff', 9, `stroke-dasharray="44 22 20 18" stroke-linecap="round"`) + circ(96, 96, 54, 'none', '#bff0ff', 4, 'opacity=".55"');
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + .25; o += line(`M${f1(96 + Math.cos(a) * 75)} ${f1(96 + Math.sin(a) * 75)}L${f1(96 + Math.cos(a) * 90)} ${f1(96 + Math.sin(a) * 90)}`, i % 2 ? 6 : 4, '#fff'); }
  emit('fx_ring', 192, 192, o);
}
emit('fx_droplet', 32, 40, P('M16 3C24 16 29 22 29 27C29 34 23 37 16 37C9 37 3 34 3 27C3 22 8 16 16 3Z', '#cff4ff', '#2f8fd0', 3) + line('M10 26q0 5 5 7', 3, '#fff'));
emit('fx_splash', 200, 120, `<ellipse cx="100" cy="102" rx="82" ry="13" fill="none" stroke="#fff" stroke-width="5"/>`
  + P('M42 102C44 86 28 66 20 56C48 64 56 76 62 88C60 64 68 50 68 36C84 52 84 70 86 86H108C110 68 118 46 138 30C134 50 140 66 136 86C142 72 156 60 180 56C172 70 154 84 158 102Q100 118 42 102Z', '#e2fbff', '#2f9fe0', 4)
  + [[18, 34, 7], [46, 18, 5], [146, 14, 7], [182, 34, 5], [104, 16, 5]].map(([x, y, r]) => circ(x, y, r, '#e2fbff', '#2f9fe0', 3)).join(''));
const star = (x, y, r) => P(`M${x} ${y - r}Q${x + r * .18} ${y - r * .18} ${x + r} ${y}Q${x + r * .18} ${y + r * .18} ${x} ${y + r}Q${x - r * .18} ${y + r * .18} ${x - r} ${y}Q${x - r * .18} ${y - r * .18} ${x} ${y - r}Z`, '#fff6a0', '#e08a00', 3);
emit('fx_sparkle', 48, 48, star(24, 24, 21));
emit('fx_warning', 72, 68, P('M36 7L66 60H6Z', '#ff2e3f', '#fff', 9) + P('M36 7L66 60H6Z', '#ff2e3f', '#7a0010', 2) + P('M31 23H41L39 43H33Z', '#fff') + circ(36, 52, 5, '#fff'));
emit('fx_sweat', 40, 48, P('M20 4C30 19 34 26 34 32C34 40 28 44 20 44C12 44 6 40 6 32C6 26 10 19 20 4Z', '#dff8ff', '#1f7fc4', 3.5) + line('M13 31q0 6 6 8', 3, '#8fd8ff'));
emit('fx_tick', 64, 64, `<defs>${lg('g', '#a6f04a', '#2a9a2a')}</defs>` + circ(32, 32, 27, 'url(#g)', '#fff', 6) + circ(32, 32, 30.5, 'none', OL, 2) + line('M19 33l9 9l18 -20', 9, '#fff'));
{
  const burst = (n, R, r, fill, stroke, sw) => { let d = ''; for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI, q = i % 2 ? r : R * (i % 4 ? .86 : 1); d += (i ? 'L' : 'M') + f1(80 + Math.cos(a) * q) + ' ' + f1(80 + Math.sin(a) * q); } return P(d + 'Z', fill, stroke, sw); };
  emit('fx_bite', 160, 160, burst(12, 76, 50, '#ffd23a', '#7a3d00', 4) + burst(10, 56, 40, '#fff', 'none', 0)
    // hai hàm răng đang ngoạm
    + P('M42 66Q80 30 118 66L106 62L98 78L90 60L80 78L70 60L62 78L54 62Z', '#ff5262', '#5a0a18', 4)
    + P('M42 98Q80 134 118 98L106 102L98 86L90 104L80 86L70 104L62 86L54 102Z', '#ff5262', '#5a0a18', 4));
}

/* ======================= CẢNH ======================= */
{ // nền nước, đục
  let o = `<defs>${lg('s', '#1d77d6', '#0c3f9c', '#071a55')}</defs>` + rr(0, 0, 1080, 1920, 0, 'url(#s)');
  [[90, 70], [380, 50], [690, 90], [930, 60]].forEach(([x, w]) => o += `<path d="M${x} 0h${w}L${x - 100} 1920h${-w * 1.6}Z" fill="#9fe4ff" opacity=".06"/>`);
  for (let i = 0; i < 46; i++) o += `<circle cx="${(i * 197 + 53) % 1080}" cy="${(i * 331 + 71) % 1920}" r="${3 + i * 7 % 9}" fill="#bfeaff" fill-opacity=".12" stroke="#cdf1ff" stroke-opacity=".4" stroke-width="2"/>`;
  [[20, 1, '#1fae86'], [62, .7, '#e0568f'], [636, .55, '#1fae86'], [672, .8, '#e0568f'], [1052, 1, '#1fae86'], [1015, .6, '#e0568f']].forEach(([x, k, c]) =>
    o += `<path d="M${x} 1920q-30 ${f1(-78 * k)} 0 ${f1(-143 * k)}t0 ${f1(-117 * k)}" fill="none" stroke="${c}" stroke-width="22" stroke-linecap="round" opacity=".8"/>`);
  emit('bg_water', 1080, 1920, o, { scale: 1 });
}
function planks(y, h, fill) { let o = rr(0, y, 1080, h, 0, fill); for (let x = 0; x < 1080; x += 108) o += line(`M${x} ${y}V${y + h}`, 4, '#3a1706', 'opacity=".4"') + line(`M${x + 5} ${y}V${y + h}`, 2, '#ffd9a0', 'opacity=".2"'); return o; }
const woodDefs = lg('wood', '#b9692f', '#8c4518', '#66300f') + lg('top', '#f0b36a', '#c87b34', '#9a5520');
{ // tường + mái hiên + đèn, y màn 170..600
  let o = `<defs>${woodDefs}${lg('wall', '#7a3f2a', '#a85f35', '#c57a3e')}${lg('awR', '#ff6d5e', '#ee3b45', '#b91f3a')}${lg('awW', '#fffdf2', '#ffeccb', '#eec99a')}${rg('glow', [[0, '#ffe9a0', .75], [1, '#ffd060', 0]])}</defs>`;
  o += planks(170, 430, 'url(#wall)');
  [285, 565, 822].forEach(x => o += circ(x, 318, 85, 'url(#glow)') + line(`M${x} 230V296`, 5, OL) + P(`M${x - 30} 318Q${x - 26} 290 ${x} 290T${x + 30} 318Z`, '#2c7a70', OL, 4) + `<ellipse cx="${x}" cy="322" rx="17" ry="11" fill="#fff6b0" stroke="#ffb52e" stroke-width="3"/>`);
  for (let i = 0; i < 12; i++) o += P(`M${i * 90} 180H${(i + 1) * 90}V204A45 27 0 0 1 ${i * 90} 204Z`, `url(#${i % 2 ? 'awW' : 'awR'})`, OL, 3);
  o += rr(-10, 170, 1100, 20, 9, 'url(#wood)', OL, 4);
  emit('bg_shop', 1080, 430, o, { vb: '0 170 1080 430' });
}
{ // quầy gỗ, mặt quầy tại y màn 545
  let o = `<defs>${woodDefs}</defs>` + planks(578, 350, 'url(#wood)');
  o += rr(-10, 545, 1100, 44, 8, 'url(#top)', OL, 4) + line('M0 553H1080', 4, '#ffe2ac', 'opacity=".7"') + rr(-10, 800, 1100, 20, 6, 'url(#top)', OL, 3) + rr(-10, 914, 1100, 18, 4, '#5a2a0e', OL, 3);
  emit('counter', 1080, 390, o, { vb: '0 540 1080 390' });
}
{ // bể: ảnh 1040x304 đặt tại (20,592)
  const L = 34, R = 1046, T = 606, B = 884, vb = { vb: '20 592 1040 304' };
  const body = `M${L} ${T + 30}V${B - 24}Q${L} ${B} ${L + 24} ${B}H${R - 24}Q${R} ${B} ${R} ${B - 24}V${T + 30}`;
  let o = `<defs>${lg('water', '#8fe6ff', '#35aee8', '#1a75c4')}</defs><ellipse cx="540" cy="${B + 3}" rx="518" ry="9" fill="#000" opacity=".3"/>`;
  o += P(`M${L} ${T + 30}L${L + 28} ${T}H${R - 28}L${R} ${T + 30}`, '#a9e2fa', '#e4fbff', 6, 'fill-opacity=".5"') + P(body + 'Z', 'url(#water)');
  [[70, 1, '#2fbf5b'], [100, .65, '#e0568f'], [975, .9, '#2fbf5b'], [1008, .6, '#e0568f'], [548, .45, '#2fbf5b'], [330, .35, '#2fbf5b']].forEach(([x, k, c]) => o += line(`M${x} ${B - 22}q-22 ${-40 * k} 0 ${-80 * k}t0 ${-80 * k}`, 13, c));
  const col = ['#ffcf6b', '#ff8d6b', '#c9a6ff', '#fff0c2', '#7fd6c0'];
  for (let j = 0; j < 100; j++) o += `<ellipse cx="${L + 16 + j * 10}" cy="${B - 14 - (j * 7 % 3) * 5}" rx="12" ry="9" fill="${col[j % 5]}" stroke="${OL}" stroke-width="1.5"/>`;
  emit('tank_back', 1040, 304, o, vb);
  let f = `<path d="${body}Z" fill="#bfefff" fill-opacity=".07"/>`;
  f += line(`M${L + 4} ${T + 42}q60 -9 120 0${'t120 0'.repeat(7)}`, 5, '#e9feff');
  [[190, 720, 7], [204, 690, 4], [740, 800, 6], [752, 772, 4], [960, 690, 5]].forEach(([x, y, r]) => f += circ(x, y, r, '#ffffff40', '#fff', 2));
  f += line(body, 8, '#e4fbff') + line(`M${L} ${T + 30}H${R}`, 10, '#fff') + line(`M${L + 15} ${T + 60}V${B - 60}M${R - 15} ${T + 60}V${T + 130}`, 8, '#fff', 'opacity=".4"');
  emit('tank_front', 1040, 304, f, vb);
}
emit('chalkboard', 222, 300, `<defs>${woodDefs}</defs>` + rr(4, 4, 214, 292, 16, 'url(#top)', OL, 5) + rr(19, 19, 184, 262, 8, '#24453f', OL, 3)
  + line('M34 268q20 -6 40 0M150 30q18 6 36 0M160 270q12 -4 24 0', 3, '#fff', 'opacity=".2"'));
// miệng răng nhỏ (luôn thẳng) ở trên + mũi tên to: icon_eats chỉ SANG PHẢI, icon_eats_down chỉ XUỐNG
const chomp = P('M7 11C12 -1 36 -1 41 11C36 23 12 23 7 11Z', '#4a0712', '#ff4d5e', 3.5) + P('M12 5H24L18 13ZM24 5H36L30 13ZM18 18H30L24 10Z', '#fff');
emit('icon_eats', 48, 48, '<g transform="translate(24 24) scale(.94) translate(-24 -24)">' + chomp + P('M3 29H25V23L46 35L25 47V41H3Z', '#fff', OL, 3) + '</g>');
emit('icon_eats_down', 48, 48, '<g transform="translate(24 24) scale(.94) translate(-24 -24)">' + chomp + P('M18 24H30V33H42L24 47L6 33H18Z', '#fff', OL, 3) + '</g>');

/* ======================= UI (không chữ) ======================= */
const uiDefs = `<defs>${lg('blueui', '#47a6ff', '#2168e0', '#1440a8')}${lg('green', '#a6f04a', '#48c02c', '#1f8a25')}${lg('gold', '#fff2a0', '#ffc62e', '#d98308')}${lg('cream', '#fff0c8', '#f2c579', '#d89b4e')}${lg('mint', '#eaffc0', '#a9e66a', '#6fbf3a')}${lg('grey', '#9aa6c6', '#6d7796', '#4b5478')}</defs>`;
// ảnh = khung w x h + lề 8 mỗi bên + 8 bóng đổ phía dưới
const chunk = (w, h, r, f) => rr(8, 16, w, h, r, '#08123f', 'none', 0, 'opacity=".55"') + rr(8, 8, w, h, r, f, 'url(#gold)', 9) + rr(3, 3, w + 10, h + 10, r + 4, 'none', OL, 3) + rr(18, 17, w - 20, h * .3, r * .5, '#fff', 'none', 0, 'opacity=".22"');
const ui = (key, w, h, r, f, extra = '') => emit(key, w + 16, h + 24, uiDefs + chunk(w, h, r, f) + extra);
ui('ui_counter', 250, 90, 45, 'url(#blueui)');
ui('ui_level', 300, 108, 40, 'url(#green)');
ui('ui_order', 182, 58, 22, 'url(#cream)');
ui('ui_order_done', 182, 58, 22, 'url(#mint)');
ui('ui_meter', 420, 62, 26, 'url(#blueui)', rr(210, 22, 204, 34, 10, '#0a1f6e', '#66a8ff', 2));
ui('ui_btn_green', 300, 100, 36, 'url(#green)');
ui('ui_btn_blue', 132, 128, 30, 'url(#blueui)');
ui('ui_booster_locked', 132, 128, 30, 'url(#grey)', `<g transform="translate(74 74)">${line('M-17 -8v-12a17 17 0 0 1 34 0v12', 10, '#fff')}${rr(-27, -10, 54, 42, 9, '#ffd23f', OL, 5)}${circ(0, 8, 6, OL)}${line('M0 10v10', 5, OL)}</g>`);
ui('ui_panel', 860, 900, 60, 'url(#blueui)', rr(46, 150, 784, 710, 34, '#fff0c8', '#1440a8', 6));
{
  let g = ''; for (let i = 0; i < 8; i++) g += `<rect x="-9" y="-38" width="18" height="18" rx="4" transform="rotate(${i * 45})"/>`;
  emit('icon_gear', 96, 96, `<g transform="translate(48 48)" fill="#fff" stroke="${OL}" stroke-width="7" paint-order="stroke">${g}<circle r="27"/></g>` + circ(48, 48, 11, '#1d5bd8', OL, 3));
}
emit('icon_customer', 64, 64, P('M8 58C8 40 20 34 32 34C44 34 56 40 56 58Z', '#fff', OL, 5) + circ(32, 20, 14, '#fff', OL, 5));

console.log(count + ' SVG -> ' + OUT);
