#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
{
 head -14 revisar-accesos-mdf.sh
 for f in zero-stock.mjs run-zeros.mjs; do
  echo "cat > $f <<'MODULE'"
  cat "$f"
  echo MODULE
 done
 echo 'node run-zeros.mjs'
} > mdf-agotados.sh
bash -n mdf-agotados.sh
