# config.sh — đường dẫn dùng chung cho cả pipeline. KHÔNG cần sửa file này khi đổi demo.
#
#   source ".../.claude/pipeline/config.sh" <TenDemo>   # chọn demo (nhớ cho các lần sau)
#   source ".../.claude/pipeline/config.sh"             # dùng lại demo đã chọn gần nhất
#
# <TenDemo> = tên thư mục ngay dưới gốc repo; demo mới thì tạo thư mục trước.
# Demo đang chọn lưu ở .claude/pipeline/.active_demo (riêng từng máy, không commit).
# Path ra dạng "C:/..." (pwd -W), KHÔNG phải "/c/..." (Chrome trong run.sh sẽ lỗi).

# Xoá giá trị cũ để khi lỗi không chạy nhầm sang demo trước đó.
unset ROOT ASSETS REFS DOCS SRC

PIPE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -W)"
_repo="$(cd "$PIPE/../.." && pwd -W)"
_demo="${1:-$(cat "$PIPE/.active_demo" 2>/dev/null)}"

if [ -z "$_demo" ] || [ ! -d "$_repo/$_demo" ]; then
  echo "LỖI config.sh: chưa chọn demo hoặc không có thư mục '$_repo/$_demo'." >&2
  echo "Dùng: source config.sh <TenDemo>" >&2
  unset _repo _demo
  return 1
fi
[ -n "$1" ] && printf '%s\n' "$_demo" > "$PIPE/.active_demo"

ROOT="$_repo/$_demo"
ASSETS="$ROOT/Assets"     # .fbx + texture gốc
REFS="$ROOT/Refs"         # video gameplay (.mp4) + ảnh layout/level tham chiếu
DOCS="$ROOT/Docs"         # MECHANIC_ORIGINAL/CHANGES/BUILD_HANDOFF + frames tách ra
SRC="$ROOT/src"           # engine template (copy từ $PIPE/engine_template) — game_core.js sửa ở đây

export ROOT ASSETS REFS DOCS SRC PIPE
echo "Demo: $_demo ($ROOT)"
unset _repo _demo
