# Instalação, opcionais e privacidade

## O que é preciso

- **Python** 3.10 ou mais novo.
- Para gerar PDF, uma distribuição LaTeX: **MiKTeX** ou **TeX Live**.
- O WTeX foi testado só no Windows.

## Itens opcionais

São baixados de dentro do programa, só quando você pede.

| Item | Para quê | Onde |
|---|---|---|
| Dicionários | corretor ortográfico | Configurações > Idiomas e corretor |
| Modelos de OCR | ler fórmulas de imagens e PDFs | Motores de OCR |
| LanguageTool e Java, ou Harper | gramática | Ferramentas > Gramática |
| Modelos de tradução | traduzir sem internet | Ferramentas > Tradução |
| Vozes | narração | Animação > Gerenciar vozes |
| Lean e Mathlib | verificação formal | Ferramentas > WLean |
| Chromium | renderizar vídeo | Animação |
| TikZ Editor | editar TikZ | Gráfico > TikZ Editor |

Cada item tem a própria licença. Veja a janela **Sobre**.

## O que usa a internet

O documento fica no seu computador. A internet é usada quando você:

- baixa um item opcional ou instala um pacote do LaTeX (o LaTeX pode instalar sozinho, se você escolher isso);
- busca, completa ou baixa uma referência: o título, o DOI ou o número do arXiv vão para o arXiv, o Crossref, o OpenAlex ou o doi.org, e o PDF vem do endereço de cópia livre que eles informam;
- manda pesquisar no Google: a pesquisa abre no seu navegador;
- usa a IA ou o WLean com um **serviço externo**: nesse caso, o texto enviado sai do seu computador;
- abre um link;
- clica em **Buscar atualização**, na janela Sobre: o WTeX consulta a página do projeto no GitHub, sem enviar os seus arquivos.

## Servidor local

O WTeX é uma página servida pelo seu próprio computador (endereço `127.0.0.1`) e recusa pedidos que não venham dela.

## Onde ficam as coisas

A pasta `dados`, dentro da pasta do WTeX, guarda configurações, cópias de segurança, rascunhos, arquivos de compilação, componentes baixados e, se você as digitou, chaves de serviços de IA. **Não publique nem envie essa pasta.**
