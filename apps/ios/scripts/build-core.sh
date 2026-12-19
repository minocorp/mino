#!/bin/bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../../.." && pwd)"
package="$root/apps/ios/Packages/MinoCore"
work="$root/target/ios-bindings"
targets=(aarch64-apple-ios aarch64-apple-ios-sim aarch64-apple-darwin)

export IPHONEOS_DEPLOYMENT_TARGET=26.0
export MACOSX_DEPLOYMENT_TARGET=26.0

cd "$root"
for target in "${targets[@]}"; do
  cargo build --package mino-mobile --lib --profile mobile --target "$target"
done

rm -rf "$work"
cargo run --quiet --package mino-mobile --features bindgen --bin uniffi-bindgen -- \
  generate "target/${targets[0]}/mobile/libmino_mobile.a" --language swift --out-dir "$work"
mkdir -p "$work/headers"
cp "$work/MinoCoreFFI.h" "$work/headers/"
cp "$work/MinoCoreFFI.modulemap" "$work/headers/module.modulemap"

libraries=()
for target in "${targets[@]}"; do
  libraries+=(-library "target/$target/mobile/libmino_mobile.a" -headers "$work/headers")
done
rm -rf "$package/MinoCoreFFI.xcframework" "$package/Sources/MinoCore/Generated"
xcodebuild -create-xcframework "${libraries[@]}" -output "$package/MinoCoreFFI.xcframework" >/dev/null
mkdir -p "$package/Sources/MinoCore/Generated"
cp "$work"/*.swift "$package/Sources/MinoCore/Generated/"
