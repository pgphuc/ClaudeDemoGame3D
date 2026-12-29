/* Level 3 — LV_728 (trứng ốp kẹp trên dây phơi). Mechanic duy nhất: 1 khung ghim quanh lòng đỏ. Định dạng: xem CFG/LEVEL trong game_core.js.
 * grid03.js sinh bằng: node tools/bake_level.js 3. sol = thứ tự cắt thắng (tools/test_replay.js). */
(function (root) {
var LEVEL = {
  id: 3, diff: 1, picture: 'LV_728', tut: 'frame', hintRope: null,
  // màu gỗ lấy hơi sẫm hơn thân kẹp để sợi dây phơi nâu gộp vào gỗ chứ không gộp vào cam
  palette: [['troi', 'xanh trời', '#499EC5'], ['kem', 'trắng kem', '#F3E7D1'], ['cam', 'cam', '#EC8B17'], ['go', 'nâu gỗ', '#D0A877']],
  sol: 'O-R1206 M-R975 L1206-O I-R565 E-F L975-E P2-R322 L565-A F-M T410-P2 K-V V-I C-W W-A S-F K-I L320-P1 F-O P3-A C-E T340-P1 P2-P4',
  screws: {
    P1: [340, 388], P2: [410, 388], P3: [340, 476], P4: [410, 476],
    A: [180, 565], C: [103, 778], E: [222, 978], F: [375, 1050], M: [535, 975], K: [647, 778], I: [570, 565],
    W: [245, 763], V: [505, 763], S: [375, 942],
    O: [390, 1206]
  },
  ropes: [
    'T340-P1-P3', 'T410-P2-P4',
    'L320-P1', 'P2-R322',
    'P3-A-C-E-F-M-K-I-P4',
    'L565-A', 'L975-E', 'I-R565', 'M-R975',
    'C-W-A', 'K-V-I', 'S-F',
    'F-O', 'L1206-O-R1206'
  ],
  frames: [
    { id: 'long_do', pins: ['W', 'V', 'S'],
      pts: ['W', [294, 694], [375, 668], [456, 694], 'V', [505, 847], [456, 916], 'S', [294, 916], [245, 847]] }
  ],
  boxes: [
    ['troi', 'troi', 'troi'],
    ['troi', 'kem', 'troi'],
    ['kem', 'go'],
    ['troi', 'cam']
  ]
};
if (typeof module !== 'undefined' && module.exports) module.exports = LEVEL; else (root.LEVELS = root.LEVELS || {})[LEVEL.id] = LEVEL;
})(this);
