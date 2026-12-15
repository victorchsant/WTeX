# Guia de instalação

O WTeX roda no seu computador: um programa em Python serve a interface para uma janela. Foi **testado só no Windows 10**.
Requisitos de máquina: [REQUISITOS.txt](REQUISITOS.txt).

## O que instalar antes

| Programa | Para quê | Obrigatório? |
|---|---|---|
| [Python](https://www.python.org/downloads/) 3.10 ou mais novo (recomendado o 3.12) | rodar o WTeX | sim |
| [MiKTeX](https://miktex.org/download) ou TeX Live | compilar e gerar o PDF | sim, para compilar |
| Edge ou Chrome | a janela do programa e o modo Biblioteca | o Edge já vem no Windows |
| [ffmpeg](https://ffmpeg.org/download.html) | vídeos | só para a Animação |

Ao instalar o Python, marque **Add Python to PATH**.

## Windows, pelo instalador

1. Rode o `WTeX-Eco-Setup-x.y.exe`. Ele instala só para o seu usuário, sem pedir administrador, e exige uma pasta vazia.
2. Escolha **Essencial** (só o editor), **Completa** ou **Personalizada**.
3. O instalador procura o Python, o LaTeX e o ffmpeg e mostra o que achou. Sem Python, ele não continua.
4. As bibliotecas marcadas são baixadas pelo `pip`; é preciso ter internet.

O instalador não tem assinatura digital: o Windows deve avisar que o editor é desconhecido. A instalação num computador
sem nada instalado antes **ainda não foi testada**. Como gerar o instalador: [empacotamento/windows](../../empacotamento/windows/LEIA-ME.md).

## Windows, pela pasta do projeto (só os arquivos, sem instalador)

Baixe `WTeX-Eco-source-files.zip` na página de Releases (ou **Code > Download ZIP**, ou `git clone`) e extraia em qualquer lugar. O WTeX roda direto dessa pasta; não há item no menu Iniciar nem associação de arquivos, então crie um atalho para o `iniciar.bat` se quiser.

1. Rode `instalar.bat`. Se faltar o Python, ele oferece instalá-lo pelo winget; depois instala as bibliotecas de `requirements.txt` e a janela própria (`requirements-janela.txt`) e avisa se não achar o LaTeX.
2. Abra com `iniciar.bat`.

Suas configurações e caches ficam em `dados\`, ao lado do programa. Para atualizar, extraia os arquivos novos por cima da pasta antiga e mantenha a `dados\`.

## Linux e macOS (experimental, não testado)

Baixe os arquivos (ou clone o repositório) e, na pasta, rode `sh instalar.sh --dependencias` (mostra o comando do seu sistema para
instalar Python, TeX Live e poppler, e pergunta antes de rodá-lo), depois `sh instalar.sh` e `sh iniciar.sh`.
`sh instalar.sh --atalho` põe o WTeX no menu de aplicativos do Linux. Mais detalhes: [Linux](../../empacotamento/linux/LEIA-ME.md) ·
[macOS](../../empacotamento/macos/LEIA-ME.md).

## Recursos opcionais

Nada disto vem junto. Cada item é baixado de dentro do programa, **só quando você pedir**, da fonte do próprio projeto.

| Recurso | Onde ligar |
|---|---|
| Dicionários do corretor | Configurações > Idiomas e corretor |
| Gramática (LanguageTool precisa de Java 17; Harper é só para inglês) | Ferramentas > Gramática |
| Tradução sem internet | Ferramentas > Tradução |
| OCR de fórmulas | guia PDF > OCR > Motores de OCR |
| Giac, Maxima e PARI/GP | Ferramentas > Álgebra > Programas |
| Lean e Mathlib (verificação formal; ocupam vários GB) | Ferramentas > WLean > Instalação |
| Pandoc | Ferramentas > Converter |
| Vozes | Animação > Gerenciar vozes e idiomas |

Os recursos que dependem de bibliotecas Python estão em `requirements-opcionais.txt`; dá para instalar só as linhas desejadas.
As licenças de cada componente estão em [THIRD_PARTY.md](../../THIRD_PARTY.md); algumas vozes não permitem uso comercial.

## Onde ficam os seus dados

| Como o WTeX foi instalado | Pasta |
|---|---|
| Pasta do projeto | `dados\`, dentro do projeto |
| Instalador | `%LOCALAPPDATA%\WTeX\dados` |

Desinstalar mantém os dados e os exemplos. Os seus documentos ficam onde você os salvou.

## Se algo não abrir

- O registro do programa fica em `servidor.log`, na pasta de dados.
- O WTeX usa a porta 8791 no próprio computador. A variável `WTEX_PORTA` troca a porta.
- Na Ajuda do programa (Shift+F1), veja **Quando algo não funciona**.
