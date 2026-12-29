/* AUTO-GENERATED bởi tools/build_solver.js từ src/solver_src/ — KHÔNG sửa tay. */
(function (root) {
'use strict';
var M = {};

/* ==== solver/pool.ts ==== */
M["solver/pool"] = (function () {
// PORT Mode A — nguồn: ir/code/!_Game_SDK/SandFlow/Flow/Grain/GrainParticlePool.cs (184 dòng).
// SoA phẳng, append-only + swap-remove. NativeArray<T> -> TypedArray cấp 1 lần (Alloc), KHÔNG cấp phát trong vòng update.
// float2 -> 2 slot liền nhau trong Float32Array: x tại 2i, y tại 2i+1.
//
// LỆCH SO VỚI NGUỒN (có chủ ý, ghi để P6 parity không bất ngờ): Unity tính trung gian bằng float32; JS tính bằng
// float64 rồi mới làm tròn xuống f32 lúc GHI vào Float32Array. Kết quả KHÔNG bit-identical, chỉ xấp xỉ ~1e-7 mỗi phép.
// Tuning dùng lại verbatim vẫn hợp lệ; parity đo bằng số liệu hành vi (fill ratio / throughput), không so bit.

class GrainParticlePool {
  positions               ;   // float2 x capacity
  velocities               ;  // float2 x capacity
  radii               ;
  colorIds             ;
  carried             ;       // số pixel gốc gom vào hạt (jar capacity)
  ghost             ;         // booster: đang xuyên tranh
  ghostReleaseY               ;
  directJar             ;     // booster: rút khỏi pool bay thẳng vào lọ
  rest             ;          // LETITDROP: 1 = đã lắng, đóng băng (vật cản khối lượng vô hạn)

          _capacity = 0;
          _count = 0;
          _created = false;

  get isCreated()          { return this._created; }
  get count()         { return this._count; }
  get capacity()         { return this._capacity; }

  /** Cấp phát pool. Gọi lại = thay mảng cũ (JS có GC nên không cần Dispose thủ công như NativeArray). */
  alloc(capacity        )       {
    const cap = Math.max(1, capacity | 0);
    this._capacity = cap;
    this.positions = new Float32Array(cap * 2);
    this.velocities = new Float32Array(cap * 2);
    this.radii = new Float32Array(cap);
    this.colorIds = new Int32Array(cap);
    this.carried = new Int32Array(cap);
    this.ghost = new Uint8Array(cap);
    this.ghostReleaseY = new Float32Array(cap);
    this.directJar = new Uint8Array(cap);
    this.rest = new Uint8Array(cap);   // LETITDROP
    this._count = 0;
    this._created = true;
  }

  /** Ghi 1 hạt vào cuối pool. false = pool đầy (throttle cứng theo capacity, đúng hành vi s1 nguồn). */
  emit(px        , py        , vx        , vy        , radius        , colorId        , carried        ,
       ghost = false, ghostReleaseY = 0, directJar = false)          {
    if (!this._created || this._count >= this._capacity) return false;
    const i = this._count;
    this.positions[i * 2] = px;
    this.positions[i * 2 + 1] = py;
    this.velocities[i * 2] = vx;
    this.velocities[i * 2 + 1] = vy;
    this.radii[i] = radius;
    this.colorIds[i] = colorId;
    this.carried[i] = carried;
    this.ghost[i] = ghost ? 1 : 0;
    this.ghostReleaseY[i] = ghostReleaseY;
    this.directJar[i] = directJar ? 1 : 0;
    this.rest[i] = 0;                  // LETITDROP
    this._count++;
    return true;
  }

  /** Swap-remove phần tử i. Caller KHÔNG advance i (phần tử vừa tráo xuống i chưa xét). */
  removeAt(i        )       {
    if (!this._created || i < 0 || i >= this._count) return;
    const last = this._count - 1;
    if (i !== last) {
      this.positions[i * 2] = this.positions[last * 2];
      this.positions[i * 2 + 1] = this.positions[last * 2 + 1];
      this.velocities[i * 2] = this.velocities[last * 2];
      this.velocities[i * 2 + 1] = this.velocities[last * 2 + 1];
      this.radii[i] = this.radii[last];
      this.colorIds[i] = this.colorIds[last];
      this.carried[i] = this.carried[last];
      this.ghost[i] = this.ghost[last];
      this.ghostReleaseY[i] = this.ghostReleaseY[last];
      this.directJar[i] = this.directJar[last];
      this.rest[i] = this.rest[last];  // LETITDROP
    }
    this._count--;
  }

  /** Loại mọi hạt có y < minY (rơi khỏi màn) -> pool bounded. Không advance i khi vừa tráo. */
  killBelowY(minY        )       {
    if (!this._created) return;
    let i = 0;
    while (i < this._count) {
      if (this.positions[i * 2 + 1] < minY) this.removeAt(i);
      else i++;
    }
  }

  /** Gỡ cờ "đi thẳng vào lọ" -> hạt thành hạt thường (không còn lọ cùng màu đủ chỗ). */
  clearDirectJar(i        )       {
    if (!this._created || i < 0 || i >= this._count) return;
    this.directJar[i] = 0;
  }

  killAll()       { this._count = 0; }
}
return { GrainParticlePool };
})();

/* ==== solver/neighborGrid.ts ==== */
M["solver/neighborGrid"] = (function () {
// PORT Mode A — nguồn: ir/code/!_Game_SDK/SandFlow/Flow/Grain/GrainNeighborGrid.cs (239 dòng).
// Lưới ROW-MAJOR (KHÔNG phải hash-bucket): index ô = (cy-minCell.y)*width + (cx-minCell.x) -> 3 ô liền nhau của 1 hàng
// là 1 DẢI LIÊN TỤC trong entryIdx. Query (2*ring+1)² = (2*ring+1) dải, 0 hash, 0 nhánh lọc.
// Nguồn ghi rõ: lưới KHÔNG bit-identical với đường hashmap cũ (hashmap ĐẾM ĐÔI khi 2/9 ô đụng math.hash) ->
// chân lý verify = BRUTE-FORCE THEO ĐỊNH NGHĨA Ô, không so với hashmap. Test parity dựng đúng theo đó.

const MAX_DIM = 512;        // trần mỗi chiều (ô). Hạt ngoài trần bị KẸP về ô biên (an toàn: consumer test khoảng cách).
const MAX_SUBDIV = 4;       // trần subdiv m (cellSize = 2r/m)
const TALLY_SLACK = 1.1;    // slack của Tally bên nguồn (dùng cho quadrant-sleep — cơ chế KHÔNG port; giữ hằng để grid parity)
const MAX_CELLS = MAX_DIM * MAX_DIM;

/** Hình học lưới — build job ghi 1 lần, consumer đọc 1 lần đầu vòng. */

                                                                   

                                                                                  
                                      

function cellOf(p        , cellSize        )         {
  return Math.floor(p / cellSize);
}

/** Kết quả dải [begin,end) — trả về qua object tái dùng để không cấp phát trong vòng update. */

/** Dải entry của ĐOẠN ô [x0..x1] trên hàng cy (đã kẹp về trong lưới). false = đoạn rỗng/ngoài lưới. */
function rowSpan(g               , cellStart            , cy        , x0        , x1        , out      )          {
  out.begin = 0;
  out.end = 0;
  if (g.width <= 0 || g.height <= 0) return false;
  const ry = cy - g.minCellY;
  if (ry < 0 || ry >= g.height) return false;
  let a = x0 - g.minCellX;
  let b = x1 - g.minCellX;
  if (a < 0) a = 0;
  if (b >= g.width) b = g.width - 1;
  if (a > b) return false;
  const rowBase = ry * g.width;
  out.begin = cellStart[rowBase + a];
  out.end = cellStart[rowBase + b + 1];   // b = width-1 -> trỏ đầu hàng sau; prefix-sum đơn điệu toàn mảng nên đúng
  return out.end > out.begin;
}

/** Bộ nhớ lưới cấp 1 lần (thay NativeArray Persistent bên nguồn). */
class GrainNeighborGridBuffers {
  cellIndex            ;
  cellStart            ;
  cursor            ;
  entryIdx            ;
  grid                = { minCellX: 0, minCellY: 0, width: 0, height: 0, cellSize: 0, ring: 1, ringSlack: 1 };

  constructor(maxParticles        , maxCells         = MAX_CELLS) {
    this.cellIndex = new Int32Array(maxParticles);
    this.cellStart = new Int32Array(maxCells + 1);
    this.cursor = new Int32Array(maxCells);
    this.entryIdx = new Int32Array(maxParticles);
  }
}

/**
 * Build lưới row-major cho [0..count). Port của GrainNeighborGridBuildJob (IJob TUẦN TỰ, 4 lượt, không atomic).
 * cellSize = cellSize GỐC 2r; hàm tự chia cho subdiv.
 */
function buildNeighborGrid(
  buf                          , positions              , count        ,
  cellSize        , subdiv        , maxDim         = MAX_DIM,
)                {
  const m = Math.min(Math.max(subdiv | 0, 1), MAX_SUBDIV);
  const cell = cellSize / m;
  const ring = m;
  // m=1 -> 1 = giữ NGUYÊN query cũ của Tally (kể cả nợ "phủ 2r < 2.2r", để m=1 là rollback sạch).
  const ringSlack = m === 1 ? 1 : Math.ceil(TALLY_SLACK * m);
  const g = buf.grid;
  g.cellSize = cell;
  g.ring = ring;
  g.ringSlack = ringSlack;

  if (count <= 0) {
    g.minCellX = 0; g.minCellY = 0; g.width = 0; g.height = 0;   // width=0 -> rowSpan luôn false
    return g;
  }

  // (1) AABP ô.
  let loX = cellOf(positions[0], cell), loY = cellOf(positions[1], cell);
  let hiX = loX, hiY = loY;
  for (let i = 1; i < count; i++) {
    const cx = cellOf(positions[i * 2], cell);
    const cy = cellOf(positions[i * 2 + 1], cell);
    if (cx < loX) loX = cx; else if (cx > hiX) hiX = cx;
    if (cy < loY) loY = cy; else if (cy > hiY) hiY = cy;
  }
  const w = Math.min(hiX - loX + 1, maxDim);
  const h = Math.min(hiY - loY + 1, maxDim);
  g.minCellX = loX; g.minCellY = loY; g.width = w; g.height = h;

  // (2) clear ĐÚNG phần dùng (chi phí ∝ ô THẬT, không ∝ trần).
  const nCells = w * h;
  const cellStart = buf.cellStart, cursor = buf.cursor, cellIndex = buf.cellIndex, entryIdx = buf.entryIdx;
  for (let b = 0; b <= nCells; b++) cellStart[b] = 0;

  // (3) đếm vào ô b+1 -> prefix-sum tại chỗ. Hạt ngoài trần -> KẸP về ô biên.
  const hiInX = loX + w - 1, hiInY = loY + h - 1;
  for (let i = 0; i < count; i++) {
    let cx = cellOf(positions[i * 2], cell);
    let cy = cellOf(positions[i * 2 + 1], cell);
    if (cx < loX) cx = loX; else if (cx > hiInX) cx = hiInX;
    if (cy < loY) cy = loY; else if (cy > hiInY) cy = hiInY;
    const ci = (cy - loY) * w + (cx - loX);
    cellIndex[i] = ci;
    cellStart[ci + 1]++;
  }
  for (let b = 0; b < nCells; b++) {
    const s = cellStart[b] + cellStart[b + 1];
    cellStart[b + 1] = s;
    cursor[b] = cellStart[b];
  }
  // (4) fill.
  for (let i = 0; i < count; i++) {
    const ci = cellIndex[i];
    entryIdx[cursor[ci]++] = i;
  }
  return g;
}
return { MAX_DIM, MAX_SUBDIV, TALLY_SLACK, MAX_CELLS, cellOf, rowSpan, GrainNeighborGridBuffers, buildNeighborGrid };
})();

/* ==== solver/sdfWalls.ts ==== */
M["solver/sdfWalls"] = (function () {
// PORT Mode A — nguồn: ir/code/!_Game_SDK/SandFlow/Flow/Grain/GrainSdfColliders.cs:1-360
// (GrainWallSegment · GrainSdfField · GrainWallGrid · static GrainSdfWalls).
//
// Toán tường POSITION-ONLY dùng CHUNG cho đường integrate (kèm phản xạ velocity qua normal trả về) và vòng contact
// (bỏ normal). Nguồn cố ý tách static vì copy 2 nơi thì CCD trôi lệch — port giữ nguyên tính chất đó: file này KHÔNG
// biết gì về job nào gọi nó.
//
// Mọi hàm nhận/trả GEOMETRY-LOCAL (trừ clampWorld* tự lo world<->local). Trả về = CÓ clamp hay không; `n` = pháp
// tuyến LOCAL để caller tự quyết phản xạ velocity.
//
// LỆCH SO VỚI NGUỒN (có chủ ý):
// - float2 -> object {x,y} TÁI DÙNG (out-param), KHÔNG cấp phát trong vòng update.
// - NativeArray<GrainWallSegment> -> Float32Array phẳng stride 4 (ax,ay,bx,by).
// - `ulong` bitmask của WallMaskForSweep -> cặp (lo,hi) Uint32: JS không có int64 nguyên gốc, BigInt quá đắt cho vòng
//   nóng. Ngữ nghĩa y hệt (bóc bit thấp nhất -> index segment TĂNG DẦN, mỗi segment đúng 1 lần).
// - float4x4 -> Float32Array(16) COLUMN-MAJOR khớp Unity float4x4 (index = col*4 + row).
// - double intermediates (xem README) -> không bit-identical; parity đo ở P6 bằng số liệu hành vi.

function v2(x = 0, y = 0)     { return { x, y }; }

/** float4x4 column-major (index = col*4 + row), khớp Unity.Mathematics.float4x4. */

function mat4Identity()       {
  const m = new Float32Array(16);
  m[0] = 1; m[5] = 1; m[10] = 1; m[15] = 1;
  return m;
}

/** mul(m, float4(x,y,0,1)).xy — điểm. */
function xformPoint(m      , x        , y        , out    )     {
  out.x = m[0] * x + m[4] * y + m[12];
  out.y = m[1] * x + m[5] * y + m[13];
  return out;
}

/** mul(m, float4(x,y,0,0)).xy — hướng (không tịnh tiến). */
function xformDir(m      , x        , y        , out    )     {
  out.x = m[0] * x + m[4] * y;
  out.y = m[1] * x + m[5] * y;
  return out;
}

/** Unity normalizesafe: |v|² < FLT_MIN_NORMAL -> vector 0. */
const FLT_MIN_NORMAL = 1.175494351e-38;

function normalizeSafe(out    )     {
  const lsq = out.x * out.x + out.y * out.y;
  if (lsq < FLT_MIN_NORMAL) { out.x = 0; out.y = 0; return out; }
  const inv = 1 / Math.sqrt(lsq);
  out.x *= inv; out.y *= inv;
  return out;
}

/** 1 đoạn tường TĨNH (capsule 2 phía), GEOMETRY-LOCAL. Mảng phẳng stride 4: ax,ay,bx,by. */
const SEG_STRIDE = 4;

/** SDF ANALYTIC containment — stadium ring (annulus) + segment rời (funnel/chute/khung/cửa). */

                                                
                                                         
                                                    
                                                   
                                            
                                        
                                               

                                                                                                                         
                                                                                            

                                              

                                                

/** Broad-phase uniform-grid trên mảng segment (L5). enabled=0 -> quét trọn như cũ. */

                                                                          

                                           

/** Độ dày dải tường (local) = vỏ capsule + bán kính hạt. */
function thrOf(sdf               )         {
  return sdf.edgeRadius + sdf.radiusLocal;
}

/** Vành TRONG (1 phía, KHÔNG trần dải): hạt luôn NGOÀI lõi (d >= rIn). Chạm khi d < rIn+thr -> đẩy radial-out. */
function clampInner(lp    , sdf               , n    )          {
  n.x = 0; n.y = 0;
  const cx = lp.x < -sdf.halfBody ? -sdf.halfBody : (lp.x > sdf.halfBody ? sdf.halfBody : lp.x);
  const tox = lp.x - cx;
  const toy = lp.y;
  const d = Math.sqrt(tox * tox + toy * toy);
  const thr = thrOf(sdf);
  if (d >= sdf.rIn + thr) return false;
  if (d > 1e-5) { n.x = tox / d; n.y = toy / d; } else { n.x = 0; n.y = 1; }
  const push = sdf.rIn + thr - d;
  lp.x += n.x * push;
  lp.y += n.y * push;
  return true;
}

/**
 * Vành NGOÀI = TƯỜNG 2 PHÍA tại d=rOut (hộp RỖNG, KHÔNG phải đĩa đặc), TRỪ cửa hở đỉnh (ly>0 && |lx|<=gapHalf).
 * CCD theo lpPrev: hạt ĐANG TRONG ring (dPrev < rOut) -> containment VÔ ĐIỀU KIỆN (bỏ trần dải, chống tunneling khi
 * bước đi >> thr); hạt Ở NGOÀI -> GIỮ logic dải cũ để hạt trên tranh rơi tự do vào phễu.
 */
function clampOuter(lp    , lpPrev    , sdf               , n    )          {
  n.x = 0; n.y = 0;
  if (lp.y > 0 && Math.abs(lp.x) <= sdf.gapHalf) return false;   // cửa entry (gap đỉnh) -> không có tường
  const cx = lp.x < -sdf.halfBody ? -sdf.halfBody : (lp.x > sdf.halfBody ? sdf.halfBody : lp.x);
  const tox = lp.x - cx;
  const toy = lp.y;
  const d = Math.sqrt(tox * tox + toy * toy);
  if (d <= 1e-5) return false;
  const thr = thrOf(sdf);

  const cxPrev = lpPrev.x < -sdf.halfBody ? -sdf.halfBody : (lpPrev.x > sdf.halfBody ? sdf.halfBody : lpPrev.x);
  const pdx = lpPrev.x - cxPrev, pdy = lpPrev.y;
  const dPrev = Math.sqrt(pdx * pdx + pdy * pdy);

  if (dPrev < sdf.rOut) {              // ĐÃ Ở TRONG ring -> giam, không trần dải
    if (d <= sdf.rOut - thr) return false;
    n.x = -tox / d; n.y = -toy / d;    // pháp tuyến vào tâm
    const push = d - (sdf.rOut - thr);
    lp.x += n.x * push;
    lp.y += n.y * push;
    return true;                       // caller reflectVel: restitution 0 -> giết vận tốc hướng RA
  }
  // Ở NGOÀI ring -> chỉ chặn ở mặt NGOÀI trong dải vỏ (hành vi cũ).
  if (d <= sdf.rOut - thr || d >= sdf.rOut + thr) return false;
  n.x = tox / d; n.y = toy / d;
  const push = sdf.rOut + thr - d;
  lp.x += n.x * push;
  lp.y += n.y * push;
  return true;
}

const _hit     = { x: 0, y: 0 };

/**
 * Giao đoạn-đoạn 2D (lpPrev->lp) x (a->b). Trả điểm cắt + pháp tuyến vuông góc tường HƯỚNG VỀ PHÍA lpPrev (phía hợp
 * lệ hạt vừa rời) để caller đẩy hạt lùi lại. Song song (denom~0) -> không cắt.
 */
function crossesSegment(ax        , ay        , bx        , by        ,
                        lpPrev    , lp    , hit    , n    )          {
  hit.x = lpPrev.x; hit.y = lpPrev.y;
  n.x = 0; n.y = 0;
  const rx = lp.x - lpPrev.x, ry = lp.y - lpPrev.y;
  const sx = bx - ax, sy = by - ay;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < 1e-9) return false;
  const qpx = ax - lpPrev.x, qpy = ay - lpPrev.y;
  const t = (qpx * sy - qpy * sx) / denom;   // tham số dọc lpPrev->lp
  const u = (qpx * ry - qpy * rx) / denom;   // tham số dọc a->b
  if (t < 0 || t > 1 || u < 0 || u > 1) return false;
  hit.x = lpPrev.x + t * rx;
  hit.y = lpPrev.y + t * ry;
  n.x = sx; n.y = sy;
  normalizeSafe(n);
  const tmp = n.x;
  n.x = -n.y; n.y = tmp;                     // vuông góc
  if ((lpPrev.x - hit.x) * n.x + (lpPrev.y - hit.y) * n.y < 0) { n.x = -n.x; n.y = -n.y; }
  return true;
}

/**
 * Tường capsule 2 phía (funnel/chute/khung + cửa trượt): đẩy hạt ra phía GẦN NHẤT của đoạn, kèm CCD.
 * `thrOverride` < 0 -> dùng thrOf(sdf) chung; cửa trượt truyền sdf.doorThr để chỉnh độ dày RIÊNG.
 */
function clampSegment(segs              , s        , lp    , lpPrev    , sdf               , n    ,
                             thrOverride = -1)          {
  const o = s * SEG_STRIDE;
  const ax = segs[o], ay = segs[o + 1], bx = segs[o + 2], by = segs[o + 3];
  const abx = bx - ax, aby = by - ay;
  const denom = abx * abx + aby * aby;
  let t = 0;
  if (denom > 1e-8) {
    t = ((lp.x - ax) * abx + (lp.y - ay) * aby) / denom;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
  }
  const cx = ax + t * abx, cy = ay + t * aby;
  const tox = lp.x - cx, toy = lp.y - cy;
  const d = Math.sqrt(tox * tox + toy * toy);
  const thr = thrOverride > 0 ? thrOverride : (sdf.segThr ? sdf.segThr[s] : thrOf(sdf));   // LETITDROP: segThr
  if (thr <= 0) return false;                // LETITDROP: dây đã cắt
  // LETITDROP: dây mảnh hơn tường gốc nhiều (thr 0.21 vs 0.62) nên phải bắt BĂNG QUA trước khi đẩy theo khoảng cách,
  // nếu không hạt nhảy qua đường tâm mà còn trong thr sẽ bị đẩy sang phía SAI.
  if (sdf.segThr && crossesSegment(ax, ay, bx, by, lpPrev, lp, _hit, n)) {
    lp.x = _hit.x + n.x * thr;
    lp.y = _hit.y + n.y * thr;
    return true;
  }
  if (d < thr) {
    if (d > 1e-5) { n.x = tox / d; n.y = toy / d; }
    else {                                   // trùng đoạn -> pháp tuyến vuông góc
      n.x = abx; n.y = aby;
      normalizeSafe(n);
      const tmp = n.x;
      n.x = -n.y; n.y = tmp;
    }
    const push = thr - d;
    lp.x += n.x * push;
    lp.y += n.y * push;
    return true;
  }
  // Xa tường ở điểm CUỐI nhưng đã băng qua trong bước này -> đặt lại ở mặt bên PHÍA CŨ.
  if (crossesSegment(ax, ay, bx, by, lpPrev, lp, _hit, n)) {
    lp.x = _hit.x + n.x * thr;
    lp.y = _hit.y + n.y * thr;
    return true;
  }
  n.x = 0; n.y = 0;
  return false;
}

// --- clampWorld: containment ĐẦY ĐỦ, POSITION-ONLY, nhận/trả WORLD (vòng contact) ---------------------------------

const _lp     = { x: 0, y: 0 };
const _lpPrev     = { x: 0, y: 0 };
const _n     = { x: 0, y: 0 };

/**
 * Bản KHÔNG grid. `compliance` (0..1) = độ NHƯỢNG của tường TRONG VÒNG CONTACT; 0 = tường CỨNG = nhánh blend bị skip
 * hẳn (không sai số làm tròn thừa). Đường INTEGRATE không dùng hàm này — nó giữ clamp CỨNG + CCD.
 */
function clampWorld(p    , pPrev    , sdf               , segs              ,
                           hasDoor        , door              , compliance        )       {
  xformPoint(sdf.worldToLocal, p.x, p.y, _lp);
  xformPoint(sdf.worldToLocal, pPrev.x, pPrev.y, _lpPrev);
  const lp0x = _lp.x, lp0y = _lp.y;   // mốc TRƯỚC clamp — để nhượng lại một phần correction
  clampInner(_lp, sdf, _n);
  clampOuter(_lp, _lpPrev, sdf, _n);
  for (let s = 0; s < sdf.segmentCount; s++) clampSegment(segs, s, _lp, _lpPrev, sdf, _n);
  if (hasDoor !== 0) clampSegment(door, 0, _lp, _lpPrev, sdf, _n, sdf.doorThr);
  if (compliance > 0) {               // 0 -> skip: giữ bit-identical bản cũ
    _lp.x = lp0x + (_lp.x - lp0x) * (1 - compliance);
    _lp.y = lp0y + (_lp.y - lp0y) * (1 - compliance);
  }
  xformPoint(sdf.localToWorld, _lp.x, _lp.y, p);
}

/** Ô chứa điểm local (x,y); -1 = ngoài bounds grid (= xa mọi segment > roam+thr -> skip TRỌN, KHÔNG fallback). */
function cellOfWall(grid               , x        , y        )         {
  const gx = Math.floor((x - grid.originX) / grid.cellSize);
  const gy = Math.floor((y - grid.originY) / grid.cellSize);
  if (gx < 0 || gy < 0 || gx >= grid.nx || gy >= grid.ny) return -1;
  return gy * grid.nx + gx;
}

/**
 * Bản CÓ broad-phase grid (CSR cellStart/cellItems). Trả TRUE khi phải fallback quét trọn segmentCount (đếm để canh:
 * fallback thường xuyên = roam quá nhỏ, lever mất tác dụng chứ KHÔNG sai kết quả).
 */
function clampWorldGrid(p    , pPrev    , sdf               , segs              ,
                               hasDoor        , door              , compliance        ,
                               grid               , cellStart            , cellItems            )          {
  xformPoint(sdf.worldToLocal, p.x, p.y, _lp);
  xformPoint(sdf.worldToLocal, pPrev.x, pPrev.y, _lpPrev);
  const lp0x = _lp.x, lp0y = _lp.y;
  clampInner(_lp, sdf, _n);
  clampOuter(_lp, _lpPrev, sdf, _n);

  const cx = _lp.x, cy = _lp.y;       // mốc HỢP ĐỒNG: mọi điểm của vòng segment phải nằm trong ball(c, roam)
  const roamSq = grid.roam * grid.roam;
  const dpx = _lpPrev.x - cx, dpy = _lpPrev.y - cy;
  let fallback = grid.enabled === 0 || (dpx * dpx + dpy * dpy) > roamSq;
  if (!fallback) {
    const cell = cellOfWall(grid, cx, cy);
    if (cell >= 0) {
      const k1 = cellStart[cell + 1];
      for (let k = cellStart[cell]; k < k1; k++) {
        if (!clampSegment(segs, cellItems[k], _lp, _lpPrev, sdf, _n)) continue;
        const ex = _lp.x - cx, ey = _lp.y - cy;
        if (ex * ex + ey * ey > roamSq) { fallback = true; break; }   // ra khỏi vùng phủ -> làm lại cho chắc
      }
    }
    // cell < 0 = c ngoài bounds (đã nở roam+thr) -> không segment nào chạm nổi -> skip trọn.
  }
  if (fallback) {
    _lp.x = cx; _lp.y = cy;           // dựng lại trạng thái SAU clampInner/clampOuter rồi quét như cũ
    for (let s = 0; s < sdf.segmentCount; s++) clampSegment(segs, s, _lp, _lpPrev, sdf, _n);
  }

  if (hasDoor !== 0) clampSegment(door, 0, _lp, _lpPrev, sdf, _n, sdf.doorThr);  // cửa NGOÀI grid (động, O(1))
  if (compliance > 0) {
    _lp.x = lp0x + (_lp.x - lp0x) * (1 - compliance);
    _lp.y = lp0y + (_lp.y - lp0y) * (1 - compliance);
  }
  xformPoint(sdf.localToWorld, _lp.x, _lp.y, p);
  return fallback;
}

// --- wallMaskForSweep (đường INTEGRATE) ---------------------------------------------------------------------------

/** Trần số ô của 1 lượt query. Vượt = fallback quét trọn (chặn ca bệnh lý: bước khổng lồ / teleport escape-guard). */
const SWEEP_MAX_CELLS = 32;

/**
 * Kết quả gom bitmask: mask (lo/hi 32-bit thay `ulong`) + hình chữ nhật phủ R = [rMin, rMax] CELL-ALIGNED, mở ra
 * ±Infinity ở cạnh chạm biên grid. Object TÁI DÙNG — không cấp phát trong vòng update.
 */
/* LETITDROP: 2 -> 4 từ 32 bit mỗi ô (tối đa 128 segment; nguồn 64). lo, hi giữ nguyên, w2, w3 là phần thêm. */
const WALL_MASK_WORDS = 4;

function sweepMask()            {
  return { lo: 0, hi: 0, w2: 0, w3: 0, rMinX: 0, rMinY: 0, rMaxX: 0, rMaxY: 0 };
}

/**
 * Gom BITMASK segment ứng viên cho MỘT BƯỚC QUÉT lpPrev->c của đường integrate.
 * Vùng phủ = AABB CỦA ĐOẠN (không phải ball quanh 1 điểm như vòng contact) nở thêm roam — vì ở integrate bước đi tới
 * ~4.4 bán kính/substep và clampSegment chạy CCD trên TRỌN đoạn.
 * Caller PHẢI kiểm sau mỗi lần clamp: lp ra khỏi R -> FALLBACK quét trọn (làm lại từ c). Không có ca lệch im lặng.
 * FALSE = phải fallback (grid tắt / mask không hợp lệ / dải ô vượt SWEEP_MAX_CELLS).
 * `cellMask` = Uint32Array stride 2 (lo, hi) — thay 1 ulong/ô của nguồn.
 */
function wallMaskForSweep(grid               , cellMask             ,
                                 lpPrev    , cx        , cy        , out           )          {
  out.lo = 0; out.hi = 0; out.w2 = 0; out.w3 = 0;   // LETITDROP: w2, w3
  out.rMinX = 0; out.rMinY = 0; out.rMaxX = 0; out.rMaxY = 0;
  if (grid.enabled === 0 || grid.maskValid === 0) return false;

  const loX = Math.min(lpPrev.x, cx) - grid.roam;
  const loY = Math.min(lpPrev.y, cy) - grid.roam;
  const hiX = Math.max(lpPrev.x, cx) + grid.roam;
  const hiY = Math.max(lpPrev.y, cy) + grid.roam;
  const x0 = Math.floor((loX - grid.originX) / grid.cellSize);
  const x1 = Math.floor((hiX - grid.originX) / grid.cellSize);
  const y0 = Math.floor((loY - grid.originY) / grid.cellSize);
  const y1 = Math.floor((hiY - grid.originY) / grid.cellSize);
  // Kẹp vào grid: phần dải NGOÀI bounds không có segment nào (bounds đã nở roam+thr) -> bỏ vẫn ĐỦ ứng viên; bù lại R
  // phải mở ra ±inf đúng ở cạnh bị kẹp, để hạt đi ra vùng trống đó KHÔNG bị tính là "ra khỏi R".
  const cx0 = x0 < 0 ? 0 : (x0 > grid.nx - 1 ? grid.nx - 1 : x0);
  const cx1 = x1 < 0 ? 0 : (x1 > grid.nx - 1 ? grid.nx - 1 : x1);
  const cy0 = y0 < 0 ? 0 : (y0 > grid.ny - 1 ? grid.ny - 1 : y0);
  const cy1 = y1 < 0 ? 0 : (y1 > grid.ny - 1 ? grid.ny - 1 : y1);
  if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) > SWEEP_MAX_CELLS) return false;

  let lo = 0, hi = 0, w2 = 0, w3 = 0;   // LETITDROP: w2, w3
  for (let gy = cy0; gy <= cy1; gy++) {
    const row = gy * grid.nx;
    for (let gx = cx0; gx <= cx1; gx++) {
      const b = (row + gx) * WALL_MASK_WORDS;   // LETITDROP
      lo |= cellMask[b];
      hi |= cellMask[b + 1];
      w2 |= cellMask[b + 2]; w3 |= cellMask[b + 3];   // LETITDROP
    }
  }
  out.lo = lo >>> 0;
  out.hi = hi >>> 0;
  out.w2 = w2 >>> 0; out.w3 = w3 >>> 0;   // LETITDROP
  out.rMinX = cx0 === 0 ? -Infinity : grid.originX + cx0 * grid.cellSize;
  out.rMinY = cy0 === 0 ? -Infinity : grid.originY + cy0 * grid.cellSize;
  out.rMaxX = cx1 === grid.nx - 1 ? Infinity : grid.originX + (cx1 + 1) * grid.cellSize;
  out.rMaxY = cy1 === grid.ny - 1 ? Infinity : grid.originY + (cy1 + 1) * grid.cellSize;
  return true;
}

/** tzcnt cho nửa 32-bit (x != 0). */
function tzcnt32(x        )         {
  return 31 - Math.clz32(x & -x);
}

/**
 * Bóc bit THẤP NHẤT của mask -> index segment, và xoá bit đó khỏi `out`. Trả -1 khi mask rỗng.
 * Index TĂNG DẦN, mỗi segment ĐÚNG 1 lần -> giữ nguyên THỨ TỰ + số lượt gọi clampSegment của đường quét trọn
 * (vòng tuần tự dịch lp giữa chừng nên thứ tự là một phần của kết quả).
 */
function popLowestSegment(out           )         {
  if (out.lo !== 0) {
    const s = tzcnt32(out.lo);
    out.lo = (out.lo & (out.lo - 1)) >>> 0;
    return s;
  }
  if (out.hi !== 0) {
    const s = tzcnt32(out.hi);
    out.hi = (out.hi & (out.hi - 1)) >>> 0;
    return s + 32;
  }
  if (out.w2 !== 0) { const s = tzcnt32(out.w2); out.w2 = (out.w2 & (out.w2 - 1)) >>> 0; return s + 64; }   // LETITDROP
  if (out.w3 !== 0) { const s = tzcnt32(out.w3); out.w3 = (out.w3 & (out.w3 - 1)) >>> 0; return s + 96; }   // LETITDROP
  return -1;
}
return { v2, mat4Identity, xformPoint, xformDir, FLT_MIN_NORMAL, normalizeSafe, SEG_STRIDE, thrOf, clampInner, clampOuter, clampSegment, clampWorld, cellOfWall, clampWorldGrid, SWEEP_MAX_CELLS, WALL_MASK_WORDS, sweepMask, wallMaskForSweep, popLowestSegment };
})();

/* ==== solver/occupancy.ts ==== */
M["solver/occupancy"] = (function () {
// PORT Mode A — nguồn: ir/code/!_Game_SDK/SandFlow/Flow/Grain/GrainSdfColliders.cs:363-1137
// (GrainOccupancyField · static GrainOccupancy · GrainDilateOccupancyJob · GrainBuildOccNormalsJob).
//
// Va chạm HẠT ↔ TRANH (pixel chưa tan). PRIMARY = sweepBlocked (PREVENT-ENTRY: DDA Amanatides-Woo chặn hạt ở mặt biên
// TRƯỚC khi vào tranh); resolveOccupancy (gradient-eject) chỉ còn làm FALLBACK cho hạt lỡ spawn-inside.
//
// LỆCH SO VỚI NGUỒN (có chủ ý):
// - `float4 colScrollPy` -> Float32Array(4). `NativeArray<byte>` -> Uint8Array. `NativeArray<float2>` -> Float32Array
//   stride 2.
// - out-param (`out int ox`) -> object TÁI DÙNG ở scope module, không cấp phát trong vòng update.
// - `(int)(pxf / occCellPixels)` của nguồn là TRUNCATE (C# cast) chứ không phải floor — chỗ đó pxf >= 0 đã được guard
//   ngay trên nên 2 phép trùng nhau; port dùng Math.trunc để giữ đúng chữ.
// - ProbeStuckCell KHÔNG port: chỉ SandDropFrameDiag gọi, mà diag nằm trong `excluded` của manifest.
//
// LƯU Ý ĐỌC MÃ: nhiều nhánh ở đây tồn tại để giữ bit-identical với hành vi cũ khi knob = 0 (dilate, slip, creepSpeed,
// edgeApronCells, ejectSearchCells, colCount=1, viewportRows>=pictureHeight). Đừng "dọn" chúng — chúng là đường
// rollback đã được nguồn dùng để A/B từng fix.

const { normalizeSafe } = M["solver/sdfWalls"];

                                                                                                
                                                                           
                                                                           

                                                                                                 

                                                                             
                                                                                              
                                                 
                                               
                                                                                 
                                                                                                   

                                                                    
                                                                       
                                                                                 
                                                                  

                                                               
                                                   
                                                           
                                                                            

// --- helper đọc ô ------------------------------------------------------------------------------------------------

/**
 * Ô (ox,oy) có CHẶN không. oxMin/oxMax = biên occ-cell của CỘT đang xét (ngoài cột = affine sai ⇒ coi như trống, xem
 * nợ seam ở sweepBlocked); oyMin = mép trên dải ĐÃ LỘ. Caller tính 3 số này 1 LẦN/hạt rồi truyền xuống — KHÔNG tính
 * lại trong vòng DDA.
 */
function occAt(s            , occ                     ,
                      ox        , oy        , oxMin        , oxMax        , oyMin        )          {
  if (ox < oxMin || ox > oxMax || oy < oyMin || oy >= occ.occHeight) return false;
  return s[oy * occ.occWidth + ox] !== 0;
}

/**
 * Như occAt nhưng SEAL mép X NGOÀI grid: ox vượt biên TOÀN CỤC trong tầm edgeApronCells thì đọc THEO Ô MÉP
 * (clamp-to-edge) — bịt hành lang rơi-tự-do giữa tường khung (đã FrameWallOutset) và mép tranh.
 * CHỈ dùng cho vai CHẶN của DDA — vai phán-đang-ở-trong + eject giữ occAt thường (seal cả 2 = hạt trong khe bị coi
 * "kẹt trong tranh" ⇒ freeze ⇒ giằng với tường = đúng bug cũ). Biên CỘT scroll NỘI BỘ KHÔNG seal.
 */
function occAtSealX(s            , occ                     ,
                           ox        , oy        , oxMin        , oxMax        , oyMin        )          {
  const apron = occ.edgeApronCells;
  if (apron > 0) {
    if (ox < oxMin) { if (oxMin === 0 && oxMin - ox <= apron) ox = oxMin; }
    else if (ox > oxMax) { if (oxMax === occ.occWidth - 1 && ox - oxMax <= apron) ox = oxMax; }
  }
  return occAt(s, occ, ox, oy, oxMin, oxMax, oyMin);
}

function occF(s            , occ                     ,
              ox        , oy        , oxMin        , oxMax        , oyMin        )         {
  return occAt(s, occ, ox, oy, oxMin, oxMax, oyMin) ? 1 : 0;
}

/**
 * Cột chứa picture-x `px` — CÙNG luật với PictureColliderBuilder.ColumnOfPictureX (clamp về cột biên vì px được phép
 * NGOÀI [0,pw) — vùng phễu dưới đáy tranh). colCount<=1 -> LUÔN 0.
 */
function colOfPx(occ                     , px        )         {
  if (occ.colCount <= 1) return 0;
  const c = Math.floor(px / occ.colWidthPx);
  return c < 0 ? 0 : (c > occ.colCount - 1 ? occ.colCount - 1 : c);
}

/** s_i của cột `col`. */
function scrollPyOf(occ                     , col        )         {
  return occ.colScrollPy[col];
}

/** Biên occ-cell [oxMin..oxMax] của cột `col`. CEIL 2 đầu để khớp CHÍNH XÁC floor(px/colWidthPx)==col khi colWidthPx LẺ. */

const _bounds            = { oxMin: 0, oxMax: 0 };

function colOccBounds(occ                     , col        , out           )            {
  if (occ.colCount <= 1) { out.oxMin = 0; out.oxMax = occ.occWidth - 1; return out; }
  const invCell = 1 / occ.occCellPixels;
  out.oxMin = Math.max(0, Math.ceil(col * occ.colWidthPx * invCell));
  out.oxMax = Math.min(occ.occWidth - 1, Math.ceil((col + 1) * occ.colWidthPx * invCell) - 1);
  return out;
}

/**
 * Mép TRÊN (occ-cell) của dải ĐÃ LỘ ở cột `col`: hàng py < ph-Vh-s_i nằm TRÊN cửa sổ -> LevelSpawner chưa bake
 * (alpha 0, VÔ HÌNH) -> không được chặn hạt (visible <=> collidable).
 */
function revealOyMin(occ                     , col        )         {
  if (occ.viewportRows <= 0 || occ.viewportRows >= occ.pictureHeight) return 0;
  const pyTop = occ.pictureHeight - occ.viewportRows - scrollPyOf(occ, col);
  return Math.max(0, Math.floor(pyTop / occ.occCellPixels));
}

// --- sweepBlocked (PRIMARY) ---------------------------------------------------------------------------------------

/**
 * (F2.4) Số LẦN cho phần dịch chuyển CÒN LẠI được trượt tiếp dọc contour trong CÙNG 1 bước. 1 = hành vi trước F2.4
 * (chạm mặt là vứt phần còn lại). PROBE 12 đo xong: dốc 3->4 = lever chết, root ở tầng vận tốc -> về 3.
 */
const SLIDE_BOUNCES = 3;

const _from     = { x: 0, y: 0 };
const _target     = { x: 0, y: 0 };

/**
 * PREVENT-ENTRY sweep — DDA voxel (Amanatides-Woo) quét occ-cell dọc đoạn pPrev->p, gặp ô occupied ĐẦU TIÊN thì DỪNG
 * hạt ngay TRƯỚC mặt biên + giết vận tốc ĐÂM vào mặt (theo trục vừa băng). Dissolve ĐƠN ĐIỆU (ô chỉ occupied->trống)
 * ⇒ hạt đang ở NGOÀI không bao giờ kẹt trong ô mới-occupied; DDA visit MỌI cell ⇒ không tunneling.
 *
 * @param snapshot    bản CHẶN-VÀO = raw ĐÃ dilate N ô — bù bán kính hạt mà DDA điểm-tâm bỏ qua.
 * @param snapshotRaw bản TRANH THẬT (chưa dilate) — phán "hạt đang Ở TRONG" + gradient-eject.
 *                    dilate=0 -> caller truyền TRÙNG `snapshot` ⇒ mọi nhánh rút về đường cũ bit-identical.
 * @param slip        0 -> BIT-IDENTICAL bản trước F2.4 (return ngay sau khi giết vận tốc pháp tuyến).
 */
function sweepBlocked(p    , v    , pPrev    , occ                     ,
                             snapshot            , snapshotRaw            , normals              ,
                             sdt        , gravityX        , gravityY        , slip        )       {
  const invCell = 1 / occ.occCellPixels;
  const relPrevX = pPrev.x - occ.worldOriginX, relPrevY = pPrev.y - occ.worldOriginY;
  const pxPrev = occ.invRow0X * relPrevX + occ.invRow0Y * relPrevY;

  // SCROLL: chọn cột MỘT LẦN từ đầu đoạn rồi dùng affine cột đó cho CẢ sweep. Hợp lệ vì px scroll-invariant + 1 hạt
  // tại 1 thời điểm nằm dưới ĐÚNG 1 cột. THÂN DDA dưới KHÔNG biết gì về cột — chỉ occAt bị bound lại.
  // NỢ ĐÃ BIẾT: hạt băng qua SEAM trong 1 substep bị cắt sweep ở biên cột; substep sau cột kia bắt tiếp.
  const col = colOfPx(occ, pxPrev);
  const sPy = scrollPyOf(occ, col);
  colOccBounds(occ, col, _bounds);
  const oxMin = _bounds.oxMin, oxMax = _bounds.oxMax;
  const oyMin = revealOyMin(occ, col);

  // DEFLECT-AND-CONTINUE: chạm mặt -> KHÔNG vứt phần dịch chuyển còn lại mà chiếu nó lên tiếp tuyến mặt MACRO rồi
  // sweep tiếp NGAY trong bước này. Bản trước return thẳng tại mặt ⇒ hạt chỉ nhích được 1 lần chạm/substep ⇒ đọng
  // thành lớp mỏng bám mép (số hạt bám tỉ lệ NGHỊCH với substeps = dấu vân tay của truncation).
  _from.x = pPrev.x; _from.y = pPrev.y;
  _target.x = p.x; _target.y = p.y;

  for (let bounce = 0; bounce < SLIDE_BOUNCES; bounce++) {
    const relFromX = _from.x - occ.worldOriginX, relFromY = _from.y - occ.worldOriginY;
    const relToX = _target.x - occ.worldOriginX, relToY = _target.y - occ.worldOriginY;
    const cx0 = (occ.invRow0X * relFromX + occ.invRow0Y * relFromY) * invCell;
    const cy0 = (occ.invRow1X * relFromX + occ.invRow1Y * relFromY - sPy) * invCell;
    const cx1 = (occ.invRow0X * relToX + occ.invRow0Y * relToY) * invCell;
    const cy1 = (occ.invRow1X * relToX + occ.invRow1Y * relToY - sPy) * invCell;

    let ox = Math.floor(cx0);
    let oy = Math.floor(cy0);

    // pPrev đã kẹt TRONG tranh: điểm xuất phát không hợp lệ để sweep -> gradient-eject best-effort. HOÀN TÁC bước đi
    // trước khi eject (giữ nguyên `p` = pPrev+bước thì bước vẫn được áp TRỌN, chỉ nudge ngược lại tối đa maxStep ⇒
    // trong vòng contact, delta tới maxPush ĐÈ nudge 10× ⇒ hạt lún sâu thêm mỗi iter rồi xuyên hẳn sang bên kia).
    // CHỈ eject ở lượt ĐẦU: mỗi resolveOccupancy cộng thêm min(pushStrength·sdt, maxStep); gọi nhiều lần trong 1 bước
    // = khuếch đại lực đẩy (đúng cơ chế đã làm hạt BẮN XUYÊN LÊN khi substeps=24).
    // TÁCH 2 VAI: RAW = tranh THẬT -> phán "đang ở TRONG" + eject; DILATED -> CHẶN-VÀO. Dùng chung bản dilated cho cả
    // 2 vai ⇒ hạt emit sát pixel Solid sinh ra TRONG VÀNH dilate bị coi là "kẹt trong tranh" ⇒ đóng băng + eject theo
    // gradient DILATED (bao kín ảo) = hạt TRÔI LÊN giữa tranh.
    if (occAt(snapshotRaw, occ, ox, oy, oxMin, oxMax, oyMin)) {
      p.x = _from.x; p.y = _from.y;
      if (bounce === 0) resolveOccupancy(p, v, occ, snapshotRaw, sdt);
      return;
    }
    const inRing = occAt(snapshot, occ, ox, oy, oxMin, oxMax, oyMin);   // born-inside VÀNH dilate
    const blockArr = inRing ? snapshotRaw : snapshot;                   // mảng CHẶN cho bounce này

    const dcx = cx1 - cx0;
    const dcy = cy1 - cy0;
    const stepX = dcx > 0 ? 1 : (dcx < 0 ? -1 : 0);
    const stepY = dcy > 0 ? 1 : (dcy < 0 ? -1 : 0);
    const INF = 1e30;
    const invdx = stepX !== 0 ? 1 / Math.abs(dcx) : INF;
    const invdy = stepY !== 0 ? 1 / Math.abs(dcy) : INF;
    // t (0..1 dọc đoạn) tới mặt occ-cell kế theo mỗi trục.
    let tMaxX = stepX > 0 ? (ox + 1 - cx0) * invdx : (stepX < 0 ? (cx0 - ox) * invdx : INF);
    let tMaxY = stepY > 0 ? (oy + 1 - cy0) * invdy : (stepY < 0 ? (cy0 - oy) * invdy : INF);

    let hit = false;
    let tHit = 0;
    let axisHit = 0;
    let hitOx = 0;
    let hitOy = 0;
    for (let guard = 0; guard < 64; guard++) {
      let tCross        ;
      let axis        ;
      if (tMaxX < tMaxY) { tCross = tMaxX; ox += stepX; axis = 0; tMaxX += invdx; }
      else { tCross = tMaxY; oy += stepY; axis = 1; tMaxY += invdy; }
      if (tCross > 1) break;                                            // tới target mà không chạm tranh
      // ô trống / ngoài cột / chưa lộ -> đi tiếp (seal mép X — hành lang outset)
      if (!occAtSealX(blockArr, occ, ox, oy, oxMin, oxMax, oyMin)) continue;
      hit = true; tHit = tCross; axisHit = axis; hitOx = ox; hitOy = oy;
      break;
    }

    if (!hit) { p.x = _target.x; p.y = _target.y; return; }              // đi TRỌN phần còn lại

    // CHẠM: dừng hạt ngay TRƯỚC mặt (lùi epsilon để nằm trong ô trống) + giết vận tốc ĐÂM vào mặt (theo trục băng).
    const tStop = Math.max(0, tHit - 1e-3);
    const segX = _target.x - _from.x, segY = _target.y - _from.y;
    p.x = _from.x + tStop * segX;
    p.y = _from.y + tStop * segY;
    const intoX = axisHit === 0 ? stepX * occ.pxAxisWorldX : stepY * occ.pyAxisWorldX;
    const intoY = axisHit === 0 ? stepX * occ.pxAxisWorldY : stepY * occ.pyAxisWorldY;
    const vk = v.x * intoX + v.y * intoY;
    if (vk <= 0) return;                                                // không đâm vào mặt -> không có momentum

    // CHỤP tốc độ VÀO trước khi va chạm chỉnh v. Mép XIÊN ~45°: cross-term của (kill micro-face axis-aligned) +
    // (slide theo tangent macro chéo) DƯƠNG ⇒ |v| PHỒNG ~60%/hit ⇒ runaway ghim-chỗ. Va chạm chỉ được CHUYỂN HƯỚNG
    // momentum, KHÔNG tạo ⇒ cap về vInSq.
    const vInSq = v.x * v.x + v.y * v.y;
    v.x -= vk * intoX;                                                  // giết vận tốc pháp tuyến (micro-face)
    v.y -= vk * intoY;
    if (slip <= 0) return;                                              // slip=0 -> BIT-IDENTICAL bản trước F2.4

    // Normal MACRO = thứ DUY NHẤT cả 2 việc dưới cần. Triệt tiêu (đối xứng/bao kín) ⇒ không có contour để bám vào ⇒
    // giữ hành vi cũ: dừng tại mặt. LOOKUP thay vì tính tại chỗ (81 sample/lần chạm × 16 lần/hạt/step).
    // hitOx/hitOy LUÔN là ô biên (DDA dừng ở ô occupied ĐẦU TIÊN trên tia xuất phát từ ô trống) ⇒ lookup luôn trúng ô
    // đã được build. hit trên ô APRON (ngoài grid, seal đọc theo ô mép) -> clamp index kẻo đọc ngoài mảng.
    const nIdx = (hitOy * occ.occWidth + Math.max(0, Math.min(occ.occWidth - 1, hitOx))) * 2;
    const nMacroX = normals[nIdx], nMacroY = normals[nIdx + 1];
    if (nMacroX * nMacroX + nMacroY * nMacroY <= 1e-6) return;

    // (1) SURFACE-SLIDE tầng VẬN TỐC: chuyển phần momentum vừa bị chặn (vk) sang HƯỚNG DỐC XUỐNG của mặt làm mịn ->
    // hạt TRƯỢT dọc contour thay vì kẹt trên micro-ledge răng-cưa. Mặt macro PHẲNG NGANG -> gTan~0 -> KHÔNG có chiều
    // dốc nào để đẩy ⇒ bỏ qua, hạt đứng yên VẪN đứng yên (đúng angle-of-repose).
    // ⚠ `gl > 1e-5` là guard CHIA-0 (gl là mẫu số), KHÔNG phải chính sách repose — nó chỉ ôm ĐÚNG dòng có phép chia.
    // Bỏ nó = NaN -> escape-guard teleport hạt về miệng phễu.
    const gDot = gravityX * nMacroX + gravityY * nMacroY;
    const gTanX = gravityX - gDot * nMacroX;
    const gTanY = gravityY - gDot * nMacroY;
    const gl = Math.sqrt(gTanX * gTanX + gTanY * gTanY);
    if (gl > 1e-5) {
      v.x += (slip * vk) * (gTanX / gl);
      v.y += (slip * vk) * (gTanY / gl);
    }
    // CAP: slide vừa bơm |v| vượt tốc độ VÀO thì scale ngược về vInSq. Ca mép THẲNG có ΔE<0 nên cap KHÔNG đụng; chỉ
    // chặn phồng ở mép xiên. Cap MỖI vòng bounce ⇒ momentum không compound qua các lần trượt trong 1 bước.
    const vSq = v.x * v.x + v.y * v.y;
    if (vSq > vInSq) {
      const k = Math.sqrt(vInSq / vSq);
      v.x *= k; v.y *= k;
    }

    // (2) F2.5 — DEFLECT tầng DỊCH CHUYỂN: phần đường CÒN LẠI chiếu lên tiếp tuyến MACRO rồi sweep tiếp từ p.
    // Chạy KỂ CẢ khi gl~0: đây là hình học THUẦN (chỉ chiếu lên nMacro đã normalizesafe ⇒ unit), KHÔNG có mẫu số nên
    // guard chia-0 ở trên KHÔNG được phép gác nó (F2.4 đặt nhầm nó DƯỚI guard gl ⇒ hạt LƯỚT NGANG trên gờ phẳng vẫn
    // bị cắt cụt mỗi bước). Dùng nMacro chứ KHÔNG dùng `into`: `into` là micro-face axis-aligned ⇒ trượt dọc nó lại
    // đâm ngay vào bậc kế của staircase.
    const resX = (1 - tStop) * segX, resY = (1 - tStop) * segY;
    const rDot = resX * nMacroX + resY * nMacroY;
    const slideX = resX - rDot * nMacroX;
    const slideY = resY - rDot * nMacroY;
    if (slideX * slideX + slideY * slideY < 1e-12) return;
    _from.x = p.x; _from.y = p.y;
    _target.x = p.x + slideX;
    _target.y = p.y + slideY;
  }
}

// --- resolveOccupancy (FALLBACK gradient-eject) --------------------------------------------------------------------

const _push     = { x: 0, y: 0 };

/**
 * Gradient-eject: hạt ĐANG TRONG ô occupied bị đẩy XUỐNG DỐC mật độ (về phía trống), bước bị kẹp <= maxStep.
 * Chỉ còn là FALLBACK cho hạt spawn-inside — đường chính là sweepBlocked.
 */
/**
 * CHẨN ĐOÁN cú đẩy thoát của resolveOccupancy (2026-08-25). Đo thật: một hạt đứng NGUYÊN toạ độ (-2.41,27.71)
 * suốt 270+ step trong khi |v| tăng 14.5 -> 25.2 — tức bước đi bị hoàn tác mỗi step và cú đẩy ra ĐÚNG 0.
 * Hàm có 3 nhánh thoát sớm khác nhau, mỗi nhánh là một chỗ sửa khác hẳn; không gắn số thì chỉ đoán được.
 *
 * `code`: 0 chưa gọi · 1 NGOÀI tranh · 2 ô KHÔNG đặc (bất thường: sweepBlocked vừa bảo là đặc) ·
 *         3 push suy biến ~0 (nearestFreeDirPic không tìm ra hướng) · 4 CÓ đẩy (kèm step thật).
 * Chỉ ghi khi `occEjectDiag.on` — tắt thì 1 phép so sánh, không đụng đường nóng.
 */
const occEjectDiag = {
  on: false, code: 0, pushX: 0, pushY: 0, step: 0, calls: 0,
  /** Nhánh + độ đẩy của TỪNG hạt ở step vừa rồi. Bản chỉ-1-biến-toàn-cục trước đó VÔ DỤNG: hạt không hề gọi
   *  resolveOccupancy vẫn in ra số của hạt khác, đọc log tưởng có đẩy mà thật ra không ai gọi. integrate ghi. */
  perGrainCode: null                     ,
  perGrainStep: null                       ,
  perGrainPushX: null                       ,
  perGrainPushY: null                       ,
};

/** Cấp mảng chẩn đoán theo hạt. Gọi 1 lần lúc dựng khi bật probe; không gọi = mọi thứ null = 0 phí. */
function allocOccEjectDiag(capacity        )       {
  occEjectDiag.perGrainCode = new Uint8Array(capacity);
  occEjectDiag.perGrainStep = new Float32Array(capacity);
  occEjectDiag.perGrainPushX = new Float32Array(capacity);
  occEjectDiag.perGrainPushY = new Float32Array(capacity);
}

/** Tên nhánh để in ra log. */
const OCC_EJECT_NAME = ['chua-goi', 'ngoai-tranh', 'o-khong-dac', 'push-suy-bien', 'co-day'];

function resolveOccupancy(p    , v    , occ                     , snapshot            , sdt        )       {
  const relX = p.x - occ.worldOriginX, relY = p.y - occ.worldOriginY;
  const pxf = occ.invRow0X * relX + occ.invRow0Y * relY;
  const col = colOfPx(occ, pxf);                                    // cùng phép chọn cột với sweepBlocked
  const pyf = occ.invRow1X * relX + occ.invRow1Y * relY - scrollPyOf(occ, col);
  if (occEjectDiag.on) { occEjectDiag.calls++; occEjectDiag.code = 1; occEjectDiag.step = 0; }
  if (pxf < 0 || pxf >= occ.pictureWidth || pyf < 0 || pyf >= occ.pictureHeight) return;   // ngoài tranh
  colOccBounds(occ, col, _bounds);
  const oxMin = _bounds.oxMin, oxMax = _bounds.oxMax;
  const oyMin = revealOyMin(occ, col);
  const ox = Math.trunc(pxf / occ.occCellPixels);                   // (int) cast của nguồn; pxf>=0 nên == floor
  const oy = Math.trunc(pyf / occ.occCellPixels);
  if (occEjectDiag.on) occEjectDiag.code = 2;
  if (!occAt(snapshot, occ, ox, oy, oxMin, oxMax, oyMin)) return;   // ô trống (pixel đã tan / không có tranh)

  // Gradient của trường ĐÃ dịch = gradient trường gốc -> offset scroll KHÔNG đụng công thức dưới.
  const gx = occF(snapshot, occ, ox + 1, oy, oxMin, oxMax, oyMin) - occF(snapshot, occ, ox - 1, oy, oxMin, oxMax, oyMin);
  const gy = occF(snapshot, occ, ox, oy + 1, oxMin, oxMax, oyMin) - occF(snapshot, occ, ox, oy - 1, oxMin, oxMax, oyMin);
  // SUY BIẾN (hạt lọt SÂU trong khối đặc -> cả 4 hàng xóm đều đặc -> gradient = 0): bản cũ đẩy cứng (0,-1) = VỀ ĐỈNH
  // TRANH. Giả định "tranh đặc từ trên xuống nên đi lên = ra mặt thoáng" ĐÚNG lúc viết, SAI từ khi có swipe (tranh bị
  // cào thành kênh ở bất kỳ đâu) ⇒ hạt bị đẩy hết chiều cao tranh rồi đậu trên nóc.
  let ppx        , ppy        ;
  if (Math.abs(gx) + Math.abs(gy) > 0) { ppx = -gx; ppy = -gy; }
  else { nearestFreeDirPic(snapshot, occ, ox, oy, oxMin, oxMax, oyMin, _push); ppx = _push.x; ppy = _push.y; }
  _push.x = ppx * occ.pxAxisWorldX + ppy * occ.pyAxisWorldX;
  _push.y = ppx * occ.pxAxisWorldY + ppy * occ.pyAxisWorldY;
  normalizeSafe(_push);
  if (occEjectDiag.on) { occEjectDiag.code = 3; occEjectDiag.pushX = _push.x; occEjectDiag.pushY = _push.y; }
  if (_push.x * _push.x + _push.y * _push.y < 1e-8) return;

  // CLAMP bước đẩy: pushStrength·sdt lớn -> VỌT lên quá mặt = nảy. Kẹp <= maxStep để hạt CHỈ chạm mặt rồi DỪNG.
  const step = Math.min(occ.pushStrength * sdt, occ.maxStep);
  if (occEjectDiag.on) { occEjectDiag.code = 4; occEjectDiag.step = step; }
  p.x += _push.x * step;
  p.y += _push.y * step;
  const vn = v.x * _push.x + v.y * _push.y;                          // giết vận tốc ĐÂM VÀO tranh
  if (vn < 0) { v.x -= vn * _push.x; v.y -= vn * _push.y; }
}

/**
 * Hướng picture-space tới ô TRỐNG GẦN NHẤT quanh (ox,oy) — quét từng VÒNG Chebyshev r=1..ejectSearchCells, dừng ở
 * vòng ĐẦU TIÊN có ô trống rồi trong vòng đó chọn ô khoảng cách Euclid nhỏ nhất (vòng Chebyshev không đẳng cự).
 * Không thấy (hoặc knob=0) -> (0,-1) = hành vi CŨ "về đỉnh tranh" (KHÔNG trả 0 — caller sẽ chia rồi bail).
 */
function nearestFreeDirPic(s            , occ                     , ox        , oy        ,
                           oxMin        , oxMax        , oyMin        , out    )     {
  const cap = occ.ejectSearchCells;
  if (cap <= 0) { out.x = 0; out.y = -1; return out; }
  for (let r = 1; r <= cap; r++) {
    let bestI = 0, bestJ = 0, bestD2 = Number.MAX_SAFE_INTEGER;
    for (let j = -r; j <= r; j++) {
      for (let i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;      // chỉ VÀNH r
        if (occAt(s, occ, ox + i, oy + j, oxMin, oxMax, oyMin)) continue;
        const d2 = i * i + j * j;
        if (d2 < bestD2) { bestD2 = d2; bestI = i; bestJ = j; }
      }
    }
    if (bestD2 !== Number.MAX_SAFE_INTEGER) { out.x = bestI; out.y = bestJ; return out; }
  }
  out.x = 0; out.y = -1;
  return out;
}

// --- creepDownhill (R2 — shed hạt đọng mép tranh) ------------------------------------------------------------------

/** Mã NHÁNH THOÁT của creepDownhill. "STEP" = hàm CÓ dịch p; còn lại = hạt đứng im vì lý do đó. */
const CREEP_OFF = 0;                  // knob creepSpeed <= 0
const CREEP_NO_GRAVITY = 1;           // |gravity| ~ 0
const CREEP_APRON_BLOCKED = 2;        // trong HÀNH LANG apron, ô inward đọc-seal = ĐẶC
const CREEP_APRON_STEP = 3;           // trong hành lang, bước NGANG vào trong (CÓ dịch)
const CREEP_NOT_RESTING = 4;          // gate 3×3 KHÔNG có ô tranh đặc (hạt tựa HẠT) -> tắt THEO THIẾT KẾ
const CREEP_LEDGE_SHED = 5;           // tựa mặt tranh, thấy mép rơi -> bước ngang (CÓ dịch)
const CREEP_NO_DOWNHILL = 6;          // tựa mặt nhưng không ô trống xuôi đi-thẳng-được -> repose giữ
const CREEP_DOWNHILL_STEP = 7;        // B' bước theo hướng xuôi nhất (CÓ dịch)
// 8/9 = 2 mã ĐO giả thuyết "creep bước RA NGOÀI mép tranh". Hành vi dịch p HỆT 5/7 — chỉ tách nhãn để đếm.
const CREEP_LEDGE_SHED_OUTWARD = 8;
const CREEP_DOWNHILL_STEP_OUTWARD = 9;

/**
 * POSITION-creep KÊNH RIÊNG, gọi SAU sweepBlocked (per-substep). Bypass cap + settleDamping (KHÔNG đụng v).
 * HAI nhánh loại trừ nhau: (b) CREEP-OFF-EDGE trước (hạt tựa mặt tranh -> quét hàng-dưới tìm "MÉP RƠI" gần nhất rồi
 * creep NGANG về đó); không tựa mặt -> (B') downhill-max với LINE-OF-SIGHT (chống xuyên tranh).
 * AN TOÀN pile phễu: (b) chỉ fire khi CHẠM occupancy TRANH; pile phễu tựa HẠT ⇒ không creep.
 * Trả về = mã nhánh thoát (hằng CREEP_* trên).
 */
function creepDownhill(p    , occ                     , snapshot            , snapshotRaw            ,
                              sdt        , gravityX        , gravityY        )         {
  if (occ.creepSpeed <= 0) return CREEP_OFF;                          // knob OFF -> no-op bit-identical
  const gLen2 = gravityX * gravityX + gravityY * gravityY;
  if (gLen2 < 1e-8) return CREEP_NO_GRAVITY;
  const invG = 1 / Math.sqrt(gLen2);
  const gDirX = gravityX * invG, gDirY = gravityY * invG;

  // Map p -> occ-cell ĐÚNG phép chọn cột + reveal của sweepBlocked (KHÔNG chép affine — drift câm khi scroll).
  const relX = p.x - occ.worldOriginX, relY = p.y - occ.worldOriginY;
  const pxf = occ.invRow0X * relX + occ.invRow0Y * relY;
  const col = colOfPx(occ, pxf);
  const invCell = 1 / occ.occCellPixels;
  const ox = Math.floor(pxf * invCell);
  const oy = Math.floor((occ.invRow1X * relX + occ.invRow1Y * relY - scrollPyOf(occ, col)) * invCell);
  colOccBounds(occ, col, _bounds);
  const oxMin = _bounds.oxMin, oxMax = _bounds.oxMax;
  const oyMin = revealOyMin(occ, col);

  // Hạt trong HÀNH LANG ngoài mép X (chỉ tồn tại khi có outset ⇒ apron>0) — creep 1 CHIỀU VÀO TRONG, đo bằng
  // occAtSealX. CẤM hướng RA tường (creep 2 chiều ở đây = jitter giằng với tường SDF) và CẤM đi XUỐNG trong hành lang
  // (đó đúng là kênh tunnel xuyên sàn apron) ⇒ chỉ đúng 1 bước ngang, an toàn.
  if (occ.edgeApronCells > 0 && (ox < oxMin || ox > oxMax)) {
    const inward = ox < oxMin ? 1 : -1;                               // dấu bước NGANG hướng vào lòng tranh
    const oxIn = ox + inward;
    // Ô đích phải TRỐNG theo phép đọc SEAL — đọc thường sẽ tưởng ngoài biên là trống tuốt rồi đẩy hạt trôi ngang.
    if (occAtSealX(snapshot, occ, oxIn, oy, oxMin, oxMax, oyMin)) return CREEP_APRON_BLOCKED;
    const apronStep = Math.min(occ.creepSpeed * sdt, occ.maxStep);
    p.x += inward * occ.pxAxisWorldX * apronStep;
    p.y += inward * occ.pxAxisWorldY * apronStep;
    return CREEP_APRON_STEP;
  }

  // Chọn bản đo MỘT LẦN cho cả hàm: trong vành dilate -> RAW + dilateEff=0; ngoài -> DILATED như cũ.
  const inRing = occAt(snapshot, occ, ox, oy, oxMin, oxMax, oyMin)
              && !occAt(snapshotRaw, occ, ox, oy, oxMin, oxMax, oyMin);
  const s = inRing ? snapshotRaw : snapshot;
  const dilateEff = inRing ? 0 : occ.dilateCells;

  // GATE "đang tựa mặt tranh": >=1 ô ĐẶC trong 3×3 quanh center. Không có = rơi tự do / lòng trống -> KHÔNG creep
  // (chống hoá-lỏng: chỉ hạt CHẠM tranh mới được nhích).
  let resting = false;
  for (let j = -1; j <= 1 && !resting; j++) {
    for (let i = -1; i <= 1; i++) {
      if (i === 0 && j === 0) continue;
      if (occAt(s, occ, ox + i, oy + j, oxMin, oxMax, oyMin)) { resting = true; break; }
    }
  }
  if (!resting) return CREEP_NOT_RESTING;

  const step = Math.min(occ.creepSpeed * sdt, occ.maxStep);           // VỊ TRÍ only — bypass cap + settleDamping

  // Trục XUỐNG (theo trọng lực) + trục NGANG trong cell-space (robust cả khi trọng lực xiên).
  const gx = occ.pxAxisWorldX * gravityX + occ.pxAxisWorldY * gravityY;
  const gy = occ.pyAxisWorldX * gravityX + occ.pyAxisWorldY * gravityY;
  let ddx        , ddy        , lx        , ly        ;
  if (Math.abs(gy) >= Math.abs(gx)) { ddx = 0; ddy = gy >= 0 ? 1 : -1; lx = 1; ly = 0; }
  else { ddx = gx >= 0 ? 1 : -1; ddy = 0; lx = 0; ly = 1; }

  // (b) CREEP-OFF-EDGE: hạt tựa mặt tranh (đặc NGAY dưới) -> creep NGANG tới "MÉP RƠI" gần nhất, rồi gravity thả
  // xuống bậc kế. Xử lý CẢ gờ mỏng LẪN bậc thang DÀY (staircase) — ca mà B' downhill-max mù.
  // snapshot dilate N ô -> mọi khoảng cách đo trên nó dài thêm N -> nới cap cùng lượng, giữ NGỮ NGHĨA "4 ô tranh thật".
  const lateralMax = (occ.creepLateralMax > 0 ? occ.creepLateralMax : 4) + dilateEff;
  if (occAt(s, occ, ox + ddx, oy + ddy, oxMin, oxMax, oyMin)) {       // NGAY dưới = ĐẶC (tựa mặt)
    const rPos = ledgeRun(s, occ, ox + ddx, oy + ddy, lx, ly, lateralMax, oxMin, oxMax, oyMin);
    const rNeg = ledgeRun(s, occ, ox + ddx, oy + ddy, -lx, -ly, lateralMax, oxMin, oxMax, oyMin);
    if (Math.min(rPos, rNeg) <= lateralMax) {                          // có mép rơi trong tầm -> shed
      // bên occupied-run NGẮN hơn = mép gần; HOÀ (mép đối xứng) -> tie-break +lateral (deterministic, KHÔNG flip).
      const sgn = rPos <= rNeg ? 1 : -1;
      p.x += (sgn * lx * occ.pxAxisWorldX + sgn * ly * occ.pyAxisWorldX) * step;
      p.y += (sgn * lx * occ.pxAxisWorldY + sgn * ly * occ.pyAxisWorldY) * step;
      const ledgeOx = ox + ddx + sgn * lx * (sgn > 0 ? rPos : rNeg);
      return (ledgeOx < 0 || ledgeOx >= occ.occWidth) ? CREEP_LEDGE_SHED_OUTWARD : CREEP_LEDGE_SHED;
    }
    // cả 2 mép > lateralMax = lòng phẳng/thung lũng -> nghỉ (rơi xuống B'; line-of-sight vô hại).
  }

  // B' downhill-max + LINE-OF-SIGHT: chỉ chọn ô TRỐNG đi THẲNG tới được (KHÔNG nằm sau ô đặc) = chống xuyên.
  const w = Math.max(1, occ.creepWindow) + dilateEff;
  let bestComp = occ.creepSlopeMin;   // phải VƯỢT mới creep — mặt phẳng: ô trống chỉ ngang/lên -> comp <= 0 < min
  let bestDirX = 0, bestDirY = 0;
  let bestI = 0;
  let found = false;
  for (let j = -w; j <= w; j++) {
    for (let i = -w; i <= w; i++) {
      if (i === 0 && j === 0) continue;
      // (D13) như ledgeRun: ngoài biên X toàn cục = TƯỜNG, KHÔNG phải ô trống
      if (ox + i < 0 || ox + i >= occ.occWidth) continue;
      if (occAt(s, occ, ox + i, oy + j, oxMin, oxMax, oyMin)) continue;                  // chỉ ô TRỐNG
      if (!pathClear(s, occ, ox, oy, i, j, oxMin, oxMax, oyMin)) continue;               // ô sau ô đặc = bỏ
      const dirWX = i * occ.pxAxisWorldX + j * occ.pyAxisWorldX;
      const dirWY = i * occ.pxAxisWorldY + j * occ.pyAxisWorldY;
      const dLen2 = dirWX * dirWX + dirWY * dirWY;
      if (dLen2 < 1e-8) continue;
      const inv = 1 / Math.sqrt(dLen2);
      const dirNX = dirWX * inv, dirNY = dirWY * inv;
      const comp = dirNX * gDirX + dirNY * gDirY;
      if (comp > bestComp) { bestComp = comp; bestDirX = dirNX; bestDirY = dirNY; bestI = i; found = true; }
    }
  }
  if (!found) return CREEP_NO_DOWNHILL;                                // không ô trống xuôi đi-thẳng-được -> repose giữ

  p.x += bestDirX * step;
  p.y += bestDirY * step;
  const bestOx = ox + bestI;
  return (bestOx < 0 || bestOx >= occ.occWidth) ? CREEP_DOWNHILL_STEP_OUTWARD : CREEP_DOWNHILL_STEP;
}

/**
 * Khoảng cách (ô) từ (cx,cy) tới ô TRỐNG đầu tiên dọc hướng (sx,sy) = độ dài occupied-run + 1 = "mép gờ cách bao xa".
 * Không thấy mép trong `cap` -> cap+1 (coi như xa).
 * (D13) NGOÀI BIÊN X TOÀN CỤC = tường khung, KHÔNG phải mép rơi — không thế thì hạt cột rìa LUÔN thấy "mép rơi" ảo
 * ngay ngoài mảng ⇒ shed RA phía tường mỗi substep ⇒ rung tại chỗ (đo StuckDiag: 100% ca kẹt = LEDGE-OUT).
 */
function ledgeRun(s            , occ                     , cx        , cy        , sx        , sy        ,
                  cap        , oxMin        , oxMax        , oyMin        )         {
  for (let d = 1; d <= cap; d++) {
    const qx = cx + sx * d;
    if (qx < 0 || qx >= occ.occWidth) return cap + 1;
    if (!occAt(s, occ, qx, cy + sy * d, oxMin, oxMax, oyMin)) return d;
  }
  return cap + 1;
}

/**
 * TRUE nếu đường thẳng cell (ox,oy)->(ox+i,oy+j) không cắt ô occupied ở GIỮA (trừ 2 đầu). Chặn creep chọn ô trống nằm
 * SAU gờ đặc (vd (0,+2) sau gờ (0,+1)) = gốc xuyên tranh + deadlock với sweep.
 */
function pathClear(s            , occ                     , ox        , oy        , i        , j        ,
                   oxMin        , oxMax        , oyMin        )          {
  const steps = Math.max(Math.abs(i), Math.abs(j));
  for (let k = 1; k < steps; k++) {
    const cx = ox + Math.round(i * k / steps);
    const cy = oy + Math.round(j * k / steps);
    if (occAt(s, occ, cx, cy, oxMin, oxMax, oyMin)) return false;
  }
  return true;
}

// --- normal field ---------------------------------------------------------------------------------------------------

/**
 * Normal NGOÀI (world) LÀM MỊN từ occupancy: gộp center-of-mass các ô occupied trong cửa sổ ±smoothRadius quanh
 * (ox,oy) -> vector trỏ RA XA khối tranh. Khử răng-cưa micro của grid để lấy ĐỘ DỐC MACRO của contour cho
 * surface-slide. Đối xứng/bao kín -> ~0 (caller bỏ qua slide).
 * SCROLL: cửa sổ gộp bị CẮT ở biên cột — ĐÚNG VẬT LÝ (2 cột lệch độ cao LÀ một vách thật).
 */
function smoothNormalWorld(s            , occ                     , ox        , oy        ,
                           oxMin        , oxMax        , oyMin        , out    )     {
  let gX = 0, gY = 0;                       // gradient picture-cell space (trỏ VỀ khối)
  const r = Math.max(1, occ.smoothRadius);
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if ((dx !== 0 || dy !== 0) && occAt(s, occ, ox + dx, oy + dy, oxMin, oxMax, oyMin)) { gX += dx; gY += dy; }
    }
  }
  out.x = (-gX) * occ.pxAxisWorldX + (-gY) * occ.pyAxisWorldX;   // ra XA khối, map picture->world
  out.y = (-gX) * occ.pxAxisWorldY + (-gY) * occ.pyAxisWorldY;
  return normalizeSafe(out);
}

/**
 * Normal MACRO của ô (ox,oy) cho NORMAL FIELD precompute — đúng giá trị mà sweepBlocked TRƯỚC ĐÂY tính tại chỗ mỗi
 * lần chạm. Trả 0 cho ô TRỐNG + ô LÒNG TRONG (occupied mà cả 4 hàng xóm occupied): DDA dừng ở ô occupied ĐẦU TIÊN
 * trên tia xuất phát từ ô trống ⇒ ô lòng trong KHÔNG BAO GIỜ bị tra.
 * ⚠ col derive từ ox NGUYÊN (mép TRÁI ô), KHÔNG phải tâm ô — colOccBounds dùng ceil 2 đầu để khớp ĐÚNG luật
 * floor(px/colWidthPx)==col cho px NGUYÊN; lấy ox+0.5 thì ô CUỐI mỗi cột rơi nhầm sang cột sau ⇒ normal sai.
 */
function buildNormalAt(s            , occ                     , ox        , oy        , out    )     {
  out.x = 0; out.y = 0;
  const col = colOfPx(occ, ox);
  colOccBounds(occ, col, _bounds);
  const oxMin = _bounds.oxMin, oxMax = _bounds.oxMax;
  const oyMin = revealOyMin(occ, col);
  if (!occAt(s, occ, ox, oy, oxMin, oxMax, oyMin)) return out;        // ô trống -> không ai hỏi
  // BIÊN <=> có >=1 hàng xóm 4-neighbor TRỐNG. Dùng CHÍNH occAt ⇒ "ngoài cột" / "trên mép chưa lộ" cũng tính là
  // trống, khớp tuyệt đối với thứ DDA nhìn thấy.
  const boundary = !occAt(s, occ, ox + 1, oy, oxMin, oxMax, oyMin)
                || !occAt(s, occ, ox - 1, oy, oxMin, oxMax, oyMin)
                || !occAt(s, occ, ox, oy + 1, oxMin, oxMax, oyMin)
                || !occAt(s, occ, ox, oy - 1, oxMin, oxMax, oyMin);
  if (!boundary) return out;                                          // lòng trong -> DDA không tới được
  return smoothNormalWorld(s, occ, ox, oy, oxMin, oxMax, oyMin, out);
}

const _nOut     = { x: 0, y: 0 };

/** J0 — precompute normal MACRO cho MỌI ô occ vào `normals` (stride 2). Rebuild MỖI STEP, CỐ Ý KHÔNG dirty-track. */
function buildOccNormals(occ                     , snapshot            , normals              )       {
  const n = occ.occWidth * occ.occHeight;
  for (let index = 0; index < n; index++) {
    const ox = index % occ.occWidth;
    const oy = (index / occ.occWidth) | 0;
    buildNormalAt(snapshot, occ, ox, oy, _nOut);
    normals[index * 2] = _nOut.x;
    normals[index * 2 + 1] = _nOut.y;
  }
}

/**
 * J-1 — DILATE occupancy Chebyshev `radius` ô: ô TRỐNG có >=1 ô ĐẶC trong cửa sổ (2r+1)² -> thành ĐẶC trong `dst`.
 * Bù BÁN KÍNH hạt mà sweepBlocked bỏ qua (DDA quét ĐIỂM tâm; thân hạt phủ ~2.3 ô, lách qua ô mép = radius-leak).
 * Minkowski-sum tranh⊕hạt đưa bài toán đĩa về bài toán điểm. radius=0 -> caller KHÔNG gọi, dùng thẳng snapshot cũ.
 * ⚠ NỢ SEAM CỘT (scroll): dilate trong picture-space mốc s=0, vành lan NGANG qua biên cột KHÔNG biết Δs giữa 2 cột.
 */
function dilateOccupancy(src            , dst            , width        , height        , radius        )       {
  const n = width * height;
  for (let index = 0; index < n; index++) {
    const ox = index % width;
    const oy = (index / width) | 0;
    let occupied = src[index];
    if (occupied === 0) {
      const xMin = Math.max(0, ox - radius);
      const xMax = Math.min(width - 1, ox + radius);
      const yMin = Math.max(0, oy - radius);
      const yMax = Math.min(height - 1, oy + radius);
      for (let y = yMin; y <= yMax && occupied === 0; y++) {
        const row = y * width;
        for (let x = xMin; x <= xMax; x++) {
          if (src[row + x] !== 0) { occupied = 1; break; }
        }
      }
    }
    dst[index] = occupied;
  }
}
return { occAt, occAtSealX, colOfPx, scrollPyOf, colOccBounds, revealOyMin, sweepBlocked, occEjectDiag, allocOccEjectDiag, OCC_EJECT_NAME, resolveOccupancy, CREEP_OFF, CREEP_NO_GRAVITY, CREEP_APRON_BLOCKED, CREEP_APRON_STEP, CREEP_NOT_RESTING, CREEP_LEDGE_SHED, CREEP_NO_DOWNHILL, CREEP_DOWNHILL_STEP, CREEP_LEDGE_SHED_OUTWARD, CREEP_DOWNHILL_STEP_OUTWARD, creepDownhill, buildNormalAt, buildOccNormals, dilateOccupancy };
})();

/* ==== solver/integrate.ts ==== */
M["solver/integrate"] = (function () {
// PORT Mode A — nguồn: ir/code/!_Game_SDK/SandFlow/Flow/Grain/GrainIntegrateJob.cs (289)
//                     + GrainSdfColliders.cs:1038-1137 (GrainEscapeBand · GrainEscapeGuardJob).
//
// 1 bước integrate: gravity + semi-implicit Euler + SDF containment + belt force, TẤT CẢ trong 1 vòng (nguồn cố ý
// KHÔNG schedule job phụ nối tiếp để giữ 1 Complete()/FixedUpdate). Velocity GIỮ world suốt (phản xạ qua world-normal)
// -> không rối scale khi geomScale != 1.
//
// LỆCH SO VỚI NGUỒN (có chủ ý):
// - IJobParallelFor -> vòng `for` tuần tự. MẤT đa luồng (đã ghi rủi ro trong conversion-manifest). Kết quả KHÔNG đổi:
//   mỗi Execute(i) của nguồn chỉ ghi index i, không có phụ thuộc chéo trong job này.
// - float2 -> object {x,y} TÁI DÙNG ở scope module; SoA vẫn là Float32Array (positions/velocities stride 2).
// - Unity.Mathematics.Random của escape-guard: xorshift32 tái dựng theo ngữ nghĩa `Random(uint seed)` — file
//   Unity.Mathematics KHÔNG có trong IR nên đây là GIẢ ĐỊNH, đánh dấu để P6 kiểm. Chỉ ảnh hưởng JITTER x chống chồng
//   chất khi respawn (không ảnh hưởng hành vi tổng: mọi hạt escape đều về miệng phễu + zero-vel, counter-neutral).

const { clampInner, clampOuter, clampSegment, normalizeSafe, thrOf, xformDir, xformPoint, wallMaskForSweep, popLowestSegment, sweepMask } = M["solver/sdfWalls"];
const { sweepBlocked, creepDownhill, occEjectDiag } = M["solver/occupancy"];

// --- helper toán (Unity.Mathematics) --------------------------------------------------------------------------------

const saturate = (x        )         => (x < 0 ? 0 : (x > 1 ? 1 : x));
const lerp = (a        , b        , t        )         => a + t * (b - a);

function smoothstep(a        , b        , x        )         {
  const t = saturate((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Độ rộng chuyển tiếp blend 2 bộ servo qua crest, theo tanWorld.y ∈ [-1,1]. */
const BELT_UP_BLEND_BAND = 0.35;

// --- tham số ---------------------------------------------------------------------------------------------------------

/** Knob của 1 step integrate. Tên giữ NGUYÊN theo field nguồn để tra `ir/tuning.json` không phải dịch. */

                                                                           

                                                   

                                                                
                                                                                              

                                                                     
                                                                                                              
                                                                    
                                                                                              
                                                                        
                                                                                        
                                                                

                                                                       

                          

                                                  
                                                                                                 

                                                                  

                                                    
                                                                          
                                                                          
                                                         

                                  

                                                          

// --- state tái dùng (0 alloc trong vòng update) ------------------------------------------------------------------------

const _p     = { x: 0, y: 0 };
const _v     = { x: 0, y: 0 };
const _pPrev     = { x: 0, y: 0 };
const _lp     = { x: 0, y: 0 };
const _lpPrev     = { x: 0, y: 0 };
const _n     = { x: 0, y: 0 };
const _tmp     = { x: 0, y: 0 };
const _mask            = sweepMask();

/**
 * Phản xạ velocity (world) qua pháp tuyến LOCAL `nLocal`: bounce pháp tuyến theo restitution (cát ~0 = triệt), giữ
 * `frictionKeep` tiếp tuyến.
 *
 * ⚠ VÌ SAO dùng frictionKeep (quy đổi ở backend) chứ KHÔNG dùng thẳng (1-frictionKnob): hàm này chạy MỖI SUBSTEP (hạt
 * bị đống ép vào tường thì substep nào cũng d<thr). Nhân thẳng (1-f) mỗi lần gọi ⇒ ma sát THỰC = (1-f)^substeps ⇒ đổi
 * substeps (tham số SỐ HỌC chống tunneling) lại đổi luôn MA SÁT TƯỜNG (tính chất VẬT LÝ). Vấp thật: nâng substeps 2->8
 * làm friction 0.05 nhảy từ 10%/frame lên 34%/frame ⇒ hạt DÍNH mép khung tranh thành hàng thẳng.
 */
function reflectVel(v    , nLocalX        , nLocalY        , p                 )       {
  xformDir(p.sdf.localToWorld, nLocalX, nLocalY, _tmp);
  normalizeSafe(_tmp);
  let vn = v.x * _tmp.x + v.y * _tmp.y;
  const vtx = v.x - vn * _tmp.x;                 // thành phần tiếp tuyến
  const vty = v.y - vn * _tmp.y;
  if (vn < 0) vn = -p.restitution * vn;          // đi VÀO tường -> nảy ra (restitution 0 => triệt)
  v.x = vtx * p.frictionKeep + vn * _tmp.x;
  v.y = vty * p.frictionKeep + vn * _tmp.y;
}

/**
 * Đưa hạt về geometry-local, giải va chạm tường (inner/outer stadium + segments funnel/chute/khung) + belt
 * (servo/one-way), rồi đưa pos về world. Velocity GIỮ world suốt.
 * `pPrev` = pos ĐẦU substep (world) = mốc CCD: tường chỉ test điểm CUỐI thì hạt nhanh (v·sdt > độ dày dải tường) nhảy
 * TRỌN dải trong 1 nhịp -> bắt hụt -> thoát vĩnh viễn (Bug 2).
 */
function resolveContainment(pos    , vel    , sdt        , pPrev    , p                 )       {
  const sdf = p.sdf;
  xformPoint(sdf.worldToLocal, pos.x, pos.y, _lp);
  xformPoint(sdf.worldToLocal, pPrev.x, pPrev.y, _lpPrev);

  // Toán tường = sdfWalls (DÙNG CHUNG với vòng contact — 1 bản CCD duy nhất, không trôi lệch). Ở ĐÂY có velocity nên
  // clamp xong thì phản xạ qua normal trả về; vòng contact thì bỏ normal (position-only).
  if (clampInner(_lp, sdf, _n)) reflectVel(vel, _n.x, _n.y, p);
  if (clampOuter(_lp, _lpPrev, sdf, _n)) reflectVel(vel, _n.x, _n.y, p);

  // VÒNG SEGMENT — 2 đường. Grid TẮT = quét trọn nguyên si. Grid BẬT: gom ứng viên theo AABB CỦA ĐOẠN QUÉT
  // lpPrev->lp (KHÔNG phải ball quanh 1 điểm như vòng contact — bước ở đây tới ~4.4 bán kính và clampSegment chạy CCD
  // trên trọn đoạn).
  const useGrid = p.wgiEnabled !== 0 && p.wallGrid.enabled !== 0 && p.wallGrid.maskValid !== 0;
  if (!useGrid) {
    for (let s = 0; s < sdf.segmentCount; s++) {
      if (clampSegment(p.segments, s, _lp, _lpPrev, sdf, _n)) reflectVel(vel, _n.x, _n.y, p);
    }
  } else {
    const lpInX = _lp.x, lpInY = _lp.y;          // mốc TRƯỚC vòng segment — để dựng lại nguyên trạng khi fallback
    const vInX = vel.x, vInY = vel.y;
    let done = false;
    if (wallMaskForSweep(p.wallGrid, p.wallCellMask, _lpPrev, _lp.x, _lp.y, _mask)) {
      let ok = true;
      let s        ;
      while ((s = popLowestSegment(_mask)) >= 0) {   // bóc bit thấp nhất -> index TĂNG DẦN, mỗi segment 1 lần
        if (!clampSegment(p.segments, s, _lp, _lpPrev, sdf, _n)) continue;
        reflectVel(vel, _n.x, _n.y, p);
        if (_lp.x < _mask.rMinX || _lp.y < _mask.rMinY || _lp.x > _mask.rMaxX || _lp.y > _mask.rMaxY) {
          ok = false; break;                          // ra khỏi vùng phủ -> làm lại cho chắc
        }
      }
      if (ok) done = true;
    }
    if (!done) {                                      // FALLBACK: dựng lại trạng thái vào vòng rồi quét trọn
      _lp.x = lpInX; _lp.y = lpInY;
      vel.x = vInX; vel.y = vInY;
      for (let s = 0; s < sdf.segmentCount; s++) {
        if (clampSegment(p.segments, s, _lp, _lpPrev, sdf, _n)) reflectVel(vel, _n.x, _n.y, p);
      }
    }
  }

  // Cửa SDF trượt chặn khe entry khi belt-full.
  if (p.hasDoor !== 0 && clampSegment(p.door, 0, _lp, _lpPrev, sdf, _n, sdf.doorThr)) reflectVel(vel, _n.x, _n.y, p);

  // Belt vortex CCW: chỉ hạt đã trong bbox ring stadium.
  // TRẦN theo DẤU CHÂN MIỆNG PHỄU: trong |lp.x|<=wallX khi cửa ĐÓNG, trần hạ xuống doorY (gapBeltTopY) -> lớp crest
  // DƯỚI miệng phễu KHÔNG nhận vortex nữa -> đứng yên (bên nguồn còn để sleep ăn; bản này KHÔNG có sleep, hạt chỉ
  // hết bị khuấy). Cửa VẬT LÝ vẫn chỉ rộng gapHalf; đây là vùng
  // HẠ-TRẦN vortex, phải rộng bằng đống nên dùng wallX (gapHalf hụt bề ngang -> vai đống vẫn vortex -> churn).
  const beltTopHere = Math.abs(_lp.x) <= sdf.wallX ? p.gapBeltTopY : sdf.beltTopY;
  if (Math.abs(_lp.x) <= sdf.beltHalfX && _lp.y <= beltTopHere && _lp.y >= -sdf.beltTopY) {
    const spineX = _lp.x < -sdf.halfBody ? -sdf.halfBody : (_lp.x > sdf.halfBody ? sdf.halfBody : _lp.x);
    const radialX = _lp.x - spineX;
    const radialY = _lp.y;
    const rl = Math.sqrt(radialX * radialX + radialY * radialY);
    if (rl > 1e-5) {
      // Tangent CCW: cross(+Z, radial) = (-ry, rx) (khớp ForceZone.Vortex dương = CCW của Obi).
      const tanLocalX = -radialY / rl, tanLocalY = radialX / rl;
      xformDir(sdf.localToWorld, tanLocalX, tanLocalY, _tmp);
      normalizeSafe(_tmp);
      const tanWorldX = _tmp.x, tanWorldY = _tmp.y;

      // 2-BỘ SERVO: discriminator = tanWorld.y. Nửa ĐANG GÁNH hạt LÊN dùng bộ *Up (servo mạnh + target CAO -> launch
      // qua crest ballistic); nửa cua XUỐNG dùng bộ thường (trọng lực + top-release). Blend mượt qua crest.
      const upW = smoothstep(-BELT_UP_BLEND_BAND, BELT_UP_BLEND_BAND, tanWorldY);
      const beltSpeedE = lerp(p.beltSpeed, p.beltSpeedUp, upW);
      const beltCouplingE = lerp(p.beltCoupling, p.beltCouplingUp, upW);
      const beltRadialDampingE = lerp(p.beltRadialDamping, p.beltRadialDampingUp, upW);
      const beltTopReleaseE = lerp(p.beltTopRelease, p.beltTopReleaseUp, upW);
      const beltTopReleaseStartE = lerp(p.beltTopReleaseStart, p.beltTopReleaseStartUp, upW);
      const beltTopTangentDampE = lerp(p.beltTopTangentDamp, p.beltTopTangentDampUp, upW);

      // VÙNG THẢ ĐỈNH: "thả" belt dần theo ĐỘ CAO trong rãnh trên để trọng lực hắt hạt rơi (projectile) như băng
      // chuyền thật, thay vì servo tiếp tuyến lùa hạt NGANG qua đỉnh. beltTopRelease=0 = bit-identical hành vi cũ.
      const yStart = lerp(sdf.rIn, 0, beltTopReleaseStartE);
      const tTop = saturate((_lp.y - yStart) / Math.max(sdf.rOut - yStart, 1e-5));
      const driveScale = 1 - beltTopReleaseE * tTop;

      // BELT SERVO 1-CHIỀU: kéo THÀNH PHẦN TIẾP TUYẾN của vận tốc VỀ beltSpeed, CHỈ khi hạt CHẬM hơn belt
      // (deficit>0) -> không ứ đọng khúc lên. Khi hạt NHANH hơn belt (đang rơi ở cua xuống) -> k=0 THÔI PHANH, để
      // trọng lực + quán tính chi phối cú rơi TỰ NHIÊN. ×sdt: bất biến substeps.
      const vTan = vel.x * tanWorldX + vel.y * tanWorldY;
      const deficit = beltSpeedE - vTan;
      const k = deficit > 0 ? beltCouplingE : 0;
      vel.x += tanWorldX * deficit * k * driveScale * sdt;
      vel.y += tanWorldY * deficit * k * driveScale * sdt;

      // (B) DAMPING TIẾP TUYẾN VÙNG ĐỈNH: bào dần tốc độ DỌC belt trong vùng thả để hạt TRÚT phương NGANG và rơi
      // THẲNG đứng. Ngược hẳn radial damping (cái triệt hướng-tâm ⇒ ép vận tốc thành tiếp tuyến = ôm tường CONG).
      if (beltTopTangentDampE > 0 && tTop > 0) {
        const vTanNow = vel.x * tanWorldX + vel.y * tanWorldY;
        const f = saturate(beltTopTangentDampE * tTop * sdt);
        vel.x -= vTanNow * f * tanWorldX;
        vel.y -= vTanNow * f * tanWorldY;
      }

      // HÃM RADIAL — dập jitter 'nảy liên tục' trong belt. Vortex cấp lực THUẦN TIẾP TUYẾN, KHÔNG có lực hướng tâm ⇒
      // hạt bay THẲNG theo quán tính, văng ra tường ngoài, clampOuter snap về, vortex lại đẩy ra = BUZZ radial.
      //
      // ⚠ LOẠI TRỪ CỘT CỬA ENTRY (cùng test với clampOuter). Bbox belt trùm cả cửa vào đỉnh ring, mà TẠI ĐÓ
      // spine=(lx,0) và hạt ở ly≈rOut ⇒ 'radial' trỏ THẲNG LÊN ⇒ hãm radial = HÃM TRỌNG LỰC: hạt không rơi vào belt
      // được, đứng lại xếp thành HÀNG dọc mép ring.
      const inEntryGap = _lp.y > 0 && Math.abs(_lp.x) <= sdf.gapHalf;
      if (beltRadialDampingE > 0 && !inEntryGap) {
        xformDir(sdf.localToWorld, radialX / rl, radialY / rl, _tmp);
        normalizeSafe(_tmp);
        const vr = vel.x * _tmp.x + vel.y * _tmp.y;
        const f = saturate(beltRadialDampingE * sdt) * driveScale;
        vel.x -= vr * f * _tmp.x;
        vel.y -= vr * f * _tmp.y;
      }
    }
  }

  // One-way: chặn hạt trong ring PHỌT NGƯỢC ra cửa entry (gap đỉnh). Hạt ở cột gap, quanh mép entry, đang đi LÊN ->
  // giết vận tốc lên (rơi VÀO được, trồi RA không).
  if (p.enforceOneWay !== 0 && Math.abs(_lp.x) <= sdf.gapHalf && _lp.y > 0 && _lp.y < sdf.rOut + 3 * sdf.radiusLocal) {
    xformDir(sdf.localToWorld, 0, 1, _tmp);
    normalizeSafe(_tmp);
    const vu = vel.x * _tmp.x + vel.y * _tmp.y;
    if (vu > 0) { vel.x -= vu * _tmp.x; vel.y -= vu * _tmp.y; }
  }

  xformPoint(sdf.localToWorld, _lp.x, _lp.y, pos);
}

/**
 * 1 step integrate cho [0..count). SoA: positions/velocities/posPredicted stride 2; ghost là Uint8Array.
 *
 * KHÔNG có nhánh "hạt ngủ bỏ integrate": sleep đã gỡ khỏi solver (2026-08-24), MỌI hạt đều integrate mỗi step và
 * posPredicted luôn = pos cuối integrate. (Nguồn Unity có nhánh asleep -> ghi posPredicted=pos; bản này không cần.)
 */
function integrate(positions              , velocities              , posPredicted              ,
                          ghost            , ghostReleaseY              ,
                          count        , p                 , rest            )       {   // LETITDROP: rest
  const steps = Math.max(1, p.substeps);
  const sdt = p.dt / steps;

  for (let i = 0; i < count; i++) {
    const i2 = i * 2;
    if (rest[i] !== 0) { posPredicted[i2] = positions[i2]; posPredicted[i2 + 1] = positions[i2 + 1]; continue; }   // LETITDROP
    _p.x = positions[i2]; _p.y = positions[i2 + 1];
    _v.x = velocities[i2]; _v.y = velocities[i2 + 1];
    let ghosting = ghost[i] !== 0;        // (Booster blast) đang xuyên tranh -> bỏ occupancy trong vòng substep
    // CHẨN ĐOÁN theo TỪNG hạt: xoá về 0 = "chưa gọi resolveOccupancy lần nào trong step này". Phân biệt được
    // "không ai đẩy" với "có đẩy mà vô hiệu" — hai bug khác hẳn nhau mà biến toàn cục không tách nổi.
    if (occEjectDiag.on) occEjectDiag.code = 0;
    const releaseY = ghostReleaseY[i];

    // SUBSTEP: chia dt/N, mỗi bước tích pos NGẮN rồi resolve NGAY. Chống tunneling — hạt rơi nhanh không nhảy qua
    // tường mỏng trong 1 nhịp.
    for (let s = 0; s < steps; s++) {
      // semi-implicit: cập nhật v TRƯỚC rồi tích pos (ổn định hơn Euler thường).
      // ⛔ ĐỪNG kẹp v.y ở đây để chữa "hạt chen vào giữa đụn" (knob maxFallSpeed, nguồn XOÁ 2026-08-04): kẹp vận tốc
      // = hạ tốc rơi thật = đổi cảm giác gravity. Lever đúng ở tầng CONTACT (intruderBias).
      _v.x += p.gravityX * sdt;
      _v.y += p.gravityY * sdt;
      _pPrev.x = _p.x; _pPrev.y = _p.y;   // mốc PREVENT-ENTRY: pos đầu substep
      _p.x += _v.x * sdt;
      _p.y += _v.y * sdt;
      if (p.hasSdf !== 0) resolveContainment(_p, _v, sdt, _pPrev, p);
      // NHẢ ghost NGAY trong substep vừa vượt mốc -> hạt ăn occupancy từ chính substep đó, không rơi lố thêm 1 nhịp.
      if (ghosting && _p.y <= releaseY) ghosting = false;
      if (p.hasOcc !== 0 && !ghosting) {
        // prevent-entry tranh (world): DDA chặn hạt ở mặt biên trước khi lọt vào ô occupied + surface-slide.
        sweepBlocked(_p, _v, _pPrev, p.occ, p.occSnapshot, p.occSnapshotRaw, p.occNormals,
                     sdt, p.gravityX, p.gravityY, p.occSlip);
        // (R2) shed hạt đọng mép tranh: creep VỊ TRÍ. Kênh RIÊNG (không đụng v) vì cap eject kẹp drive-trượt qua
        // kênh vận tốc. creepSpeed<=0 -> no-op (default TẮT).
        creepDownhill(_p, p.occ, p.occSnapshot, p.occSnapshotRaw, sdt, p.gravityX, p.gravityY);
      }
    }

    if (occEjectDiag.on && occEjectDiag.perGrainCode !== null && i < occEjectDiag.perGrainCode.length) {
      occEjectDiag.perGrainCode[i] = occEjectDiag.code;
      occEjectDiag.perGrainStep [i] = occEjectDiag.step;
      occEjectDiag.perGrainPushX [i] = occEjectDiag.pushX;
      occEjectDiag.perGrainPushY [i] = occEjectDiag.pushY;
    }

    positions[i2] = _p.x; positions[i2 + 1] = _p.y;
    velocities[i2] = _v.x; velocities[i2 + 1] = _v.y;
    if (ghost[i] !== 0 && !ghosting) ghost[i] = 0;   // chỉ ghi khi ĐỔI -> hạt thường không đụng mảng

    posPredicted[i2] = _p.x;                         // mốc để finalize suy velocity feedback từ dịch chuyển contact
    posPredicted[i2 + 1] = _p.y;
  }
}

// --- escape-guard (net cuối) ------------------------------------------------------------------------------------------

/** Mã BĂNG mà escapeGuard bắt được hạt escape — khớp 1-1 với chuỗi băng của isEscaped. */
const BAND_NONE = 0;
const BAND_CONVEYOR = 1;
const BAND_CHUTE = 2;
const BAND_FUNNEL = 3;
const BAND_FRAME = 4;        // <- Bug 1-F2 (contact-push tống hạt xuyên khung tranh)
const BAND_ABOVE_FRAME = 5;
const BAND_NAN = 6;
const BAND_COUNT = 7;

/**
 * Nửa bề ngang hành lang tại ly, nội suy tuyến tính đường tâm tường xiên trên băng [y0..y1] (h0->h1) = ĐÚNG segment
 * gốc TRƯỚC fillet -> ở góc bo hành lang rộng hơn tường thật một chút = thiên về KHÔNG flag oan (guard là net cuối).
 */
function corridorHalf(ly        , y0        , y1        , h0        , h1        )         {
  const dy = y1 - y0;
  if (dy <= 1e-6) return Math.max(h0, h1);   // băng thoái hoá (bộ phận tắt) — lấy rộng hơn cho an toàn
  return lerp(h0, h1, saturate((ly - y0) / dy));
}

/** Băng mà hạt escape rơi vào; BAND_NONE = chưa escape. */

const _esc               = { escaped: false, band: BAND_NONE };

/**
 * Hạt (GEOMETRY-LOCAL) đã ra NGOÀI lòng rig chưa — dispatch 4 BĂNG theo ly, mỗi băng lấy giới hạn của ĐÚNG bộ phận
 * bao quanh nó. Băng của bộ phận TẮT tự thoái hoá cao 0 nên chuỗi if bỏ qua, khỏi cờ riêng.
 *
 * VÌ SAO test HÀNH LANG chứ không "hạt nằm trong dải collider thì bắt": dải collider CHÍNH LÀ chỗ hạt hợp lệ sống —
 * clampSegment cho hạt nghỉ tại ĐÚNG d=thr. Tường đẩy ra phía GẦN NHẤT (2 phía) ⇒ chỉ có 2 trạng thái nghỉ, ĐỐI XỨNG
 * qua đường tâm: hạt hợp lệ ở corridorHalf-thr, hạt ĐÃ xuyên bị chính clampSegment ghim ở corridorHalf+thr. Nên ngưỡng
 * đặt ở ĐƯỜNG TÂM tường là tách được 2 trạng thái đó với biên thr đều 2 bên — và m suy từ thr nên tune hình học là
 * margin tự ăn theo, KHÔNG cần knob.
 */
function isEscaped(lp    , sdf               , out              )               {
  const m = 0.5 * thrOf(sdf);   // nửa biên nghỉ: hạt hợp lệ phải đi 1.5×thr mới bị flag oan, hạt xuyên bị ghim ở thr
  const ax = Math.abs(lp.x);

  if (lp.y <= sdf.rOut) {       // BĂNG 1 — CONVEYOR (stadium ring), gồm cả đáy
    out.band = BAND_CONVEYOR;
    const cx = lp.x < -sdf.halfBody ? -sdf.halfBody : (lp.x > sdf.halfBody ? sdf.halfBody : lp.x);
    const d = Math.hypot(lp.x - cx, lp.y);
    out.escaped = d > sdf.rOut + m      // xuyên vành NGOÀI (gồm "lọt đáy": ly<-rOut ⇒ d>rOut)
               || d < sdf.rIn - m;      // lọt LÕI ĐẶC inner-hole
    return out;
  }
  if (lp.y <= sdf.chuteTopY) {  // BĂNG 2 — CHUTE: tường xiên gapHalf(đáy) -> chuteInHalf(nóc)
    out.band = BAND_CHUTE;
    out.escaped = ax > corridorHalf(lp.y, sdf.rOut, sdf.chuteTopY, sdf.gapHalf, sdf.chuteInHalf) + m;
    return out;
  }
  if (lp.y <= sdf.funnelTopY) { // BĂNG 3 — CẠNH CHÉO PHỄU: chuteInHalf -> wallX
    out.band = BAND_FUNNEL;
    out.escaped = ax > corridorHalf(lp.y, sdf.chuteTopY, sdf.funnelTopY, sdf.chuteInHalf, sdf.wallX) + m;
    return out;
  }
  if (lp.y <= sdf.wallTop + m) { // BĂNG 4 — KHUNG TRANH: 2 tường DỌC tại ±wallX
    out.band = BAND_FRAME;
    out.escaped = ax > sdf.wallX + m;
    return out;
  }
  // TRÊN nóc khung: có nóc -> hạt trên đó đã xuyên nóc. Không có nóc -> hở lên vùng TRANH, hạt emit rơi xuống là HỢP
  // LỆ ⇒ KHÔNG chặn ly được (điểm mù CỐ Ý), chỉ còn net ngang thô.
  out.band = BAND_ABOVE_FRAME;
  out.escaped = sdf.hasTopWall !== 0 ? true : ax > sdf.bboxHalfX + m;
  return out;
}

/**
 * Unity.Mathematics.Random — xorshift32.
 * ⚠ GIẢ ĐỊNH: Unity.Mathematics KHÔNG có trong IR (là package ngoài project), nên hằng số/thứ tự ở đây tái dựng theo
 * ngữ nghĩa đã biết của `Random(uint seed)` + `NextFloat()`. Chỉ chi phối JITTER x lúc respawn (chống chồng chất tại
 * 1 điểm) — KHÔNG chi phối hành vi tổng. Đánh dấu để P6 xác nhận nếu parity lệch ở nhánh escape.
 */
class XorShift32 {
          state        ;
  constructor(seed        ) {
    this.state = seed >>> 0;
    this.nextState();
  }
  nextState()         {
    let x = this.state;
    const t = x;
    x ^= (x << 13) >>> 0;
    x = x >>> 0;
    x ^= x >>> 17;
    x ^= (x << 5) >>> 0;
    this.state = x >>> 0;
    return t >>> 0;
  }
  /** NextFloat() ∈ [0,1) qua mantissa-inject, rồi map về [min,max). */
  nextFloat(min        , max        )         {
    const bits = (0x3f800000 | (this.nextState() >>> 9)) >>> 0;
    const f = new Float32Array(new Uint32Array([bits]).buffer)[0] - 1;
    return f * (max - min) + min;
  }
}

/**
 * NET CUỐI: hạt TUNNELING ra ngoài rig (contact-push đẩy qua tường SDF quá band clampOuter -> frame sau bắt hụt ->
 * thoát VĨNH VIỄN) bị GIẬT về miệng phễu + zero-vel, GIỮ colorId/carried -> COUNTER-NEUTRAL (LiveCount không tụt,
 * màu/pixel bảo toàn — level không kẹt vì mất cát).
 * Chạy SAU finalize, TRƯỚC killBelowY -> hạt lọt đáy tái tuần hoàn thay vì bị kill.
 * `bandCounts` (tuỳ chọn, độ dài BAND_COUNT) = đếm theo băng cho diag; chỉ băng FRAME mới LÀ Bug 1-F2.
 * Trả về số hạt bị giật về.
 */
function escapeGuard(positions              , velocities              ,
                            count        , sdf               , bandCounts             )         {
  let respawned = 0;
  for (let i = 0; i < count; i++) {
    const i2 = i * 2;
    const px = positions[i2], py = positions[i2 + 1];
    const finite = Number.isFinite(px) && Number.isFinite(py);
    let escaped = !finite;
    let band = BAND_NAN;
    if (finite) {
      xformPoint(sdf.worldToLocal, px, py, _lp);
      isEscaped(_lp, sdf, _esc);
      escaped = _esc.escaped;
      band = _esc.band;
    }
    if (!escaped) continue;
    if (bandCounts) bandCounts[band]++;

    // Teleport về miệng phễu (local) + jitter x chống chồng chất tại 1 điểm (seed theo i).
    const rng = new XorShift32(i + 1);
    const jitter = rng.nextFloat(-1, 1) * sdf.radiusLocal * 2;
    xformPoint(sdf.localToWorld, sdf.respawnLocalX + jitter, sdf.respawnLocalY, _tmp);
    positions[i2] = _tmp.x;
    positions[i2 + 1] = _tmp.y;
    velocities[i2] = 0;
    velocities[i2 + 1] = 0;     // KHÔNG đụng colorId/carried -> counter-neutral
    respawned++;
  }
  return respawned;
}
return { integrate, BAND_NONE, BAND_CONVEYOR, BAND_CHUTE, BAND_FUNNEL, BAND_FRAME, BAND_ABOVE_FRAME, BAND_NAN, BAND_COUNT, isEscaped, escapeGuard };
})();

/* ==== solver/ccd.ts ==== */
M["solver/ccd"] = (function () {
// PORT Mode A — nguồn: ir/code/!_Game_SDK/SandFlow/Flow/Grain/GrainGrainCcd.cs (162).
//
// J2.5 — CONTINUOUS collision HẠT-HẠT, POSITION-ONLY. Chạy GIỮA build neighbor grid (J2) và vòng contact (J3).
//
// TRIỆU CHỨNG nó chữa: hạt rơi nhanh (emitSpeed 20 + gravity 50) bước 0.02·v có thể VƯỢT TRỌN 1 hạt trong đụn
// (tunnel cần bước > 2·rsum ≈ 0.48) => hạ cánh vào GIỮA đụn thay vì trên MẶT. Vòng contact test 1 ĐIỂM tại pos SAU
// integrate nên mù với ca này; tường SDF + occupancy tranh CÓ sweep pPrev->p, contact hạt-hạt thì KHÔNG.
//
// CÁCH: quét đoạn a = posPrev[i] (đầu step) -> b = positions[i] (sau integrate) trong hệ TƯƠNG ĐỐI với hạt cản j,
// tìm hạt j chắn đường, KẸP positions[i] về ĐIỂM CHẠM ĐẦU TIÊN. KHÔNG đụng velocities — phần hãm rơi ra TỰ NHIÊN ở
// finalize (kẹp về tMin làm |corr| TO HẲN => kill hết bị cap bó => dừng inelastic tại mặt).
//
// LỆCH SO VỚI NGUỒN (có chủ ý):
// - CHỈ port đường LƯỚI ROW-MAJOR (useGrid=1). Đường hashmap của nguồn KHÔNG port: chính nguồn ghi hashmap ĐẾM ĐÔI
//   (2/9 ô đụng math.hash) và lưới row-major là bản thay thế — port cả 2 là chở theo 1 đường đã bị khai tử.
// - IJobParallelFor -> vòng `for`. An toàn hơn nguồn: nguồn phải cấm đọc positions[j] vì race (job ghi positions[i]
//   song song); ở đây tuần tự nên không có race — NHƯNG vẫn đọc posPrev[j]/velocities[j] ĐÚNG như nguồn, vì đổi sang
//   positions[j] sẽ đổi KẾT QUẢ (hạt đã bị kẹp trước đó trong cùng vòng).

const { rowSpan } = M["solver/neighborGrid"];

/** Cờ ĐO per-hạt: 0 = early-out (bước <= gate) · 1 = có quét ô mà không chạm · 2 = có KẸP. */
const CCD_DIAG_EARLY_OUT = 0;
const CCD_DIAG_SWEPT = 1;
const CCD_DIAG_CLAMPED = 2;

                                                                                                                  
                                                                                               

                                                                                                  
                                                                                                         

                                                                              

const _span       = { begin: 0, end: 0 };

/**
 * Quét CCD cho [0..count). Chỉ ĐỌC posPrev/velocities/radii, chỉ GHI positions (và `diag` nếu truyền).
 * `grid` + `cellStart` + `entryIdx` = kết quả buildNeighborGrid của CHÍNH step này.
 */
function grainGrainCcd(positions              , posPrev              , velocities              ,
                              radii              , count        ,
                              grid               , cellStart            , entryIdx            ,
                              p           , diag                        , rest            )       {   // LETITDROP: rest
  const dt = p.dt;
  const ring = grid.ring;
  const cell = grid.cellSize;

  for (let i = 0; i < count; i++) {
    if (rest[i] !== 0) continue;                // LETITDROP
    if (diag) diag[i] = CCD_DIAG_EARLY_OUT;     // ghi TRƯỚC mọi early-out
    const i2 = i * 2;
    const ax = posPrev[i2], ay = posPrev[i2 + 1];
    const bx = positions[i2], by = positions[i2 + 1];
    const dix = bx - ax, diy = by - ay;         // dịch chuyển THẬT của i trong step (dùng cho kẹp vị trí)
    const ddi = dix * dix + diy * diy;
    const ri = radii[i];
    const gate = p.ccdGate * ri;
    if (ddi <= gate * gate) continue;           // bước quá ngắn để tunnel -> bỏ
    if (diag) diag[i] = CCD_DIAG_SWEPT;         // vượt gate = hạt PHẢI trả tiền quét ô
    const viStepX = velocities[i2] * dt;        // dịch chuyển ước lượng của i theo v (cho hệ TƯƠNG ĐỐI)
    const viStepY = velocities[i2 + 1] * dt;

    // Ô lưới đoạn a->b có thể chạm hạt cản = AABB của {ca, cb} NỚI ±ring ô. Ô lưới MỊN (2r/subdiv) nên phải nới
    // ±grid.ring — nới ±1 chỉ phủ 1 ô mịn = 2r/m < R, sẽ SÓT hạt cản. Mỗi hàng là 1 DẢI LIÊN TỤC -> 1 span/hàng.
    const cax = Math.floor(ax / cell), cay = Math.floor(ay / cell);
    const cbx = Math.floor(bx / cell), cby = Math.floor(by / cell);
    const gloX = Math.min(cax, cbx) - ring, gloY = Math.min(cay, cby) - ring;
    const ghiX = Math.max(cax, cbx) + ring, ghiY = Math.max(cay, cby) + ring;

    let tMin = 1;                               // 1 = không chạm; <1 = kẹp về điểm chạm đầu tiên
    for (let cy = gloY; cy <= ghiY; cy++) {
      if (!rowSpan(grid, cellStart, cy, gloX, ghiX, _span)) continue;
      for (let e = _span.begin; e < _span.end; e++) {
        const j = entryIdx[e];
        if (j === i) continue;
        // --- TestCandidate: sớm nhất mà VỊ TRÍ TƯƠNG ĐỐI (i so với j) cắt đĩa R = ri + rj ---
        const j2 = j * 2;
        const mx = ax - posPrev[j2];            // vị trí TƯƠNG ĐỐI đầu step
        const my = ay - posPrev[j2 + 1];
        const relX = viStepX - velocities[j2] * dt;    // dịch chuyển TƯƠNG ĐỐI/step (khử co-moving)
        const relY = viStepY - velocities[j2 + 1] * dt;
        const aa = relX * relX + relY * relY;
        // GATE VẬN TỐC TƯƠNG ĐỐI — chỗ chữa "rơi cực chậm" THẬT SỰ. Cột cát rơi là đám hạt CHẠM NHAU (cc≈0);
        // tunneler thì đâm 1 hạt gần TĨNH bằng vận tốc LỚN. Hai ca chỉ khác nhau ở |rel|:
        //   · cột co-moving: v_i≈v_j -> |rel| bé -> BỎ (nếu không: t≈0 -> kẹp về a -> hạt ĐỨNG YÊN mỗi step);
        //   · faller vs mặt đụn tĩnh: v_j≈0 -> |rel|≈|v_i·dt| LỚN -> giữ lại -> kẹp ở mặt (đúng mục tiêu).
        // |rel| bé KHÔNG THỂ tunnel -> BỎ là an toàn, không sót tunneler thật.
        const relGate = p.ccdGate * ri;
        if (aa <= relGate * relGate) continue;
        const rsum = ri + p.uniformRadius;
        const cc = mx * mx + my * my - rsum * rsum;
        if (cc <= 0) continue;                  // đã chồng SẴN từ đầu step -> vòng contact gỡ
        const bb = mx * relX + my * relY;       // = B/2 (hệ tương đối)
        if (bb >= 0) continue;                  // đang RỜI XA nhau (tương đối)
        const disc = bb * bb - aa * cc;         // (B/2)² - A·C
        if (disc < 0) continue;                 // trượt qua, không cắt
        const t = (-bb - Math.sqrt(disc)) / aa; // nghiệm NHỎ NHẤT = điểm VÀO
        if (t < tMin) tMin = t;                 // t>=1 (chạm ngoài step) không hạ tMin=1 -> tự bỏ
      }
    }
    if (tMin >= 1) continue;                    // không chạm ai trong step -> để nguyên

    // TRẦN QUÃNG LÙI: quãng lùi = (1-tMin)·|d|. Hạt rơi nhanh |d| ≈ 3 bán kính => lùi TRỌN về điểm chạm là đâm NGƯỢC
    // vào hạt theo sau (nó KHÔNG bị kẹp: cặp co-moving) => bơm overlap đúng bằng quãng lùi => vòng contact gỡ = đội
    // hạt trên lên = "NẢY".
    if (p.ccdMaxPull > 0) {
      const tFloor = 1 - p.ccdMaxPull * ri / Math.sqrt(ddi);   // ddi > gate² > 0 -> không chia 0
      if (tMin < tFloor) tMin = tFloor;                        // trần >= |d| -> tFloor <= 0 < tMin -> lùi trọn
    }
    positions[i2] = ax + tMin * dix;            // kẹp theo dịch chuyển THẬT của i
    positions[i2 + 1] = ay + tMin * diy;
    if (diag) diag[i] = CCD_DIAG_CLAMPED;
  }
}
return { CCD_DIAG_EARLY_OUT, CCD_DIAG_SWEPT, CCD_DIAG_CLAMPED, grainGrainCcd };
})();

/* ==== solver/contact.ts ==== */
M["solver/contact"] = (function () {
// PORT Mode A — nguồn: ir/code/!_Game_SDK/SandFlow/Flow/Grain/GrainContactJobs.cs (876).
//
// Contact hạt-hạt: PBD/DEM Jacobi để cát XẾP ĐỐNG. Chuỗi 1 step (nguồn giữ ĐÚNG 1 Complete()/FixedUpdate):
//   copyPos -> integrate(J1) -> buildGrid(J2) -> ccd(J2.5) -> [accumulate(J3a) -> apply(J3b)]×K
//   -> copyVel -> posFriction -> finalize(J4) -> escapeGuard
//
// Model HYBRID DEM: GIỮ velocity tường minh + SDF + belt của integrate. Contact = đẩy VỊ TRÍ (Jacobi), rồi finalize
// HÃM INELASTIC (giết phần vận tốc đâm vào đống) -> cát NẶNG, KHÔNG bật lại. Không cần Verlet/prevPos.
//
// LỆCH SO VỚI NGUỒN (có chủ ý):
// - CHỈ port đường LƯỚI ROW-MAJOR (useGrid=1); đường hashmap bỏ (nguồn ghi rõ hashmap ĐẾM ĐÔI — xem README).
// - BỎ toàn bộ giàn ĐO/PROBE: diagCand/diagContact/diagPen*/diagClamp/localityProbe/usePacked + 3 job pack
//   (GrainNeighborPack*). Chúng là công cụ đo hiệu năng của Burst (cache locality, gather ngẫu nhiên) — nguồn tự
//   chứng minh chúng BIT-IDENTICAL với đường sống, và bài toán chúng phục vụ không tồn tại trong JS. Kết quả sim
//   KHÔNG đổi. (Nếu sau này cần đo lại: chúng ở nhánh `usePacked`/`diagOn` của file nguồn.)
// - IJobParallelFor -> vòng `for`. Jacobi vẫn ĐÚNG vì mỗi Execute(i) chỉ ghi index i và đọc mảng KHÁC (delta ghi ở
//   J3a, positions ghi ở J3b) — thứ tự duyệt không đổi kết quả.
//
// ⛔ 4 LEVER ĐÃ BỊ NGUỒN BÁC — ĐỪNG DỰNG LẠI (mỗi cái đều tốn 1 vòng play-test):
//   · cap mẫu số relax (`relaxCap`): `dN` là TỔNG VECTOR từ ~18 hàng xóm ĐỐI NHAU nên tự khử (|dN| ~ 1/6 pen) =>
//     mọi núm VÔ HƯỚNG trên dN (mẫu số · stiffness · maxPush) KHÔNG đụng được mật độ;
//   · `maxFallSpeed` kẹp |v.y| khi rơi: hạ TỐC RƠI THẬT = đổi cảm giác gravity. Lever đúng là intruderBias (tầng
//     contact), không phải tầng vận tốc;
//   · friction tầng VỊ TRÍ mà KHÔNG ghi ngược vào v: kéo p mà v không biết = DÂY CHUN, càng khoẻ càng rung;
//   · proxy tải `corrN` (cộng dồn dN qua K vòng): cùng bẫy "cộng vector tự khử" — μ gấp 3 mà hành vi y nguyên.

const { clampWorld, clampWorldGrid } = M["solver/sdfWalls"];
const { rowSpan } = M["solver/neighborGrid"];
const { sweepBlocked } = M["solver/occupancy"];

const _span       = { begin: 0, end: 0 };
const _p     = { x: 0, y: 0 };
const _v     = { x: 0, y: 0 };
const _pPrev     = { x: 0, y: 0 };

/** Băm 2 int -> uint (Unity math.hash(int2)) — chỉ dùng cho hướng tách cặp TRÙNG TÂM, không dùng làm khoá ô. */
function hashInt2(a        , b        )         {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b)) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  return h >>> 0;
}

// --- J3a: accumulate ------------------------------------------------------------------------------------------------

                                                               
                                                                                                         
                                                                                           
                                                                            

                                                                           

/**
 * |v| của từng hạt, tính 1 LẦN mỗi lượt accumulate (xem ghi chú PERF ngay dưới). Cấp phát lười + chỉ NỚI RỘNG,
 * nên sau lượt đầu vòng step vẫn KHÔNG cấp phát.
 */
let _speed = new Float64Array(0);

/**
 * Jacobi accumulate: query các ô quanh hạt i, neighbor chồng lấn (d < ri+rj) -> cộng correction penetration-share vào
 * delta[i]. Hạt j cũng tự cộng nửa của nó ở lượt j -> đối xứng.
 * ⚠ Test chồng lấn Ở ĐÂY mỗi iter, KHÔNG cache theo cặp: tập chồng lấn đổi giữa các iter (pos dịch mỗi iter).
 *
 * PERF 2026-08-26 — đây là khối ĐẮT NHẤT pipeline (68% của step ở 6000 hạt; đo bằng
 * `ads/sand-drop-jar-fill/tools/belt-probe/perf.js`). 3 sửa dưới đây THUẦN CƠ HỌC và BIT-IDENTICAL — verify bằng
 * `perf-contact.js`: max|Δdelta| = 0.00e+0 trên 6000 hạt ở trạng thái sau 60 step thật:
 *   (a) |v| của neighbor j trước đây tính LẠI cho TỪNG CẶP chồng lấn (`intruderBias=1` nên luôn bật) -> prepass
 *       `_speed[]` 1 lần/hạt. Gần như TOÀN BỘ phần lãi (1.57×) nằm ở đây.
 *   (b) `rsum`/`rsum²` hoist ra khỏi vòng cặp — `radii[i]` là hằng suốt vòng đó.
 *   (c) `rowSpan` inline — bỏ 3 lời gọi + 3 lượt ghi object `_span` mỗi hạt mỗi iter.
 * KHÔNG đổi `Math.hypot` -> `sqrt(x²+y²)`: đo được là KHÔNG nhanh hơn (V8 đã tối ưu) mà mất độ chính xác.
 */
function contactAccumulate(positions              , velocities              , radii              ,
                                  delta              , count        ,
                                  grid               , cellStart            , entryIdx            ,
                                  p                  , rest            )       {   // LETITDROP: rest
  const ring = grid.ring;
  const cell = grid.cellSize;
  // (c) hình học lưới -> biến địa phương, phục vụ rowSpan inline bên dưới.
  const gW = grid.width, gH = grid.height, gMinX = grid.minCellX, gMinY = grid.minCellY;
  const bias = p.intruderBias;

  // (a) prepass |v|. Chỉ chạy khi bias > 0 — bias=0 thì KHÔNG đụng velocities, y hệt bản cũ.
  if (bias > 0) {
    if (_speed.length < count) _speed = new Float64Array(count);
    for (let i = 0; i < count; i++) _speed[i] = Math.hypot(velocities[i * 2], velocities[i * 2 + 1]);
  }

  for (let i = 0; i < count; i++) {
    const i2 = i * 2;
    if (rest[i] !== 0) continue;                      // LETITDROP: hạt đóng băng không bị đẩy
    const pix = positions[i2], piy = positions[i2 + 1];
    // (b) rsum hoist.
    const rsum = radii[i] + p.uniformRadius;
    const rsum2 = rsum * rsum;
    let dNx = 0, dNy = 0;      // tổng đẩy PHÁP TUYẾN vòng này
    let nc = 0;                // số contact — để TRUNG BÌNH (under-relaxation), KHÔNG cộng dồn
    // (INTRUDER-BIAS) hoist — bias=0 thì không đụng velocities
    const spdI = bias > 0 ? _speed[i] : 0;

    const cgx = Math.floor(pix / cell), cgy = Math.floor(piy / cell);
    for (let dy = -ring; dy <= ring; dy++) {
      // Các ô liền nhau của 1 hàng = 1 DẢI LIÊN TỤC -> (2·ring+1) dải thay probe ngẫu nhiên, 0 hash, 0 lọc.
      // (c) rowSpan INLINE — giữ NGUYÊN từng bước kẹp của nó; đổi thứ tự kẹp là đổi tập neighbor.
      const ry = cgy + dy - gMinY;
      if (gW <= 0 || gH <= 0 || ry < 0 || ry >= gH) continue;
      let sa = cgx - ring - gMinX;
      let sb = cgx + ring - gMinX;
      if (sa < 0) sa = 0;
      if (sb >= gW) sb = gW - 1;
      if (sa > sb) continue;
      const rowBase = ry * gW;
      const spanEnd = cellStart[rowBase + sb + 1];
      for (let e = cellStart[rowBase + sa]; e < spanEnd; e++) {
        const j = entryIdx[e];
        if (j === i) continue;
        const j2 = j * 2;
        const diffX = pix - positions[j2];
        const diffY = piy - positions[j2 + 1];
        const dist2 = diffX * diffX + diffY * diffY;
        if (dist2 >= rsum2) continue;                // không chồng -> bỏ qua
        let dirX        , dirY        , pen        ;
        if (dist2 > 1e-8) {
          const dist = Math.sqrt(dist2);
          dirX = diffX / dist; dirY = diffY / dist;
          pen = rsum - dist;
        } else {
          // TRÙNG tâm: guard cũ BỎ QUA -> cặp kẹt chồng CẢ HẠT vĩnh viễn (sinh từ emit cùng điểm). Đẩy tách theo
          // hướng XÁC ĐỊNH ĐỐI XỨNG: hash(min,max) -> góc cố định cho cặp; dấu theo i<j -> 2 lượt tách NGƯỢC chiều.
          const hp = hashInt2(Math.min(i, j), Math.max(i, j));
          const ang = (hp & 8191) * (6.2831853 / 8192);
          const dpx = Math.cos(ang), dpy = Math.sin(ang);
          dirX = i < j ? dpx : -dpx;
          dirY = i < j ? dpy : -dpy;
          pen = rsum;                                 // tách 1 đường kính (maxPush clamp overshoot)
        }
        let share = 0.5;
        // (INTRUDER-BIAS) j THỨC: chia pen theo AI ĐANG ĐỘNG thay vì 50/50 cứng. Hạt rơi đâm vào đụn thì 50/50 đẩy
        // ĐỤN ra đúng bằng lượng đẩy hạt lên => đụn NỞ SANG 2 BÊN, hạt chen vào giữa. TỔNG 2 bên = 1 LUÔN LUÔN
        // (lượt j tính đúng phần bù) => Jacobi vẫn đối xứng, KHÔNG bơm năng lượng — chỉ CHIA LẠI pen, không cộng xung.
        // Dòng chảy đều (belt, cột cát cùng rơi): spdI≈spdJ => 0.5 => hành vi y nguyên.
        if (bias > 0) {
          const denom = spdI + _speed[j];                    // (a) đọc prepass, không tính lại hypot mỗi cặp
          const ratio = denom > 1e-6 ? spdI / denom : 0.5;   // cả 2 gần đứng yên -> giữ 50/50
          share = 0.5 + bias * (ratio - 0.5);
        }
        // LETITDROP: hạt nằm TRÊN gánh phần lớn việc tách (shock propagation) -> đống sâu không bị trọng lượng ép xẹp. Tổng 2 bên vẫn = 1.
        if (p.heightBias) { share += p.heightBias * 0.5 * dirY; share = share < 0 ? 0 : (share > 1 ? 1 : share); }
        if (rest[j] !== 0) share = 1;                 // LETITDROP: j đứng yên hẳn -> i gánh trọn pen
        const k = share * p.stiffness * pen;
        dNx += dirX * k;                              // penetration-share, đẩy i RA khỏi j
        dNy += dirY * k;
        nc++;
      }
    }

    // RELAXATION dial: denom = 1 + softness·(nc-1). softness=0 -> SUM (cứng, hết lún, dễ jitter -> settleDamping bù);
    // softness=1 -> AVERAGE (mềm/ổn định). ⚠ CHIA (không nhân nghịch đảo) — 1/denom rồi nhân cho kết quả float KHÁC.
    if (nc > 0) {
      const denom = 1 + p.softness * (nc - 1);
      dNx /= denom; dNy /= denom;
    }
    const dl = Math.sqrt(dNx * dNx + dNy * dNy);
    if (dl > p.maxPush) {                             // clamp bước đẩy — chống nổ + không vượt tường/nhịp
      const k = p.maxPush / dl;
      dNx *= k; dNy *= k;
    }
    delta[i2] = dNx;
    delta[i2 + 1] = dNy;
  }
}

// --- J3b: apply -----------------------------------------------------------------------------------------------------

                                                                                            

                                                                                             

/**
 * Áp correction (Jacobi apply) + PREVENT-ENTRY sweep MỖI iter.
 *
 * VÌ SAO sweep TẠI ĐÂY chứ không chỉ ở finalize: finalize sweep MỘT đoạn thẳng posPredicted->pos SAU toàn bộ K iter
 * => tổng dịch chuyển K-iter có thể ROUTING QUA KHE tranh (đường thẳng net né được occupied-cell mà từng bước iter
 * thật sự đâm vào) => hụt, hạt lọt vào. Sweep incremental pPrev->pPrev+delta MỖI iter chặn TỪNG bước.
 * POSITION-ONLY: v scratch + slip=0 -> chỉ chặn vị trí, KHÔNG nhiễu velocity-feedback (finalize lo hãm inelastic 1
 * lần trên corr tổng).
 */
function contactApply(positions              , delta              , ghost            ,
                             count        , p             , rest            )       {   // LETITDROP: rest
  for (let i = 0; i < count; i++) {
    if (rest[i] !== 0) continue;                   // LETITDROP
    const i2 = i * 2;
    _pPrev.x = positions[i2];                      // occupancy-clean (sweep iter trước / integrate per-substep)
    _pPrev.y = positions[i2 + 1];
    _p.x = _pPrev.x + delta[i2];
    _p.y = _pPrev.y + delta[i2 + 1];
    if (p.hasOcc !== 0 && ghost[i] === 0) {
      _v.x = 0; _v.y = 0;                          // discard: chỉ clamp vị trí, KHÔNG đụng velocities pool
      sweepBlocked(_p, _v, _pPrev, p.occ, p.occSnapshot, p.occSnapshotRaw, p.occNormals, p.dt, 0, 0, 0);
    }
    // TƯỜNG SDF trong vòng contact. Trước đây vòng này CHỈ sweep occupancy mà KHÔNG kiểm tường ⇒ maxPush×iters
    // (0.15×6 = 0.9 world) vượt hẳn dải tường thr≈0.62 ⇒ riêng contact-push tống hạt xuyên khung tranh trong 1 frame,
    // và CCD của integrate bắt hụt (mốc pPrev của nó = pos SAU contact frame trước = đã ở NGOÀI). Clamp ở ĐÂY thì
    // pPrev = pos TRƯỚC bước đẩy này = còn hợp lệ ⇒ CCD ăn.
    if (p.hasSdf !== 0) {
      if (p.wallGrid.enabled !== 0) {
        clampWorldGrid(_p, _pPrev, p.sdf, p.segments, p.hasDoor, p.door, p.wallCompliance,
                       p.wallGrid, p.wallCellStart, p.wallCellItems);
      } else {
        clampWorld(_p, _pPrev, p.sdf, p.segments, p.hasDoor, p.door, p.wallCompliance);
      }
    }
    positions[i2] = _p.x;
    positions[i2 + 1] = _p.y;
  }
}

// --- snapshot (chống race bên nguồn; ở đây là mốc ĐO, giữ vì semantics phụ thuộc nó) ---------------------------------

/** Snapshot positions ĐẦU step (TRƯỚC integrate) — mốc đo dịch chuyển tiếp tuyến cả frame cho posFriction. */
function copyPos(positions              , snapshot              , count        )       {
  for (let i = 0; i < count * 2; i++) snapshot[i] = positions[i];
}

/** Snapshot velocities TRƯỚC finalize — mốc vận tốc ĐẦU frame cho friction per-pair. */
function copyVel(velocities              , snapshot              , count        )       {
  for (let i = 0; i < count * 2; i++) snapshot[i] = velocities[i];
}

// --- posFriction (friction Coulomb per-pair tầng VỊ TRÍ) --------------------------------------------------------------

                                                                                 

/**
 * Vế đóng khe hở "solver lai": contact giải bằng VỊ TRÍ nhưng dịch chuyển không ghi vào v ⇒ creep tiếp tuyến
 * g·dt²·sinθ trượt ở tầng vị trí THUẦN — friction VẬN TỐC mù với nó, còn friction VỊ TRÍ KHÔNG ghi-ngược = dây chun.
 * Ở đây đo TRỰC TIẾP dịch chuyển tiếp tuyến tương đối cả frame (positions - posPrev, per-pair) rồi kéo lùi kiểu
 * Coulomb; phần kéo lùi được finalize cộng vào v ⇒ cả hai tầng cùng về 0 ⇒ cân bằng tĩnh thật (bên nguồn đây là
 * điều kiện để sleep ăn; bản này KHÔNG có sleep nhưng cân bằng tĩnh vẫn là mục tiêu).
 * 1 PASS SAU vòng contact (creep là đại lượng per-frame ~1/16 bán kính/frame — 1 pass đủ triệt).
 * pen + n̂ đo tại posPredicted (SAU gravity TRƯỚC solver = tải THẬT per-contact; đo tại positions post-solver thì
 * pen≈0).
 */
function posFriction(positions              , posPrev              , posPredicted              ,
                            radii              , frictionDelta              , count        ,
                            grid               , cellStart            , entryIdx            ,
                            p                   )       {
  const ring = grid.ring;
  const cell = grid.cellSize;

  for (let i = 0; i < count; i++) {
    const i2 = i * 2;
    const pix = posPredicted[i2], piy = posPredicted[i2 + 1];
    const ri = radii[i];
    let impX = 0, impY = 0;
    let cnt = 0;
    const moveIx = positions[i2] - posPrev[i2];
    const moveIy = positions[i2 + 1] - posPrev[i2 + 1];

    const cgx = Math.floor(pix / cell), cgy = Math.floor(piy / cell);
    for (let dy = -ring; dy <= ring; dy++) {
      if (!rowSpan(grid, cellStart, cgy + dy, cgx - ring, cgx + ring, _span)) continue;
      for (let e = _span.begin; e < _span.end; e++) {
        const j = entryIdx[e];
        if (j === i) continue;
        const j2 = j * 2;
        const diffX = pix - posPredicted[j2];
        const diffY = piy - posPredicted[j2 + 1];
        const rsum = ri + p.uniformRadius;
        const dist2 = diffX * diffX + diffY * diffY;
        if (dist2 >= rsum * rsum || dist2 <= 1e-8) continue;   // không chồng lấn (hoặc trùng tâm) -> không contact
        const dist = Math.sqrt(dist2);
        const nx = diffX / dist, ny = diffY / dist;
        const pen = rsum - dist;
        // Δ = dịch chuyển tương đối frame này.
        const dxAll = moveIx - (positions[j2] - posPrev[j2]);
        const dyAll = moveIy - (positions[j2 + 1] - posPrev[j2 + 1]);
        const dn = dxAll * nx + dyAll * ny;
        const dTx = dxAll - dn * nx;            // phần TRƯỢT tiếp tuyến thực tế của cặp, frame này
        const dTy = dyAll - dn * ny;
        const lT = Math.sqrt(dTx * dTx + dTy * dTy);
        if (lT <= 1e-6) continue;               // không trượt tương đối -> ma sát 0
        const share = 0.5;
        // Hạt rơi SƯỢT: |Δt| lớn nhưng pen bé -> cap μₚ·pen bé -> gần như không đụng cú rơi (Coulomb tự bảo vệ).
        const mag = Math.min(share * lT, p.frictionPosMu * pen);
        impX += (dTx / lT) * mag;
        impY += (dTy / lT) * mag;
        cnt++;
      }
    }
    if (cnt > 0) {                              // dấu ÂM: kéo NGƯỢC chiều trượt; chia TB (Jacobi under-relaxation)
      frictionDelta[i2] = -impX / cnt;
      frictionDelta[i2 + 1] = -impY / cnt;
    } else {
      frictionDelta[i2] = 0; frictionDelta[i2 + 1] = 0;
    }
  }
}

// --- J4: finalize ------------------------------------------------------------------------------------------------------

                                                                             

                                                                                                            
                                                                                                                    
                                                

                                                            
                                                                                                                 
                                                                         
                                                                                       

/** Mảng phụ mà finalize cần (snapshot + delta friction). */

                                         
                                         

/**
 * post-contact: occupancy clamp (contact có thể đẩy hạt VÀO tranh) + damp vận tốc INELASTIC + friction.
 * `corr` = tổng dịch chuyển kể từ posPredicted = hướng contact/occ đẩy hạt RA; GIẾT phần vận tốc ĐÂM VÀO đống
 * theo damping -> cát NẶNG, KHÔNG bật lại (khác cộng rebound corr/dt = nảy tung + văng xuyên tường).
 */
function finalize(positions              , velocities              , radii              ,
                         ghost            , count        ,
                         grid               , cellStart            , entryIdx            ,
                         buf                 , p                , rest            )       {   // LETITDROP: rest
  const posPredicted = buf.posPredicted;

  for (let i = 0; i < count; i++) {
    const i2 = i * 2;
    if (rest[i] !== 0) continue;                   // LETITDROP
    _p.x = positions[i2]; _p.y = positions[i2 + 1];
    _v.x = velocities[i2]; _v.y = velocities[i2 + 1];

    // Áp kéo lùi friction VÀO p TRƯỚC sweep -> prevent-entry chặn luôn nếu fd đẩy vào tranh. Gate frictionPos>0 để
    // KHÔNG cộng fd=(0,0) vào p (IEEE: -0 + +0 = +0 -> mất bit-identical trên component đúng -0.0).
    let fdx = 0, fdy = 0;
    if (p.frictionPos > 0) {
      fdx = buf.frictionDelta[i2]; fdy = buf.frictionDelta[i2 + 1];
      _p.x += fdx; _p.y += fdy;
    }

    // PREVENT-ENTRY sau contact: sweep posPredicted (pre-contact, đã picture-free) -> p (post-contact) để
    // contact-push KHÔNG đẩy hạt lọt vào tranh.
    if (p.hasOcc !== 0 && ghost[i] === 0) {
      _pPrev.x = posPredicted[i2]; _pPrev.y = posPredicted[i2 + 1];
      sweepBlocked(_p, _v, _pPrev, p.occ, p.occSnapshot, p.occSnapshotRaw, p.occNormals,
                   p.dt, p.gravityX, p.gravityY, p.occSlip);
    }

    // LOẠI fd khỏi corr để normal-damping thấy đúng phần solver (friction có kênh ghi-ngược riêng).
    const corrX = _p.x - posPredicted[i2] - fdx;
    const corrY = _p.y - posPredicted[i2 + 1] - fdy;
    const cl = Math.sqrt(corrX * corrX + corrY * corrY);
    if (cl > 1e-6) {
      const cnx = corrX / cl, cny = corrY / cl;
      const vn = _v.x * cnx + _v.y * cny;          // <0 = hạt đang ĐÂM ngược vào đống
      if (vn < 0) {
        // TRẦN theo phần contact THỰC SỰ hấp thụ. Contact chỉ chặn được đúng |corr|/dt ⇒ cap về đó: hạt trong đống
        // chịu áp lực (corr lớn) vẫn hãm FULL ⇒ overlap KHÔNG xấu đi; cú sượt lúc rơi gần như không bị đụng tới.
        // ⚠ ĐỪNG thay bằng hãm theo vận tốc TƯƠNG ĐỐI: đã play-test BÁC — vế absolute này CÒN là phép CHIẾU VẬN TỐC
        // của PBD (thứ DUY NHẤT báo cho hạt biết solver vừa chặn nó). Bỏ nó ⇒ cả đống cùng tích gravity (v tương đối
        // ~0 nên không ai hãm ai) ⇒ overlap NẶNG HƠN damping=0.
        let kill = -vn;
        if (p.absorbCapMul > 0) kill = Math.min(kill, p.absorbCapMul * cl / p.dt);
        _v.x += p.damping * kill * cnx;            // inelastic — KHÔNG cộng rebound
        _v.y += p.damping * kill * cny;
      }
    }

    // MA SÁT Coulomb PER-PAIR trên vận tốc TƯƠNG ĐỐI. 3 LỚP video ref TỰ SINH, không classifier: hạt-tường/tranh
    // KHÔNG phải cặp hạt-hạt => layer sát mặt trượt tự do · đỉnh đụn ít contact + pen bé => avalanche · lõi cột pen
    // lớn => trần lớn => khoá. μᵥ ≈ tan góc nghỉ.
    if (p.frictionVelocity > 0) {
      applyPairFriction(i, _v, posPredicted, radii, buf.velSnap, count,
                        grid, cellStart, entryIdx, p, rest);   // LETITDROP: rest
    }
    // GHI NGƯỢC phần friction vào v — chỉ Δp friction, KHÔNG đụng pháp tuyến (vế corr/dt pháp tuyến đã bác vì nảy
    // tung). Đây là cách canonical PBD: cả tầng vị trí lẫn vận tốc cùng thấy ma sát -> cân bằng tĩnh thật.
    if (p.frictionPos > 0) { _v.x += fdx / p.dt; _v.y += fdy / p.dt; }
    // SETTLE: bleed đẳng hướng -> tiêu tán dao động dư ở đáy đống + hạt kẹt khe. Belt/rơi được tái nạp mỗi step nên
    // ít ảnh hưởng; chủ yếu ăn dao động nhỏ của hạt gần đứng yên.
    if (p.settleDamping > 0) {
      const k = Math.max(0, Math.min(1, 1 - p.settleDamping * p.dt));
      _v.x *= k; _v.y *= k;
    }
    positions[i2] = _p.x; positions[i2 + 1] = _p.y;
    velocities[i2] = _v.x; velocities[i2 + 1] = _v.y;
  }
}

/**
 * Friction Coulomb per-PAIR tầng VẬN TỐC: mỗi neighbor CHỒNG LẤN tại posPredicted góp 1 impulse trượt tiếp tuyến
 * (cap Coulomb theo pen cặp đó), CỘNG DỒN rồi trừ TRUNG BÌNH 1 lần.
 *
 * ⛔ ĐỪNG trừ thẳng từng cặp vào v: lời hứa "tổng <= |vt_rel| không đảo chiều" chỉ đúng cho 1 CẶP; hạt tựa đống đang
 * nghỉ (velSnap[j]≈0 — KHÔNG phải sleep, bản này không có sleep) có K~2-4 contact cùng thấy relV=vᵢ, tangent gần
 * song song => tổng trừ K×½|vt| => ĐẢO CHIỀU v mỗi
 * step = máy bơm năng lượng (play-test: bật hạt lên trời + fluidize đụn phẳng bất kể μᵥ). Chia cnt = Jacobi
 * under-relaxation => tổng mỗi bên <= term cặp mạnh nhất <= ½|vt_rel|.
 */
function applyPairFriction(i        , v    , posPredicted              , radii              ,
                           velSnap              , count        ,
                           grid               , cellStart            , entryIdx            ,
                           p                , rest            )       {   // LETITDROP: rest
  const i2 = i * 2;
  const pix = posPredicted[i2], piy = posPredicted[i2 + 1];
  const ri = radii[i];
  const vix = velSnap[i2], viy = velSnap[i2 + 1];
  let impX = 0, impY = 0;
  let cnt = 0;

  const ring = grid.ring;              // R = 2r đúng nghĩa (contact chồng lấn) -> ring, KHÔNG ringSlack
  const cell = grid.cellSize;
  const cgx = Math.floor(pix / cell), cgy = Math.floor(piy / cell);
  for (let dy = -ring; dy <= ring; dy++) {
    if (!rowSpan(grid, cellStart, cgy + dy, cgx - ring, cgx + ring, _span)) continue;
    for (let e = _span.begin; e < _span.end; e++) {
      const j = entryIdx[e];
      if (j === i) continue;
      const j2 = j * 2;
      const diffX = pix - posPredicted[j2];
      const diffY = piy - posPredicted[j2 + 1];
      const rsum = ri + p.uniformRadius;
      const dist2 = diffX * diffX + diffY * diffY;
      if (dist2 >= rsum * rsum || dist2 <= 1e-8) continue;   // không chồng lấn (hoặc trùng tâm)
      const dist = Math.sqrt(dist2);
      const nx = diffX / dist, ny = diffY / dist;
      const pen = rsum - dist;
      const relX = vix - velSnap[j2];      // j đang nghỉ (velSnap[j]≈0) -> trượt so với ĐẤT (ma sát tĩnh ăn)
      const relY = viy - velSnap[j2 + 1];
      const rn = relX * nx + relY * ny;
      const vtx = relX - rn * nx;          // thành phần TRƯỢT tiếp tuyến của cặp
      const vty = relY - rn * ny;
      const lvt = Math.sqrt(vtx * vtx + vty * vty);
      if (lvt <= 1e-6) continue;           // cụm cùng vận tốc (dòng chảy đều) -> ma sát 0, KHÔNG hãm belt/cú rơi
      // j THỨC -> ½ (lượt j tự góp nửa NGƯỢC chiều). j NGỦ -> FULL 1.0: lượt j early-out, nửa kia KHÔNG BAO GIỜ
      // được trừ. ⛔ Để ½ với ĐẤT = điểm cân bằng v* = g_t·dt ≠ 0: hạt mặt dốc trượt VĨNH VIỄN đúng mức
      // gravity/frame, μᵥ không tham gia (nhánh ½|vt| luôn thắng cap) — play-test: đụn dàn phẳng bất kể μᵥ.
      const share = rest[j] !== 0 ? 1 : 0.5;   // LETITDROP: đúng luật "j NGỦ -> FULL 1.0" ghi ngay trên
      const mag = Math.min(share * lvt, p.frictionVelocity * pen / p.dt + p.frictionSurfaceDrag * lvt);
      impX += (vtx / lvt) * mag;
      impY += (vty / lvt) * mag;
      cnt++;
    }
  }
  if (cnt > 0) { v.x -= impX / cnt; v.y -= impY / cnt; }
}
return { contactAccumulate, contactApply, copyPos, copyVel, posFriction, finalize };
})();

/* ==== solver/step.ts ==== */
M["solver/step"] = (function () {
// Ghép 1 STEP sim — thứ tự chain lấy nguyên từ GrainFlowBackend (nguồn giữ ĐÚNG 1 Complete()/FixedUpdate):
//
//   [J-1 dilate · J0 buildOccNormals]  (chỉ khi occupancy ĐỔI — xem refreshOccupancy)
//   copyPos -> J1 integrate -> J2 buildNeighborGrid -> J2.5 ccd
//     -> [J3a accumulate -> J3b apply] × iterations
//     -> copyVel -> posFriction -> J4 finalize -> escapeGuard -> killBelowY
//
// File này KHÔNG có toán mới: nó chỉ nối các khối đã port và giữ THỨ TỰ + GATE của nguồn. Mọi chỗ "chỉ chạy khi
// knob>0" đều là gate của nguồn (tắt = mảng liên quan không bị đọc, và hành vi rút về bản trước feature đó).
//
// ⚠ THỨ TỰ LÀ MỘT PHẦN CỦA KẾT QUẢ, không phải chi tiết cài đặt:
// - lưới neighbor build SAU integrate (pos đã dịch) và dùng CHUNG cho ccd/contact/friction;
// - posPrev là snapshot ĐẦU step (trước integrate) — CCD lẫn posFriction đều đo từ mốc đó;
// - posPredicted ghi ở CUỐI integrate (sau SDF/belt/occ) — finalize suy corr từ đó, đổi mốc là đổi vật lý.

const { GrainParticlePool } = M["solver/pool"];
const { GrainNeighborGridBuffers, buildNeighborGrid } = M["solver/neighborGrid"];
const { integrate, escapeGuard } = M["solver/integrate"];
const { grainGrainCcd } = M["solver/ccd"];
const { buildOccNormals, dilateOccupancy } = M["solver/occupancy"];
const { contactAccumulate, contactApply, posFriction, finalize, copyPos, copyVel } = M["solver/contact"];

                               
                                     
                                      
                                  
                                                                                           

                                                                       

                                                                     

/** Solver 1 pool + toàn bộ mảng phụ, cấp phát 1 LẦN. Vòng step KHÔNG cấp phát. */
class SandSolver {
           pool = new GrainParticlePool();
          grid                           ;
          posPredicted               ;
          posPrev               ;
          velSnap               ;
          frictionDelta               ;
          delta               ;
          finBuf                  ;

  /** Lưới neighbor của step VỪA chạy — renderer/diag đọc được, không phải build lại. */
  cellGrid                ;

  /**
   * CHẨN ĐOÁN (tuỳ chọn): cờ CCD per-hạt của step vừa chạy (CCD_DIAG_* trong ccd.ts). null = không đo (mặc định,
   * 0 phí). Chỉ StaticProbe/StallTracker cấp mảng này; solver không đọc lại nó.
   */
  ccdDiag                    = null;

  /**
   * CHẨN ĐOÁN: buffer lưới neighbor của step VỪA chạy (cellIndex/cellStart/entryIdx). `probePoint` đọc để lặp
   * ĐÚNG phép query mà contactAccumulate dùng — hỏi "hạt này có TỒN TẠI với hạt khác không", thay vì tự dựng lại
   * một phép query khác rồi kết luận nhầm. CHỈ ĐỌC.
   */
  get gridBuffers()                           { return this.grid; }

  /** posPredicted của step vừa chạy (mốc CUỐI integrate) — chỉ để probe suy corr = pos - predicted. CHỈ ĐỌC. */
  get predicted()               { return this.posPredicted; }

  alloc(capacity        )       {
    this.pool.alloc(capacity);
    this.grid = new GrainNeighborGridBuffers(capacity);
    this.posPredicted = new Float32Array(capacity * 2);
    this.posPrev = new Float32Array(capacity * 2);
    this.velSnap = new Float32Array(capacity * 2);
    this.frictionDelta = new Float32Array(capacity * 2);
    this.delta = new Float32Array(capacity * 2);
    this.finBuf = {
      posPredicted: this.posPredicted,
      velSnap: this.velSnap,
      frictionDelta: this.frictionDelta,
    };
  }

  /**
   * Chạy 1 step. Trả về số hạt bị escape-guard giật về miệng phễu (0 là bình thường; lớn = tường đang rò).
   * ⚠ Gọi refreshOccupancy() TRƯỚC khi step nếu snapshot tranh vừa đổi (swipe cào pixel).
   */
  step(p              )         {
    const pool = this.pool;
    const n = pool.count;
    if (n === 0) return 0;

    const needPosPrev = p.ccd.ccdGate > 0 || p.posFriction.frictionPosMu > 0;
    if (needPosPrev) copyPos(pool.positions, this.posPrev, n);

    integrate(pool.positions, pool.velocities, this.posPredicted, pool.ghost, pool.ghostReleaseY,
              n, p.integrate, pool.rest);   // LETITDROP: pool.rest

    // Lưới build TRÊN pos SAU integrate — mọi consumer neighbor dưới đây dùng CHUNG nó.
    this.cellGrid = buildNeighborGrid(this.grid, pool.positions, n, p.cellSize, p.subdiv);

    if (p.ccd.ccdGate > 0) {
      grainGrainCcd(pool.positions, this.posPrev, pool.velocities, pool.radii, n,
                    this.cellGrid, this.grid.cellStart, this.grid.entryIdx, p.ccd,
                    this.ccdDiag ?? undefined, pool.rest);   // LETITDROP: pool.rest
    }

    for (let k = 0; k < p.iterations; k++) {
      contactAccumulate(pool.positions, pool.velocities, pool.radii, this.delta, n,
                        this.cellGrid, this.grid.cellStart, this.grid.entryIdx, p.accumulate, pool.rest);   // LETITDROP: pool.rest
      contactApply(pool.positions, this.delta, pool.ghost, n, p.apply, pool.rest);   // LETITDROP: pool.rest
    }

    if (p.finalize.frictionVelocity > 0) copyVel(pool.velocities, this.velSnap, n);
    if (p.posFriction.frictionPosMu > 0) {
      posFriction(pool.positions, this.posPrev, this.posPredicted, pool.radii, this.frictionDelta, n,
                  this.cellGrid, this.grid.cellStart, this.grid.entryIdx, p.posFriction);
    }

    finalize(pool.positions, pool.velocities, pool.radii, pool.ghost, n,
             this.cellGrid, this.grid.cellStart, this.grid.entryIdx, this.finBuf, p.finalize, pool.rest);   // LETITDROP: pool.rest

    // escapeGuard chạy TRƯỚC killBelowY -> hạt lọt đáy được tái tuần hoàn thay vì bị kill (đổi vai killBelowY:
    // giờ chỉ còn là backstop cho hạt SDF-off / runaway).
    let respawned = 0;
    if (p.hasSdf !== 0) {
      respawned = escapeGuard(pool.positions, pool.velocities, n, p.integrate.sdf);
    }
    if (Number.isFinite(p.killBelowY)) pool.killBelowY(p.killBelowY);
    return respawned;
  }
}

/**
 * Rebuild 2 dẫn xuất của occupancy khi tranh vừa đổi (swipe cào pixel): bản DILATE (bù bán kính hạt cho DDA điểm-tâm)
 * + NORMAL FIELD macro (thay 81 sample tại chỗ mỗi lần chạm).
 * `dilateCells = 0` -> `snapshot` dùng thẳng bản raw (caller truyền TRÙNG 1 mảng vào solver) = bit-identical.
 *
 * Nguồn rebuild MỖI STEP và CỐ Ý KHÔNG dirty-track (snapshot vốn đã full-copy mỗi step): rebuild-mỗi-step khử luôn 3
 * nguồn stale mà dirty-track sẽ phải bắt từng cái — (a) occupancy đổi khi convert, (b) smoothRadius đọc LIVE,
 * (c) colScrollPy chạy làm RevealOyMin đổi ⇒ normal quanh mép lộ đổi DÙ không carve.
 */
function refreshOccupancy(occ                     , raw            , dilated            ,
                                 normals              )       {
  if (occ.dilateCells > 0) dilateOccupancy(raw, dilated, occ.occWidth, occ.occHeight, occ.dilateCells);
  buildOccNormals(occ, dilated, normals);
}
return { SandSolver, refreshOccupancy };
})();

/* ==== solver/swipeBatch.ts ==== */
M["solver/swipeBatch"] = (function () {
// TÚI cell của MỘT nét vuốt — port của Flow/Carve/SwipeBatch.cs (190 LOC).
//
// Gom cell vừa Solid->Held trong 1 nét rồi ĐÓNG (nhả tay / đủ số nhát không ăn thêm cell nào) -> tầng trên
// (ConversionFront) drain túi theo LÁT dọc ĐƯỜNG ĐI của ngón tay.
//
// THỨ TỰ DRAIN = (lát tăng theo QUÃNG ĐƯỜNG ngón tay, trong lát py CAO trước).
// ⚠ Mốc sắp xếp là ARC (quãng đường tích luỹ của nét lúc ô bị cào), KHÔNG phải phép chiếu lên 1 vector hướng duy
// nhất: nét cong / gấp khúc / chữ S đều bám đúng đường tay đi, còn 1-vector thì sai ngay khi nét đổi hướng.
// Trong cùng lát vẫn py CAO nhất trước để giữ cảm giác trọng lực.
//
// ⚠ Cell = index picture-local (py*width+px) của model ĐANG SỐNG. Teardown level PHẢI thả hết túi: index của
// model cũ áp lên model mới = trỏ sai ô.
// ⚠ Túi được POOL -> luôn đi qua reset() trước khi dùng lại.

/**
 * KÊNH drain — mỗi kênh có hàng chờ + ngân sách riêng nên chạy SONG SONG, không kênh nào đợi kênh kia.
 * · Swipe = nét của người chơi (gate theo túi đang mở).
 * · Auto  = auto-swipe cuối màn + túi RETRY của nó — LUỒNG RIÊNG: không bị gate bởi nét đang vuốt, và là kênh
 *           DUY NHẤT được phép bật cờ GHOST khi hạt sinh ra bị kẹt.
 * · Thin  = dải mỏng tự tan + túi RETRY của nó.
 */
const SwipeBatchChannel = {
  Swipe: 0,
  Auto: 1,
  Thin: 2,
}         ;

/**
 * Luật bật cờ GHOST (xuyên occupancy TRANH tới khi rơi qua hàng Solid cuối) cho hạt do kênh AUTO-SWIPE sinh ra.
 * · Off         = hạt tự tan chịu occupancy như hạt swipe.
 * · TrappedOnly = CHỈ khi không tìm nổi chỗ hở cỡ thân hạt (ca "kẹt góc hẹp").
 * · Always      = MỌI hạt tự tan đều rơi xuyên tranh.
 * Tường khung / belt / cửa VẪN chặn ở cả 3 mức.
 */
const AutoSwipeGhostMode = {
  Off: 0,
  TrappedOnly: 1,
  Always: 2,
}         ;

/** Kết quả tryTakeNext — object TÁI DÙNG ở scope caller, không cấp phát trong vòng drain. */

class SwipeBatch {
  // Lúc MỞ = thứ tự cào (có thể lẫn tombstone -1); sau closeAndOrder = thứ tự DRAIN, không tombstone.
                   cells           = [];
  // Quãng đường ngón tay (ô) tại lúc cell cùng slot bị cào — SONG SONG cells, luôn cùng độ dài.
                   arcs           = [];
  // cellIndex -> slot hiện hành. CHỈ có nghĩa khi túi đang MỞ (đóng xong clear để khỏi giữ rác).
                   slotOf = new Map                ();
  // Cell tới lượt mà KHÔNG tan được (kể cả theo luật lạc quan) -> revert về Solid khi drain xong. Ghi theo ĐÚNG
  // thứ tự drain -> duyệt ngược danh sách này là ra sóng chạy ngược hướng vuốt.
                   revertBookList           = [];

          drainCursor = 0;
          liveCount = 0;      // số cell THẬT (đã trừ tombstone) — count phải là số này, KHÔNG phải cells.length
          widthValue = 1;     // width của model lúc túi được mở (giải index -> px/py)
          slabThickness = 1;

  get count()         { return this.liveCount; }
  get isEmpty()          { return this.liveCount === 0; }
  get drained()          { return this.drainCursor >= this.cells.length; }

  /**
   * Ô bỏ cuộc xử lý thế nào khi drain xong: true = REVERT Held->Solid + sáng lại (túi của NÉT VUỐT)
   * · false = RETRY (xếp lại thành túi mới, thử đợt sau).
   *
   * ⚠ Túi AUTO-SWIPE bắt buộc false. Nó revert thì revertVersion tăng -> tầng trên re-arm auto-swipe -> carve lại
   * đúng ô đó -> revert lại = NHẤP NHÁY VÔ HẠN.
   */
  revertOnFinish = true;

  /** Cell tới lượt mà chưa thoát được — ứng viên revert Held->Solid, THEO thứ tự drain. Đọc-để-quét. */
  get revertBook()                    { return this.revertBookList; }

  /**
   * Mọi cell của túi (sau closeAndOrder = đúng thứ tự drain, đã sạch tombstone). Đọc-để-quét, KHÔNG mutate.
   * Dùng cho DẢI MỎNG TỰ TAN: lấy tập ô này làm hạt giống quét quanh viền. Phải đọc TRƯỚC khi túi về pool.
   */
  get cellsView()                    { return this.cells; }

  /** Dọn túi để dùng lại (pool). `width` = model.width lúc mở túi. */
  reset(width        )       {
    this.cells.length = 0;
    this.arcs.length = 0;
    this.slotOf.clear();
    this.revertBookList.length = 0;
    this.drainCursor = 0;
    this.liveCount = 0;
    this.widthValue = Math.max(1, width);
    this.revertOnFinish = true;
  }

  /** Túi này bỏ cuộc thì RETRY chứ không revert (auto-swipe — xem revertOnFinish). */
  markNoRevert()       { this.revertOnFinish = false; }

  /**
   * Ô này có đang nằm trong túi (còn MỞ) không. Tầng trên hỏi để biết brush còn chồng lên VỆT của chính túi hay đã
   * ra hẳn ngoài — mốc phân biệt "chưa dịch ngón tay" với "ra khỏi tranh" khi quyết định đóng túi.
   * Túi đã đóng luôn trả false (closeAndOrder xoá map) — đúng ý: chỉ túi mở mới đang được bồi.
   */
  contains(cellIndex        )          { return this.slotOf.has(cellIndex); }

  /**
   * Nạp cell vừa Solid->Held vào túi.
   * @param strokeArc quãng đường tích luỹ (ô) của nét tại thời điểm cào — mốc chia lát.
   *   Cell đã có trong túi -> tombstone slot cũ, ô nhận arc MỚI.
   */
  append(cellIndex        , strokeArc        )       {
    const old = this.slotOf.get(cellIndex);
    if (old !== undefined) {
      this.cells[old] = -1;   // tombstone slot cũ
      this.liveCount--;
    }
    this.slotOf.set(cellIndex, this.cells.length);
    this.cells.push(cellIndex);
    this.arcs.push(strokeArc);
    this.liveCount++;
  }

  /**
   * ĐÓNG túi: dọn tombstone rồi sắp theo thứ tự DRAIN.
   * @param slabCells độ dày lát tính bằng Ô ngón tay đi được; ≤1 = gần như thuần thứ tự chạm (bám tay nhất,
   *   dễ trông "cắt lát"), lớn = gần thuần trọng lực.
   */
  closeAndOrder(slabCells        )       {
    this.compact();
    this.slotOf.clear();   // túi đóng -> không còn đè được nữa, đừng giữ map cho tốn
    this.drainCursor = 0;
    if (this.cells.length <= 1) return;

    this.slabThickness = Math.max(1, slabCells);
    const w = this.widthValue;
    const slab = this.slabThickness;
    const arcs = this.arcs;
    const cells = this.cells;

    // Sắp bằng permutation (như nguồn) thay vì sort thẳng cells: arcs phải đi kèm khoá sort.
    const idx = cells.map((_, k) => k);
    idx.sort((a, b) => {
      const sa = Math.floor(arcs[a] / slab);
      const sb = Math.floor(arcs[b] / slab);
      if (sa !== sb) return sa - sb;
      const pya = (cells[a] / w) | 0, pyb = (cells[b] / w) | 0;
      if (pya !== pyb) return pyb - pya;          // py CAO trước = gần cửa thoát = trọng lực
      return cells[a] - cells[b];                 // tie-break theo index -> thứ tự TẤT ĐỊNH
    });
    const permuted = idx.map((k) => cells[k]);
    for (let k = 0; k < permuted.length; k++) cells[k] = permuted[k];
    // arcs hết vai trò sau khi sắp xong (chỉ là khoá sort) -> KHÔNG permute để khỏi tốn 1 vòng nữa.
    this.arcs.length = 0;
  }

  /**
   * Lấy cell kế tiếp theo thứ tự drain + ĐẨY con trỏ. Không peek: cell tới lượt mà chưa tan được thì caller ghi
   * markRevertCandidate, KHÔNG lùi con trỏ — túi luôn tiến, không kẹt vòng lặp.
   * @param out object tái dùng, được ghi khi trả true.
   */
  tryTakeNext(out           )          {
    // Nguồn đệ quy để nhảy qua tombstone sót (túi bị drain khi chưa close); ở đây dùng vòng lặp — cùng ngữ nghĩa,
    // không rủi ro tràn stack khi túi to toàn tombstone.
    while (!this.drained) {
      const cellIndex = this.cells[this.drainCursor++];
      if (cellIndex < 0) continue;
      out.cellIndex = cellIndex;
      out.px = cellIndex % this.widthValue;
      out.py = (cellIndex / this.widthValue) | 0;
      return true;
    }
    out.px = out.py = out.cellIndex = -1;
    return false;
  }

  /** Cell tới lượt mà không tan được -> ứng viên revert Held->Solid (đọc lúc túi drain xong). */
  markRevertCandidate(cellIndex        )       { this.revertBookList.push(cellIndex); }

  // Bỏ tombstone, giữ nguyên thứ tự tương đối của phần còn lại. Chạy 1 lần lúc đóng túi.
          compact()       {
    if (this.liveCount === this.cells.length) return;
    let w = 0;
    for (let k = 0; k < this.cells.length; k++) {
      if (this.cells[k] < 0) continue;
      this.cells[w] = this.cells[k];
      this.arcs[w] = this.arcs[k];
      w++;
    }
    this.cells.length = w;
    this.arcs.length = w;
  }
}
return { SwipeBatchChannel, AutoSwipeGhostMode, SwipeBatch };
})();

/* ==== game/SandTuning.ts ==== */
M["game/SandTuning"] = (function () {
// Tuning BAKE từ Unity — nguồn: ads/sand-drop-jar-fill/ir/tuning.json, config `GrainTuningConfig` (SO "SandTuning").
// Giữ NGUYÊN TÊN field của nguồn để tra ngược được; giá trị copy nguyên văn, KHÔNG làm tròn, KHÔNG bịa.
//
// Vì sao bake thành const thay vì load JSON runtime: các số này không đổi trong 1 ad (không có UI setting), nên
// nhồi JSON vào build chỉ tốn size + 1 lượt parse. Đổi tuning = sửa file này rồi build lại.
//
// ⚠ Số float ở Unity là float32; ở đây là float64 literal đọc từ IR (vd 0.11999999731779099 = f32 của 0.12).
// Giữ nguyên chuỗi số dài đó CHỦ Ý: nó là giá trị f32 THẬT mà Unity chạy. Làm tròn về 0.12 là đổi vật lý.

const { AutoSwipeGhostMode } = M["solver/swipeBatch"];

/** Bản sao 1:1 GrainTuningConfig (SandTuning.asset). Chỉ những knob lớp Cocos thật sự đọc. */
const SAND_TUNING = {
  // --- hạt + tích phân ---
  grainGravityY: -50,
  grainParticleRadius: 0.11999999731779099,
  grainSubsteps: 2,
  grainDespawnY: -50,
  grainMaxSolverStepsPerFrame: 2,

  // --- tường ---
  grainWallRestitution: 0,
  grainWallFriction: 0.05000000074505806,
  grainWallGridEnabled: true,
  grainWallGridCellMul: 2,
  grainWallGridIntegrate: true,
  grainWallCompliance: 0.20000000298023224,

  // --- contact ---
  // ⚠ LỆCH NGUỒN CÓ CHỦ Ý (perf 2026-08-26) — nguồn Unity = 4. Xem khối "3 KNOB LỆCH NGUỒN" cuối file.
  grainContactIterations: 3,
  grainContactStiffness: 1,
  grainContactSoftness: 0.20000000298023224,
  grainContactIntruderBias: 1,
  grainContactMaxPush: 0.05999999865889549,
  grainContactDamping: 0.8999999761581421,
  grainContactAbsorbCapMul: 2,
  grainContactSettleDamping: 0,

  // --- friction ---
  // SLEEP KHÔNG TỒN TẠI trong solver này (gỡ hẳn 2026-08-24, commit 564bf50 bên Cocos): nguồn Unity luôn tắt
  // (ir/tuning.json grainSleepEnabled=false) nên 3 knob grainSleep* đã bị xoá khỏi đây — có knob mà không có
  // consumer chỉ khiến người sau tưởng bật/tắt được. Muốn sleep = revert commit đó, không phải thêm knob lại.
  grainFrictionVelocity: 8,
  grainFrictionSurfaceDrag: 1,
  grainFrictionPosMu: 0,

  // --- belt (bang chuyen) — nguon ir/tuning.json configs.5.data, KHONG nhan geomScale ---
  // velocity giu WORLD suot vong integrate (integrate.ts dong 118) va tangent da doi sang world roi normalize,
  // nen beltSpeed la world/s; ca canh song dung he toa do Unity -> so IR truyen thang.
  // ⚠ DINH CHINH 2026-08-24: ghi chu cu "*BoostRate thuoc booster, da DROP" la SAI. GrainFlowBackend.cs:674
  // `boostOn = _beltFull || pictureCleared` -> day la BOOST LUC BELT DAY (va luc tranh da tan het), khong dinh
  // dang gi toi SandFlow/Booster/. Da port day du o duoi.
  grainBeltSpeed: 13,
  grainBeltCoupling: 40,
  grainBeltOneWay: true,
  grainBeltRadialDamping: 1,
  grainBeltTopRelease: 0.800000011920929,
  grainBeltTopReleaseStart: 1,
  grainBeltTopTangentDamp: 80,
  grainBeltUpSpeed: 20,
  grainBeltUpCoupling: 40,
  grainBeltUpRadialDamping: 8,
  grainBeltUpTopRelease: 1,
  grainBeltUpTopReleaseStart: 0,
  grainBeltUpTopTangentDamp: 0,

  // --- belt-full: 6 he so BOOST + nguong hysteresis + cua truot ---
  // GrainFlowBackend.cs:684-689 nhan cac he so nay vao 6 knob belt tuong ung khi boostOn.
  grainBeltSpeedBoostRate: 2.5,
  grainBeltCouplingBoostRate: 1,
  grainBeltRadialDampingBoostRate: 2.5,
  grainBeltUpSpeedBoostRate: 1,
  grainBeltUpCouplingBoostRate: 2.5,
  grainBeltUpRadialDampingBoostRate: 2.5,
  /** VAO belt-full khi fill >= 1.0 (fill = so hat trong vanh / CONVEYOR_CAPACITY.maxGrains). */
  grainBeltFullEntry: 1,
  /** RA belt-full khi fill <= 0.98 — hysteresis chong bat/tat phap phu. */
  grainBeltFullExit: 0.980000019073486,
  grainBeltFullTimeoutSeconds: 10,
  grainBeltFullPreLostSeconds: 5,
  /** Toc truot cua SDF, don vi DO-DONG/GIAY. 2 -> 0.5s di het hanh trinh. */
  grainGateWallSpeed: 2,
  /** Keo cua len/xuong so voi y = rOut (geometry-local). */
  grainGateWallYOffset: 0.035000000149011,

  // --- ccd + neighbor grid ---
  grainGrainCcdGate: 2,
  grainGrainCcdMaxPull: 1,
  grainNeighborGridEnabled: true,
  // ⚠ LỆCH NGUỒN CÓ CHỦ Ý (perf 2026-08-26) — nguồn Unity = 1. Xem khối "3 KNOB LỆCH NGUỒN" cuối file.
  grainNeighborGridSubdiv: 3,

  // --- occupancy tranh ---
  grainOccupancyPushStrength: 30,
  grainOccupancyMaxStep: 0.029999999329447746,
  grainOccupancySlip: 0.800000011920929,
  grainOccupancySmoothRadius: 4,
  grainOccupancyDilateCells: 0,
  grainOccupancyEjectSearchCells: 6,

  // --- creep (cát bò trên mặt tranh) ---
  grainSurfaceCreepSpeed: 10,
  grainSurfaceCreepSlopeMin: 0.20000000298023224,
  grainSurfaceCreepWindow: 2,
  grainCreepLateralMax: 4,

  // --- scroll ---
  grainScrollRowsPerSecond: 10,
  grainScrollClearGrainMax: 5,

  // --- throttle pool ---
  // ⚠ LỆCH NGUỒN CÓ CHỦ Ý (perf 2026-08-26) — nguồn Unity = 6000/5900. Xem khối "3 KNOB LỆCH NGUỒN" cuối file.
  grainThrottleEntry: 5000,
  grainThrottleExit: 4900,
  grainsPerPixelDivisor: 1.5,

  // --- conversion front (cào tranh -> emit hạt) ---
  maxGroupSize: 3,
  waveInterval: 0.000009999999747378752,
  emitSpeed: 20,
  emitConeHalfAngleDeg: 45,
  grainEscapeSlideCells: 3,
  grainSpawnClearanceRings: 2,

  // --- swipe batch ---
  swipeBatchDrainSpeed: 10000,
  swipeBatchSlabCells: 3,
  swipeBatchThinStripCells: 3,
  swipeBatchThinStripMaxCells: 100,
  swipeBatchEmptyStampsToClose: 1,
  swipeBatchRevertStyle: 'WaveBack'         ,
  swipeBatchRevertDuration: 0.25,
  autoSwipeGhostMode: 'Always'         ,

  // --- hình học phễu/khung (builder ĐÃ port ở P4b — xem SdfBuild.ts) ---
  capSegments: 32,
  edgeRadius: 0.5,
  entryGapWidth: 0.30000001192092896,
  funnelHeight: 0.1850000023841858,
  funnelMouthHalfWidth: 1,
  chuteLength: 0.04699999839067459,
  chuteInputWidth: 0.30000001192092896,
  buildFrameWalls: true,
  frameWallHeight: 2,
  frameWallExtraHeight: 0.15000000596046448,
  frameCornerRadius: 0.09000000357627869,
  buildTopWall: true,
  frameWallOutset: 0,
  // 2 knob cùng nhóm, P4a chưa cần nên chưa chép — SdfBuild.ts đọc.
  chuteJunctionCornerRadius: 0,
  grainGateWallThicknessMul: 0.5,
}         ;

/**
 * ConveyorShapeData — nguồn: ir/tuning.json, asset
 * Assets/!_Game_SDK/SandFlow/Data/GrainBurst/ConveyorShape.asset. Đơn vị GEOMETRY-LOCAL (nhân RIG_LAYOUT.geomScale
 * mới ra world), đúng như GrainFlowBackend.BuildSdfField đọc.
 */
const CONVEYOR_SHAPE = {
  bodyLength: 1.1299999952316284,
  channelWidth: 0.25,
  innerHoleRadius: 0.03500000014901161,
  /**
   * SUC CHUA BELT theo SO HAT — nguon: cung asset ConveyorShape, field `maxGrainsManual`.
   * GrainFlowBackend.cs:311 `_maxGrains = max(1, ConveyorShape.MaxGrainsManual)` — LUON doc field nay, khong
   * phu thuoc `conveyorCapacityMode` (AutoFillRatio chi anh huong duong pixel/grid, khong phai duong grain).
   *
   * ⚠ SO NAY LA TRAN THAT CUA VANH. Do headless 2026-08-24: van chuyen lanh manh toi ~1200 hat (vx ~ -6.5),
   * suy tu ~1600, CHET HAN tu ~2400 tro len (vx ~ 0, chi khuay tai cho). Khop dung con so nguon.
   * Truoc khi noi belt-full gate, ad de throttle 6000 hat = 2.5x tran nay -> vanh nghet cung -> "bang chuyen
   * dung im" ma user bao 2026-08-24.
   */
  maxGrains: 2400,
}         ;

/**
 * ObiFlowLayoutConfig — nguồn: ir/tuning.json, asset .../GrainBurst/Layout.asset.
 * · rig*  = pose + PHÓNG TO HÌNH HỌC của phễu/chute/khung/stadium (KHÔNG scale solver: gravity/radius giữ đơn vị thật).
 * · quad* = pose SandQuadRoot = TRANH.
 */
const RIG_LAYOUT = {
  rigPositionX: 0,
  rigPositionY: 3.200000047683716,
  geomScale: 10.699999809265137,
  quadPositionX: 0,
  quadPositionY: 21,
  quadScale: 0.4099999964237213,
}         ;

/**
 * Cỡ world của 1 CELL tranh, TRƯỚC quadScale — `LevelSpawner.pictureCellWorldSize`.
 *
 * ⚠ Số này KHÔNG nằm trong IR: nó là SerializeField trên prefab LevelSpawner, mà prefab không được extract ở P1.
 * Suy ra bằng 2 mốc ĐỘC LẬP trong chính source Unity, cả hai cùng cho 0.25:
 *  1. GrainFlowBackend.BuildOccupancyField, comment đo thật "@881a4aca, level 200px, cellWorld=0.1025"
 *     -> 0.1025 / quadScale(0.41) = 0.25.
 *  2. Cùng comment: "hạt chỉ dày 2.34 ô", với grainParticleRadius = 0.12
 *     -> 2*0.12 / 0.1025 = 2.341 ô. Khớp.
 * Kiểm chéo hình học: nửa bề ngang tranh = 200*0.1025/2 = 10.25; tường khung ở wallX*geomScale = 10.7
 * -> tranh LỌT trong khung, hở 0.45 world mỗi bên (đúng "khe nền" mà nguồn mô tả).
 * Kiểm chéo dọc: tranh cao 20.5, tâm ở quadPositionY=21 -> [10.75 .. 31.25]; khung từ funnelTop 8.73 tới
 * wallTop 31.74 -> tranh nằm trọn trong khung, còn topHeadroom ~0.5. Ba phép kiểm này độc lập nhau.
 */
const PICTURE_CELL_WORLD_SIZE = 0.25;

/** Cỡ world 1 pixel CƠ CHẾ của tranh = pictureCellWorldSize × quadScale. */
const PICTURE_PIXEL_WORLD = PICTURE_CELL_WORLD_SIZE * RIG_LAYOUT.quadScale;

/**
 * `autoSwipeRemainingThreshold` KHÔNG có trong GrainTuningConfig của nguồn — nó là knob mà front đọc để tự gạt nốt
 * màu gần hết. Nguồn Unity đọc nó từ chỗ khác (chưa xác định trong IR) -> để 0 = TẮT, đúng nghĩa "không bịa số".
 * Bật lên nếu P6 thấy tranh đọng vài pixel lẻ không tan.
 */
const AUTO_SWIPE_REMAINING_THRESHOLD = 0;

/** Dựng ConversionFrontConfig từ tuning đã bake. Mọi field lấy trực tiếp, không suy diễn. */
function makeConversionFrontConfig()                        {
  const ghostMode = SAND_TUNING.autoSwipeGhostMode === 'Always'
    ? AutoSwipeGhostMode.Always
    : AutoSwipeGhostMode.Off;   // enum nguon: Off | TrappedOnly | Always
  return {
    waveInterval: SAND_TUNING.waveInterval,
    maxGroupSize: SAND_TUNING.maxGroupSize,
    swipeBatchDrainSpeed: SAND_TUNING.swipeBatchDrainSpeed,
    emitSpeed: SAND_TUNING.emitSpeed,
    emitConeHalfAngleDeg: SAND_TUNING.emitConeHalfAngleDeg,
    grainParticleRadius: SAND_TUNING.grainParticleRadius,
    grainSpawnClearanceRings: SAND_TUNING.grainSpawnClearanceRings,
    autoSwipeGhostMode: ghostMode,
    autoSwipeRemainingThreshold: AUTO_SWIPE_REMAINING_THRESHOLD,
  };
}

/**
 * Trần pool hạt. Nguồn throttle theo `grainThrottleEntry/Exit`; capacity phải >= entry để throttle là cái CHẶN,
 * không phải pool đầy (pool đầy = emit im lặng trượt, khó truy).
 */
function grainPoolCapacity()         {
  return SAND_TUNING.grainThrottleEntry + 256;
}

/* ======================================================================================================
 * 3 KNOB LỆCH NGUỒN — perf 2026-08-26 (user chốt)
 *
 * File này vốn là bản sao 1:1 GrainTuningConfig. Ba knob dưới đây là NGOẠI LỆ DUY NHẤT, lệch có chủ ý để hạ
 * chi phí `contactAccumulate` — khối chiếm 68% của 1 step ở 6000 hạt (đo: tools/belt-probe/perf.js).
 * Muốn quay về đúng nguồn Unity: đổi lại 3 số này, KHÔNG cần đụng code.
 *
 *   grainThrottleEntry/Exit  6000/5900 -> 5000/4900   (user chốt trần 5000)
 *      Lãi lớn nhất: chi phí contact SIÊU TUYẾN TÍNH theo mật độ (gấp đôi hạt -> ~3.5× chi phí), vì vành belt
 *      chỉ chứa 2400 hạt nên mọi hạt vượt trần đó đều là hạt bị NÉN, sinh thêm cặp chồng lấn.
 *      ⚠ ĐÂY LÀ KNOB DUY NHẤT ĐỔI FEEL RÕ: ít hạt hơn -> đụn thưa hơn, lọ đầy chậm hơn. P6 parity phải đo lại.
 *
 *   grainNeighborGridSubdiv  1 -> 3
 *      Ô lưới mịn hơn (cellSize = 2r/3, ring = 3) -> quét ít ứng viên rỗng hơn. TẬP contact KHÔNG đổi (ring vẫn
 *      phủ đủ 2r), chỉ THỨ TỰ cộng đổi -> lệch mức float, không bit-identical. Build lưới không đắt thêm
 *      (0.089 vs 0.080 ms, chạy 1 lần/step trong khi accumulate chạy `iterations` lần).
 *
 *   grainContactIterations   4 -> 3
 *      Tiết kiệm tuyến tính đúng trên khối đắt nhất. Là knob CHẤT LƯỢNG: ít vòng hơn = gỡ chồng lấn yếu hơn,
 *      đụn cát lún sâu hơn. Nếu play test thấy cát "nhão"/lún thì đây là số phải trả lại 4 TRƯỚC TIÊN.
 * ====================================================================================================== */
return { SAND_TUNING, CONVEYOR_SHAPE, RIG_LAYOUT, PICTURE_CELL_WORLD_SIZE, PICTURE_PIXEL_WORLD, AUTO_SWIPE_REMAINING_THRESHOLD, makeConversionFrontConfig, grainPoolCapacity };
})();

/* ==== game/SdfBuild.ts ==== */
M["game/SdfBuild"] = (function () {
// A1 — BUILDER tường SDF. Port `GrainFlowBackend.BuildSdfField` + `BuildSideCorners` + `BuildFilletedPolyline`
// + `AppendFilletedCorner` + `AppendPolylineSegments` + `BuildWallGrid`
// (ir/code/!_Game_SDK/SandFlow/Flow/Grain/GrainFlowBackend.cs:2731-2995).
//
// P4a đã port phần CLAMP (solver/sdfWalls.ts) nhưng KHÔNG port builder, nên `AdRoot` phải chạy `hasSdf = 0`:
// hạt rơi tự do khỏi vùng tranh rồi bị `killBelowY` loại, escape-guard không chạy. File này đóng lỗ hổng đó.
//
// KHÔNG có toán mới ở đây — chỉ là builder, và mọi hằng số đọc từ SandTuning.ts (đã bake từ ir/tuning.json).
//
// KHÔNG GIAN: mọi thứ dựng ở GEOMETRY-LOCAL (raw coords). Ma trận local->world = TRS(rigPos) × Scale(geomScale).
// Nguồn còn nhân thêm `anchor.localToWorldMatrix` (transform của GO flowRoot); bên Cocos rig KHÔNG có node cha
// riêng — toạ độ world của ad này chính là hệ đó — nên anchor = identity. Đổi ý sau thì sửa ĐÚNG chỗ makeRigMatrix.
//
// KHÔNG PORT (có chủ ý):
// · cửa trượt gateWall (`hasDoor`): nó đóng khe entry khi belt ĐẦY, mà ConveyorController là shell no-op
//   (manifest P2 chuyển sang bake data-only) -> không có nguồn đóng/mở. `doorThr` vẫn tính đúng công thức để
//   bật lại không phải đi tìm số.

const { mat4Identity, thrOf, SEG_STRIDE, WALL_MASK_WORDS } = M["solver/sdfWalls"];
// LETITDROP: import thêm WALL_MASK_WORDS ở trên
const { SAND_TUNING, CONVEYOR_SHAPE, RIG_LAYOUT } = M["game/SandTuning"];

/** Sản phẩm của builder — nhét thẳng vào SolverParams. */

                               

/** TRS(rigPos, identity) × Scale(geomScale), column-major (index = col*4 + row) khớp Unity float4x4. */
function makeRigMatrix(px        , py        , s        )                           {
  const l2w = mat4Identity();
  l2w[0] = s; l2w[5] = s; l2w[10] = s;
  l2w[12] = px; l2w[13] = py; l2w[14] = 0;

  const inv = 1 / s;
  const w2l = mat4Identity();
  w2l[0] = inv; w2l[5] = inv; w2l[10] = inv;
  w2l[12] = -px * inv; w2l[13] = -py * inv; w2l[14] = 0;
  return { l2w, w2l };
}

/**
 * Danh sách góc (LOCAL) 1 BÊN từ ĐÁY (ô entry) đi LÊN + bán kính bo mỗi góc (0 = nhọn/endpoint).
 * Port `BuildSideCorners`. sign = -1 trái / +1 phải.
 */
function buildSideCorners(sign        , frame         , hasChute         , wallX        , funnelTopY        ,
                          wallTop        , chuteInHalf        , chuteTopY        , gapHalf        , rOut        ,
                          frameR        , junctionR        )           {
  const out           = [];
  out.push({ x: sign * gapHalf, y: rOut, r: 0 });                                  // đáy = ô entry (endpoint)
  if (hasChute) out.push({ x: sign * chuteInHalf, y: chuteTopY, r: junctionR });   // đỉnh chute = đáy cạnh chéo
  out.push({ x: sign * wallX, y: funnelTopY, r: frame ? frameR : 0 });             // đỉnh cạnh chéo = góc đáy khung
  if (frame) out.push({ x: sign * wallX, y: wallTop, r: frameR });                 // nóc tường khung
  return out;
}

/**
 * Bo góc B (giữa A-B-C) bán kính r -> append cung tiếp tuyến THAY điểm nhọn B. Port `AppendFilletedCorner`.
 * Góc thẳng/gập -> giữ nhọn.
 */
function appendFilletedCorner(pts          , ax        , ay        , bx        , by        ,
                              cx        , cy        , r        , segs        )       {
  let d1x = ax - bx, d1y = ay - by;
  const l1 = Math.sqrt(d1x * d1x + d1y * d1y);
  if (l1 > 0) { d1x /= l1; d1y /= l1; }
  let d2x = cx - bx, d2y = cy - by;
  const l2 = Math.sqrt(d2x * d2x + d2y * d2y);
  if (l2 > 0) { d2x /= l2; d2y /= l2; }

  let dot = d1x * d2x + d1y * d2y;
  if (dot < -1) dot = -1; else if (dot > 1) dot = 1;
  const theta = Math.acos(dot);
  if (theta < 1e-3 || theta > Math.PI - 1e-3) { pts.push(bx, by); return; }

  const halfT = theta * 0.5;
  let rr = r;
  let back = rr / Math.tan(halfT);
  const maxBack = 0.49 * Math.min(l1, l2);
  if (back > maxBack && maxBack > 1e-5) { back = maxBack; rr = back * Math.tan(halfT); }

  const t1x = bx + d1x * back, t1y = by + d1y * back;
  const t2x = bx + d2x * back, t2y = by + d2y * back;
  let bisX = d1x + d2x, bisY = d1y + d2y;
  const bl = Math.sqrt(bisX * bisX + bisY * bisY);
  if (bl > 0) { bisX /= bl; bisY /= bl; }
  const dist = rr / Math.sin(halfT);
  const ccx = bx + bisX * dist, ccy = by + bisY * dist;

  const a1 = Math.atan2(t1y - ccy, t1x - ccx);
  const a2 = Math.atan2(t2y - ccy, t2x - ccx);
  // Mathf.DeltaAngle: đưa hiệu góc về (-180, 180] rồi mới đổi lại radian.
  let delta = a2 - a1;
  while (delta > Math.PI) delta -= 2 * Math.PI;
  while (delta < -Math.PI) delta += 2 * Math.PI;

  const n = Math.max(1, segs);
  for (let i = 0; i <= n; i++) {
    const ang = a1 + delta * (i / n);
    pts.push(ccx + rr * Math.cos(ang), ccy + rr * Math.sin(ang));
  }
}

/** Port `BuildFilletedPolyline` — trả mảng phẳng x,y,x,y. Đầu/cuối GIỮ nguyên (endpoint không bo). */
function buildFilletedPolyline(corners          , arcSegs        )           {
  const pts           = [];
  if (corners.length === 0) return pts;
  pts.push(corners[0].x, corners[0].y);
  for (let i = 1; i < corners.length - 1; i++) {
    const r = corners[i].r;
    if (r > 1e-4) {
      appendFilletedCorner(pts, corners[i - 1].x, corners[i - 1].y, corners[i].x, corners[i].y,
                           corners[i + 1].x, corners[i + 1].y, r, arcSegs);
    } else {
      pts.push(corners[i].x, corners[i].y);
    }
  }
  const last = corners[corners.length - 1];
  pts.push(last.x, last.y);
  return pts;
}

/** Port `AppendPolylineSegments` — nối điểm liên tiếp, BỎ đoạn 0 chiều dài (ngưỡng sqrMagnitude 1e-8 của nguồn). */
function appendPolylineSegments(segs          , pts          )       {
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i], ay = pts[i + 1], bx = pts[i + 2], by = pts[i + 3];
    const dx = bx - ax, dy = by - ay;
    if (dx * dx + dy * dy < 1e-8) continue;
    segs.push(ax, ay, bx, by);
  }
}

/**
 * Dựng toàn bộ rig tường: stadium ring (annulus giải analytic) + segment phễu/chute/khung + broad-phase grid.
 * Port `BuildSdfField`.
 */
function buildSdfRig()         {
  const T = SAND_TUNING;
  const shape = CONVEYOR_SHAPE;

  const halfBody = shape.bodyLength * 0.5;
  const rIn = Math.max(0, shape.innerHoleRadius);
  const rOut = rIn + shape.channelWidth;
  const gapHalf = Math.min(T.entryGapWidth * 0.5, halfBody * 0.9);
  const mouthHalf = T.funnelMouthHalfWidth;
  const geomScale = Math.max(0.0001, RIG_LAYOUT.geomScale);

  // FrameWallOutset là quãng đẩy tường khung RA (đơn vị WORLD) -> chia geomScale để về local. 0 = hình học gốc.
  const wallX = mouthHalf + Math.max(0, T.frameWallOutset) / geomScale;
  const chuteLength = Math.max(0, T.chuteLength);
  const hasChute = chuteLength > 1e-3;
  const chuteInHalf = hasChute ? Math.max(0.01, T.chuteInputWidth * 0.5) : gapHalf;
  const chuteTopY = rOut + chuteLength;
  const funnelTopY = chuteTopY + T.funnelHeight;
  const frame = T.buildFrameWalls;
  const frameExtent = T.frameWallHeight + T.frameWallExtraHeight;
  const wallTop = funnelTopY + frameExtent;

  const frameR = Math.max(0, T.frameCornerRadius);
  const junctionR = Math.max(0, T.chuteJunctionCornerRadius);
  // Mathf.Clamp(capSegments / 4, 2, 16) — capSegments là int nên phép chia là INT DIVISION bên C#.
  const arcSegs = Math.min(16, Math.max(2, Math.trunc(T.capSegments / 4)));

  const left = buildSideCorners(-1, frame, hasChute, wallX, funnelTopY, wallTop, chuteInHalf, chuteTopY,
                                gapHalf, rOut, frameR, junctionR);
  const right = buildSideCorners(+1, frame, hasChute, wallX, funnelTopY, wallTop, chuteInHalf, chuteTopY,
                                 gapHalf, rOut, frameR, junctionR);

  const segList           = [];
  if (frame && T.buildTopWall) {
    // Hàn 1 polyline: trái (đáy->nóc) + phải ĐẢO (nóc->đáy) => 2 góc NÓC trở thành interior nên được bo frameR.
    right.reverse();
    appendPolylineSegments(segList, buildFilletedPolyline(left.concat(right), arcSegs));
  } else {
    appendPolylineSegments(segList, buildFilletedPolyline(left, arcSegs));
    appendPolylineSegments(segList, buildFilletedPolyline(right, arcSegs));
  }
  const segments = new Float32Array(segList);
  const segmentCount = (segments.length / SEG_STRIDE) | 0;

  const { l2w, w2l } = makeRigMatrix(RIG_LAYOUT.rigPositionX, RIG_LAYOUT.rigPositionY, geomScale);

  const sdf                = {
    worldToLocal: w2l,
    localToWorld: l2w,
    halfBody,
    rIn,
    rOut,
    gapHalf,
    // edgeRadius/radiusLocal là số WORLD trong config -> đổi sang local. KHÔNG chia thì thr nuốt trọn
    // channelWidth và dải tường chứa vùng SỤP ÂM (nguồn ghi rõ bẫy này ngay tại chỗ khởi tạo).
    edgeRadius: T.edgeRadius / geomScale,
    radiusLocal: T.grainParticleRadius / geomScale,
    doorThr: ((T.edgeRadius + T.grainParticleRadius) / geomScale) * Math.max(0, T.grainGateWallThicknessMul),
    beltHalfX: halfBody + rOut,
    beltTopY: rOut,
    segmentCount,

    respawnLocalX: 0,
    respawnLocalY: funnelTopY,
    chuteInHalf,
    wallX,
    chuteTopY,
    funnelTopY,
    wallTop: frame ? wallTop : funnelTopY,
    hasTopWall: frame && T.buildTopWall ? 1 : 0,
    bboxHalfX: Math.max(halfBody + rOut, wallX),
  };

  return { sdf, segments, ...buildWallGrid(sdf, segments, segmentCount) };
}

/** Dải ô mà AABB của segment `s` nở thêm `pad` phủ tới (đã clamp vào grid). Port `WallGridCellRange`. */
function cellRange(segs              , s        , originX        , originY        , cell        ,
                   nx        , ny        , pad        , out            )       {
  const o = s * SEG_STRIDE;
  const ax = segs[o], ay = segs[o + 1], bx = segs[o + 2], by = segs[o + 3];
  const minX = Math.min(ax, bx) - pad, maxX = Math.max(ax, bx) + pad;
  const minY = Math.min(ay, by) - pad, maxY = Math.max(ay, by) + pad;
  const cl = (v        , hi        ) => (v < 0 ? 0 : (v > hi ? hi : v));
  out[0] = cl(Math.floor((minX - originX) / cell), nx - 1);
  out[1] = cl(Math.floor((maxX - originX) / cell), nx - 1);
  out[2] = cl(Math.floor((minY - originY) / cell), ny - 1);
  out[3] = cl(Math.floor((maxY - originY) / cell), ny - 1);
}

/**
 * Broad-phase uniform-grid trên mảng segment. Port `BuildWallGrid`.
 *
 * Bin CONSERVATIVE (segment vào MỌI ô mà AABB nở (roam+thr) phủ tới) = siêu tập của "segment có thể clamp một
 * điểm nào đó trong ô" -> thừa ứng viên KHÔNG đổi kết quả, chỉ tốn thêm vài phép so. Pass fill duyệt s TĂNG DẦN
 * nên danh sách mỗi ô tự sắp tăng = giữ nguyên thứ tự clampSegment.
 *
 * `ulong` của nguồn -> cặp (lo, hi) Uint32 đúng như solver/sdfWalls.ts đã quy ước.
 */
/* LETITDROP: export */ function buildWallGrid(sdf               , segs              , segCount        )
                                                                                                 {
  const off = {
    grid: { originX: 0, originY: 0, cellSize: 1, nx: 1, ny: 1, roam: 0, enabled: 0, maskValid: 0 }                 ,
    cellStart: new Int32Array(1),
    cellItems: new Int32Array(0),
    cellMask: new Uint32Array(2),
  };
  if (!SAND_TUNING.grainWallGridEnabled || segCount <= 0) return off;

  const thr = sdf.maxThr ?? thrOf(sdf);   // LETITDROP: maxThr
  const cell = Math.max(1e-4, SAND_TUNING.grainWallGridCellMul) * thr;
  const roam = cell;              // A = cạnh ô (1 knob nuôi cả 2, đúng nguồn)
  const pad = roam + thr;

  let loX = Infinity, loY = Infinity, hiX = -Infinity, hiY = -Infinity;
  for (let s = 0; s < segCount; s++) {
    const o = s * SEG_STRIDE;
    loX = Math.min(loX, segs[o], segs[o + 2]);
    loY = Math.min(loY, segs[o + 1], segs[o + 3]);
    hiX = Math.max(hiX, segs[o], segs[o + 2]);
    hiY = Math.max(hiY, segs[o + 1], segs[o + 3]);
  }
  loX -= pad; loY -= pad; hiX += pad; hiY += pad;
  const nx = Math.max(1, Math.ceil((hiX - loX) / cell));
  const ny = Math.max(1, Math.ceil((hiY - loY) / cell));

  // mask 1 bit/segment -> chỉ dựng được khi segCount <= 64. Vượt trần: đường INTEGRATE quét trọn (maskValid=0),
  // đường CONTACT/CSR không đổi.
  const maskOk = segCount <= 32 * WALL_MASK_WORDS;   // LETITDROP: 64 -> 128 segment
  const grid                = {
    originX: loX, originY: loY, cellSize: cell, nx, ny, roam, enabled: 1, maskValid: maskOk ? 1 : 0,
  };

  const cellTotal = nx * ny;
  const counts = new Int32Array(cellTotal);
  const r = new Int32Array(4);

  for (let s = 0; s < segCount; s++) {
    cellRange(segs, s, loX, loY, cell, nx, ny, pad, r);
    for (let gy = r[2]; gy <= r[3]; gy++) for (let gx = r[0]; gx <= r[1]; gx++) counts[gy * nx + gx]++;
  }
  const cellStart = new Int32Array(cellTotal + 1);
  let running = 0;
  for (let c = 0; c < cellTotal; c++) { cellStart[c] = running; running += counts[c]; }
  cellStart[cellTotal] = running;

  const cellItems = new Int32Array(running);
  const cellMask = new Uint32Array(maskOk ? cellTotal * WALL_MASK_WORDS : WALL_MASK_WORDS)   /* LETITDROP */;
  const cursor = new Int32Array(cellTotal);

  for (let s = 0; s < segCount; s++) {
    cellRange(segs, s, loX, loY, cell, nx, ny, pad, r);
    const word = s >> 5, bit = (1 << (s & 31)) >>> 0;   // LETITDROP: từ thứ word, bit thứ s&31 (thay cặp lo/hi)
    for (let gy = r[2]; gy <= r[3]; gy++) {
      for (let gx = r[0]; gx <= r[1]; gx++) {
        const c = gy * nx + gx;
        cellItems[cellStart[c] + cursor[c]] = s;
        cursor[c]++;
        if (maskOk) {
          const w = c * WALL_MASK_WORDS + word;              // LETITDROP
          cellMask[w] = (cellMask[w] | bit) >>> 0;
        }
      }
    }
  }
  return { grid, cellStart, cellItems, cellMask };
}
return { buildSdfRig, buildWallGrid };
})();

var api = {}; Object.keys(M).forEach(function (k) { Object.assign(api, M[k]); });
root.SandSolver = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
