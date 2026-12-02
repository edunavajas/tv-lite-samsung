#!/usr/bin/env bash
# Creates a Tizen author certificate + security profile "tvlite" for signing TV Lite (2015-2022 TVs take a Tizen cert).
# The password is asked here, hidden; it is never stored in this repo.
set -euo pipefail
T="$HOME/tizen-studio/tools/ide/bin/tizen"
read -r -s -p "Contraseña para el certificado (mín. 8 caracteres): " PW; echo
"$T" certificate -a tvlite -p "$PW" -c ES -f tvlite
"$T" security-profiles add -n tvlite -a "$HOME/tizen-studio-data/keystore/author/tvlite.p12" -p "$PW"
"$T" cli-config "profiles.path=$HOME/tizen-studio-data/profile/profiles.xml"
unset PW
echo "Perfil 'tvlite' creado."
