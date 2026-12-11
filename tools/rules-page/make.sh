#!/bin/zsh
# Re-makes rules/index.html from the app's source. Usage: tools/rules-page/make.sh "<path to the app repository>"
# The app repository is only read. Build it from the code of the version on the App Store. Check the printed list
# (60 rules in 24 countries and the Schengen area on 11 December 2026, app 1.0.3, build 136) before committing.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; site="$(cd "$here/../.." && pwd)"; app="$1"
tmp="$(mktemp -d)"
python3 -I "$here/extract.py" "$app" "$tmp/rules.json" > /dev/null
python3 -I "$here/extract2.py" "$app" "$tmp/rules.json" "$here/extract.py" | grep '^#'
python3 -I "$here/build_rules.py" "$tmp/rules.json" "$here/rules-template.html" "$site/rules/index.html" | sed -n '1p'
rm -rf "$tmp"
