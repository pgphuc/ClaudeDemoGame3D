/* test_win.js — chơi đủ 3 đợt bằng lời giải (lấy từ check_levels.js), bấm nút Confirm thật. */
window.__runTest = function () {
  var G = window.__game, st = G.state;
  var SOL = [[0, 1, 4, 3, 2], [0, 8, 10, 3, 11, 4], [4, 5, 3, 6, 7, 8, 0]];
  var fails = [], rides = [], happyPerWave = [];
  function eq(name, actual, expected) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) fails.push({ name: name, actual: actual, expected: expected });
  }
  G.reset();
  SOL.forEach(function (sol, w) {
    eq('wave index', st.wave, w);
    sol.forEach(function (seat, i) { eq('place', G.place(i, seat), true); });
    var happy = st.eval.filter(function (e) { return e.happy; }).length;
    happyPerWave.push(happy);
    eq('all happy w' + (w + 1), happy, sol.length);
    document.getElementById('btnConfirm').click();
    eq('phase after confirm', st.phase, 'ride');
    eq('input locked', G.place(0, 15), false);
    var secs = G.finishRide();
    rides.push(secs);
    eq('ride 4..6s', secs >= 4 && secs <= 6, true);
  });
  var out = { won: st.phase === 'result' && st.score === 18, score: st.score, stars: st.stars,
    perfectShown: getComputedStyle(document.getElementById('endPerfect')).display !== 'none',
    resultShown: document.getElementById('ovEnd').classList.contains('show'),
    happyPerWave: happyPerWave, rideSeconds: rides };
  eq('score', out.score, 18); eq('stars', out.stars, 3); eq('perfect', out.perfectShown, true); eq('result', out.resultShown, true);
  out.fails = fails; out.pass = fails.length === 0;
  G.render();
  return out;
};
