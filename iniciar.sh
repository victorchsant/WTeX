#!/usr/bin/env sh
# Abre o WTeX no Linux e no macOS: veja empacotamento/linux/iniciar.sh
exec sh "$(dirname -- "$0")/empacotamento/linux/iniciar.sh" "$@"
