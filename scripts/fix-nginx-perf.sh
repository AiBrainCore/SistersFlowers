#!/usr/bin/env bash
# Enable HTTP/2 and gzip on the Sisters Flowers nginx vhost.
# Safe to re-run. Does not change app code, TLS certificates, or auth.
#
# Ubuntu nginx often already has `gzip on` in the http context. A second
# `gzip on` in conf.d is a duplicate and makes `nginx -t` fail. Gzip types
# therefore go on the server block, and any previous conf.d snippet is removed.
set -euo pipefail

DOMAIN="${DOMAIN:-sistersflowers.vn}"
CONF_D="${NGINX_CONF_D:-/etc/nginx/conf.d}"
PERF_CONF="${CONF_D}/sisters-flowers-perf.conf"
DRY_RUN="${DRY_RUN:-0}"
BACKUP_DIR="${NGINX_PERF_BACKUP_DIR:-/tmp/sisters-flowers-nginx-perf-bak}"

python3 - "$DOMAIN" "$DRY_RUN" "$PERF_CONF" "$BACKUP_DIR" <<'PY'
import pathlib, re, shutil, sys

domain, dry, perf_conf, backup_dir = sys.argv[1], sys.argv[2] == "1", pathlib.Path(sys.argv[3]), pathlib.Path(sys.argv[4])
roots = [
    pathlib.Path("/etc/nginx/sites-available"),
    pathlib.Path("/etc/nginx/sites-enabled"),
    pathlib.Path("/etc/nginx/conf.d"),
]
listen_re = re.compile(r"^(\s*listen\s+(?:\[::\]:)?443\b[^;\n]*);(.*)$", re.M)
gzip_block = """
  gzip on;
  gzip_vary on;
  gzip_proxied any;
  gzip_comp_level 5;
  gzip_min_length 256;
  gzip_types text/plain text/css text/xml text/javascript application/javascript application/json application/xml application/rss+xml application/xhtml+xml image/svg+xml;
"""

def relevant(path: pathlib.Path, text: str) -> bool:
    name = path.name
    return "sisters-flowers" in name or domain in text or "45.117.171.54" in text

def add_http2(text: str) -> str:
    def repl(match: re.Match[str]) -> str:
        head, tail = match.group(1), match.group(2)
        if re.search(r"\bhttp2\b", head):
            return match.group(0)
        return f"{head} http2;{tail}"
    return listen_re.sub(repl, text)

def add_server_gzip(text: str) -> str:
    if "gzip_types" in text and "SF_NGINX_GZIP" in text:
        return text
    out = []
    i = 0
    while True:
        start = text.find("server", i)
        if start < 0:
            out.append(text[i:])
            break
        brace = text.find("{", start)
        if brace < 0:
            out.append(text[i:])
            break
        # Only treat `server {` — skip other words that contain server.
        prefix = text[start:brace]
        if not re.fullmatch(r"server\s*", prefix):
            out.append(text[i:brace + 1])
            i = brace + 1
            continue
        depth = 0
        end = None
        for idx in range(brace, len(text)):
            if text[idx] == "{":
                depth += 1
            elif text[idx] == "}":
                depth -= 1
                if depth == 0:
                    end = idx
                    break
        if end is None:
            out.append(text[i:])
            break
        block = text[brace + 1:end]
        out.append(text[i:brace + 1])
        if "SF_NGINX_GZIP" in block:
            out.append(block)
        else:
            # Drop older gzip lines inside this server so re-runs stay valid.
            cleaned = re.sub(r"^\s*gzip(?:_vary|_proxied|_comp_level|_min_length|_types)?\b[^;]*;\s*", "", block, flags=re.M)
            out.append("\n  # SF_NGINX_GZIP" + gzip_block + cleaned)
        out.append("}")
        i = end + 1
    return "".join(out)

# The failed first deploy left a conf.d file with a duplicate `gzip on`.
if perf_conf.exists():
    print(f"remove {perf_conf}")
    if not dry:
        perf_conf.unlink()

changed = 0
seen = set()
backups = []
for root in roots:
    if not root.is_dir():
        continue
    for path in sorted(root.iterdir()):
        if not path.is_file() or path.name == perf_conf.name:
            continue
        real = path.resolve()
        if real in seen:
            continue
        seen.add(real)
        text = path.read_text()
        if not relevant(path, text):
            continue
        updated = add_server_gzip(add_http2(text))
        if updated == text:
            print(f"already configured {path}")
            continue
        print(f"update {path}")
        if not dry:
            backup_dir.mkdir(parents=True, exist_ok=True)
            bak = backup_dir / path.name
            shutil.copy2(path, bak)
            backups.append((path, bak))
            path.write_text(updated)
        changed += 1

print(f"nginx files updated: {changed}")
if dry:
    raise SystemExit(0)
PY

if [ "$DRY_RUN" = "1" ]; then
  echo "dry-run: skip nginx reload"
  exit 0
fi

if ! nginx -t; then
  echo "nginx -t failed — restoring backups"
  if [ -d "$BACKUP_DIR" ]; then
    for bak in "$BACKUP_DIR"/*; do
      [ -f "$bak" ] || continue
      base="$(basename "$bak")"
      for dest in /etc/nginx/sites-available/"$base" /etc/nginx/sites-enabled/"$base" /etc/nginx/conf.d/"$base"; do
        if [ -e "$dest" ] || [ -L "$dest" ]; then
          cp "$bak" "$dest"
        fi
      done
    done
  fi
  # Keep the broken snippet gone even if restore cannot find a backup.
  rm -f "$PERF_CONF"
  nginx -t
  exit 1
fi

systemctl reload nginx
echo "nginx http2+gzip reload done"
