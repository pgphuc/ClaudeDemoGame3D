/* rules.js — luật chơi thuần (không DOM). Chạy được cả Node lẫn browser.
 * [ADD-1] PREY  [ADD-2] thứ tự lượt: đáp bể -> giao -> ăn -> xét thắng/thua
 * [ADD-3][CLR-3] thua khi thiếu cá  [MOD-3] chạm = vỡ cả bong bóng
 * [MOD-4] >12 là tràn  [CLR-1] phục vụ khách cuối = thắng ngay  [CLR-2] tràn ưu tiên hơn thiếu */
(function (root) {
  'use strict';
  var PREY = { shark: 'lion', lion: 'clown' };          // ai ăn ai
  var PREDATOR_ORDER = ['shark', 'lion'];               // cá mập ra tay trước
  var CAPACITY = 12, NEED = 3, SLOTS = 3;
  var SPECIES = ['clown', 'tang', 'puffer', 'lion', 'shark'];
  var CODE = { c: 'clown', t: 'tang', p: 'puffer', l: 'lion', s: 'shark' };

  /* orders: hàng chờ khách; bubbles: bóng đầu danh sách nổi lên trước (trên cùng); mỗi chữ là 1 con cá */
  var LEVEL_DATA = [
/*LEVELS*/
    { orders: 'tpccc', bubbles: ['ccp', 'tct', 'ctc', 'cpc', 'ptp', 'tpt', 'pc', 'ppt', 'ptc', 'cp'] },
    { orders: 'lctltt', bubbles: ['pc', 'lt', 'tppl', 'ccpp', 'cpp', 'ct', 'lpt', 'pltl', 'pltt', 'ttc'] },
    { orders: 'tlscpcc', bubbles: ['tss', 'ccp', 'tltl', 'scc', 'ctp', 'ccc', 'llp', 'tcc', 'll', 'llp', 'cc'] },
    { orders: 'cpccssll', bubbles: ['scp', 'ltl', 'scs', 'll', 'pccs', 'sc', 'cc', 'ccc', 'llp', 'sccp', 'lll'] },
    { orders: 'pcsclcltl', bubbles: ['cpc', 'lpll', 'ccs', 'ltl', 'lll', 'pct', 'ssp', 'llpt', 'cct', 'lll', 'cct', 'cct', 'tct'] },
    { orders: 'ctlltssspp', bubbles: ['cpp', 'llt', 'plt', 'scpp', 'tll', 'sspc', 'lltt', 'lptp', 'pcpt', 'sccs', 'sspt', 'ss', 'pl'] },
    { orders: 'pccsccscsll', bubbles: ['cs', 'ppl', 'cscp', 'cpcs', 'csc', 'cc', 'lplp', 'cs', 'ps', 'lpl', 'ltlt', 'cscc', 'ccs', 'll', 'cccs'] },
    { orders: 'tptplptcsssl', bubbles: ['ctp', 'st', 'ssst', 'tscc', 'lp', 'cspp', 'pll', 'llp', 'scpt', 'plp', 'tl', 'cst', 'spt', 'ltlp'] },
    { orders: 'ttptcsctlllccs', bubbles: ['cc', 'ltl', 'cstt', 'ltl', 'tctc', 'css', 'ctct', 'tct', 'ctt', 'll', 'cs', 'llp', 'tsc', 'tll', 'llp', 'ccs', 'cpc'] },
    { orders: 'csccslpcppplcll', bubbles: ['cc', 'scc', 'ctc', 'lppl', 'ccs', 'ppl', 'lppt', 'pps', 'llp', 'ss', 'cc', 'llpp', 'lpl', 'ccc', 'cspc', 'cpc', 'll', 'ltlp'] }
/*END*/
  ];

  function parseLevel(d) {
    return {
      orders: d.orders.split('').map(function (k) { return CODE[k]; }),
      bubbles: d.bubbles.map(function (b) { return b.split('').map(function (k) { return CODE[k]; }); })
    };
  }
  var LEVELS = LEVEL_DATA.map(parseLevel);

  function createState(level) {
    var fid = 0;
    var s = {
      orders: level.orders.slice(),
      bubbles: level.bubbles.map(function (b) { return b.map(function (sp) { return { id: ++fid, sp: sp }; }); }),
      tank: [],            // theo thứ tự vào bể (đầu mảng = lâu nhất)
      slots: [], next: 0, served: 0, total: level.orders.length,
      status: 'play', reason: null
    };
    for (var i = 0; i < SLOTS; i++) s.slots.push(s.next < s.total ? s.next++ : null);
    return s;
  }

  function clone(s) {
    return {
      orders: s.orders, bubbles: s.bubbles.slice(),
      tank: s.tank.map(function (f) { return { id: f.id, sp: f.sp, full: f.full }; }),
      slots: s.slots.slice(), next: s.next, served: s.served, total: s.total,
      status: s.status, reason: s.reason
    };
  }

  function countTank(s, sp) {
    var n = 0;
    for (var i = 0; i < s.tank.length; i++) if (s.tank[i].sp === sp) n++;
    return n;
  }
  /* [CLR-3] đơn còn lại (kể cả khách chưa xuất hiện) theo loài */
  function demand(s) {
    var d = {}, i;
    for (i = 0; i < SLOTS; i++) if (s.slots[i] !== null) d[s.orders[s.slots[i]]] = (d[s.orders[s.slots[i]]] || 0) + NEED;
    for (i = s.next; i < s.total; i++) d[s.orders[i]] = (d[s.orders[i]] || 0) + NEED;
    return d;
  }
  function supply(s) {
    var c = {}, i, j;
    for (i = 0; i < s.tank.length; i++) c[s.tank[i].sp] = (c[s.tank[i].sp] || 0) + 1;
    for (i = 0; i < s.bubbles.length; i++) {
      var b = s.bubbles[i];
      if (b) for (j = 0; j < b.length; j++) c[b[j].sp] = (c[b[j].sp] || 0) + 1;
    }
    return c;
  }

  function deliverAll(s, ev) {
    var again = true;
    while (again) {
      again = false;
      for (var i = 0; i < SLOTS; i++) {           // khách bên trái được trước
        var c = s.slots[i];
        if (c === null) continue;
        var sp = s.orders[c];
        if (countTank(s, sp) < NEED) continue;
        var ids = [];
        s.tank = s.tank.filter(function (f) {     // lấy 3 con vào bể lâu nhất
          if (f.sp === sp && ids.length < NEED) { ids.push(f.id); return false; }
          return true;
        });
        s.served++;
        var nx = s.next < s.total ? s.next++ : null;
        s.slots[i] = nx;
        ev.push({ t: 'deliver', slot: i, cust: c, sp: sp, fish: ids, next: nx, served: s.served });
        again = true;
        break;
      }
    }
  }

  function predation(s, ev) {
    PREDATOR_ORDER.forEach(function (psp) {
      // danh sách cá săn mồi còn đói, con vào trước ra tay trước
      var hunters = s.tank.filter(function (f) { return f.sp === psp && !f.full; });
      hunters.forEach(function (h) {
        if (s.tank.indexOf(h) < 0) return;        // đã bị ăn thì không ăn
        for (var i = 0; i < s.tank.length; i++) {
          if (s.tank[i].sp === PREY[psp]) {       // con mồi ở trong bể lâu nhất
            var prey = s.tank[i];
            s.tank.splice(i, 1);
            h.full = true;
            ev.push({ t: 'eat', pred: h.id, predSp: psp, prey: prey.id, preySp: prey.sp });
            return;
          }
        }
      });
    });
  }

  /* Chạm bong bóng i. Sửa s, trả danh sách sự kiện theo thứ tự diễn. */
  function tap(s, i) {
    var b = s.bubbles[i];
    if (s.status !== 'play' || !b) return [];
    var ev = [{ t: 'pop', bubble: i, fish: b.map(function (f) { return { id: f.id, sp: f.sp }; }) }];
    s.bubbles[i] = null;
    b.forEach(function (f) { s.tank.push({ id: f.id, sp: f.sp, full: false }); });
    deliverAll(s, ev);
    if (s.served >= s.total) { s.status = 'win'; ev.push({ t: 'win' }); return ev; }
    predation(s, ev);
    if (s.tank.length > CAPACITY) {
      s.status = 'lose'; s.reason = { kind: 'overflow', count: s.tank.length };
      ev.push({ t: 'lose', reason: s.reason });
      return ev;
    }
    var d = demand(s), c = supply(s);
    for (var k = 0; k < SPECIES.length; k++) {
      var sp = SPECIES[k];
      if ((d[sp] || 0) > (c[sp] || 0)) {
        s.status = 'lose'; s.reason = { kind: 'short', sp: sp, need: d[sp], have: c[sp] || 0 };
        ev.push({ t: 'lose', reason: s.reason });
        return ev;
      }
    }
    return ev;
  }

  function tappable(s) {
    var a = [];
    for (var i = 0; i < s.bubbles.length; i++) if (s.bubbles[i]) a.push(i);
    return a;
  }

  /* Tìm chuỗi chạm thắng (DFS + nhớ trạng thái chết, thử nước hứa hẹn trước). Trả mảng id hoặc null. */
  function solve(start, dead, budget) {
    dead = dead || new Set();
    budget = budget || 400000;
    function key(s) {
      return tappable(s).join(',') + '|' + s.tank.map(function (f) { return f.sp[0] + (f.full ? '!' : ''); }).join('') +
        '|' + s.next + '|' + s.slots.join(',');
    }
    function dfs(s) {
      if (s.status === 'win') return [];
      if (s.status === 'lose' || --budget < 0) return null;
      var k = key(s);
      if (dead.has(k)) return null;
      var moves = [];
      tappable(s).forEach(function (i) {
        var n = clone(s);
        tap(n, i);
        if (n.status !== 'lose') moves.push({ i: i, n: n, score: n.served * 100 - n.tank.length });
      });
      moves.sort(function (a, b) { return b.score - a.score; });
      for (var m = 0; m < moves.length; m++) {
        var r = dfs(moves[m].n);
        if (r) { r.unshift(moves[m].i); return r; }
      }
      if (budget >= 0) dead.add(k);
      return null;
    }
    return dfs(clone(start));
  }

  var Rules = {
    PREY: PREY, CAPACITY: CAPACITY, NEED: NEED, SLOTS: SLOTS, SPECIES: SPECIES,
    LEVELS: LEVELS, parseLevel: parseLevel, createState: createState, clone: clone,
    tap: tap, tappable: tappable, countTank: countTank, demand: demand, supply: supply, solve: solve
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Rules;
  else root.Rules = Rules;
})(typeof window !== 'undefined' ? window : this);
