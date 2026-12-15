# Linux (experimental)

**Ainda não foi testado em um computador com Linux.** O que é diferente do Windows está em `app/outros_sistemas.py`;
só foi conferido por simulação (`testes/teste_outros_sistemas.py`).

## Instalar e abrir

Antes: Python 3.10 ou mais novo com `tkinter` e `venv`, uma distribuição LaTeX (TeX Live), `poppler-utils` e, de preferência, Chrome,
Chromium ou Edge. O `instalar.sh --dependencias` mostra o comando certo para o seu sistema.

Na pasta do projeto:

```sh
sh instalar.sh --so-conferir    # mostra o que falta, sem instalar nada
sh instalar.sh --dependencias   # mostra o comando do sistema (apt, dnf, pacman, zypper) e pergunta se pode rodá-lo
sh instalar.sh                  # cria ambiente/ e instala requirements.txt
sh instalar.sh --atalho         # coloca o WTeX no menu de aplicativos
sh iniciar.sh                   # abre o WTeX
```

O `poppler-utils` (comando `pdftotext`) é preciso para localizar pontos no PDF. Os dados do usuário ficam na pasta do projeto (`dados/`).

## O que não funciona ou pode falhar

- Janela sem a barra do sistema: só existe no Windows.
- Vozes do Windows e o leitor de OCR do próprio Windows: não existem (outras vozes e motores de OCR são opcionais).
- Lean, Maxima, Giac e PARI/GP baixados de dentro do programa: os pacotes oferecidos são os do Windows.
- Instalação automática de pacotes LaTeX: testada só com o MiKTeX; o caminho do TeX Live não foi testado.
- Programas opcionais (gramática, Harper, tradução, pandoc): não conferidos neste sistema.
