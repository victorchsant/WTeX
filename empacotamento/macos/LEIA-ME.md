# macOS (experimental)

**Ainda não foi testado em um Mac.** O que é diferente do Windows está em `app/outros_sistemas.py`;
só foi conferido por simulação (`testes/teste_outros_sistemas.py`).

## Instalar e abrir

Antes: Python 3.10 ou mais novo com `tkinter` e `venv` (o instalador de python.org já traz os dois),
o MacTeX e, de preferência, Chrome, Chromium ou Edge.

Na pasta do projeto:

```sh
sh empacotamento/macos/instalar.sh --so-conferir   # mostra o que falta, sem instalar nada
sh empacotamento/macos/instalar.sh                 # cria ambiente/ e instala requirements.txt
sh empacotamento/macos/iniciar.sh                  # abre o WTeX
```

## O que não funciona ou pode falhar

- Janela sem a barra do sistema: só existe no Windows.
- Vozes do Windows e o leitor de OCR do próprio Windows: não existem (outras vozes e motores de OCR são opcionais).
- Lean, Maxima, Giac e PARI/GP baixados de dentro do programa: os pacotes oferecidos são os do Windows.
- Instalação automática de pacotes LaTeX: testada só com o MiKTeX; o caminho do TeX Live não foi testado.
- Programas opcionais (gramática, Harper, tradução, pandoc): não conferidos neste sistema.
