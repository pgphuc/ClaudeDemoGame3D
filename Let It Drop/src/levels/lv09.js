/* Level 9 — LV_733 (cô gái đội mũ sao cam, đeo kính tròn), đủ mọi mechanic (dây đếm ngược, khung ghim, hộp "?", hộp khóa).
 * grid09.js sinh bằng: node tools/bake_level.js 9. sol = thứ tự cắt thắng (tools/test_replay.js).
 * Gạch chọn #B34949 (tranh gốc #B64D4D) để viền kính và môi đỏ sẫm quy hẳn về màu gạch, không lẫn sang tím than. */
(function (root) {
var LEVEL = {
  id: 9, diff: 4, picture: 'LV_733', tut: null, hintRope: null,
  palette: [['gach', 'đỏ gạch', '#B34949'], ['da', 'màu da', '#FBCCB7'], ['than', 'tím than', '#1F2636'], ['cam', 'da cam', '#E57E1F'], ['xanh', 'xanh kính', '#598DB8']],
  sol: 'O1-O2 O6-O7 N3-Q2 L760-S1 L560-G1 N1-N3 S2-N2 R760-S2 F2-S2 G1-S1 B2-G2 R170-H2 B1-P1 B2-P4 R560-G2 B1-G1 G2-S2 V2-P3 P1-F1 M3-J2 A2-B2 L1206-O1 L1070-Q1 Q2-O2 N3-O3 O3-O5 S1-N1 Q4-O7 R1070-Q4 P4-F2 U1-TP N4-O5 Q3-O6 O5-O6 U2-V2 O7-R1206 U2-H2 Q1-O1 U1-V1 H1-U1 O2-O3 J2-N2 H2-H4 V2-A2 T400-TP A1-V1 N4-Q3 TP-U2 H4-A2 F1-S1 A1-H3 A1-B1 N2-N4 F2-J2 F1-J1 J1-N1 H3-H1',
  screws: {
    TP: [400, 100], U1: [365, 190], U2: [435, 190], H1: [263, 212], H2: [537, 212], H3: [155, 310], H4: [645, 310],
    A1: [42, 350], A2: [758, 350], V1: [298, 357], V2: [502, 357],
    P1: [216, 515], P2: [308, 420], P3: [490, 420], P4: [582, 515],
    B1: [100, 420], B2: [700, 420], G1: [92, 548], G2: [708, 548],
    F1: [208, 598], F2: [592, 598], S1: [176, 752], S2: [624, 752], J1: [265, 692], J2: [535, 692], M3: [400, 714],
    N1: [303, 838], N2: [497, 838], N3: [270, 936], N4: [530, 936],
    Q1: [160, 990], Q2: [215, 975], Q3: [585, 975], Q4: [640, 990],
    O1: [160, 1206], O2: [215, 1206], O3: [300, 1206], O5: [500, 1206], O6: [585, 1206], O7: [640, 1206]
  },
  ropes: [
    'T400-TP', 'L170-H1', 'R170-H2', 'U1-V1', 'U2-V2', 'A1-H3-H1-U1-TP', 'TP-U2-H2-H4-A2',
    'A1-V1', 'V2-A2', 'V1-P2', 'V2-P3',
    'A1-B1-P1', 'A2-B2-P4',
    'B1-G1-S1', 'B2-G2-S2', 'P1-F1-S1', 'P4-F2-S2', 'L560-G1', 'R560-G2', 'L760-S1', 'R760-S2',
    'F1-J1', 'F2-J2', 'J1-M3-J2', 'S1-N1', 'S2-N2', 'J1-N1', 'J2-N2',
    'L1070-Q1', 'R1070-Q4', 'N1-N3-Q2', 'N2-N4-Q3', 'N3-N4',
    'Q1-O1', 'Q2-O2', 'N3-O3', 'Q4-O7', 'Q3-O6', 'N4-O5',
    'L1206-O1-O2-O3-O5-O6-O7-R1206'
  ],
  frames: [
    { id: 'kinh', pins: ['P1', 'P2', 'P3', 'P4'],
      pts: ['P1', [236, 452], 'P2', [362, 436], [399, 470], [436, 436], 'P3', [562, 452], 'P4', [556, 578], [490, 607], [430, 582], [399, 545], [368, 582], [308, 607], [242, 578]] }
  ],
  fuses: { 'N3-N4': 14, 'L170-H1': 24, 'V1-P2': 30, 'J1-M3': 9 },
  boxes: [
    ['gach', 'gach?', 'gach', 'than'],
    ['gach', 'than', 'gach', 'da?'],
    ['gach', 'da!6', 'da?', 'xanh'],
    ['cam', 'gach?', 'cam!9', 'da!14']
  ]
};
if (typeof module !== 'undefined' && module.exports) module.exports = LEVEL; else (root.LEVELS = root.LEVELS || {})[LEVEL.id] = LEVEL;
})(this);
