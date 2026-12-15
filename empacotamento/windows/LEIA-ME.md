# Instalador do Windows

## Gerar

Precisa de Python, git e [Inno Setup 6](https://jrsoftware.org/isinfo.php).

```powershell
python empacotamento\windows\gera_instalador.py
```

O resultado fica em `empacotamento\windows\saida\` (fora do Git). A **versão** vem de `app/sobre.json`.

O pacote leva **somente o que iria para o Git** (respeita o `.gitignore`), menos `testes/`, `desenvolvimento/` e `instalar.bat`.
Arquivo novo que não deva ser distribuído precisa estar no `.gitignore` ou numa dessas pastas.

## Quando gerar de novo

Só ao **publicar uma versão**, não a cada commit: suba o número em `app/sobre.json` e gere. A Ajuda são os arquivos de
`app/web/ajuda/` e vai junto. Mexa em `wtex.iss` apenas se mudar a forma de instalar.

| Para mudar… | Edite |
|---|---|
| recursos oferecidos e bibliotecas de cada um | `componentes.json` (mantenha de acordo com `requirements*.txt`) |
| extensões associadas | `componentes.json` (extensão nova que o programa deva abrir: também em `app/abrir_pedido.py`) |
| texto mostrado antes de instalar | `antes.txt` |
| telas e regras do instalador | `wtex.iss` |

`gerado.iss` e `instalado.json` são recriados a cada vez.

## Como funciona a instalação

- Só para o usuário atual, sem administrador, em pasta **vazia** (ou de uma instalação anterior).
- Procura Python 3.10 ou mais novo (prefere 3.12), LaTeX e ffmpeg e mostra o que achou. Sem Python, não continua.
- `prepara_ambiente.py` cria `ambiente\` (enxergando o que o Python do computador já tem) e baixa pelo pip só o que foi marcado.
- `instalado.json` marca a versão instalada: os dados vão para `%LOCALAPPDATA%\WTeX\dados` (`app/caminhos.py`).
- Atualizar por cima não sobrescreve os exemplos. Desinstalar mantém os dados e os exemplos.
- Duplo clique num arquivo com o WTeX aberto: abre numa guia da janela que já existe (`app/abrir_pedido.py`).

## Ensaiar sem mexer no que é de verdade

```powershell
python empacotamento\windows\gera_instalador.py --teste
```

Gera o **WTeX Teste**: outra identidade e extensões inventadas (`.tex-wtt`, `.wgeo-wtt`…). Para instalar sem baixar bibliotecas:
`/VERYSILENT /DIR="C:\pasta\vazia" /SEMDEPENDENCIAS=1`. `/PYTHON="caminho\python.exe"` indica um Python.
`prepara_ambiente.py --simular` mostra o que seria baixado.

## Ainda não testado

- Computador sem Python, LaTeX ou as bibliotecas (instalação do zero).
- O download das bibliotecas pelo instalador (o ensaio usou `--simular` e `--sem-pip`).
- As telas do assistente clicadas por uma pessoa (o ensaio foi silencioso).
- Windows 11; a escolha do programa padrão pelo usuário.
- O instalador não tem assinatura digital: o Windows (SmartScreen) deve avisar que o editor é desconhecido.
