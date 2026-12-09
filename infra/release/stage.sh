#!/usr/bin/env bash
set -euo pipefail
if [[ "$#" != 4 || ! "$2" =~ ^[a-f0-9]{40}$ || ! "$3" =~ ^[a-f0-9]{64}$ ]]; then
  echo "stage.sh ROOT COMMIT SHA256 ARCHIVE" >&2; exit 2
fi
root="$1"; sha="$2"; digest="$3"; archive="$4"
umask 077
mkdir -p "$root/releases"
exec 9>"$root/deploy.lock"
flock -x 9
printf '%s  %s\n' "$digest" "$archive" | sha256sum -c -
release="$root/releases/$sha"
if [[ -e "$release" ]]; then
  [[ "$(cat "$release/RELEASE_DIGEST")" == "$digest" ]]
  exit
fi
scratch="$(mktemp -d "$root/releases/.stage.XXXXXXXX")"
trap 'rm -rf -- "$scratch"' EXIT
tar -xzf "$archive" -C "$scratch"
[[ "$(cat "$scratch/RELEASE_SHA")" == "$sha" ]]
runtime="$(cat "$scratch/NODE_VERSION")"
[[ "$runtime" =~ ^v26\.[0-9]+\.[0-9]+$ ]]
case "$(uname -m)" in
  x86_64) arch=x64 ;;
  aarch64) arch=arm64 ;;
  *) echo "Kiến trúc máy chưa được hỗ trợ." >&2; exit 1 ;;
esac
node_tar="node-$runtime-linux-$arch.tar.xz"
(
  cd "$scratch"
  curl -fsSL --retry 2 --proto '=https' "https://nodejs.org/dist/$runtime/SHASUMS256.txt" -o NODE_SHASUMS
  curl -fsSL --retry 2 --proto '=https' "https://nodejs.org/dist/$runtime/$node_tar" -o "$node_tar"
  awk -v tarfile="$node_tar" '$2 == tarfile {print}' NODE_SHASUMS | sha256sum -c -
  mkdir runtime
  tar -xJf "$node_tar" --strip-components=1 -C runtime
  rm -- "$node_tar" NODE_SHASUMS
  export PATH="$scratch/runtime/bin:$PATH"
  [[ "$(node --version)" == "$runtime" ]]
  npm exec --yes --package pnpm@12.18.0 -- pnpm install --prod --frozen-lockfile
)
printf '%s\n' "$digest" > "$scratch/RELEASE_DIGEST"
mv -- "$scratch" "$release"
