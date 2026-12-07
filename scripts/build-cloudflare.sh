#!/usr/bin/env bash
#
# Build the static site for Cloudflare Pages.
#
# GitHub Pages serves this repository under /dublane-sx-privacy/, while
# Cloudflare Pages serves the same files from the domain root. The only
# differences are the origin inside hreflang/canonical links and the one
# root-absolute path in the privacy stub, so the build copies the published
# files and rewrites those two things.
#
# Usage:
#   scripts/build-cloudflare.sh
#   SITE_ORIGIN=example.com scripts/build-cloudflare.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST="$ROOT/dist"
SOURCE_HOST="wallace-sh-1218.github.io"
SOURCE_PATH="/dublane-sx-privacy/"

die() { echo "build: $*" >&2; exit 1; }

# Origin used for canonical / hreflang links.
#
# An explicit SITE_ORIGIN wins. Otherwise derive it from the deployment URL
# Cloudflare hands the build: a deployment is served from
# <hash>.<project>.pages.dev and a preview branch from <branch>.<project>.pages.dev,
# while a project's production domain is always <project>.pages.dev — so keep
# only the last three labels. A custom domain is used as it is. Local builds
# have no CF_PAGES_URL and fall back to the known production domain.
default_origin() {
  local url="${CF_PAGES_URL:-}" host
  if [ -z "$url" ]; then
    echo "dublane.pages.dev"
    return
  fi
  host="${url#*://}"
  host="${host%%/*}"
  host="${host%%\?*}"
  host="$(printf '%s' "$host" | tr '[:upper:]' '[:lower:]')"
  if [[ "$host" =~ ^(.+\.)?([a-z0-9-]+)\.pages\.dev$ ]]; then
    echo "${BASH_REMATCH[2]}.pages.dev"
  else
    echo "$host"
  fi
}

ORIGIN="${SITE_ORIGIN:-$(default_origin)}"
[ -n "$ORIGIN" ] || die "could not work out the deployment origin"

# The custom domain is canonical. Even when a build runs on
# <hash>.dublane.pages.dev, canonical / hreflang links and the sitemap must
# point at dublane.com so search engines see a single origin.
case "$ORIGIN" in
  *.pages.dev) ORIGIN="dublane.com" ;;
esac

[ -f "$ROOT/index.html" ] || die "index.html not found in $ROOT"
[ -f "$ROOT/deploy/_headers" ] || die "deploy/_headers is missing"
[ -f "$ROOT/deploy/_redirects" ] || die "deploy/_redirects is missing"
[ -d "$ROOT/reports" ] || die "reports/ is missing"

rm -rf "$DIST"
mkdir -p "$DIST"

# Only published files: no scripts/, no deploy/, no git data.
#
# Every page at the repository root is published: Cloudflare Pages serves
# /privacy from privacy.html, so the extensionless URLs need no rewrite rules.
cp "$ROOT"/*.html "$DIST/"
cp -R "$ROOT/help" "$DIST/help"
cp -R "$ROOT/zh" "$DIST/zh"
cp -R "$ROOT/assets" "$DIST/assets"
cp -R "$ROOT/reports" "$DIST/reports"

# Domain verification files (Waffo, Apple, search consoles) live under
# deploy/.well-known/ and are published as-is when present.
if [ -d "$ROOT/deploy/.well-known" ]; then
  cp -R "$ROOT/deploy/.well-known" "$DIST/.well-known"
fi
cp "$ROOT/deploy/_headers" "$ROOT/deploy/_redirects" "$DIST/"

# Absolute URLs follow the deployment origin. Written with a temporary file so
# the same script runs on macOS (BSD sed) and on the Linux build image.
rewritten=0
while IFS= read -r -d '' file; do
  sed \
    -e "s|https://${SOURCE_HOST}/dublane-sx-privacy|https://${ORIGIN}|g" \
    -e "s|https://dublane.pages.dev|https://${ORIGIN}|g" \
    "$file" > "${file}.tmp"
  mv "${file}.tmp" "$file"
  rewritten=$((rewritten + 1))
done < <(find "$DIST" -type f \( -name '*.html' -o -name '*.css' -o -name '*.js' \) -print0)

# The privacy stub points at the site root here, not at the repository path.
sed "s|${SOURCE_PATH}|/|g" "$DIST/privacy-policy.html" > "$DIST/privacy-policy.html.tmp"
mv "$DIST/privacy-policy.html.tmp" "$DIST/privacy-policy.html"

if grep -rlq "$SOURCE_HOST" "$DIST"; then
  die "$SOURCE_HOST still present in dist/"
fi
if grep -rlq "${SOURCE_HOST}${SOURCE_PATH}" "$DIST"; then
  die "${SOURCE_HOST}${SOURCE_PATH} still present in dist/"
fi

# Every local href/src must resolve inside dist/. Runs when python3 exists
# (it does on the Cloudflare build image); the grep guards above always run.
if command -v python3 > /dev/null 2>&1; then
  python3 - "$DIST" <<'PY'
import os, re, sys
from urllib.parse import unquote

root = sys.argv[1]
bad = []
for dirpath, _, files in os.walk(root):
    for name in sorted(files):
        if not name.endswith((".html", ".css")):
            continue
        path = os.path.join(dirpath, name)
        text = open(path, encoding="utf-8").read()
        for attr in re.findall(r'(?:href|src)="([^"]+)"', text):
            if attr.startswith(("http://", "https://", "mailto:", "#", "data:")):
                continue
            target = unquote(attr.split("#")[0])
            if not target:
                continue
            if target.startswith("/"):
                full = os.path.normpath(os.path.join(root, target.lstrip("/")))
            else:
                full = os.path.normpath(os.path.join(dirpath, target))
            if os.path.isdir(full):
                full = os.path.join(full, "index.html")
            # Cloudflare Pages serves /privacy from privacy.html, so a link
            # without an extension is valid when the .html file exists.
            if not os.path.exists(full) and not os.path.exists(full + ".html"):
                bad.append("%s -> %s" % (os.path.relpath(path, root), attr))

if bad:
    sys.stderr.write("broken links:\n  " + "\n  ".join(bad) + "\n")
    sys.exit(1)

print("local links ok")
PY
else
  echo "python3 not found; skipped the local link check"
fi

# Crawler hints. Generated rather than committed so they always carry the
# origin this build is deployed to (pages.dev today, a custom domain later).
cat > "$DIST/robots.txt" <<EOF
User-agent: *
Allow: /
Disallow: /thanks
Disallow: /api/

Sitemap: https://${ORIGIN}/sitemap.xml
EOF

cat > "$DIST/sitemap.xml" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://${ORIGIN}/</loc><priority>1.0</priority></url>
  <url><loc>https://${ORIGIN}/zh/</loc><priority>0.9</priority></url>
  <url><loc>https://${ORIGIN}/pricing</loc><priority>0.8</priority></url>
  <url><loc>https://${ORIGIN}/zh/pricing</loc><priority>0.8</priority></url>
  <url><loc>https://${ORIGIN}/help/</loc><priority>0.7</priority></url>
  <url><loc>https://${ORIGIN}/privacy</loc><priority>0.4</priority></url>
  <url><loc>https://${ORIGIN}/terms</loc><priority>0.4</priority></url>
  <url><loc>https://${ORIGIN}/refund</loc><priority>0.4</priority></url>
  <url><loc>https://${ORIGIN}/aup</loc><priority>0.4</priority></url>
</urlset>
EOF

echo "rewrote $rewritten files for https://$ORIGIN"
echo "output: $DIST"
