#!/bin/sh
# Télécharge le modèle de reconnaissance vocale français (Kroko, 70 Mo) dans public/voix/.
# Il n'est pas dans le dépôt : trop lourd, et son auteur le publie sous sa propre licence.
set -e
name=sherpa-onnx-streaming-zipformer-fr-kroko-2025-08-06
out="$(dirname "$0")/../public/voix"
[ -f "$out/encoder.onnx" ] && exit 0
tmp=$(mktemp -d)
curl -fsSL --retry 3 -o "$tmp/m.tar.bz2" "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$name.tar.bz2"
echo "e6ffd3dc43725cd6c8137b05c739f15607d0df946b9b90eb141e10059efca024  $tmp/m.tar.bz2" | sha256sum -c -
tar xjf "$tmp/m.tar.bz2" -C "$tmp"
mkdir -p "$out"
for f in decoder.onnx joiner.onnx tokens.txt encoder.onnx; do mv "$tmp/$name/$f" "$out/"; done
rm -r "$tmp"
