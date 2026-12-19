#!/usr/bin/env bash
# Enable HTTP/2 and gzip on the Sisters Flowers nginx vhost.
# Safe to re-run. Does not change app code, TLS certificates, or auth.
set -euo pipefail

DOMAIN="${DOMAIN:-sistersflowers.vn}"
CONF_D="${NGINX_CONF_D:-/etc/nginx/conf.d}"
PERF_CONF="${CONF_D}/sisters-flowers-perf.conf"
DRY_RUN="${DRY_RUN:-0}"

mkdir -p "$CONF_D"

GZIP_CONF=$(cat <<'EOF'
# Sisters Flowers — compress text responses. Managed by scripts/fix-nginx-perf.sh
gzip on;
gzip_vary on;
gzip_proxied any;
gzip_comp_level 5;
gzip_min_length 256;
gzip_types
  text/plain
  text/css
  text/xml
  text/javascript
  application/javascript
  application/json
  application/xml
  application/rss+xml
  application/xhtml+xml
  image/svg+xml;
EOF
)

if [ "$DRY_RUN" != "1" ]; then
  printf '%s\n' "$GZIP_CONF" > "$PERF_CONF"
  echo "wrote $PERF_CONF"
else
  echo "dry-run: would write $PERF_CONF"
fi

python3 - "$DOMAIN" "$DRY_RUN" <<'PY'
import pathlib, re, sys

domain = sys.argv[1]
dry = sys.argv[2] == "1"
roots = [
    pathlib.Path("/etc/nginx/sites-available"),
    pathlib.Path("/etc/nginx/sites-enabled"),
    pathlib.Path("/etc/nginx/conf.d"),
]
listen_re = re.compile(r"^(\s*listen\s+(?:\[::\]:)?443\b[^;\n]*);(.*)$", re.M)

def relevant(path: pathlib.Path, text: str) -> bool:
    name = path.name
    if "sisters-flowers" in name or domain in text or "45.117.171.54" in text:
        return True
    return False

changed = 0
seen = set()
for root in roots:
    if not root.is_dir():
        continue
    for path in sorted(root.iterdir()):
        if not path.is_file():
            continue
        real = path.resolve()
        if real in seen:
            continue
        seen.add(real)
        text = path.read_text()
        if not relevant(path, text):
            continue
        def add_http2(match: re.Match[str]) -> str:
            head, tail = match.group(1), match.group(2)
            if re.search(r"\bhttp2\b", head):
                return match.group(0)
            return f"{head} http2;{tail}"
        updated = listen_re.sub(add_http2, text)
        if updated == text:
            print(f"http2 already set or no 443 listen in {path}")
            continue
        print(f"enable http2 in {path}")
        if not dry:
            path.write_text(updated)
        changed += 1

print(f"http2 files updated: {changed}")
PY

if [ "$DRY_RUN" = "1" ]; then
  echo "dry-run: skip nginx reload"
  exit 0
fi

nginx -t
systemctl reload nginx
echo "nginx http2+gzip reload done"
