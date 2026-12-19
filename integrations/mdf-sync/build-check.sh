#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
cat > prueba-mdf-sync.sh <<'HEADER'
#!/usr/bin/env bash
# Prueba de lectura exclusiva de MDF Sync en cuaderno-mdf.
set +x
set -euo pipefail
umask 077
[[ -t 0 && -t 2 && $# == 0 ]] || { echo "Abre una terminal interactiva sin argumentos."; exit 1; }
unset FIRESTORE_EMULATOR_HOST FIREBASE_CONFIG GOOGLE_APPLICATION_CREDENTIALS NODE_OPTIONS NODE_EXTRA_CA_CERTS NODE_TLS_REJECT_UNAUTHORIZED
[[ "$(gcloud config get-value project)" == cuaderno-mdf ]] || { echo "Selecciona cuaderno-mdf."; exit 1; }
export GOOGLE_CLOUD_PROJECT=cuaderno-mdf
work=$(mktemp -d)
trap 'unset MDF_TEMP_VALUE; rm -rf -- "$work"' EXIT
cd "$work"
node -e 'if(parseInt(process.versions.node)<20)process.exit(1)' || { echo 'Se requiere Node 20 o superior'; exit 1; }
npm install --registry=https://registry.npmjs.org --ignore-scripts --no-fund --no-audit --no-save firebase-admin@13.10.0
HEADER
for file in rules.mjs preview.mjs check-live.mjs; do
  printf "cat > %s <<'END_JS'\n" "$file"
  cat "$file"
  echo END_JS
done >> prueba-mdf-sync.sh
cat >> prueba-mdf-sync.sh <<'FOOTER'
unset MDF_TEMP_VALUE
IFS= read -rs -p 'Secret de MDF Sync (oculto, solo para esta prueba): ' MDF_TEMP_VALUE
echo
printf '%s' "$MDF_TEMP_VALUE" | node check-live.mjs
FOOTER
bash -n prueba-mdf-sync.sh
