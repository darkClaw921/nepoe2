#!/usr/bin/env bash
# Run as the unprivileged site owner. Only static assets from master are served.
set -euo pipefail
umask 022
root=/var/www/nepoe2
sha=${1:?Missing commit}
[[ "$sha" =~ ^[0-9a-f]{40}$ ]]
cd "$root"
exec 9>.release.lock
flock -w 60 9
scratch=$(mktemp -d "$root/.stage.XXXXXX")
trap 'rm -rf -- "$scratch"' EXIT
repo="$scratch/repo"
git init -q "$repo"
git -C "$repo" fetch --quiet --no-tags --depth=1 https://github.com/darkClaw921/nepoe2.git refs/heads/master
test "$(git -C "$repo" rev-parse FETCH_HEAD)" = "$sha" || { echo 'master has moved'; exit 1; }
site="$scratch/site"
mkdir "$site"
git -C "$repo" archive "$sha" index.html style.css app.js import.js loot.js console-sync.js trade.js assets | tar -xf - -C "$site"
test -z "$(find "$site" -type l -print -quit)"
for file in index.html style.css assets/tree.js assets/loot-data.js assets/account.png; do test -s "$site/$file"; done
for file in "$site"/*.js "$site"/assets/*.js; do node --check "$file"; done
printf '%s\n' "$sha" > "$site/release.txt"
old=$(readlink current || true)
if [[ ! -d releases/$sha ]]; then mv "$site" "releases/$sha"; fi
ln -s "releases/$sha" "$scratch/live"
mv -Tf "$scratch/live" current
for release in releases/*; do
    if [[ "$release" =~ ^releases/[0-9a-f]{40}$ && "$release" != "releases/$sha" && "$release" != "$old" ]]; then
        rm -rf -- "$release"
    fi
done
echo "Published $sha"
