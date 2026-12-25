#!/bin/zsh
# Tests de l'app entière avec une fausse école. Images dans $STUDIA_IMAGES si défini.
cd "${0:A:h}/../.." && perl -e 'alarm 90; exec @ARGV' node_modules/electron/dist/Electron.app/Contents/MacOS/Electron tests/app/essai.js 2>&1 | grep -v "Secure coding\|IMKC\|CoreText\|sandbox_extension"
