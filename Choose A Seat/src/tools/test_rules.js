/* test_rules.js — từng luật (đạt + không đạt), thao tác thả, Confirm, sao, Chơi lại.
 * Ghế = (hàng-1)*4 + cột; cột 0,1 bên trái lối đi, 2,3 bên phải. */
window.__runTest = function () {
  var G = window.__game, R = G.Rules, st = G.state;
  var n = 0, fails = [];
  function eq(name, actual, expected) {
    n++;
    if (JSON.stringify(actual) !== JSON.stringify(expected)) fails.push({ name: name, actual: actual, expected: expected });
  }
  // --- luật thuần: 1 khách A mang yêu cầu, khách khác đặt quanh
  function ev(req, seatA, others) {
    var guests = [{ name: 'A', shape: 'circle', reqs: [req] }], seats = [seatA];
    (others || []).forEach(function (o) { guests.push({ name: o[0], shape: 'circle', reqs: o[2] || [] }); seats.push(o[1]); });
    return R.evaluate(guests, seats)[0].happy;
  }
  var W = { t: 'window' }, A = { t: 'alone' }, NS = { t: 'nosmell' }, ST = [{ t: 'stink' }], WB = { t: 'with', who: 'B' };
  eq('window trai', ev(W, 0), true);
  eq('window phai', ev(W, 7), true);
  eq('window ghe loi di trai', ev(W, 1), false);
  eq('window ghe loi di phai', ev(W, 6), false);
  eq('row dung', ev({ t: 'row', n: 1 }, 3), true);
  eq('row sai', ev({ t: 'row', n: 1 }, 4), false);
  eq('row 4', ev({ t: 'row', n: 4 }, 15), true);
  eq('with ben canh', ev(WB, 4, [['B', 5]]), true);
  eq('with phia truoc khong tinh', ev(WB, 4, [['B', 0]]), false);
  eq('with phia sau khong tinh', ev(WB, 4, [['B', 8]]), false);
  eq('with cheo', ev(WB, 4, [['B', 1]]), false);
  eq('with cach 2 hang', ev(WB, 0, [['B', 8]]), false);
  eq('with qua loi di', ev(WB, 1, [['B', 2]]), false);
  eq('with ban chua ngoi', ev(WB, 4, [['B', -1]]), false);
  eq('alone trong', ev(A, 0), true);
  eq('alone co nguoi ben canh', ev(A, 0, [['B', 1]]), false);
  eq('alone nguoi phia sau khong tinh', ev(A, 0, [['B', 4]]), true);
  eq('alone nguoi phia truoc khong tinh', ev(A, 4, [['B', 0]]), true);
  eq('alone nguoi cheo khong tinh', ev(A, 0, [['B', 5]]), true);
  eq('alone qua loi di khong tinh', ev(A, 1, [['B', 2]]), true);
  eq('stink luon dat', ev(ST[0], 5), true);
  eq('stink chua ngoi', ev(ST[0], -1), false);
  eq('nosmell khong ai hoi', ev(NS, 0, [['B', 1]]), true);
  eq('nosmell ben canh', ev(NS, 0, [['B', 1, ST]]), false);
  eq('nosmell phia sau', ev(NS, 0, [['B', 4, ST]]), false);
  eq('nosmell cheo', ev(NS, 0, [['B', 5, ST]]), false);
  eq('nosmell cach 2 hang', ev(NS, 0, [['B', 8, ST]]), true);
  eq('nosmell loi di chan ngang', ev(NS, 2, [['B', 1, ST]]), true);
  eq('nosmell loi di chan cheo', ev(NS, 2, [['B', 5, ST]]), true);
  eq('vung hoi 3x3 bi cat', R.maskToSeats(R.ZONE[5]), [0, 1, 4, 8, 9]);
  eq('2 yeu cau phai dat ca hai', R.evaluate([{ name: 'A', reqs: [W, { t: 'row', n: 2 }] }], [0])[0], { reqs: [true, false], happy: false });
  // sao
  eq('sao 0,8,9,13,14,17,18', [0, 8, 9, 13, 14, 17, 18].map(function (s) { return R.starsFor(s, 18); }), [0, 0, 1, 1, 2, 2, 3]);
  // dữ liệu
  eq('so khach moi dot', G.WAVES.map(function (w) { return w.length; }), [5, 6, 7]);
  eq('moi khach 1-2 yeu cau', G.WAVES.every(function (w) { return w.every(function (g) { return g.reqs.length >= 1 && g.reqs.length <= 2; }); }), true);
  var types = {}; G.WAVES.forEach(function (w) { w.forEach(function (g) { g.reqs.forEach(function (r) { types[r.t] = 1; }); }); });
  eq('du 6 loai', Object.keys(types).sort(), ['alone', 'nosmell', 'row', 'stink', 'window', 'with']);
  eq('mui hoi tu dot 2', G.WAVES.map(function (w) { return w.some(R.isStinky); }), [false, true, true]);

  // --- thao tác trong game (đợt 1: Lan, Minh, Hà, Khoa, Vy)
  var btn = document.getElementById('btnConfirm');
  function seats() { return st.seatOf.slice(); }
  G.reset();
  eq('chua ngoi chua tick', st.eval[0].reqs, [false, false]);
  eq('chua ngoi mat thuong', [G.guestInfo('Lan').mood, G.guestInfo('Lan').legs], ['idle', true]);
  G.place('Lan', 0);
  eq('tha la tick ngay', st.eval[0].reqs, [true, true]);
  eq('mat vui', [G.guestInfo('Lan').mood, G.guestInfo('Lan').legs], ['happy', false]);
  G.place('Minh', 15);
  eq('mat buon + thoai', [G.guestInfo('Minh').mood, G.guestInfo('Minh').bubble], ['sad', 'Lan đâu rồi?']);
  G.place('Minh', 1);
  eq('nguoi khac doi mat theo', [G.guestInfo('Minh').mood, G.guestInfo('Minh').bubble], ['happy', '']);
  G.place('Minh', 0);
  eq('doi cho ghe-ghe', seats(), [1, 0, -1, -1, -1]);
  G.place('Hà', 1);
  eq('tu khu cho vao ghe co nguoi -> nguoi cu ve khu cho', seats(), [-1, 0, 1, -1, -1]);
  G.unplace('Hà');
  eq('tha ra ngoai -> khu cho', seats(), [-1, 0, -1, -1, -1]);
  eq('confirm khoa khi con nguoi cho', [btn.disabled, G.confirm(), st.phase], [true, false, 'place']);
  btn.click();
  eq('click nut khoa khong tac dung', st.phase, 'place');

  // Confirm khi còn khách buồn: bấm được, người buồn không có điểm
  [0, 1, 4, 3, 15].forEach(function (s, i) { G.place(i, s); }); // Vy xa Khoa
  eq('1 nguoi buon', G.unhappy(), 1);
  eq('canh bao hien so nguoi', document.getElementById('warn').textContent.indexOf('1 khách chưa vui') >= 0, true);
  eq('nut van bam duoc', btn.disabled, false);
  btn.click();
  eq('dang chay', st.phase, 'ride');
  eq('khoa input khi chay', [G.place(0, 9), G.confirm(), btn.disabled], [false, false, true]);
  var secs = G.finishRide();
  eq('thoi gian 4-6s', secs >= 4 && secs <= 6, true);
  eq('diem chi tinh khach vui', st.score, 4);
  eq('dot 2, xe trong', [st.wave, seats()], [1, [-1, -1, -1, -1, -1, -1]]);

  // chơi nốt với mọi khách xếp dồn -> ra màn kết quả, rồi Chơi lại
  [0, 1].forEach(function () {
    var cnt = st.seatOf.length;
    for (var i = 0; i < cnt; i++) G.place(i, i);
    G.confirm(); G.finishRide();
  });
  eq('man ket qua', [st.phase, document.getElementById('ovEnd').classList.contains('show')], ['result', true]);
  eq('sao khop diem', st.stars, R.starsFor(st.score, 18));
  document.getElementById('btnReplay').click();
  eq('choi lai reset', [st.phase, st.wave, st.score, st.stars, seats(), st.held, st.hover],
    ['place', 0, 0, 0, [-1, -1, -1, -1, -1], -1, -1]);
  eq('choi lai dong man ket qua', document.getElementById('ovEnd').classList.contains('show'), false);
  eq('choi lai khong sot nhan', [document.querySelectorAll('.tag').length, document.querySelectorAll('.thumb').length], [5, 0]);
  eq('choi lai thanh diem', document.getElementById('scoreText').textContent, '0/18');
  G.render();
  return { pass: fails.length === 0, asserts: n, fails: fails };
};
