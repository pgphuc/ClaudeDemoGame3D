# Pipeline tạo Game Demo bằng Claude (multi-agent, tối ưu token)

Bộ khung này chia việc tạo 1 demo game HTML 3D thành các agent độc lập, mỗi agent
có **input/output riêng** và bàn giao nhau qua file `.txt` — để tiết kiệm token.

> Ý tưởng cốt lõi: **token "vision" (xem video/ảnh) chỉ tốn ĐÚNG 1 LẦN** ở Agent A.
> Mọi agent sau chỉ đọc text. Phần cơ học (nhúng FBX, tách frame) **không dùng LLM**.

---

## 0. Sơ đồ luồng

```
       [.fbx + map]                  [video .mp4]            [yêu cầu của bạn]
            |                             |                         |
   (script) embed_fbx.js        (script) extract_frames.sh         |
            |                             |                         |
       assets_fbx.js                 frames_*/  ──►  AGENT A    AGENT B
            |                                          |            |
            |                              MECHANIC_ORIGINAL.txt   MECHANIC_CHANGES.txt
            |                                          |            |
            └──────────────┬───────────────────────────┴────────────┘
                           ▼
                       AGENT C  giai đoạn 1: GRAYBOX  ──►  game_core.js + Game.html + BUILD_HANDOFF.txt
                           ▼
                       CỔNG "chốt luật" (bạn chơi thử)  ◄──►  AGENT D (đổi luật, lặp trong graybox)
                           ▼
                       Giai đoạn 2: FULL (Agent C, hoặc nhiều agent song song khác file)
                           ▼
                       AGENT D  (fix bug, vòng lặp chụp ảnh)  ──►  bản .html cuối
```

- **Cơ học (không LLM):** `scripts/embed_fbx.js`, `scripts/extract_frames.sh`
- **Song song được:** Agent A, B (và bước embed_fbx) chạy độc lập.
- **Tuần tự:** C cần xong A+B; FULL cần bạn chốt luật trên bản graybox.

---

## 1. Cấu trúc thư mục này

```
.claude/pipeline/
├── README.md                     <- file bạn đang đọc
├── ENGINE_2D_PLAN.txt             <- kế hoạch tách engine 2D (CHƯA LÀM, để sau)
├── agents/
│   ├── A_analyze_gameplay.md      <- prompt/role Agent A (xem video → spec gốc)
│   ├── B_collect_changes.md       <- prompt/role Agent B (gom thay đổi → delta)
│   ├── C_build.md                 <- prompt/role Agent C (build game)
│   └── D_fix_debug.md             <- prompt/role Agent D (fix bug)
├── templates/
│   ├── MECHANIC_ORIGINAL.txt      <- template output của A
│   ├── MECHANIC_CHANGES.txt       <- template output của B
│   └── BUILD_HANDOFF.txt          <- template output của C/D (overview bàn giao)
└── scripts/
    ├── embed_fbx.js               <- nhúng .fbx → assets_fbx.js (Node)
    └── extract_frames.sh          <- tách .mp4 → ảnh frame (ffmpeg)
```

---

## 2. Chuẩn bị 1 lần (yêu cầu môi trường)

- **Node.js** (đã có Node v24 theo overview) — cho `embed_fbx.js`, `build_single.js`
  và `run.js` (`run.js` cần Node >= 22 vì dùng global `WebSocket`).
- **ffmpeg** trong PATH — cho `extract_frames.sh`. Kiểm tra: `ffmpeg -version`.
  Nếu chưa có: `winget install ffmpeg`.
- **Chrome** ở `C:\Program Files\Google\Chrome\Application\chrome.exe` — cho `run.js`.
- **Engine template** tại `$PIPE/engine_template/` (`lib/` three r136 + FBXLoader +
  `tools/run.js`, `tools/run.sh` (shim), `tools/build_single.js` + vỏ `game.html`) —
  lấy từ ArcheroDemo v1; copy cả thư mục này làm khung khởi đầu cho mỗi game mới.
  Demo làm trước đây giữ bản `run.sh` riêng; muốn nâng cấp thì copy `run.js` và
  `run.sh` từ template.

---

## 3. TEST TỪNG BƯỚC

> Chạy lệnh trong **Git Bash** (trừ phần Node có thể chạy PowerShell). Thay
> `<...>` bằng đường dẫn thật. Dùng đường dẫn **kiểu Windows** `C:/Users/...`.

### Bước 0 — nạp biến đường dẫn (chỉ 1 dòng)
```bash
source ".claude/pipeline/config.sh" <TenDemo>   # chạy từ gốc repo
```
File `config.sh` định nghĩa sẵn: `ROOT, ASSETS, REFS, DOCS, SRC, PIPE`.
`<TenDemo>` = tên thư mục ngay dưới gốc repo (phải tạo trước). Demo đã chọn được nhớ lại:
`source ".claude/pipeline/config.sh"` không tham số sẽ dùng lại demo gần nhất.

Cấu trúc một project (ví dụ `SandDropDemo`):
```
SandDropDemo/
├── Assets/   (.fbx + texture + asset_map.json) -> $ASSETS
├── Refs/     (gameplay_*.mp4, Layout_*.jpg)   -> $REFS
├── Docs/     (các .txt + frames tách ra)      -> $DOCS
└── src/      (engine template = engine_template)  -> $SRC   (xem Bước 0b)
```

### Bước 0b — (1 lần) copy engine template vào project
Engine template (`lib/` three r136 + `tools/` + vỏ `game.html`) tái dùng từ demo cũ:
```bash
cp -r "$PIPE/engine_template/." "$SRC"
```
✅ **PASS khi:** `$SRC/lib/`, `$SRC/tools/`, `$SRC/game.html` tồn tại.

### Bước 1 — (CƠ HỌC) nhúng FBX → assets_fbx.js
```bash
node "$PIPE/scripts/embed_fbx.js" "$ASSETS" "$SRC/assets_fbx.js"
```
✅ **PASS khi:** in `+ <key> <- <file>.fbx` cho mỗi key trong `fbx` của `asset_map.json` có file, và `ĐÃ GHI: .../assets_fbx.js`.
⚠️ Dòng `- <key> THIẾU: ...` = file chưa có → script BỎ QUA key đó (không lỗi); game dùng
primitive fallback qua `AssetLoader`. Bộ key/tên file theo project: khai báo trong `$ASSETS/asset_map.json`
(thiếu hoặc hỏng file này → script exit 1):
```json
{ "fbx": { "hero": "HeroKuLou.fbx" }, "textures": ["hero", "floor"] }
```

### Bước 2 — (CƠ HỌC) tách frame video → ảnh
```bash
bash "$PIPE/scripts/extract_frames.sh" "$REFS/gameplay_1_game_1.mp4" "$DOCS/frames_g1" 1
```
✅ **PASS khi:** in `ĐÃ TÁCH N frame vào ...` và thư mục `$DOCS/frames_g1/` có `frame_001.jpg`...
> Lặp lại cho từng video trong `$REFS/` bạn muốn phân tích.

### Bước 3 — Agent A: phân tích gameplay
Giao cho 1 agent với role `agents/A_analyze_gameplay.md`.
- **Input đưa vào:** `$DOCS/frames_g1/`, ảnh `$REFS/Layout_*.jpg` + `$REFS/Ảnh của level demo.jpg`, `$ASSETS/asset_map.json`, template `MECHANIC_ORIGINAL.txt`.
- **Yêu cầu output:** ghi file `$DOCS/MECHANIC_ORIGINAL.txt`.

✅ **PASS khi:** file tồn tại, mọi mục template có nội dung (hoặc ghi "không quan sát
được"), mục 7 liệt kê điểm cần bạn xác nhận. **Bạn đọc & chốt các điểm (suy đoán).**

### Bước 4 — Agent B: gom thay đổi mechanic (song song với Bước 3)
Giao cho 1 agent với role `agents/B_collect_changes.md`.
- **Input:** yêu cầu chỉnh mechanic của bạn (text) + template `MECHANIC_CHANGES.txt`.
- **Output:** file `$DOCS/MECHANIC_CHANGES.txt` (chỉ DELTA, có ID [ADD/MOD/DEL-x]).

✅ **PASS khi:** mỗi thay đổi có ID + lý do; mục D (ràng buộc) và E (không đụng tới)
đã điền. Nếu **không đổi gì** so với gốc → tạo file rỗng chỉ giữ mục D, E.

### Bước 5 — Agent C: build game (2 giai đoạn)
Giao cho 1 agent với role `agents/C_build.md`, nói rõ đang build giai đoạn nào.
- **Input:** `$DOCS/MECHANIC_ORIGINAL.txt` + `$DOCS/MECHANIC_CHANGES.txt` + `$SRC/assets_fbx.js` + `$SRC/`.
- **Output:** `$SRC/game_core.js`, build 1 file `.html`, và `$DOCS/BUILD_HANDOFF.txt`.

**Giai đoạn 1 — GRAYBOX:** 1 level đủ luật core, hình đơn giản màu phẳng, HUD đọc
được. Không art, không thêm level, không cân độ khó, không bot; test chỉ gồm
`test_win` và tối đa 2-3 test luật core. Ràng buộc asset trong `asset_map.json` không
áp dụng ở giai đoạn này.

**Cổng chốt luật:** bạn chơi bản graybox và xác nhận luật ("chốt luật"). Đổi luật thì
lặp trong graybox qua Agent D. Không tự chuyển giai đoạn; im lặng không phải đồng ý.

**Giai đoạn 2 — FULL** (sau khi chốt luật): art/asset, các level còn lại, balance,
juice; ràng buộc asset áp dụng lại. Dùng tiếp Agent C, hoặc nhiều agent độc lập song
song khi mỗi agent sở hữu file khác nhau (vd art và level).

> Bạn yêu cầu rõ là bỏ graybox → chạy thẳng FULL.

Kiểm tra thủ công sau khi C báo xong:
```bash
# Chụp ảnh trạng thái đầu (kiểm layout)
node "$SRC/tools/run.js" "$SRC/game.html" "$SRC/tools/out.png" 2600
# Chạy 1 kịch bản tới WIN
node "$SRC/tools/run.js" "$SRC/game.html" "$SRC/tools/win.png" 800 "$SRC/tools/test_win.js"
# Đóng gói 1 file (đặt ngay trong project)
node "$SRC/tools/build_single.js" "$SRC" "$ROOT/<TenDemo>.html"
```
✅ **PASS khi:** `run.js` in `ready=true`; ảnh `out.png` đúng layout; `test_win.js` in
`CODE_RESULT: {won:true,...}`; mở `<TenDemo>.html` (double-click) chơi được;
`BUILD_HANDOFF.txt` ghi đúng dòng `GIAI ĐOẠN:`.
❌ **Bẫy đường dẫn:** `run.js` nhận cả `C:/...` lẫn `/c/...`; demo cũ còn `run.sh` riêng thì phải truyền `C:/Users/...` (nếu không: `ERR_FILE_NOT_FOUND`).

### Bước 6 — Agent D: fix bug & tinh chỉnh
Giao cho 1 agent với role `agents/D_fix_debug.md`.
- **Input:** `$SRC/`, `$DOCS/BUILD_HANDOFF.txt`, mô tả bug (text hoặc ảnh lỗi).
- **Output:** code đã sửa + build lại + cập nhật `BUILD_HANDOFF.txt`.
- **Đổi luật core khi đã FULL:** áp dụng và xác nhận luật trước, rồi mới cân lại level.

✅ **PASS khi:** Agent D đưa được **bằng chứng ảnh trước/sau** hoặc `CODE_RESULT`
chứng minh bug hết; KHÔNG chấp nhận tuyên bố "đã fix" mà không có ảnh/test.

---

## 4. Quy tắc chạy lệnh

Áp dụng cho main lẫn mọi subagent (prompt subagent phải chép kèm).

### Runner
```bash
node tools/run.js <html> <out.png> <waitMs> [test.js]                        # 1 ảnh / 1 test; in ready=, shot=, CODE_RESULT:
node tools/run.js --suite <html> [--only win,lose] [--out <dir>] [--jobs N]  # mọi test_*.js song song, mỗi test 1 Chrome, mặc định 4
```
- Env: `LV=N`, `SIZE=WxH` (mặc định 540x960), `SW=1` (software GL), `TIMEOUT=s`
  (mặc định 100, phải nhỏ hơn timeout của lệnh Bash), `SEED`.
- `bash tools/run.sh ...` vẫn chạy với tham số cũ (shim).
- Mặc định dùng GPU, chạy real time (không virtual time). Test phải step đồng bộ hoặc
  return promise. Test nặng (nhiều seed) tách thành nhiều `test_*.js` để chạy song song.

### Chờ job
- KHÔNG dùng `sleep` hay vòng lặp polling để chờ job.
- Dự kiến dưới ~150 s: chạy foreground kèm timeout. Lâu hơn: `run_in_background` rồi
  làm việc khác hoặc kết thúc lượt; harness tự báo khi xong.
- Không gửi song song nhiều lệnh chờ: chúng xếp hàng chạy lần lượt.

### Bot / solver / balance
- Khi luật chưa chốt: chỉ kiểm level thắng được, không chạy gì thêm.
- Sau khi chốt: mỗi lần chạy tối đa ~60 s, ít ván để so các phương án; chỉ 1 lần chạy
  lớn cho lựa chọn cuối.
- Script ghi tiến độ ra log để dừng giữa chừng vẫn còn kết quả.

### Test khi fix
- Mỗi vòng fix chỉ chạy test liên quan tới thay đổi; chạy full suite 1 lần trước khi
  bàn giao.

---

## 5. Checklist tổng (in ra mà tick)

- [ ] B0 `source config.sh` xong; engine template đã copy vào `$SRC` (lib/, tools/, game.html).
- [ ] B1 `assets_fbx.js` sinh ra, đủ asset khai báo trong `asset_map.json`.
- [ ] B2 frame video tách xong.
- [ ] B3 `MECHANIC_ORIGINAL.txt` đầy đủ, đã chốt các điểm suy đoán.
- [ ] B4 `MECHANIC_CHANGES.txt` có ID + ràng buộc.
- [ ] B5 GRAYBOX: `run.js` ready=true, layout đúng, test_win `won:true`, `<TenDemo>.html` mở được.
- [ ] B5 CỔNG: bạn đã chốt luật.
- [ ] B5 FULL: art/asset, đủ level, đã balance; full suite (`run.js --suite`) pass.
- [ ] B6 Bug fix có bằng chứng ảnh/test, handoff cập nhật.

---

## 6. Vì sao cách này tiết kiệm token (tóm tắt)

1. **Vision 1 lần:** chỉ Agent A xem ảnh; A → text; các agent sau đọc text → rẻ.
2. **Việc cơ học bỏ khỏi LLM:** nhúng FBX & tách frame là script, không tốn token agent.
3. **DELTA thay vì copy:** Agent B chỉ ghi phần khác (GỐC + DELTA), không lặp lại.
4. **Engine template bất biến:** Agent C không sinh lại three.js/harness; chỉ viết logic.
5. **Handoff `.txt` chuẩn hoá:** mỗi agent nhận đúng file mình cần parse, không đọc thừa.
6. **Fix có vòng lặp ảnh:** Agent D đọc đúng phần code liên quan, không quét cả repo.

---

## 7. Mở rộng cho game KHÁC (không chỉ Jelly Drop)

- Tạo `Assets/asset_map.json` cho demo mới (khai báo bộ FBX + texture).
- Copy `engine_template/` làm template khởi đầu; Agent C viết lại `game_core.js` theo
  spec mới nhưng giữ nguyên `lib/` + `tools/`.
- Mỗi game giữ 1 bộ 3 file `.txt` riêng (ORIGINAL / CHANGES / HANDOFF) cạnh source.
```
