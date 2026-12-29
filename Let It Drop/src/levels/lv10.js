/* Level 10 — LV_224, đủ mọi mechanic (dây đếm ngược, khung ghim, hộp "?", hộp khóa). Định dạng: xem CFG/LEVEL trong game_core.js.
 * grid10.js sinh bằng: node tools/bake_level.js 10. sol = thứ tự cắt thắng (tools/test_replay.js). */
(function (root) {
var LEVEL = {
  id: 10, diff: 4, picture: 'LV_224', tut: null, hintRope: null,
  palette: [['trang', 'trắng', '#F7F7F7'], ['than', 'tím than', '#281535'], ['tim', 'tím', '#5F2F7F'], ['cam', 'da cam', '#F5AF78'], ['do', 'đỏ', '#C5282B']],
  sol: 'O8-O10 O5-O7 L1206-O1 O1-O2 L872-C1 N4-SH2 X1-SH2 N2-O7 O3-O4 O2-O3 D2-O3 H3-R493 S0-F3 F1-S0 Y2-G1 L340-B1 L103-K1 B1-K1 G3-H2 H2-R395 O10-R1206 O7-O8 Y2-S0 L450-Y2 SH5-R1105 F3-N0 K9-K7 L676-S0 L552-S0 F4-H3 F4-X1 N4-O8 X2-SH2 K6-K7 N0-O4 A1-O1 SH5-O10 N0-N2 SH3-SH5 S0-C1 S0-D2 P1-O5 N2-P1 F4-N4 K1-T225 K7-B2 B2-R276 K7-R125 K9-G2 K1-K9 K2-K4',
  screws: {
    K1: [190, 280], K2: [243, 196], K4: [425, 148], K6: [592, 205], K7: [626, 276], K9: [425, 246],
    B1: [110, 298], B2: [715, 308], G1: [218, 428], G2: [430, 346], G3: [597, 348], F1: [262, 508],
    F3: [297, 596], F4: [487, 594], H2: [703, 376], H3: [695, 550], Y2: [165, 441], S0: [150, 668],
    C1: [92, 800], A1: [46, 950], D2: [145, 800], N0: [345, 640], N2: [400, 820], N4: [470, 802],
    P1: [374, 950], SH2: [612, 866], SH3: [672, 925], SH5: [704, 1050], X1: [562, 700], X2: [690, 735],
    O1: [125, 1206], O2: [192, 1206], O3: [264, 1206], O4: [324, 1206], O5: [432, 1206], O7: [582, 1206],
    O8: [645, 1206], O10: [742, 1206]
  },
  ropes: [
    'L340-B1-K1', 'K1-K2-K4-K6-K7', 'K1-K9-K7', 'K7-B2-R276', 'L103-K1', 'K1-T225', 'K2-T415',
    'K6-T440', 'K7-T664', 'K7-R125', 'L450-Y2-G1', 'K9-G2', 'G3-H2-R395', 'F4-H3-R493',
    'F1-S0', 'Y2-S0', 'L552-S0', 'L676-S0', 'S0-C1', 'L872-C1', 'S0-F3',
    'C1-A1-O1', 'C1-O2', 'S0-D2-O3', 'F3-O3', 'F3-N0-N2-O7', 'N0-O4', 'N2-P1-O5',
    'F4-N4-O8', 'N4-SH2-SH3-SH5-O10', 'F4-X1-SH2', 'R655-X2-SH2', 'R851-SH3', 'SH5-R1105', 'L1206-O1-O2-O3-O4-O5-O7-O8-O10-R1206'
  ],
  fuses: { 'O4-O5': 12, 'F3-O3': 20, 'SH2-SH3': 30, 'K4-K6': 32, 'K6-T440': 33 },
  frames: [
    { id: 'kinh', pins: ['G1', 'G2', 'G3'],
      pts: ['G1', [330, 384], 'G2', [520, 336], 'G3', [586, 402], [552, 448], [508, 470], [462, 455], [432, 415], [405, 376], [378, 415], [345, 455], [295, 470], [248, 456]] },
    { id: 'mat', pins: ['F1', 'F3', 'F4'],
      pts: ['F1', [248, 456], [295, 470], [345, 455], [378, 415], [405, 376], [432, 415], [462, 455], [508, 470], [552, 448], [531, 512], 'F4', 'F3'] }
  ],
  boxes: [
    ['trang', 'trang?', 'tim?', 'tim'],
    ['tim', 'than?', 'do!18', 'trang?'],
    ['trang', 'cam', 'than', 'than!28'],
    ['than', 'trang?', 'cam!24', 'tim!11']
  ]
};
if (typeof module !== 'undefined' && module.exports) module.exports = LEVEL; else (root.LEVELS = root.LEVELS || {})[LEVEL.id] = LEVEL;
})(this);
