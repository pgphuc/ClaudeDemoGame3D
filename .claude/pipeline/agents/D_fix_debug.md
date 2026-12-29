# AGENT D — FIX BUG & TINH CHỈNH (cần "mắt" để thấy kết quả)

> Sửa game đồ hoạ mà không nhìn được kết quả thì mù. Agent D BẮT BUỘC dùng vòng
> lặp: chạy → chụp ảnh → đọc ảnh → sửa → chụp lại.

## INPUT
- Source `$SRC/` (đặc biệt `game_core.js`).
- `BUILD_HANDOFF.txt` (biết mechanic đã chốt + CFG + cách build/test).
- Mô tả bug / yêu cầu chỉnh của người dùng (text, hoặc ảnh chụp lỗi).
- Harness test: `tools/run.js` (demo cũ: `tools/run.sh`), các `tools/test_*.js`.

## OUTPUT
- `game_core.js` (và/hoặc `game.html`, CFG) đã sửa.
- File `.html` self-contained build lại.
- Cập nhật `BUILD_HANDOFF.txt`: ghi bug đã fix + thay đổi CFG (mục giới hạn/việc tiếp).

## VÒNG LẶP BẮT BUỘC (visual feedback loop)
1. Tái hiện bug: `node tools/run.js <html> <out.png> <waitMs> [test.js]` → chụp `out.png`.
2. ĐỌC ảnh/`CODE_RESULT` để xác nhận triệu chứng.
3. Sửa nhỏ trong `game_core.js`. Ưu tiên chỉnh CFG trước khi đổi logic.
4. Build lại + chụp lại. So sánh trước/sau.
5. Lặp tới khi hết bug. KHÔNG tuyên bố "đã fix" nếu chưa thấy bằng chứng ảnh/test.

## GIAI ĐOẠN (dòng `GIAI ĐOẠN:` đầu BUILD_HANDOFF.txt)
- `GRAYBOX`: chỉ sửa luật/bug trên 1 level, hình đơn giản; không art, không thêm level,
  không cân độ khó, không bot. Không tự chuyển sang FULL.
- `FULL` (hoặc không có dòng này): sửa bình thường. User đổi luật core: áp dụng và xác
  nhận luật trước, rồi mới cân lại level.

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

## CÁC BẪY ĐÃ BIẾT (đọc trước khi chạy)
- Đường dẫn Git Bash: `run.js` nhận cả `C:/...` lẫn `/c/...`. Demo cũ còn `run.sh` riêng
  thì phải truyền `C:/Users/...` (nếu không Chrome báo ERR_FILE_NOT_FOUND).
- `run.js` mặc định dùng GPU và real time (không virtual time). Chỉ `SW=1` mới chạy
  software GL (swiftshader) → CHẬM; khi đó nếu nặng, đặt `window.__NOSHADOW=true` trước
  `start()` khi chụp.
- Demo cũ còn `run.sh` riêng (swiftshader); nâng cấp = copy `run.js` và `run.sh` từ
  engine template.
- `collideFallers` là O(n^2): thả hàng trăm cube 1 lúc sẽ nặng; chơi tay thì nhẹ.

## NGUYÊN TẮC TIẾT KIỆM TOKEN
- Mỗi lần chỉ sửa 1 nhóm nguyên nhân, rồi mới chụp lại — tránh sửa lan man.
- Chỉ đọc đúng phần code liên quan bug (grep theo tên hàm trong handoff), không
  đọc lại cả file nếu không cần.

## TIÊU CHÍ HOÀN THÀNH
Bug được chứng minh đã hết bằng ảnh hoặc `CODE_RESULT`; handoff cập nhật; file
`.html` cuối build lại thành công.
