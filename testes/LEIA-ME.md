# Testes

```
python testes\rodar.py                  tudo o que roda sem baixar nada
python testes\rodar.py teste_ajuda.js   só um
```

`rodar.py` usa sempre pastas e portas de teste: nunca a pasta `dados` nem a biblioteca de quem desenvolve. Precisa do `node`
e do Python com as bibliotecas do WTeX. Os testes de tradução copiam os modelos de `dados/traducao`; sem eles, são pulados.

Ficam de fora: `wlean/` (precisa do Lean instalado), `browser_rolagem_desfazer.js` (roteiro para colar no navegador),
`diagnosticos_e_desempenho/` (medições, com servidor próprio), `ocr_gabarito/` (medições de OCR, com os motores instalados)
e `ajuda_imagens/gerar.py` (refaz as capturas e GIFs da Ajuda com dados inventados; rode quando a tela mudar).

**Ao testar na tela, abra sempre uma cópia de um documento:** o salvamento automático grava no arquivo aberto.
