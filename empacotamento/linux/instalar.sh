#!/usr/bin/env sh
# WTeX no Linux e no macOS: cria o ambiente Python na pasta do projeto e instala as bibliotecas.
# Ainda NÃO foi testado num computador com esses sistemas; se algo falhar, a mensagem diz o que faltou.
#   sh instalar.sh                  confere, cria o ambiente e instala as bibliotecas (precisa de internet)
#   sh instalar.sh --so-conferir    só mostra o que achou e o que falta; não instala nem baixa nada
#   sh instalar.sh --dependencias   mostra o comando do sistema para instalar o que falta e pergunta se pode rodá-lo (usa sudo)
#   sh instalar.sh --atalho         põe o WTeX no menu de aplicativos (Linux)
set -eu
RAIZ=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
SO_CONFERIR=0; DEPENDENCIAS=0; ATALHO=0
for a in "$@"; do
  case "$a" in
    --so-conferir) SO_CONFERIR=1 ;;
    --dependencias) DEPENDENCIAS=1 ;;
    --atalho) ATALHO=1 ;;
    *) echo "Opção desconhecida: $a"; exit 2 ;;
  esac
done

SISTEMA=$(uname -s)
GERENTE=""
if [ "$SISTEMA" = "Darwin" ]; then command -v brew >/dev/null 2>&1 && GERENTE=brew
else
  for g in apt-get dnf pacman zypper; do command -v "$g" >/dev/null 2>&1 && { GERENTE=$g; break; }; done
fi

PY=""
for c in python3.13 python3.12 python3.11 python3.10 python3 python; do
  if command -v "$c" >/dev/null 2>&1 && "$c" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' >/dev/null 2>&1; then PY=$c; break; fi
done

FALTA=""   # o que falta, em palavras
add() { FALTA="$FALTA $1"; }
if [ -z "$PY" ]; then echo "Python:   NÃO achei o Python 3.10 ou mais novo."; add python
else echo "Python:   $("$PY" -c 'import sys; print(sys.version.split()[0], sys.executable)')"; fi
if [ -n "$PY" ] && "$PY" -c 'import venv, ensurepip' >/dev/null 2>&1; then echo "venv:     ok"; else echo "venv:     FALTA (o ambiente próprio do WTeX)"; add venv; fi
if [ -n "$PY" ] && "$PY" -c 'import tkinter' >/dev/null 2>&1; then echo "tkinter:  ok (janelas de Abrir e Salvar)"; else echo "tkinter:  FALTA (sem ele não dá para abrir nem salvar arquivos pela janela)"; add tk; fi
if command -v pdflatex >/dev/null 2>&1; then echo "LaTeX:    $(command -v pdflatex)"; else echo "LaTeX:    FALTA o pdflatex (TeX Live no Linux, MacTeX no macOS): sem ele não compila"; add latex; fi
if command -v pdftotext >/dev/null 2>&1; then echo "poppler:  ok (pdftotext)"; else echo "poppler:  FALTA o pdftotext (localizar no PDF e o texto do PDF dependem dele)"; add poppler; fi
NAV=""
for n in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge microsoft-edge-stable; do command -v "$n" >/dev/null 2>&1 && { NAV=$n; break; }; done
[ -z "$NAV" ] && [ -d "/Applications/Google Chrome.app" ] && NAV="Google Chrome"
if [ -n "$NAV" ]; then echo "Janela:   $NAV (abre o WTeX numa janela própria, sem abas)"; else echo "Janela:   sem Chrome, Chromium ou Edge o WTeX abre no navegador padrão (funciona, mas com abas) — recomendado instalar o Chromium"; fi
if command -v ffmpeg >/dev/null 2>&1; then echo "ffmpeg:   ok"; else echo "ffmpeg:   não achei (só é preciso para vídeos)"; fi
echo "Projeto:  $RAIZ"

# comando do sistema para o que falta
comando() {
  P=""; for f in $FALTA; do
    case "$GERENTE:$f" in
      apt-get:python) P="$P python3 python3-venv python3-tk" ;; apt-get:venv) P="$P python3-venv" ;; apt-get:tk) P="$P python3-tk" ;;
      apt-get:latex) P="$P texlive-latex-extra texlive-fonts-recommended texlive-science" ;; apt-get:poppler) P="$P poppler-utils" ;;
      dnf:python) P="$P python3 python3-tkinter" ;; dnf:venv) P="$P python3" ;; dnf:tk) P="$P python3-tkinter" ;;
      dnf:latex) P="$P texlive-scheme-medium" ;; dnf:poppler) P="$P poppler-utils" ;;
      pacman:python) P="$P python tk" ;; pacman:venv) P="$P python" ;; pacman:tk) P="$P tk" ;;
      pacman:latex) P="$P texlive-basic texlive-latex texlive-latexrecommended texlive-latexextra texlive-science texlive-fontsrecommended" ;; pacman:poppler) P="$P poppler" ;;
      zypper:python) P="$P python3 python3-tk" ;; zypper:venv) P="$P python3" ;; zypper:tk) P="$P python3-tk" ;;
      zypper:latex) P="$P texlive-scheme-medium" ;; zypper:poppler) P="$P poppler-tools" ;;
      brew:python) P="$P python@3.12 python-tk@3.12" ;; brew:tk) P="$P python-tk@3.12" ;; brew:poppler) P="$P poppler" ;;
    esac
  done
  P=$(printf '%s\n' $P | sort -u | tr '\n' ' ')
  case "$GERENTE" in
    apt-get) echo "sudo apt-get install -y $P" ;; dnf) echo "sudo dnf install -y $P" ;;
    pacman) echo "sudo pacman -S --needed $P" ;; zypper) echo "sudo zypper install -y $P" ;;
    brew) echo "brew install $P" ;; *) echo "" ;;
  esac
}

if [ -n "$FALTA" ]; then
  echo
  CMD=$(comando)
  if [ -n "$CMD" ] && [ "$DEPENDENCIAS" = 0 ]; then
    echo "Para instalar o que falta (conferir antes de rodar):"; echo "  $CMD"
    echo "Ou rode:  sh instalar.sh --dependencias"
  elif [ -z "$CMD" ] && [ -n "$FALTA" ]; then
    echo "Não reconheci o gerenciador de pacotes deste sistema: instale pelo seu: python 3.10+ (com venv e tkinter), TeX Live e poppler-utils."
  fi
  if [ "$DEPENDENCIAS" = 1 ] && [ -n "$CMD" ]; then
    echo "Vou rodar:  $CMD"
    if [ "$SO_CONFERIR" = 1 ]; then echo "(só conferência: não rodei)"; else
      printf "Rodar agora? Pode pedir a sua senha (sudo). [s/N] "; R=""; read -r R < /dev/tty || R=""
      case "$R" in s|S|sim|Sim) sh -c "$CMD" || { echo "O comando falhou. Rode-o à mão e depois rode este script de novo."; exit 1; } ;; *) echo "Certo, nada foi instalado." ;; esac
    fi
  fi
fi

[ "$SO_CONFERIR" = 1 ] && { echo "Só conferência: nada foi instalado."; exit 0; }

# depois de instalar dependências, procura o Python de novo
if [ -z "$PY" ]; then
  for c in python3.13 python3.12 python3.11 python3.10 python3 python; do
    if command -v "$c" >/dev/null 2>&1 && "$c" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' >/dev/null 2>&1; then PY=$c; break; fi
  done
fi
if [ -z "$PY" ]; then echo "Sem o Python 3.10+ não dá para continuar. Instale-o e rode este script de novo."; exit 1; fi
if ! "$PY" -c 'import venv, ensurepip' >/dev/null 2>&1; then echo "Falta o módulo venv do Python (no Debian/Ubuntu: sudo apt install python3-venv). Instale e rode de novo."; exit 1; fi

echo
echo "Criando o ambiente em $RAIZ/ambiente e instalando as bibliotecas (precisa de internet; leva alguns minutos)..."
"$PY" -m venv "$RAIZ/ambiente"
"$RAIZ/ambiente/bin/python" -m pip install --upgrade pip
"$RAIZ/ambiente/bin/python" -m pip install -r "$RAIZ/requirements.txt"

if [ "$ATALHO" = 1 ]; then
  if [ "$SISTEMA" = "Linux" ]; then
    DESTINO="${XDG_DATA_HOME:-$HOME/.local/share}/applications"; mkdir -p "$DESTINO"
    cat > "$DESTINO/wtex.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=WTeX
Comment=Editor de LaTeX e ferramentas para matemática
Exec=sh "$RAIZ/empacotamento/linux/iniciar.sh" %f
Icon=$RAIZ/WTeX.png
Terminal=false
Categories=Office;Education;Science;
MimeType=text/x-tex;application/x-tex;
EOF
    echo "Atalho criado em $DESTINO/wtex.desktop (para tirar: apague esse arquivo)."
  else
    echo "Atalho no menu: só no Linux. No macOS, abra com:  sh $RAIZ/iniciar.sh"
  fi
fi
echo
echo "Pronto. Abra com:  sh iniciar.sh   (na pasta do projeto)"
[ "$ATALHO" = 1 ] || echo "Para pôr no menu de aplicativos:  sh instalar.sh --atalho"
echo "Recursos opcionais: $RAIZ/ambiente/bin/python -m pip install -r $RAIZ/requirements-opcionais.txt"
