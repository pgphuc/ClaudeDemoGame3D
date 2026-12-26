/* check_levels.js — duyệt ĐỦ mọi cách xếp của từng đợt.  node tools/check_levels.js
 * Dùng đúng luật + dữ liệu trong ../game_core.js. Exit 1 nếu có đợt không có lời giải. */
'use strict';
const path = require('path');
const Rules = require(path.join(__dirname, '..', 'game_core.js'));

function solve(guests) {
  const n = guests.length, seatOf = new Array(n).fill(-1);
  const stinky = guests.map(Rules.isStinky);
  const friend = guests.map(g => g.reqs.map(r => r.t === 'with' ? Rules.indexByName(guests, r.who) : -1));
  let total = 0, count = 0, sample = null;
  (function place(i, occ, stink) {
    if (i === n) {
      total++;
      for (let k = 0; k < n; k++) {
        const reqs = guests[k].reqs;
        for (let j = 0; j < reqs.length; j++) {
          const f = friend[k][j];
          if (!Rules.checkReq(reqs[j], seatOf[k], occ, stink, f < 0 ? -1 : seatOf[f])) return;
        }
      }
      count++;
      if (!sample) sample = seatOf.slice();
      return;
    }
    for (let s = 0; s < Rules.SEATS; s++) {
      if (occ & (1 << s)) continue;
      seatOf[i] = s;
      place(i + 1, occ | (1 << s), stinky[i] ? stink | Rules.ZONE[s] : stink);
    }
  })(0, 0, 0);
  return { total, count, sample };
}

let failed = false;
Rules.WAVES.forEach((guests, w) => {
  const r = solve(guests);
  console.log(`Đợt ${w + 1}: ${guests.length} khách | ${r.count} lời giải / ${r.total} cách xếp = ${(100 * r.count / r.total).toFixed(5)}%`);
  if (!r.sample) { failed = true; console.log('  KHÔNG CÓ LỜI GIẢI'); return; }
  // đối chiếu lời giải mẫu bằng hàm evaluate() mà game dùng
  const ok = Rules.evaluate(guests, r.sample).every(e => e.happy);
  if (!ok) failed = true;
  console.log('  mẫu: ' + guests.map((g, i) => `${g.name}=${r.sample[i]}(H${Rules.rowOf(r.sample[i])}C${Rules.colOf(r.sample[i]) + 1})`).join(' ') + (ok ? '' : '  <- evaluate() KHÔNG khớp'));
  console.log('  seats: [' + r.sample.join(',') + ']');
});
process.exit(failed ? 1 : 0);
