/* bots.js — người chơi giả để đo độ khó (dùng chung cho check_levels.js và gen_levels.js).
 *   random : chạm bừa đều trong các bóng còn lại
 *   greedy : nhìn trước 1 chạm; lần lượt ưu tiên: không thua ngay, giao được nhiều, ít ăn mất
 *            loài còn cần, bể ít cá; hoà thì bốc ngẫu nhiên
 *   chiến thuật ngây thơ: theo thứ tự chỉ số / ngược lại / bóng trên cùng, dưới cùng, trái, phải
 *            (4 cái sau dùng vật lý thật trong physics.js, chỉ chạm bóng đang thấy) */
'use strict';
const R = require('../rules.js');
const P = require('../physics.js');

const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function random(level, rnd) {
  const s = R.createState(level);
  let kills = 0;
  while (s.status === 'play') {
    const t = R.tappable(s);
    for (const e of R.tap(s, t[rnd() * t.length | 0])) if (e.t === 'eat') kills++;
  }
  return { s, kills };
}

function greedyPick(s, rnd) {
  let best = [], bk = Infinity;
  for (const i of R.tappable(s)) {
    const c = R.clone(s), ev = R.tap(c, i);
    let k;
    if (c.status === 'win') k = -1e9;
    else {
      const need = R.demand(c);
      let del = 0, bad = 0;
      for (const e of ev) { if (e.t === 'deliver') del++; else if (e.t === 'eat' && need[e.preySp]) bad++; }
      k = (c.status === 'lose' ? 1e7 : 0) - del * 1e4 + bad * 100 + c.tank.length;
    }
    if (k < bk) { bk = k; best = [i]; } else if (k === bk) best.push(i);
  }
  return best[rnd() * best.length | 0];
}
function greedy(level, rnd) {
  const s = R.createState(level);
  while (s.status === 'play') R.tap(s, greedyPick(s, rnd));
  return s;
}

function ordered(level, dir) {
  const s = R.createState(level);
  while (s.status === 'play') { const t = R.tappable(s); R.tap(s, dir > 0 ? t[0] : t[t.length - 1]); }
  return s.status;
}

/* ---- có vật lý ---- */
function settle(world) {
  let t = 0;
  do { P.advance(world, 1 / 30); t += 1 / 30; } while (t < 0.5 || (t < 12 && P.maxSpeed(world) > 12));
}
const POSITION = {
  topmost: (a, b) => a.y - b.y, bottommost: (a, b) => b.y - a.y,
  leftmost: (a, b) => a.x - b.x, rightmost: (a, b) => b.x - a.x
};
/* choose(visibleBubbles, state) -> bubble; trả {status, maxHidden} */
function playPhysical(level, seed, choose) {
  const s = R.createState(level), world = P.create(s, seed);
  let maxHidden = 0;
  settle(world);
  while (s.status === 'play') {
    const vis = world.bubbles.filter(P.tappable);
    maxHidden = Math.max(maxHidden, world.bubbles.length - vis.length);
    const b = vis.length ? choose(vis, s) : null;
    if (!b) return { status: 'stuck', maxHidden };
    R.tap(s, b.id);
    world.bubbles.splice(world.bubbles.indexOf(b), 1);
    settle(world);
  }
  return { status: s.status, maxHidden };
}
const positional = (level, seed, kind) => playPhysical(level, seed, vis => vis.slice().sort(POSITION[kind])[0]).status;
/* có lời giải khi chỉ được chạm bóng đang thấy */
function visibleWin(level, seed) {
  const dead = new Set();
  return playPhysical(level, seed, (vis, s) => vis.find(b => {
    const c = R.clone(s); R.tap(c, b.id);
    return c.status === 'win' || (c.status === 'play' && R.solve(c, dead));
  }));
}

/* [MOD-10] cá săn mồi không bao giờ chung bóng với con mồi của nó */
function mixed(bubble) {
  return Object.keys(R.PREY).some(p => bubble.includes(p) && bubble.includes(R.PREY[p]));
}

module.exports = { rng, random, greedy, greedyPick, ordered, positional, visibleWin, mixed, POSITION };
