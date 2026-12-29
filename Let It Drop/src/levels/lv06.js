/* Level 6 — LV_658 (hoàng hôn trên núi). Đủ 4 mechanic (khung ghim quanh mặt trời, dây đếm ngược, hộp "?", hộp khóa). Định dạng: xem CFG/LEVEL trong game_core.js.
 * grid06.js sinh bằng: node tools/bake_level.js 6. sol = thứ tự cắt thắng (tools/test_replay.js). */
(function (root) {
var LEVEL = {
  id: 6, diff: 3, picture: 'LV_658', tut: null, hintRope: null,
  palette: [['cam', 'da cam', '#FF5900'], ['vang', 'vàng', '#FFBF00'], ['than', 'xanh than', '#102E4C'], ['duong', 'xanh dương', '#005CA3'], ['troi', 'xanh nhạt', '#73B9E8']],
  sol: 'L1206-O1 L1046-D1 L815-E1 O3-R1206 D2-R1046 O1-O2 O2-O3 Em-Dm Dm-D2 D1-Dm Dm-O2 E3-E4 E4-R865 Q6-Q7 T2-E4 Q1-Q2 L325-H1 L200-A L440-Q1 Q7-R558 E1-E2 T1-E1 H1-P1 H1-J A-F2 P6-Q6 P1-P2 J-F1 T400-F2 P6-P7 F3-M P5-P6 T550-B Q4-Q5 Q2-Q4 P2-P3 Q5-Q6 Q5-T2 P7-R458 T250-A P3-P4 P2-Q2 Q4-T1 M-N E2-Em N-R360 F3-P5 B-R200',
  screws: {
    A: [215, 222], B: [585, 222],
    F1: [295, 470], F2: [400, 288], F3: [500, 470],
    H1: [85, 410], J: [205, 432], M: [590, 415], N: [680, 348],
    P1: [175, 505], P2: [265, 510], P3: [345, 558], P4: [420, 610], P5: [520, 637], P6: [612, 562], P7: [745, 480],
    Q1: [100, 540], Q2: [230, 642], Q4: [362, 740], Q5: [438, 740], Q6: [590, 678], Q7: [712, 630],
    T1: [258, 808], T2: [545, 808],
    E1: [150, 888], E2: [290, 884], Em: [400, 886], E3: [520, 884], E4: [655, 888],
    D1: [200, 1046], Dm: [400, 1046], D2: [600, 1046],
    O1: [200, 1206], O2: [400, 1206], O3: [600, 1206]
  },
  ropes: [
    'T250-A', 'T550-B', 'T400-F2', 'L200-A-F2-B-R200',
    'L325-H1-J-F1', 'F3-M-N-R360',
    'H1-P1-P2-P3-P4-P5-P6-P7-R458',
    'F3-P5',
    'L440-Q1-Q2-Q4-Q5-Q6-Q7-R558',
    'P2-Q2', 'P6-Q6',
    'Q4-T1-E1', 'Q5-T2-E4',
    'L815-E1-E2-Em-E3-E4-R865',
    'L1046-D1-Dm-D2-R1046',
    'Em-Dm-O2',
    'L1206-O1-O2-O3-R1206'
  ],
  fuses: { 'P4-P5': 14, 'Em-E3': 22, 'F2-B': 30 },
  frames: [
    { id: 'mattroi', pins: ['F1', 'F2', 'F3'],
      pts: ['F1', [276, 405], [310, 325], 'F2', [490, 325], [522, 405], 'F3', [450, 498], [400, 513], [350, 500]] }
  ],
  boxes: [
    ['than', 'than', 'vang?', 'cam'],
    ['vang', 'duong?', 'cam!7', 'duong'],
    ['than', 'than', 'cam'],
    ['vang', 'cam!11', 'troi?']
  ]
};
if (typeof module !== 'undefined' && module.exports) module.exports = LEVEL; else (root.LEVELS = root.LEVELS || {})[LEVEL.id] = LEVEL;
})(this);
