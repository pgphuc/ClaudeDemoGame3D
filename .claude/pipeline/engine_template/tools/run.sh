#!/usr/bin/env bash
# =============================================================================
# run.sh — shim: chuyển nguyên tham số + env (LV, SIZE, SW, TIMEOUT, SEED) sang run.js.
#
#   bash tools/run.sh <html> <out.png> <waitMs> [test.js] [extra chrome args...]
#   bash tools/run.sh --suite <html> [--only win,lose] [--out <dir>] [--jobs N]
#
# Chi tiết: xem đầu file run.js (nằm cạnh file này).
# =============================================================================
exec node "$(dirname "$0")/run.js" "$@" # comment cuối dòng để CR (checkout CRLF) không dính vào tham số
