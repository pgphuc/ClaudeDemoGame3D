/* Level 7 — LV_44 (xe hơi xanh trên nền khối hình). Super Hard: dây đếm ngược, khung ghim quanh cabin, hộp "?", hộp khóa. Định dạng: xem CFG/LEVEL trong game_core.js.
 * grid07.js sinh bằng: node tools/bake_level.js 7. sol = thứ tự cắt thắng (tools/test_replay.js). */
(function (root) {
var LEVEL = {
  id: 7, diff: 3, picture: 'LV_44', tut: null, hintRope: null,
  palette: [['xanh', 'xanh trời', '#84C3FF'], ['be', 'be', '#E4DCCF'], ['cam', 'da cam', '#E68300'], ['do', 'đỏ', '#C62800'], ['tim', 'tím', '#3B1E78']],
  sol: 'O4-R1206 K2-K3 L1206-O1 L960-C2 F4-R785 W5-W6 K3-R1062 O1-O2 W6-R680 W5-F4 C1-C4 L785-F2 L680-W2 L600-G1 L415-S W4-W5 G1-W2 O2-O3 S-G1 O3-O4 Q-S C5-O4 G3-R600 F4-K1 Z-R480 L210-a G3-W6 F3-F4 W-R335 C2-C3 C2-C1 W-Z K1-K2 C3-O1 C3-M W4-F3 W3-W4 W2-W3 W2-F2 F2-F3 C7-O3 F3-C4 P-Q C4-C5 W-G2 C5-K2 V-W T400-P C4-C7 T200-a U-V a-P V-R200',
  screws: {
    P: [400, 200], a: [200, 210], Q: [340, 320], S: [188, 415],
    U: [500, 156], V: [588, 215], W: [602, 335], Z: [610, 462],
    G1: [240, 600], G2: [450, 492], G3: [680, 600],
    W2: [200, 672], W3: [294, 646], W4: [385, 705], W5: [558, 705], W6: [640, 656],
    F2: [228, 785], F3: [396, 785], F4: [560, 785],
    K1: [556, 915], K2: [622, 1042], K3: [708, 1062],
    C1: [284, 915], C2: [142, 975], C3: [92, 1100], C4: [402, 955], C5: [478, 1058], C7: [400, 1078], M: [250, 1090],
    O1: [95, 1206], O2: [250, 1206], O3: [400, 1206], O4: [480, 1206]
  },
  ropes: [
    'T400-P', 'P-Q-S', 'L415-S', 'L210-a-P', 'T200-a',
    'P-U-V-W', 'W-R335', 'V-R200',
    'Q-W',
    'S-G1', 'W-Z-R480', 'W-G2',
    'L600-G1', 'G3-R600',
    'L680-W2-W3-W4-W5-W6-R680',
    'G1-W2', 'G3-W6',
    'L785-F2-F3-F4-R785',
    'W2-F2', 'W4-F3', 'W5-F4',
    'F3-C4', 'F4-K1-K2-K3-R1062',
    'L960-C2-C1-C4', 'C2-C3-O1',
    'C3-M-C7', 'C4-C7-O3',
    'C4-C5-O4', 'C5-K2',
    'L1206-O1-O2-O3-O4-R1206'
  ],
  fuses: { 'M-C7': 10, 'Q-W': 18, 'P-U': 28 },
  frames: [
    { id: 'cabin', pins: ['G1', 'G2', 'G3'],
      pts: ['G1', [322, 506], 'G2', [590, 506], 'G3', [560, 612], [350, 612]] }
  ],
  boxes: [
    ['xanh', 'be', 'be!23', 'be?'],
    ['cam', 'cam', 'xanh?', 'cam'],
    ['be', 'xanh?', 'do!6', 'xanh'],
    ['xanh', 'cam', 'tim!13']
  ]
};
if (typeof module !== 'undefined' && module.exports) module.exports = LEVEL; else (root.LEVELS = root.LEVELS || {})[LEVEL.id] = LEVEL;
})(this);
