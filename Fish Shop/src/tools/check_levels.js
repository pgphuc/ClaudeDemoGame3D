/* node check_levels.js [số ván]
 * Kiểm tra luật (unit) + 10 màn: dữ liệu hợp lệ, [MOD-10] cá săn mồi không chung bóng với mồi,
 * lời giải (luật và vật lý thật), tỉ lệ thắng của bot chạm bừa / tham lam, chiến thuật ngây thơ. */
'use strict';
const R = require('../rules.js');
const B = require('./bots.js');
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('  FAIL ' + msg); } };

/* ---------- unit check luật ---------- */
const mk = (orders, bubbles) => R.createState(R.parseLevel({ orders, bubbles }));
const eats = ev => ev.filter(e => e.t === 'eat').map(e => e.predSp + '>' + e.preySp);
const delivers = ev => ev.filter(e => e.t === 'deliver').map(e => e.slot + ':' + e.sp);
let s, ev;
// cá mập ra tay trước; cá mao tiên bị ăn thì không ăn
s = mk('ttt', ['clsc', 'tt', 'ttt', 'ttt', 'cccccc', 'lll']); ev = R.tap(s, 0);
ok(eats(ev).join() === 'shark>lion' && R.countTank(s, 'clown') === 2, 'shark eats first, eaten lion does not eat: ' + eats(ev));
// mỗi con ăn đúng 1 lần
s = mk('ttt', ['lc', 'cc', 'ccccccccc', 'ttttttttt']); ev = R.tap(s, 0); ok(eats(ev).length === 1, 'one meal');
ev = R.tap(s, 1); ok(eats(ev).length === 0 && R.countTank(s, 'clown') === 2, 'full predator never eats again');
// con đói ăn ở lượt sau; con mồi ở lâu nhất
s = mk('ttt', ['l', 'cc', 'ccccccccc', 'ttttttttt']); ev = R.tap(s, 0); ok(eats(ev).length === 0, 'hungry waits');
ev = R.tap(s, 1); ok(ev.find(e => e.t === 'eat').prey === 2, 'oldest prey first, on a later turn');
// giao trước khi ăn
s = mk('cpp', ['cccl', 'cccccc', 'pppppp']); ev = R.tap(s, 0);
ok(delivers(ev).join() === '0:clown' && eats(ev).length === 0, 'delivery before predation');
// khách trái trước; khách mới vào ô trái cũng được xét trước ô bên phải
s = mk("ccpc", ["cccccc", "ppp", "ccc"]); ev = R.tap(s, 0);
ok(delivers(ev).join() === "0:clown,0:clown", "leftmost first: " + delivers(ev));
// giao dây chuyền cho khách vừa tới
s = mk("cppcc", ["ccccccccc", "pppppp"]); ev = R.tap(s, 0);
ok(delivers(ev).join() === "0:clown,0:clown,0:clown" && s.status === "play", "chain to new customers: " + delivers(ev));
// đúng 12 thì an toàn, 13 thua
s = mk('s', ['cccccccccccc', 't', 'sss']); ev = R.tap(s, 0); ok(s.status === 'play', '12 is safe');
ev = R.tap(s, 1); ok(s.status === 'lose' && s.reason.kind === 'overflow', '13 loses');
// thắng được ưu tiên hơn tràn
s = mk('c', ['ccctttttttttttttt']); R.tap(s, 0); ok(s.status === 'win', 'win beats overflow');
// thiếu cá -> thua ngay (kể cả khách chưa tới)
s = mk('tttc', ['lc', 'cc', 'ttttttttt']); ev = R.tap(s, 0);
ok(s.status === 'lose' && s.reason.kind === 'short' && s.reason.sp === 'clown', 'immediate short loss');
// tràn + thiếu -> báo tràn
s = mk('tttc', ['lcpppppppppppppp', 'cc', 'ttttttttt']); R.tap(s, 0); ok(s.reason && s.reason.kind === 'overflow', 'overflow reason first');
console.log('unit checks: ' + (fails ? fails + ' FAIL' : 'all pass'));

/* ---------- 10 màn ---------- */
const TARGET = [[60, 80], [35, 50], [25, 35], [15, 25], [10, 17], [6, 12], [3, 8], [1.5, 5], [0.7, 3], [0.2, 1.5]];
const CUSTOMERS = [5, 6, 7, 8, 9, 10, 11, 12, 14, 15];
const PREY_SURPLUS = [0, 3, 3, 3, 3, 3, 3, 3, 3, 2];              // [CLR-5]
const ALLOWED = i => i === 0 ? ["clown", "tang", "puffer"] : i === 1 ? ["clown", "tang", "puffer", "lion"] : R.SPECIES;
const N = +process.argv[2] || 20000;
ok(R.LEVELS.length === 10, "10 levels");
const table = [];
let prevGreedy = 101;
R.LEVELS.forEach((lv, li) => {
  const n = li + 1, count = {}, ord = {};
  lv.bubbles.forEach(b => b.forEach(f => count[f] = (count[f] || 0) + 1));
  lv.orders.forEach(f => ord[f] = (ord[f] || 0) + 3);
  const fish = lv.bubbles.reduce((a, b) => a + b.length, 0), preds = (count.lion || 0) + (count.shark || 0);
  console.log(`\nLevel ${n}: ${lv.orders.length} customers, ${lv.bubbles.length} bubbles, ${fish} fish ${JSON.stringify(count)}, ordered ${JSON.stringify(ord)}`);
  ok(lv.orders.length === CUSTOMERS[li], "customer count");
  ok(lv.bubbles.every(b => b.length >= 2 && b.length <= 4), "2-4 fish per bubble");
  ok(!lv.bubbles.some(B.mixed), "predator shares a bubble with its prey");
  ok(Object.keys(count).every(k => ALLOWED(li).includes(k)), "species allowed");
  Object.keys(ord).forEach(k => ok((count[k] || 0) >= ord[k], "supply " + k));
  if (li >= 1) ok((count.clown || 0) - (ord.clown || 0) >= PREY_SURPLUS[li] && ord.lion > 0 && count.lion > 0, "clown surplus / lion");
  if (li >= 2) ok((count.lion || 0) - (ord.lion || 0) >= PREY_SURPLUS[li] && ord.shark > 0, "lion surplus / shark");

  const sol = R.solve(R.createState(lv));
  ok(sol, "solvable");
  if (sol) {
    const st = R.createState(lv);
    sol.forEach(i => R.tap(st, i));
    ok(st.status === "win", "replay wins");
    console.log("  winning taps: " + sol.join(",") + " -> " + st.status);
  }
  const phys = B.visibleWin(lv, 1000 + n * 77);
  ok(phys.status === "win", "winnable tapping only visible bubbles (physics)");
  console.log(`  visible-only winning line (physics): ${phys.status}, max hidden bubbles ${phys.maxHidden}`);

  const rr = B.rng(12345 + n), rg = B.rng(54321 + n);
  let w = 0, o = 0, sh = 0, kg = 0, kills = 0, gw = 0;
  for (let k = 0; k < N; k++) {
    const g = B.random(lv, rr);
    if (g.s.status === "win") w++; else if (g.s.reason.kind === "overflow") o++; else sh++;
    if (g.kills) kg++;
    kills += g.kills;
    if (B.greedy(lv, rg).status === "win") gw++;
  }
  const pc = x => +(100 * x / N).toFixed(2);
  console.log(`  random (${N}): win ${pc(w)}% (target ${TARGET[li].join("-")})  overflow ${pc(o)}%  short ${pc(sh)}%  games with a kill ${pc(kg)}%  kills/game ${(kills / N).toFixed(2)}`);
  console.log(`  greedy (${N}): win ${pc(gw)}%`);
  ok(pc(w) >= TARGET[li][0] && pc(w) <= TARGET[li][1], "random win rate in target");
  ok(pc(gw) <= prevGreedy + 1, "greedy win rate trends down");
  prevGreedy = pc(gw);
  if (li === 1 || li === 2) ok(kg / N > 0.5, "kill in most random games");

  const triv = { index: B.ordered(lv, 1), reverse: B.ordered(lv, -1) };
  Object.keys(B.POSITION).forEach(k => triv[k] = B.positional(lv, 1000 + n * 77, k));
  console.log("  trivial: " + Object.keys(triv).map(k => k + "=" + triv[k]).join(" "));
  if (li >= 3) ok(!Object.values(triv).includes("win"), "trivial strategy wins");
  else if (li >= 1 && Object.values(triv).includes("win")) console.log("  note: a trivial strategy wins this teaching level");
  if (li >= 1) ok(sh > 0, "predation can actually lose the level");
  table.push([n, lv.orders.length, lv.bubbles.length, fish, preds, pc(w), pc(gw), (kills / N).toFixed(2), Object.values(triv).includes("win") ? "WIN" : "lose"]);
});
console.log("\nlevel | customers | bubbles | fish | predators | random% | greedy% | kills/game | trivial");
table.forEach(r => console.log(r.join(" | ")));
console.log(fails ? "\nRESULT: " + fails + " FAIL" : "\nRESULT: PASS");
process.exit(fails ? 1 : 0);
