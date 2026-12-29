/* Level 4 — LV_18, mèo tam thể. Mechanic duy nhất: hộp "?" (lộ màu khi lên đầu cột). Định dạng: xem CFG/LEVEL trong game_core.js.
 * grid04.js sinh bằng: node tools/bake_level.js 4. sol = thứ tự cắt thắng (tools/test_replay.js). */
(function (root) {
var LEVEL = {
  id: 4, diff: 2, picture: 'LV_18', tut: 'hidden', hintRope: null,
  palette: [['nau', 'nâu xám', '#AD9F8D'], ['den', 'đen nâu', '#2E2722'], ['cam', 'da cam', '#FF8B00'], ['trang', 'trắng', '#F2EDE6'], ['hong', 'hồng', '#FF6A6A']],
  sol: 'L1206-O1 p-M O1-R1206 L620-R L313-U K-R1080 J-K H-R780 F-R450 M-K F-H Q-e R-c A-U h-I b-I T215-A D-E I-J A-B B-D e-d N-M U-V Y-Z N-h R-Q G-H H-I E-F B-Y S-a B-X U-W M-O1 T640-D X-V R-S Z-E b-h c-d W-B',
  screws: {
    A: [215, 72], U: [205, 313], W: [307, 228], B: [440, 172], D: [605, 55], E: [642, 262],
    X: [383, 322], Y: [437, 362], Z: [552, 386], V: [275, 417], T: [340, 447], F: [590, 450],
    G: [528, 570], H: [590, 775], S: [240, 486], a: [405, 620], b: [445, 728], I: [550, 950],
    R: [98, 620], c: [250, 650], d: [360, 772], h: [460, 975], Q: [40, 810], e: [210, 708],
    P: [90, 980], M: [370, 1083], N: [245, 993], J: [700, 975], K: [735, 1080], p: [190, 1055], O1: [370, 1206]
  },
  ropes: [
    'T215-A', 'A-U', 'L313-U', 'A-B-D', 'T640-D', 'U-W-B',
    'B-X-V', 'U-V', 'B-Y-Z-E', 'D-E', 'V-T', 'E-F', 'F-R450',
    'S-T-G-H', 'F-H', 'H-R780', 'S-a-b-I', 'H-I',
    'L620-R-S', 'R-c-d-h', 'b-h-I', 'R-Q', 'Q-e-d',
    'Q-P-p-M', 'N-M', 'N-h', 'I-J-K', 'M-K', 'K-R1080',
    'M-O1', 'L1206-O1-R1206'
  ],
  fuses: {},
  frames: [],
  boxes: [
    ['nau', 'cam', 'den', 'nau'],
    ['den', 'nau?', 'nau'],
    ['nau', 'nau', 'trang?'],
    ['hong', 'den?', 'cam?']
  ]
};
if (typeof module !== 'undefined' && module.exports) module.exports = LEVEL; else (root.LEVELS = root.LEVELS || {})[LEVEL.id] = LEVEL;
})(this);
