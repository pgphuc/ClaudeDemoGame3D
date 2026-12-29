/* gen_levels.js — sinh dữ liệu màn bằng leo đồi. KHÔNG chạy lúc game chạy; kết quả dán vào rules.js.
 *   node tools/gen_levels.js <màn 1..10> [seed] [số giây]
 * In ra 1 dòng JSON {orders, bubbles} đạt: tỉ lệ thắng chạm bừa trong khoảng mục tiêu, bot tham lam
 * gần mục tiêu, có lời giải (cả khi chỉ chạm bóng thấy được), chiến thuật ngây thơ không thắng
 * (màn >= 2), cá săn mồi không chung bóng với mồi. */
'use strict';
const R = require('../rules.js');
const B = require('./bots.js');

// khách, khoảng thắng chạm bừa, mục tiêu bot tham lam, loài, số cá trung lập dư, dư con mồi, số đơn cá săn mồi
const SPECS = [
  { n: 5,  rand: [.62, .78],   greedy: .99, sp: 'ctp',   extra: [6, 12], prey: [0, 2] },
  { n: 6,  rand: [.37, .48],   greedy: .85, sp: 'ctpl',  extra: [2, 10], prey: [3, 3], orders: { l: [1, 2] }, minShort: .02, greedyTol: .13 },
  { n: 7,  rand: [.27, .33],   greedy: .76, sp: 'ctpls', extra: [2, 9],  prey: [3, 5], orders: { l: [1, 2], s: [1, 2] } },
  { n: 8,  rand: [.17, .23],   greedy: .67, sp: 'ctpls', extra: [2, 9],  prey: [3, 5], orders: { l: [1, 3], s: [1, 2] } },
  { n: 9,  rand: [.11, .155],  greedy: .57, sp: 'ctpls', extra: [2, 9],  prey: [3, 4], orders: { l: [2, 3], s: [1, 3] } },
  { n: 10, rand: [.068, .11],  greedy: .48, sp: 'ctpls', extra: [2, 9],  prey: [3, 4], orders: { l: [2, 3], s: [2, 3] } },
  { n: 11, rand: [.038, .068], greedy: .39, sp: 'ctpls', extra: [2, 9],  prey: [3, 4], orders: { l: [2, 3], s: [2, 3] } },
  { n: 12, rand: [.02, .04],   greedy: .30, sp: 'ctpls', extra: [2, 9],  prey: [3, 4], orders: { l: [2, 4], s: [2, 3] }, minShort: .25 },
  { n: 14, rand: [.009, .022], greedy: .21, sp: 'ctpls', extra: [2, 9],  prey: [3, 4], orders: { l: [3, 4], s: [2, 4] } },
  { n: 15, rand: [.003, .011], greedy: .12, sp: 'ctpls', extra: [2, 9],  prey: [2, 3], orders: { l: [3, 4], s: [2, 4] } }
];

const level = +process.argv[2], spec = SPECS[level - 1];
const rnd = B.rng((+process.argv[3] || 1) * 977 + level);
const LIMIT = (+process.argv[4] || 500) * 1000;
const int = (a, b) => a + (rnd() * (b - a + 1) | 0);
const pick = a => a[rnd() * a.length | 0];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const count = (str, c) => str.split(c).length - 1;
const bad = b => (b.includes('l') && b.includes('s')) || (b.includes('c') && b.includes('l'));
const has = k => spec.sp.includes(k);

const distinctStart = o => new Set(o.slice(0, 3)).size === 3;
function makeOrders() {
  for (;;) {
    let o = '';
    for (let i = 0; i < spec.n; i++) o += pick(spec.sp.split(''));
    if (spec.orders && Object.entries(spec.orders).some(([k, [a, b]]) => count(o, k) < a || count(o, k) > b)) continue;
    if (!count(o, 'c') || !count(o, 't') && !count(o, 'p')) continue;
    if (level <= 3 && !distinctStart(o)) continue;              // màn dạy: 3 khách đầu khác loài
    return o;
  }
}
function fishFor(orders) {
  let f = '';
  for (const c of orders) f += c + c + c;
  f += 'c'.repeat(int(...spec.prey));                  // [CLR-5] dư cá hề
  if (has('s')) f += 'l'.repeat(int(...spec.prey));    // [CLR-5] dư cá mao tiên
  for (let i = int(...spec.extra); i > 0; i--) f += rnd() < .5 ? 't' : 'p';
  return f;
}
function partition(fish) {
  for (let tries = 0; tries < 500; tries++) {
    const q = shuffle(fish.split('')), out = [];
    let ok = true;
    while (q.length && ok) {
      let n = pick([2, 3, 3, 3, 4, 4]);
      if (q.length <= 4) n = q.length; else if (q.length - n === 1) n = n === 4 ? 3 : n + 1;
      let b = '';
      for (let i = 0; i < q.length && b.length < n;) if (bad(b + q[i])) i++; else b += q.splice(i, 1)[0];
      if (b.length < 2) ok = false; else out.push(b);
    }
    if (ok) return out;
  }
  return null;
}
function randomGenome() {
  for (;;) { const orders = makeOrders(), bubbles = partition(fishFor(orders)); if (bubbles) return { orders, bubbles }; }
}
function mutate(g) {
  const o = { orders: g.orders, bubbles: g.bubbles.slice() };
  const r = rnd();
  if (r < .34) {                                                       // đổi 2 cá giữa 2 bóng
    const i = int(0, o.bubbles.length - 1), j = int(0, o.bubbles.length - 1);
    const a = o.bubbles[i].split(''), b = o.bubbles[j].split(''), x = int(0, a.length - 1), y = int(0, b.length - 1);
    [a[x], b[y]] = [b[y], a[x]];
    if (i === j || bad(a.join('')) || bad(b.join(''))) return null;
    o.bubbles[i] = a.join(''); o.bubbles[j] = b.join('');
  } else if (r < .52) {                                                // đổi thứ tự 2 khách
    const a = o.orders.split(''), i = int(0, a.length - 1), j = int(0, a.length - 1);
    [a[i], a[j]] = [a[j], a[i]]; o.orders = a.join('');
    if (level <= 3 && !distinctStart(o.orders)) return null;
  } else if (r < .66) {                                                // đổi chỗ 2 bóng
    const i = int(0, o.bubbles.length - 1), j = int(0, o.bubbles.length - 1);
    [o.bubbles[i], o.bubbles[j]] = [o.bubbles[j], o.bubbles[i]];
  } else {                                                             // đổi đơn hàng / số cá dư
    if (r < .86) o.orders = makeOrders();
    const p = partition(fishFor(o.orders));
    if (!p) return null;
    o.bubbles = p;
  }
  return o;
}

const games = spec.rand[0] > .05 ? 300 : spec.rand[0] > .015 ? 800 : 2000;
function score(g) {
  const lv = R.parseLevel(g);
  let w = 0, gw = 0, sh = 0;
  const rr = B.rng(4242), rg = B.rng(999);
  for (let k = 0; k < games; k++) { const s = B.random(lv, rr).s; if (s.status === 'win') w++; else if (s.reason.kind === 'short') sh++; }
  const short = sh / games, miss = Math.max(0, (spec.minShort || 0) - short) * 6;
  const mid = (spec.rand[0] + spec.rand[1]) / 2, rate = w / games;
  const e1 = Math.abs(Math.log((rate + .2 * mid) / (1.2 * mid)));
  if (e1 > 1.6) return { v: e1 * 4 + 5 + miss, rate, gr: -1, short };
  const gg = 250;
  for (let k = 0; k < gg; k++) if (B.greedy(lv, rg).status === 'win') gw++;
  const gr = gw / gg;
  return { v: e1 * 2 + Math.abs(gr - spec.greedy) * 3 + miss, rate, gr, short };
}
function trivialWins(lv) {
  if (level < 2) return 0;
  if (B.ordered(lv, 1) === 'win' || B.ordered(lv, -1) === 'win') return 1;
  for (const k in B.POSITION) if (B.positional(lv, 1000 + level * 77, k) === 'win') return 1;
  return 0;
}
function acceptable(g, s) {
  if (s.short < (spec.minShort || 0)) return false;          // ăn thịt phải thật sự gây thua
  if (s.rate < spec.rand[0] || s.rate > spec.rand[1] || Math.abs(s.gr - spec.greedy) > (spec.greedyTol || (level === 1 ? .03 : .05))) return false;
  const lv = R.parseLevel(g), rr = B.rng(31337);
  let w = 0;                                             // đo lại bằng 6000 ván độc lập cho chắc
  for (let k = 0; k < 6000; k++) if (B.random(lv, rr).s.status === 'win') w++;
  if (w / 6000 < spec.rand[0] || w / 6000 > spec.rand[1]) return false;
  if (!R.solve(R.createState(lv))) return false;
  if (trivialWins(lv)) return false;
  return B.visibleWin(lv, 1000 + level * 77).status === 'win';
}

let cur = randomGenome(), cs = score(cur), stale = 0, best = { v: 1e9 };
const t0 = Date.now();
while (Date.now() - t0 < LIMIT) {
  const g = mutate(cur);
  if (!g) continue;
  const s = score(g);
  if (s.v <= cs.v) {
    stale = s.v < cs.v ? 0 : stale + 1;
    cur = g; cs = s;
    if (s.v < best.v) best = { v: s.v, rate: s.rate, gr: s.gr, g };
    if (acceptable(g, s)) {
      console.log(JSON.stringify({ level, orders: g.orders, bubbles: g.bubbles, rand: +s.rate.toFixed(4), greedy: +s.gr.toFixed(3), sec: (Date.now() - t0) / 1000 | 0 }));
      process.exit(0);
    }
  } else stale++;
  if (stale > 200) { cur = randomGenome(); cs = score(cur); stale = 0; }
}
console.log(JSON.stringify({ level, fail: true, best }));
