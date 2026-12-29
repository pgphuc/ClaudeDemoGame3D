/* bot_balance.js — đo độ khó bằng người chơi giả lập trên sim thật (cát, băng, hộp y hệt game). Chạy bằng Node:
 *   node tools/bot_balance.js [số ván mỗi nhóm = 24] [seed đầu = 1]
 *   node tools/bot_balance.js search [số vòng lọc nhanh = 6] [số vòng sim thật = 5]   tìm thứ tự hộp (LEVEL.boxes) tốt hơn rồi in ra
 * Env: LV=level (mặc định 10) | NW=số worker (mặc định 14) | TARGET=0..1 (search: nhắm tỉ lệ thắng 'look' này) | GAMES=số ván look mỗi ứng viên khi search (16).
 * Người chơi:
 *   look   = nhìn màu 4 hộp đang mở + chỗ trống trên băng, chọn dây thả ra cát đúng màu nhất; 15% nét phí (cắt bừa 1 dây).
 *            Chỉ dùng thứ người chơi thấy: không biết màu hộp '?', biết số trên dây đếm ngược và số ốc còn thiếu của hộp khóa.
 *   random = mỗi nét cắt bừa 1 dây
 *   bottom = cắt từ dưới lên, không nhìn màu
 * Mỗi nét xong thì chờ cát lắng và băng hết hạt khớp hộp (tối đa WAIT step), rồi mới cắt tiếp. Băng đầy mà còn hộp khóa thì
 * cả 3 kiểu đều cắt tiếp sau REACT step thay vì ngồi chờ thua.
 * Cả 3 chỉ chọn trong dây Sim.canCut (dây thường đã lộ). playQuick (rút gọn, không vật lý) KHÔNG xét lộ: mọi dây thường còn sống đều chọn được. */
'use strict';
const { Worker, isMainThread, parentPort } = require('worker_threads');
const { CFG, Sim, GRID } = require('../game_core.js');
const WASTE = 0.15, WAIT = 300, REACT = 40, NW = +process.env.NW || 14;
/* TARGET (env, 0..1): search tìm thứ tự hộp có tỉ lệ thắng 'look' gần TARGET (thay vì cao nhất), random/bottom thấp hơn look */
const TARGET = process.env.TARGET ? +process.env.TARGET : null;
const fit = (look, random, bottom) => -2 * Math.abs(look - TARGET) - 0.5 * random - 0.5 * bottom - Math.max(0, random - look) - Math.max(0, bottom - look);
const rnd = seed => { let a = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };   // mulberry32: seed kề nhau vẫn cho ván độc lập

/* "Cắt dây này thì cát nào chảy ra?": lưới ô 6,25 px, 1 ô thoát được nếu ô dưới / chéo dưới (sườn cát đứng được tới khoảng 63 độ) thoát được.
 * Tập thoát sau khi cắt trừ tập thoát hiện tại = cát mà nhát cắt thả ra. Dùng chung cho bot và bản rút gọn. */
function drainMap(s) {
  const Q = 6.25, W = 128, H = 206, N = W * H, NR = s.ropes.length, bars = [...Array(s.nBar)].map(() => []);
  const sd = (x, y, k) => { const o = k * 4, S = s.S, ax = s.sg[o] * S, ay = 1200 - s.sg[o + 1] * S, ux = s.sg[o + 2] * S - ax, uy = 1200 - s.sg[o + 3] * S - ay; let t = ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy); t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(x - ax - t * ux, y - ay - t * uy); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < s.nBar; k++) if (sd((x + .5) * Q, (y + .5) * Q, k) < 5.5) bars[k].push(y * W + x);
  const base = new Uint8Array(N), cnt = new Uint8Array(N), E0 = new Uint8Array(N), E1 = new Uint8Array(N), sand = new Int16Array(N * 5);
  function esc(E) {
    for (let y = H - 1; y >= 0; y--) for (let x = 0, i = y * W; x < W; x++, i++) {
      if (cnt[i]) { E[i] = 0; continue; } if (y === H - 1) { E[i] = 1; continue; }
      const L = x > 0, R = x < W - 1;
      const D = y < H - 2 && !cnt[i + W];
      E[i] = E[i + W] || (D && ((L && E[i + 2 * W - 1]) || (R && E[i + 2 * W + 1]))) ? 1 : 0;
    }
  }
  const removed = (S, i) => {              // mọi segment mất khi cắt dây i: cả dây đếm ngược nổ ở nhát này, cả khung hết ốc ghim
    const ids = [i], out = [], less = {}, pins = {}; S.ropes.forEach(r => { if (r.fuse && r.idx !== i && S.live[r.idx] && r.fuse <= S.cuts + 1) ids.push(r.idx); }); let drops = 0;
    ids.forEach(k => { out.push(k); [S.ropes[k].a, S.ropes[k].b].forEach(q => { if (q.wall) return; less[q.id] = (less[q.id] || 0) + 1; if (less[q.id] === q.left) { drops++; if (q.frame) pins[q.frame] = (pins[q.frame] || 0) + 1; } }); });
    S.frames.forEach(f => { if (pins[f.id] && pins[f.id] === f.left) for (let k = f.seg0; k < f.seg1; k++) out.push(k); }); out.drops = drops; return out;
  };
  const cellOf = (x, y) => Math.min(H - 1, Math.max(0, (1200 - y * s.S) / Q | 0)) * W + Math.min(W - 1, Math.max(0, x * s.S / Q | 0));
  const sum = E => { const o = [0, 0, 0, 0, 0]; for (let i = 0; i < N; i++) if (E[i]) for (let c = 0; c < 5; c++) o[c] += sand[i * 5 + c]; return o; };
  return {
    N, sand, base, cellOf, removed, bars, NR, E0, E1, cnt, sum,
    setLive(live) { base.fill(0); for (let k = 0; k < s.nBar; k++) if (live[k]) for (const i of bars[k]) base[i]++; },
    now() { cnt.set(base); esc(E0); return sum(E0); },
    after(rem) { cnt.set(base); for (const k of rem) for (const i of bars[k]) cnt[i]--; esc(E1); return sum(E1); }
  };
}

/* chọn dây như người nhìn màu. options = [{i, rel: [số hạt từng màu sẽ thả]}], flow = cát đang trên đường xuống */
function pickLook(S, options, flow, beltType, room, R) {
  const need = [0, 0, 0, 0, 0], soon = [0, 0, 0, 0, 0], cols = S.cols; let wantScrew = 0;
  cols.forEach(c => { const h = c.head + (c.close ? 1 : 0), a = c.boxes[h], b = c.boxes[h + 1];
    if (a) { if (S.locked(a)) { soon[a.type] += a.cap; wantScrew = Math.max(wantScrew, beltType[a.type] > 100 ? 90 : 40); } else if (h === c.head || !a.hidden) need[a.type] += a.cap - a.got; }
    if (b && !b.hidden) soon[b.type] += b.cap; });
  const avail = need.map((v, c) => v - (beltType[c] || 0) - flow[c]), free = room - flow.reduce((a, v, c) => a + Math.max(0, v - Math.max(0, need[c] - (beltType[c] || 0))), 0);
  let best = -1e9, t = options[0].i;
  options.forEach(o => {
    let good = 0, junk = 0; o.rel.forEach((n, c) => { const g = Math.min(n, Math.max(0, avail[c])); good += g; junk += (n - g) * (soon[c] > 0 ? 0.7 : 1); });
    const v = (good + junk < 4 ? -40 : good - junk * 1.1 - (junk > free * 0.8 ? 1000 + junk : 0)) + o.drops * wantScrew + R() * 30;
    if (v > best) { best = v; t = o.i; }
  });
  return t;
}
function choose(kind, live, s, R, look) {
  if (kind === 'bottom') { let b = -1, t = live[0]; live.forEach(i => { const q = Math.max(s.ropes[i].a.py, s.ropes[i].b.py) + R() * 60; if (q > b) { b = q; t = i; } }); return t; }
  if (kind === 'look' && R() >= WASTE) return look();
  return live[R() * live.length | 0];
}

let one = null;
function setup(boxes) {
  const key = JSON.stringify(boxes || CFG.LEVEL.boxes);
  if (!one || one.key !== key) { const s = new Sim(Object.assign({}, CFG, { LEVEL: Object.assign({}, CFG.LEVEL, { boxes: boxes || CFG.LEVEL.boxes }) })); one = { key, s, map: one ? one.map : null }; if (!one.map) one.map = drainMap(s); }
  return one;
}
/* 1 ván trên sim thật */
function play(kind, seed, boxes) {
  const { s, map } = setup(boxes), R = rnd(seed), NR = s.ropes.length, order = []; s.reset(seed); let maxBelt = 0, lockWait = 0;
  const over = () => s.won() || s.jammed();
  for (;;) {
    for (let k = 0; k < WAIT && order.length; k++) { s.step(); if (s.cols.some(c => { const b = c.boxes[c.head]; return b && !c.close && s.locked(b); })) lockWait++; if (s.beltN > maxBelt) maxBelt = s.beltN; if (over() || s.isSettled() || (s.grace && s.jam > REACT)) break; }
    if (over()) break;
    const cuttable = () => { const o = []; for (let i = 0; i < NR; i++) if (s.canCut(i)) o.push(i); return o; };
    let live = cuttable();
    for (let k = 0; !live.length && s.liveRopes && k < 4000 && !over(); k++) { s.step(); live = cuttable(); if (s.isSettled()) break; }   // chờ cát rơi cho dây lộ ra
    if (!live.length) { for (let k = 0; k < 4000 && !over(); k++) s.step(); break; }   // hết dây, hoặc đã lắng mà không dây nào cắt được (stuck)
    const t = choose(kind, live, s, R, () => {
      map.sand.fill(0); for (let i = 0; i < s.n; i++) if (s.st[i] < 3) map.sand[map.cellOf(s.x[i], s.y[i]) * 5 + s.type[i]]++;
      map.setLive(s.live); const f = map.now();
      return pickLook(s, live.map(i => { const m = map.removed(s, i); return { i, drops: m.drops, rel: map.after(m).map((v, c) => v - f[c]) }; }), f, s.beltType, s.beltCap - s.beltN, R);
    });
    s.cut(t); order.push(t);
  }
  return { win: s.won(), lockWait, auto: NR - s.liveRopes - s.cuts, screws: s.dropped, done: s.boxes.filter(b => b.got === b.cap).length, cuts: order.length, steps: s.stepNo, maxBelt, stuck: !over(), order };
}

/* bản rút gọn không vật lý (cát thoát được thì đổ ngay xuống băng) để lọc nhanh thứ tự hộp trong 'search' */
let home = null;
function playQuick(kind, seed, boxes) {
  const { s, map } = setup(boxes), R = rnd(seed), cap = s.beltCap, NR = s.ropes.length;
  if (!home) { map.sand.fill(0); for (let i = 0; i < s.n; i++) map.sand[map.cellOf(s.hx[i], s.hy[i]) * 5 + s.type[i]]++; home = map.sand.slice(); }
  map.sand.set(home); s.reset(1);
  s.liveRopes = NR; const L = s.live, cols = s.cols, belt = [0, 0, 0, 0, 0], pour = [0, 0, 0, 0, 0], tot = a => a[0] + a[1] + a[2] + a[3] + a[4]; let done = 0, boxed = 0, cuts = 0;
  let late = 0;
  for (;;) {
    const live = []; for (let i = 0; i < NR; i++) if (L[i] && !s.ropes[i].fuse) live.push(i); if (!live.length) break;
    map.setLive(L);
    const t = choose(kind, live, s, R, () => pickLook(s, live.map(i => { const m = map.removed(s, i); return { i, drops: m.drops, rel: map.after(m) }; }), pour, belt, cap - tot(belt), R));
    s.cut(t, true); s.cuts++; cuts++;           // không vật lý nên bỏ qua luật lộ; tự đếm và tự đứt dây đếm ngược như Sim.cut
    s.ropes.forEach(r => { if (r.fuse && r.fuse <= s.cuts) s.cut(r.idx, true); });
    map.setLive(L); map.now().forEach((v, c) => { pour[c] += v; }); for (let i = 0; i < map.N; i++) if (map.E0[i]) for (let c = 0; c < 5; c++) map.sand[i * 5 + c] = 0;
    for (;;) {
      let moved = 0; const n = tot(pour), q = Math.min(40, n, cap - tot(belt));
      if (q > 0) { let k = q; for (let c = 0; c < 5; c++) { const d = Math.min(pour[c], Math.ceil(q * pour[c] / n), k); pour[c] -= d; belt[c] += d; k -= d; moved += d; } }
      cols.forEach(c => { const b = c.boxes[c.head]; if (!b || s.locked(b)) return; const d = Math.min(belt[b.type], b.cap - b.got, 6); belt[b.type] -= d; b.got += d; boxed += d; moved += d; if (b.got === b.cap) { c.head++; done++; moved++; } });
      if (!moved) { if (n > 0) { const g = cols.some(c => { const b = c.boxes[c.head]; return b && s.locked(b) && belt[b.type] > 0; }); if (!g || ++late > 7) return { win: false, done, cuts }; } else late = 0; break; }
    }
  }
  return { win: boxed === s.n, done, cuts };
}

if (!isMainThread) parentPort.on('message', j => { let v;
  if (j.quick) { v = { boxes: j.boxes }; for (const k of ['look', 'random', 'bottom']) { let w = 0, d = 0; const n = k === 'look' ? j.quick : j.quick * 3; for (let i = 0; i < n; i++) { const r = playQuick(k, j.seed + i, j.boxes); w += r.win; d += r.done; } v[k] = w / n; v[k + 'D'] = d / n; } v.v = TARGET !== null ? fit(v.look, v.random, v.bottom) + v.lookD / 200 : v.look + v.lookD / 60 + Math.min(5, v.randomD) / 12 + Math.min(4, v.bottomD) / 24 - Math.max(0, v.random - .1) * .7 - Math.max(0, v.bottom - .1) * .7; }
  else v = play(j.kind, j.seed, j.boxes);
  parentPort.postMessage({ id: j.id, v }); });
else {
  const W = [...Array(NW)].map(() => new Worker(__filename)), q = [], cb = {}, free = [...W]; let id = 0;
  const pump = () => { while (free.length && q.length) free.pop().postMessage(q.shift()); };
  W.forEach(w => { w.on('message', m => { free.push(w); cb[m.id](m.v); delete cb[m.id]; pump(); }); w.on('error', e => { throw e; }); });
  const job = o => new Promise(r => { o.id = id++; cb[o.id] = r; q.push(o); pump(); });
  const group = async (kind, n, seed0, boxes) => { const g = await Promise.all([...Array(n)].map((_, i) => job({ kind, seed: seed0 + i, boxes }))), md = f => g.map(f).sort((a, b) => a - b)[n >> 1]; return { g, n, win: g.filter(x => x.win).length, done: md(x => x.done), cuts: md(x => x.cuts), sec: md(x => x.steps) / 30, belt: md(x => x.maxBelt), auto: g.reduce((a, x) => a + x.auto, 0) / n, lockG: g.filter(x => x.lockWait > 30).length, lockS: g.reduce((a, x) => a + x.lockWait, 0) / n / 30, stuck: g.filter(x => x.stuck).length }; };
  const KINDS = ['look', 'random', 'bottom'], show = (k, r) => console.log(k.padEnd(7), 'thắng', r.win + '/' + r.n, (100 * r.win / r.n).toFixed(1) + '%', '| hộp xong', r.done, '| nét', r.cuts, '| giây', r.sec.toFixed(0), '| băng cao nhất', r.belt, '| dây tự đứt/ván', r.auto.toFixed(1), '| ván có hộp khóa chặn đầu cột', r.lockG, 'TB', r.lockS.toFixed(0) + 's | treo', r.stuck, ' (trung vị)');
  (async () => {
    const t0 = Date.now(), el = () => ((Date.now() - t0) / 1000 | 0) + 's';
    if (process.argv[2] === 'search') {
      const R = rnd(Date.now() % 1e6), shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = R() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
      // số hộp mỗi cột, số hộp '?' và '!' giữ đúng như level (0 thì vẫn 0)
      const sizes = CFG.LEVEL.boxes.map(c => c.length), flat = CFG.LEVEL.boxes.flat(), count = flat.length, rowOf = [].concat(...sizes.map(n => [...Array(n).keys()])),
        hiddenCount = flat.filter(c => c.includes('?')).length, lockCount = flat.filter(c => c.includes('!')).length, screwCount = Object.keys(CFG.LEVEL.screws).length,
        pack = f => { let at = 0; return sizes.map(n => f.slice(at, at += n)); }, bare = f => f.map(c => c.replace(/[?!].*/, '')),
        swap = (f, n) => { for (; n > 0; n--) { const a = R() * count | 0, b = R() * count | 0; [f[a], f[b]] = [f[b], f[a]]; } return f; },
        deco = f => {                 // hộp ẩn/khóa ưu tiên từ hàng 2 (khóa: hàng 2-3), số ốc khóa tăng theo hàng
          f = bare(f); const all = shuf([...Array(count).keys()]), p = all.filter(i => rowOf[i] > 0).concat(all.filter(i => !rowOf[i]));
          p.slice(0, hiddenCount).forEach(i => f[i] += '?');
          const rest = p.slice(hiddenCount), low = i => rowOf[i] > 0 && rowOf[i] < 3;
          rest.filter(low).concat(rest.filter(i => !low(i))).slice(0, lockCount).forEach(i => f[i] += '!' + Math.max(1, Math.min(screwCount, [0, 5, 12][Math.min(rowOf[i], 2)] + (R() * 7 | 0))));
          return f; },
        mutate = f => { const m = [...f]; if (R() < .45) { const b = swap(bare(f), 1 + R() * 2 | 0); return b.map((c, i) => c + f[i].replace(/^\w+/, '')); } return deco(m); }, say = (h, p) => console.log(h, 'look', p.look.toFixed(2), '(' + p.lookD.toFixed(1) + ' hộp) random', p.random.toFixed(2), 'bottom', p.bottom.toFixed(2));
      let pool = [await job({ quick: 12, seed: 1, boxes: CFG.LEVEL.boxes })]; say('hiện tại (rút gọn)', pool[0]);
      for (let round = 0; round < (+process.argv[3] || 6); round++) {
        const c = [];
        for (let i = 0; i < 56; i++) { c.push(pack(!round || i < 14 ? deco(shuf(bare(flat))) : mutate(pool[R() * pool.length | 0].boxes.flat()))); }
        pool.push(...await Promise.all(c.map(boxes => job({ quick: 12, seed: 1 + round * 100, boxes })))); pool.sort((a, b) => b.v - a.v); pool = pool.slice(0, 14);
        say('vòng ' + (round + 1) + ' ' + el(), pool[0]);
      }
      // lọc lại và leo đồi trên sim thật
      const key = b => b.map(String).sort().join('|'), seen = {}, N = +process.env.GAMES || 16;
      const real = async boxes => { const k = key(boxes); if (seen[k]) return seen[k]; const [l, r, b] = await Promise.all([group('look', N, 1, boxes), group('random', N >> 1, 1, boxes), group('bottom', N >> 1, 1, boxes)]); const av = g => g.g.reduce((q, x) => q + x.done, 0) / g.n, ad = av(l);   // thưởng khi người chơi kém vẫn xếp được vài hộp trước lúc thua
        return seen[k] = { boxes, look: l.win / l.n, lookD: ad, random: r.win / r.n, bottom: b.win / b.n, v: TARGET !== null ? fit(l.win / l.n, r.win / r.n, b.win / b.n) + ad / 200 : l.win / l.n + ad / 40 + Math.min(5, av(r)) / 12 + Math.min(4, av(b)) / 24 - Math.max(0, r.win / r.n - .1) * .7 - Math.max(0, b.win / b.n - .1) * .7 }; };
      let best = await Promise.all([CFG.LEVEL.boxes, ...pool.map(p => p.boxes)].map(real));
      for (let round = 0; round < (+process.argv[4] || 5); round++) {
        best = [...new Set(best)].sort((p, q) => q.v - p.v).slice(0, 6); say('sim thật ' + round + ' ' + el(), best[0]); console.log('  ' + JSON.stringify(best[0].boxes));
        const good = p => TARGET !== null ? Math.abs(p.look - TARGET) <= .07 && p.random <= p.look && p.bottom <= p.look : p.look > .93 && p.random <= .1 && p.bottom <= .1;
        if (best.length > 3 && round > 2 && good(best[3])) break;     // đủ 4 thứ tự đạt rồi
        const c = []; for (let i = 0; i < 16; i++) { c.push(pack(mutate(best[i % best.length].boxes.flat()))); }
        best.push(...await Promise.all(c.map(real)));
      }
      best = [...new Set(best)].sort((p, q) => q.v - p.v).slice(0, 4);
      for (const p of best) { const g = await Promise.all(KINDS.map(k => group(k, k === 'look' ? 42 : 21, 5001, p.boxes))); console.log('kiểm lại seed khác: ' + g.map((g, i) => KINDS[i] + ' ' + g.win + '/' + g.n + ' (hộp ' + g.done + ', khóa chặn ' + g.lockG + ')').join(', '), JSON.stringify(p.boxes));
        const w = g[0].g.filter(x => x.win).sort((a, b) => a.maxBelt - b.maxBelt)[0];     // thứ tự cắt thắng -> chép vào sol của level
        if (w) { const s = new Sim(CFG); console.log('  sol:', w.order.map(i => s.ropes[i].id).join(' ')); } }
    } else {
      const n = +process.argv[2] || 24, s0 = +process.argv[3] || 1, s = new Sim(CFG);
      console.log('hạt', s.n, '| băng', s.beltCap, '| hộp', s.boxes.length, '| màu (hạt=sức chứa)', GRID.colors.map((c, i) => c.id + ' ' + s.colorTotal[i] + '=' + s.colorCap[i]).join(', '));
      const res = await Promise.all(KINDS.map(k => group(k, n, s0))); KINDS.forEach((k, i) => show(k, res[i]));
      const best = res[0].g.filter(x => x.win).sort((a, b) => a.maxBelt - b.maxBelt)[0];
      if (best) console.log('ván thắng nhẹ băng nhất (' + best.maxBelt + '):', best.order.map(i => s.ropes[i].id).join(' '));
    }
    console.log('xong sau', el()); process.exit();
  })();
}
