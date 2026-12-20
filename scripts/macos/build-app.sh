#!/usr/bin/env bash
set -euo pipefail

arch=$1
out=$2
case "$arch" in
  arm64) electron_sha=4b70082b29acbb746d1a0d4f20290ca7f988f2c07a29a2082b2b3b88bac79b1e ;;
  x64) electron_sha=5f24b6b10fdc4c40ca1ff4927cc4f7f29a3743f63230a4970d10c282f5b8ab2f ;;
  *) echo 'Expected arm64 or x64' >&2; exit 1 ;;
esac
root=$(cd "$(dirname "$0")/../.." && pwd)
mkdir -p "$out"
out=$(cd "$out" && pwd)
work=$(mktemp -d "${TMPDIR:-/tmp}/doto-mac.XXXXXX")
mount="$work/orca-volume"
mounted=false
cleanup() {
  if $mounted; then hdiutil detach "$mount" -quiet || return; fi
  rm -rf -- "$work"
}
trap cleanup EXIT
mkdir "$mount" "$work/image"

electron_version=45.8.2
orca_version=2.5.4
download() {
  local url=$1 file=$2 digest=$3
  curl --fail --silent --show-error --location --retry 2 "$url" -o "$work/$file"
  (cd "$work" && printf '%s  %s\n' "$digest" "$file" | shasum -a 256 -c -)
}
download "https://github.com/electron/electron/releases/download/v$electron_version/electron-v$electron_version-darwin-$arch.zip" electron.zip "$electron_sha"
download "https://github.com/OrcaSlicer/OrcaSlicer/releases/download/v$orca_version/OrcaSlicer_Mac_universal_V$orca_version.dmg" orca.dmg f66f3cc9879bdbc829a813a7e7890c62b163a28606b17742aa93426630cc7c64
download "https://raw.githubusercontent.com/OrcaSlicer/OrcaSlicer/v$orca_version/LICENSE.txt" OrcaSlicer-LICENSE.txt 57c8ff33c9c0cfc3ef00e650a1cc910d7ee479a8bc509f6c9209a7c2a11399d6
ditto -x -k "$work/electron.zip" "$work/electron"
bundle="$work/image/DoToPrintFarm.app"
mv "$work/electron/Electron.app" "$bundle"

resources="$bundle/Contents/Resources"
embedded="$resources/OrcaSlicer.app"
hdiutil attach "$work/orca.dmg" -readonly -nobrowse -mountpoint "$mount" -quiet
mounted=true
orca_bundles=("$mount"/*.app)
test "${#orca_bundles[@]}" = 1
test -d "${orca_bundles[0]}"
ditto "${orca_bundles[0]}" "$embedded"
hdiutil detach "$mount" -quiet
mounted=false
orca_executable=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$embedded/Contents/Info.plist")
native="$embedded/Contents/MacOS/$orca_executable"
test -x "$native"
lipo "$native" -verify_arch arm64 x86_64

mkdir "$resources/app"
cp "$root/apps/desktop/main.cjs" "$root/apps/desktop/package.json" "$resources/app/"
python3 -c 'import json,sys; print(json.dumps({"executable":sys.argv[1]}))' "$orca_executable" > "$resources/app/macos-orca.json"
cp "$root/docs/deployment/ORCA_BINARY_NOTICE.txt" "$work/image/"
cp "$work/OrcaSlicer-LICENSE.txt" "$work/image/"
ln -s /Applications "$work/image/Applications"
release=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["version"].split("-",1)[0])' "$resources/app/package.json")
mv "$bundle/Contents/MacOS/Electron" "$bundle/Contents/MacOS/DoToPrintFarm"
plist="$bundle/Contents/Info.plist"
set_plist() {
  local name=$1 value=$2
  if /usr/libexec/PlistBuddy -c "Print :$name" "$plist" >/dev/null 2>&1; then
    /usr/libexec/PlistBuddy -c "Set :$name $value" "$plist"
  else
    /usr/libexec/PlistBuddy -c "Add :$name string $value" "$plist"
  fi
}
set_plist CFBundleExecutable DoToPrintFarm
set_plist CFBundleName DoToPrintFarm
set_plist CFBundleDisplayName DoToPrintFarm
set_plist CFBundleIdentifier vn.id.cloud09.dotoprintfarm
set_plist CFBundleShortVersionString "$release"
set_plist CFBundleVersion "$release"
frameworks="$bundle/Contents/Frameworks"
electron_framework="$frameworks/Electron Framework.framework"
for component in "$electron_framework/Versions/Current/Helpers/"*; do
  if [[ -f "$component" ]] && [[ $(file -Lb "$component") == *Mach-O* ]]; then
    codesign --force --sign - --timestamp=none "$component"
  fi
done
for component in "$frameworks/"*.framework "$frameworks/"*.app; do
  codesign --force --deep --sign - --timestamp=none "$component"
done
codesign --force --sign - --timestamp=none "$bundle"
codesign --verify --deep --strict "$bundle"

python3 - "$bundle/Contents/MacOS/DoToPrintFarm" "$native" "$work" <<'PY'
import pathlib, subprocess, sys
desktop, orca, work = sys.argv[1:]
work = pathlib.Path(work)
subprocess.run([desktop, "--smoke-test", f"--user-data-dir={work / 'smoke'}"], check=True, timeout=90)
help_text = subprocess.check_output([orca, "--datadir", str(work / "orca-smoke"), "--help"], timeout=90)
if b"--datadir" not in help_text:
    raise SystemExit("Bundled OrcaSlicer did not return CLI help")
PY

asset="DoToPrintFarm-macOS-$arch.dmg"
test ! -e "$out/$asset"
hdiutil create -quiet -fs HFS+ -format UDZO -volname 'DoToPrintFarm' -srcfolder "$work/image" "$out/$asset"
(cd "$out" && shasum -a 256 "$asset" > SHA256SUMS.txt)
