#!/usr/bin/env bash
# Arguments: unmodified Lua 5.2.4 source root, output JS file. Requires emsdk.
set -euo pipefail
src="$1/src"
sources=()
for f in "$src"/*.c; do
  case ${f##*/} in lua.c|luac.c) continue ;; esac
  sources+=("$f")
done
emcc -O3 -flto -I"$src" "$(dirname "$0")"/bridge.c "${sources[@]}" \
  -sMODULARIZE=1 -sEXPORT_NAME=createCalculator -sSINGLE_FILE=1 \
  -sEXPORTED_RUNTIME_METHODS=ccall,FS -sENVIRONMENT=worker,node \
  -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=2097152 -sMAXIMUM_MEMORY=536870912 \
  -sFILESYSTEM=1 -o "$2"
