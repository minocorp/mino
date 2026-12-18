#!/bin/bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../../.." && pwd)"
package="$root/apps/ios/Packages/MinoMobile"
work="$root/target/ios-bindings"
targets=(aarch64-apple-ios aarch64-apple-ios-sim)

export IPHONEOS_DEPLOYMENT_TARGET=26.0

cd "$root"
for target in "${targets[@]}"; do
  cargo build --package mino-mobile --lib --profile mobile --target "$target"
done

rm -rf "$work"
cargo run --quiet --package mino-mobile --features bindgen --bin uniffi-bindgen -- \
  generate "target/${targets[0]}/mobile/libmino_mobile.a" --language swift --out-dir "$work"
mkdir -p "$work/headers"
cp "$work/mino_mobileFFI.h" "$work/headers/"
cp "$work/mino_mobileFFI.modulemap" "$work/headers/module.modulemap"

libraries=()
for target in "${targets[@]}"; do
  libraries+=(-library "target/$target/mobile/libmino_mobile.a" -headers "$work/headers")
done
rm -rf "$package/MinoMobileFFI.xcframework" "$package/Sources/MinoMobile/Generated"
xcodebuild -create-xcframework "${libraries[@]}" -output "$package/MinoMobileFFI.xcframework" >/dev/null
mkdir -p "$package/Sources/MinoMobile/Generated"
cp "$work/mino_mobile.swift" "$package/Sources/MinoMobile/Generated/"
