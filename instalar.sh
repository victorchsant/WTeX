#!/usr/bin/env sh
# WTeX no Linux e no macOS: veja empacotamento/linux/instalar.sh (aceita --so-conferir, --dependencias e --atalho)
exec sh "$(dirname -- "$0")/empacotamento/linux/instalar.sh" "$@"
