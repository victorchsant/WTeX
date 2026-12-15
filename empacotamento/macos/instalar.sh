#!/usr/bin/env sh
# macOS usa o mesmo script do Linux (ainda não testado em um Mac)
exec sh "$(dirname -- "$0")/../linux/instalar.sh" "$@"
