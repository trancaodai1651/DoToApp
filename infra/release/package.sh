#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
sha="$(git rev-parse HEAD)"
if [[ -n "$(git status --porcelain --untracked-files=normal)" ]]; then
  echo "Release phải được build từ checkout sạch." >&2
  exit 1
fi
pnpm install --frozen-lockfile
pnpm check
pnpm build
mkdir -p artifacts
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
git archive "$sha" -- . ":(exclude)apps/desktop/assets/matting" | tar -x -C "$stage"
mkdir "$stage/dist"
cp -R dist/apps dist/packages dist/web "$stage/dist/"
printf '%s\n' "$sha" > "$stage/RELEASE_SHA"
node --version | tr -d '\r' > "$stage/NODE_VERSION"
out="dotoapp-$sha.tgz"
tar -czf "artifacts/$out" -C "$stage" .
(cd artifacts; sha256sum "$out" > "$out.sha256")
