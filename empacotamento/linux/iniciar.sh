#!/usr/bin/env sh
# Abre o WTeX (Linux e macOS). Usa o Chrome, Chromium ou Edge numa janela própria; sem eles, o navegador padrão.
#   sh iniciar.sh [arquivo.tex]
set -eu
RAIZ=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
PY="$RAIZ/ambiente/bin/python"
if [ ! -x "$PY" ]; then
  echo "O ambiente ainda não foi criado. Rode primeiro:  sh instalar.sh"
  exit 1
fi
ARQ=""
if [ -n "${1:-}" ]; then ARQ=$(CDPATH= cd -- "$(dirname -- "$1")" && pwd)/$(basename -- "$1"); fi
cd "$RAIZ/app"
if [ -n "$ARQ" ]; then exec "$PY" servidor.py "$ARQ"; fi
exec "$PY" servidor.py
