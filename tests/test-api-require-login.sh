#!/usr/bin/env bash
# Mọi API phải trả 401 khi chưa đăng nhập, trừ danh sách mở. Không ghi dữ liệu.
# Chạy: bash tests/test-api-require-login.sh http://localhost:3001
BASE="${1:-http://localhost:3001}"; cd "$(dirname "$0")/.." || exit 1
ok=0; bad=0
while read -r f; do
  path="${f#src/app}"; path="${path%/route.ts}"
  case "$path" in "/api/auth/"*) continue;; esac
  url="$BASE$(sed -E 's/\[[^]]+\]/1/g' <<<"$path")"
  for m in $(grep -oE '^export (async )?function (GET|POST|PUT|PATCH|DELETE)' "$f" | awk '{print $NF}'); do
    want=401
    if [ "$m" = GET ]; then case "$path" in /api/maintenance|/api/processes) want=200;; esac; fi
    got=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -X "$m" "$url")
    if [ "$got" = "$want" ]; then ok=$((ok+1)); else bad=$((bad+1)); echo "SAI $m $path: $got (cần $want)"; fi
  done
done < <(find src/app/api -name route.ts | sort)
echo "Đạt $ok, sai $bad"; [ "$bad" = 0 ]
