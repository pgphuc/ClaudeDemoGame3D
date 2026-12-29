/* Level 1 — LV_661 (mèo trắng ngủ trên đồi tối, mặt trời đỏ). Màn đầu: không có mechanic thêm. Định dạng: xem CFG/LEVEL trong game_core.js.
 * grid01.js sinh bằng: node tools/bake_level.js 1. sol = thứ tự cắt thắng (tools/test_replay.js). */
(function (root) {
var LEVEL = {
  id: 1, diff: 1, picture: 'LV_661', tut: null, hintRope: 'L1206-R1206',
  palette: [['than', 'tím than', '#3A2733'], ['cam', 'da cam', '#F4BA8A'], ['kem', 'kem', '#FEE9D6'], ['do', 'đỏ', '#E8494F']],
  sol: 'L1206-R1206 E-R950 N-R622 D-N L1075-P1 P1-E I-M H-I H-S1 L300-S1 M-N E-D S3-M H-D T500-T0 A-H L620-A',
  screws: {
    A: [150, 634], P1: [192, 1042], E: [288, 1058], D: [338, 828], N: [692, 602],
    H: [345, 532], I: [395, 425], M: [693, 452],
    S1: [356, 262], T0: [500, 200], S3: [672, 298]
  },
  ropes: [
    'L620-A-P1-E-D-N-R622',
    'A-H-I-M-N',
    'H-S1-T0-S3-M',
    'T500-T0', 'L300-S1', 'E-R950', 'H-D',
    'L1206-R1206', 'L1075-P1'
  ],
  boxes: [
    ['cam', 'cam'],
    ['kem', 'cam'],
    ['than', 'than'],
    ['than', 'do']
  ]
};
if (typeof module !== 'undefined' && module.exports) module.exports = LEVEL; else (root.LEVELS = root.LEVELS || {})[LEVEL.id] = LEVEL;
})(this);
