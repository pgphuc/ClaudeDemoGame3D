/* Level 5 — LV_657 (người xanh leo cầu thang trong vòm). Mechanic thêm duy nhất: hộp khóa. Định dạng: xem CFG/LEVEL trong game_core.js.
 * grid05.js sinh bằng: node tools/bake_level.js 5. sol = thứ tự cắt thắng (tools/test_replay.js). */
(function (root) {
var LEVEL = {
  id: 5, diff: 2, picture: 'LV_657', tut: 'lock', hintRope: null,
  palette: [['do', 'đỏ', '#DC2430'], ['be', 'be', '#DEC19E'], ['nau', 'nâu', '#843024'], ['xanh', 'xanh rêu', '#1C3B28'], ['cam', 'da cam', '#FF7A22']],
  sol: 'L1206-O1 O3-O5 L425-P1 S3-K S3-S5 M4-W M3-M4 Q1-H S5-M8 L200-P3 M5-M7 H-M3 M8-W M7-H O5-R1206 S5-K K-O5 K-R950 M4-M10 S5-S7 H-E M10-S3 Q8-M4 W-M5 M5-S7 E-S7 S7-R810 O1-O3 S1-S3 Q3-Q1 S3-O3 P9-O1 Q6-Q4 E-Q6 P6-P4 R625-S7 R340-E R200-P6',
  screws: {
    P1: [84, 425], P3: [170, 200], P4: [385, 108], P6: [595, 200], E: [652, 355], P9: [100, 800],
    Q1: [138, 425], Q3: [204, 242], Q4: [385, 168], Q6: [556, 242], Q8: [145, 720],
    S1: [165, 1140], S3: [322, 975], S5: [506, 788], S7: [657, 632],
    H: [402, 348], M7: [420, 505], M5: [510, 595], W: [392, 612], M3: [284, 535], M4: [255, 650],
    M8: [486, 672], M10: [222, 928], K: [585, 1010],
    O1: [100, 1206], O3: [330, 1206], O5: [585, 1206]
  },
  ropes: [
    'E-P6-P4-P3-P1-P9-O1', 'E-Q6-Q4-Q3-Q1-Q8-S1', 'O1-S1',
    'T385-P4', 'L200-P3', 'R200-P6', 'R340-E', 'L425-P1', 'R625-S7', 'S7-R810', 'S3-K',
    'S1-S3-S5-S7',
    'Q1-H-E', 'E-S7', 'M5-S7', 'Q8-M4',
    'H-M3-M4-W-M5-M7-H',
    'M4-M10-S3', 'S5-M8-W',
    'S3-O3', 'S5-K-O5', 'K-R950',
    'L1206-O1-O3-O5-R1206'
  ],
  fuses: {},
  frames: [],
  boxes: [
    ['do', 'do', 'nau!5', 'do'],
    ['be', 'nau', 'be!9', 'do'],
    ['nau', 'xanh', 'be'],
    ['do', 'be', 'cam!13']
  ]
};
if (typeof module !== 'undefined' && module.exports) module.exports = LEVEL; else (root.LEVELS = root.LEVELS || {})[LEVEL.id] = LEVEL;
})(this);
