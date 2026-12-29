/* Level 8 — LV_778 (phi hành gia cầm bóng đỏ trước trăng). Đủ mọi mechanic (dây đếm ngược, khung ghim, hộp "?", hộp khóa). Định dạng: xem CFG/LEVEL trong game_core.js.
 * grid08.js sinh bằng: node tools/bake_level.js 8. sol = thứ tự cắt thắng (tools/test_replay.js). */
(function (root) {
var LEVEL = {
  id: 8, diff: 3, picture: 'LV_778', tut: null, hintRope: null,
  palette: [['trang', 'trắng', '#FFFFFF'], ['xanh', 'xanh dương', '#007CFF'], ['lam', 'xanh nhạt', '#78B9FF'], ['dem', 'xanh đêm', '#0C0C2F'], ['do', 'đỏ', '#FD4443']],
  sol: 'L1206-O1 p-q O4-O5 m-o K-g l-K O1-O2 x-O4 u-w s-a L475-M3 O3-O4 O2-O3 q-X X-w o-X L232-M1 T250-P1 d-e e-f O5-R1206 b-c H-R420 g-X M3-I G-H S-h N2-R292 h-i f-i M2-M3 P4-M1 R915-u L902-m y-Z f-g L645-l Z-a T785-N2 R1080-x P3-H I-G P2-N2 M1-M2',
  screws: {
    P1: [312, 123], P2: [568, 123], P3: [568, 281], P4: [312, 281],
    M1: [205, 272], M2: [126, 385], M3: [98, 505],
    N2: [742, 218], 
    G: [440, 420], I: [252, 475], H: [700, 458], S: [455, 528],
    J: [172, 630], K: [150, 775], l: [55, 715], g: [318, 992],
    d: [345, 594], e: [290, 700], f: [262, 836],
    h: [492, 642], i: [460, 790], 
    y: [682, 590], Z: [578, 690], a: [548, 850], b: [515, 978], c: [470, 1076],
    s: [718, 730], u: [710, 984],
    X: [398, 1108], m: [118, 950], o: [308, 1086],
    p: [102, 1086], q: [212, 1162], 
    w: [505, 1136], x: [722, 1128], 
    O1: [110, 1206], O2: [265, 1206], O3: [420, 1206], O4: [545, 1206], O5: [690, 1206]
  },
  ropes: [
    'T250-P1', 'T625-P2', 'P2-N2', 'P3-H', 'P4-M1',
    'L232-M1', 'M1-M2-M3', 'L475-M3',
    'T785-N2', 'N2-R292',
    'M3-I-G', 'G-H-R420', 'G-S',
    'H-y-Z-a', 'h-Z', 'S-h-i-c',
    'S-d-e-f-g', 'f-i',
    'M3-J-K-g-X', 'L645-l-K',
    'R645-s-a', 'a-b-c-X', 'R915-u-w',
    'L902-m-o-X', 'L1005-p-q-X', 'X-O3', 'X-w',
    'R1080-x-O4',
    'L1206-O1-O2-O3-O4-O5-R1206'
  ],
  fuses: { 'h-Z': 14, 'J-K': 20, 'T625-P2': 26 },
  frames: [
    { id: 'bong', pins: ['P1', 'P2', 'P3', 'P4'],
      pts: ['P1', [366, 66], [440, 46], [514, 66], 'P2', [588, 202], 'P3', [514, 339], [440, 360], [366, 339], 'P4', [292, 202]] }
  ],
  boxes: [
    ['xanh', 'xanh', 'xanh!8', 'trang?'],
    ['trang', 'xanh', 'lam?', 'dem'],
    ['lam', 'dem', 'trang!10', 'trang?'],
    ['lam', 'dem!6', 'do']
  ]
};
if (typeof module !== 'undefined' && module.exports) module.exports = LEVEL; else (root.LEVELS = root.LEVELS || {})[LEVEL.id] = LEVEL;
})(this);
