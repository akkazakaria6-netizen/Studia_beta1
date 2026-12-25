#!/bin/zsh
# Fabrique l'installateur Windows dans dist/. Les outils et leur cache restent dans .outils/.
cd "${0:A:h}"; O="$PWD/.outils"
mkdir -p "$O"; echo "{}" > "$O/package.json"      # sinon les outils du cache héritent du réglage "module" du projet
export PATH="$O/node/bin:$PATH" npm_config_cache="$O/npm-cache" ELECTRON_CACHE="$O/electron-cache" electron_config_cache="$O/electron-cache" ELECTRON_BUILDER_CACHE="$O/builder-cache" CSC_IDENTITY_AUTO_DISCOVERY=false
node_modules/.bin/electron-builder --win --x64 --publish never > "$O/fabrication.log" 2>&1
r=$?; tr -s ' ' < "$O/fabrication.log" | cut -c1-300 | tail -${1:-14}; ls -la dist; exit $r
