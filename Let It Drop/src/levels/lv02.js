/* Level 2 — LV_27 (xương rồng trên sa mạc), mức dễ, mechanic duy nhất: dây tự đứt. Định dạng: xem CFG/LEVEL trong game_core.js.
 * grid02.js sinh bằng: node tools/bake_level.js 2. sol = thứ tự cắt thắng (tools/test_replay.js). */
(function (root) {
var LEVEL = {
  id: 2, diff: 1, picture: 'LV_27', tut: 'fuse', hintRope: null,
  palette: [['vang', 'vàng', '#FFE066'], ['do', 'đỏ thẫm', '#A3001E'], ['xanh', 'xanh lá', '#0A732E'], ['cam', 'da cam', '#FF6A1A']],
  sol: 'L1206-F L905-E2 L2-N L395-P2 F-R1206 R2-O1 N-R2 T212-P2 R2-E2 B2-R2 T470-S1 L640-L2 R590-C2 B1-B2 M-R432 B1-M O1-R855 P2-B1 S2-T755 S1-M S1-S2',
  screws: {
    S1: [535, 262], S2: [690, 262], M: [565, 432],
    P2: [212, 205], B1: [412, 405], B2: [412, 615],
    L2: [138, 768], N: [212, 768], R2: [288, 768],
    C2: [580, 590], O1: [455, 866],
    E2: [288, 1048], F: [400, 1206]
  },
  ropes: [
    'T212-P2', 'L395-P2', 'L640-L2',
    'P2-B1-B2-R2', 'P2-N', 'L2-N-R2',
    'T470-S1-S2-T755', 'S1-M', 'B1-M-R432',
    'C2-O1', 'R590-C2',
    'R2-O1-R855',
    'R2-E2', 'L905-E2-R1105',
    'L1206-F-R1206'
  ],
  fuses: { 'E2-R1105': 5, 'C2-O1': 12, 'P2-N': 16 },
  frames: [],
  boxes: [
    ['vang', 'vang', 'vang', 'do'],
    ['do', 'vang', 'xanh'],
    ['xanh', 'do'],
    ['cam']
  ]
};
if (typeof module !== 'undefined' && module.exports) module.exports = LEVEL; else (root.LEVELS = root.LEVELS || {})[LEVEL.id] = LEVEL;
})(this);
