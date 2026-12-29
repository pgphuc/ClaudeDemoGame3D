# AGENT C — BUILD GAME DEMO (agent nặng nhất)

> Đây là agent tốn token nhiều nhất → cho nó đủ thứ để KHÔNG phải đoán, và CHỈ
> đọc text (không đọc video/ảnh gốc). Tái dùng engine template để khỏi sinh lại
> boilerplate three.js mỗi lần.

## INPUT (chỉ text + asset, KHÔNG video/ảnh gameplay)
- `MECHANIC_ORIGINAL.txt`  (từ Agent A)
- `MECHANIC_CHANGES.txt`   (từ Agent B)
- `assets_fbx.js`          (từ `scripts/embed_fbx.js` — KHÔNG tự sinh lại)
- Engine template (khung bất biến): thư mục `engine_template/` gồm:
  - `lib/` (three r136 global, FBXLoader, fflate, NURBS)
  - `game.html` (vỏ UI + CSS)
    - `game.html` trong template mang HUD/CSS mẫu của ArcheroDemo (id #hudTop, #waveRow, #heroBar, overlay #ovPause/#ovCard/#ovEnd...) — Agent C GIỮ khung stage/canvas/script-load và VIẾT LẠI phần HUD DOM + overlay theo mechanic của game mình, không giữ nguyên HUD Archero.
  - `tools/` (run.js, run.sh, build_single.js) — Agent C **tự viết thêm** `tools/test_*.js`
    riêng cho mechanic của game mình (không có sẵn trong template).
- Template handoff: `templates/BUILD_HANDOFF.txt`

## OUTPUT
- `game_core.js` hoàn chỉnh (TOÀN BỘ logic game ở đây — đây là file C viết chính).
- Nếu cần: chỉnh nhẹ `game.html` (chỉ UI) và CFG.
- 1 file `.html` self-contained qua `node tools/build_single.js`.
- 1 file `BUILD_HANDOFF.txt` điền theo template (để Agent D / session sau dùng).

## HAI GIAI ĐOẠN (prompt nói rõ đang ở giai đoạn nào)
**Giai đoạn 1 — GRAYBOX** (mặc định ở lần build đầu):
- 1 level đủ luật core, hình đơn giản, màu phẳng, HUD đọc được.
- KHÔNG art, không thêm level, không cân độ khó, không viết/chạy bot.
- Test: `test_win.js` và tối đa 2-3 test luật core.
- Ghi đè ràng buộc "dùng asset trong `asset_map`" bên dưới, chỉ ở giai đoạn này.
- Handoff ghi `GIAI ĐOẠN: GRAYBOX (chưa chốt luật)`. Xong thì dừng, chờ user chốt luật.

**Giai đoạn 2 — FULL** (chỉ khi user đã chốt luật, hoặc user yêu cầu rõ bỏ graybox):
- Art/asset, các level còn lại, balance, juice. Ràng buộc asset áp dụng.
- Handoff ghi `GIAI ĐOẠN: FULL (luật chốt ngày <YYYY-MM-DD>)`.
- User đổi luật core giữa chừng: áp dụng và xác nhận luật trước, rồi mới cân lại level.

## RÀNG BUỘC BẮT BUỘC (lấy từ MECHANIC_CHANGES mục D)
- Dùng ĐÚNG asset khai báo trong `Assets/asset_map.json` (đã nhúng vào `assets_fbx.js`), KHÔNG tự vẽ thay; key thiếu FBX → primitive fallback cùng kích thước qua `AssetLoader`. Không có texture → màu material thuần.
- KHÔNG convert GLB, KHÔNG dùng Python. FBXLoader.parse nạp trực tiếp trong browser.
- three.js r136 GLOBAL (biến THREE.*, KHÔNG ES module) → đóng gói 1 file bằng nối `<script>`.
- Sản phẩm cuối: 1 file HTML self-contained, mở bằng double-click.
- Tạo lưới màu runtime bằng canvas 2D + 1 InstancedMesh (đổi instanceColor) — nhẹ.

## NHIỆM VỤ
1. Hợp nhất GỐC + DELTA thành mechanic chốt. Với mỗi [ADD/MOD/DEL], ghi chú trong
   code mình áp dụng ở hàm nào.
2. Viết `game_core.js`: CFG (đầu file) + load FBX (giai đoạn FULL) + sinh level + vòng lặp game.
3. Expose `window.__game` (CFG, state, các hàm test) để Agent D tự động hoá được.
4. Build 1 file qua `build_single.js`, tự chụp 1 ảnh bằng `node tools/run.js` để kiểm tra layout.
5. Viết `BUILD_HANDOFF.txt`.

## QUY TẮC CHẠY LỆNH
- `node tools/run.js <html> <out.png> <waitMs> [test.js]`; cả bộ test:
  `node tools/run.js --suite <html> [--only win,lose] [--out <dir>] [--jobs N]`.
  Env: `LV`, `SIZE`, `SW=1`, `TIMEOUT`, `SEED`. Test phải step đồng bộ hoặc return
  promise; test nặng (nhiều seed) tách thành nhiều `test_*.js`.
- KHÔNG `sleep`/polling để chờ. Dưới ~150 s: foreground kèm timeout; lâu hơn:
  `run_in_background` rồi làm việc khác hoặc kết thúc lượt. Không gửi song song nhiều
  lệnh chờ (chúng xếp hàng).
- Bot/solver/balance: luật chưa chốt thì chỉ kiểm level thắng được. Đã chốt: ~60 s mỗi
  lần, ít ván để so phương án, 1 lần chạy lớn cho lựa chọn cuối.
- Script ghi tiến độ ra log để dừng giữa chừng vẫn còn kết quả.
- Mỗi vòng fix chỉ chạy test liên quan; full suite 1 lần trước khi bàn giao.

## NGUYÊN TẮC TIẾT KIỆM TOKEN
- KHÔNG đọc lại video/ảnh gameplay — mọi thứ cần đã nằm trong 2 file `.txt`.
- KHÔNG sinh lại nội dung `lib/`, `tools/`, `assets_fbx.js` — chúng là bất biến.
- Nếu spec mâu thuẫn nhau → DỪNG, hỏi 1 câu gọn, không tự bịa.

## TIÊU CHÍ HOÀN THÀNH
- `run.js` chụp được ảnh, in `ready=true`.
- Một test kịch bản (vd `test_win.js`) chạy ra `CODE_RESULT` hợp lý.
- File `.html` self-contained mở được, đúng mechanic (graybox: để user chốt luật).
- `BUILD_HANDOFF.txt` ghi đúng dòng `GIAI ĐOẠN:`.
