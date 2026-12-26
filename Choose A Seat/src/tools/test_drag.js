/* test_drag.js — kéo thả bằng PointerEvent thật dispatch lên canvas, không gọi tắt place(). */
window.__runTest = function () {
  var G = window.__game, st = G.state, cv = document.getElementById('cv');
  var n = 0, fails = [];
  function eq(name, actual, expected) {
    n++;
    if (JSON.stringify(actual) !== JSON.stringify(expected)) fails.push({ name: name, actual: actual, expected: expected });
  }
  function fire(type, p) {
    cv.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y,
      button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerId: 1, pointerType: 'mouse' }));
  }
  function drag(from, to) { fire('pointerdown', from); fire('pointermove', to); fire('pointerup', to); }
  function g(name) { return G.guestClientPos(name); }
  function seat(s) { return G.seatClientPos(s); }
  function seats() { return st.seatOf.slice(); }
  var card = document.getElementById('card');
  G.reset();

  fire('pointermove', g('Minh'));
  eq('re chuot hien the', card.querySelector('h3').textContent.indexOf('Minh') >= 0, true);
  eq('danh dau nguoi duoc nhac ten', G.guestInfo('Lan').friendMark, true);
  fire('pointermove', { x: 3, y: 3 });
  eq('roi chuot an the', [card.className, G.guestInfo('Lan').friendMark], ['empty', false]);

  drag(g('Lan'), seat(0));
  eq('keo vao ghe trong', seats(), [0, -1, -1, -1, -1]);
  drag(g('Minh'), seat(1));
  eq('keo nguoi thu 2', seats(), [0, 1, -1, -1, -1]);
  drag(g('Lan'), seat(1));
  eq('ghe sang ghe co nguoi -> doi cho', seats(), [1, 0, -1, -1, -1]);
  drag(g('Hà'), seat(0));
  eq('khu cho vao ghe co nguoi -> day ve khu cho', seats(), [1, -1, 0, -1, -1]);
  drag(g('Hà'), { x: 40, y: 300 });
  eq('tha ra ngoai -> khu cho', seats(), [1, -1, -1, -1, -1]);
  drag(g('Lan'), seat(14));
  eq('chuyen ghe trong khac', seats(), [14, -1, -1, -1, -1]);
  // mọi ghế đều thả được
  var miss = [];
  for (var s = 0; s < 16; s++) { drag(g('Vy'), seat(s)); if (st.seatOf[4] !== s && s !== 14) miss.push(s); }
  eq('tha duoc vao moi ghe', miss, []);

  fire('pointerdown', g('Vy'));
  eq('dang cam: mat ngac nhien, khong tinh tren ghe', [st.held, G.guestInfo('Vy').mood, seats()[4]], [4, 'held', -1]);
  eq('confirm khoa khi dang cam', document.getElementById('btnConfirm').disabled, true);
  fire('pointerup', g('Vy'));

  // đợt 2 bằng chuột: cầm khách quên tắm thấy vùng hôi
  G.reset();
  [0, 1, 4, 3, 2].forEach(function (s, i) { drag(g(G.WAVES[0][i].name), seat(s)); });
  fire('pointerdown', g('Lan')); fire('pointerup', g('Lan'));
  eq('nhap vao khong di chuyen', seats(), [0, 1, 4, 3, 2]);
  document.getElementById('btnConfirm').click();
  var before = seats();
  fire('pointerdown', g('Lan'));
  eq('khoa keo khi xe chay', [st.held, seats()], [-1, before]);
  G.finishRide();
  eq('sang dot 2', st.wave, 1);
  fire('pointerdown', g('Tâm')); fire('pointermove', seat(5));
  eq('vung hoi khi cam', st.zone, [0, 1, 4, 8, 9]);
  fire('pointermove', seat(2));
  eq('vung hoi bi loi di cat', st.zone, [3, 6, 7]);
  fire('pointerup', seat(2));
  eq('tha thi vung hoi tat', st.zone, []);
  fire('pointerdown', g('Hà')); fire('pointermove', seat(5));
  eq('khach thuong khong co vung hoi', st.zone, []);
  fire('pointerup', seat(3));
  eq('ghet mui ngoi canh nguoi hoi', [G.guestInfo('Hà').mood, G.guestInfo('Hà').bubble], ['sad', 'Hôi quá...']);
  G.render();
  return { pass: fails.length === 0, asserts: n, fails: fails };
};
