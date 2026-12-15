# -*- coding: utf-8 -*-
"""Roda os testes do projeto, um a um, sempre com pastas e portas de teste (nunca a sua pasta dados nem a sua biblioteca).
  python testes\\rodar.py                       tudo o que dá para rodar sem baixar nada
  python testes\\rodar.py teste_ajuda.js ...    só os citados
Precisa do node e do Python com as bibliotecas do WTeX. Os de tradução copiam os modelos que já estiverem em dados/traducao; sem eles, são pulados.
Ficam de fora: os que precisam do Lean (wlean/), de um roteiro no navegador (browser_rolagem_desfazer.js) e as medições."""
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

W = Path(__file__).resolve().parent.parent
JS = ['teste_ajuda.js', 'teste_atalhos.js', 'teste_aviso_bloco.js', 'teste_estilo_enunciados.js', 'teste_labels_soltos.js', 'teste_organizador.js', 'teste_pdf_fila.js',
      'teste_preambulo.js', 'teste_sintaxe.js', 'teste_verifica.js', 'teste_visual_preserva.js', 'teste_gramatica_nomes.js', 'katex_teste.js', 'valida_simbolos.js', 'estresse_organizador.js', 'repro_usepackage_quebrado.js',
      'roundtrip.js exemplos', 'roundtrip.js exemplos_originais']
PYS = ['teste_pacotes_unitario.py', 'teste_compilar_crlf.py', 'teste_pacotes_ausentes.py', 'hibrido/testar.py', 'hibrido/atacar.py', 'hibrido/testar_dossie.py', 'ia/testar.py',
       'dicionarios/testar.py', 'seguranca/testar_guarda.py', 'teste_outros_sistemas.py', 'teste_integrais.py', 'teste_calcular.py', 'teste_rotulos_eqnarray.py', 'teste_ocr_recorte.py', 'traducao/teste_cuidados.py', 'traducao/teste_latex.py']


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    base = Path(tempfile.mkdtemp(prefix='wtex_testes_'))
    quais = sys.argv[1:] or JS + PYS
    tem_traducao = (W / 'dados' / 'traducao').is_dir()
    if tem_traducao and any(t.startswith('traducao/') for t in quais):
        shutil.copytree(W / 'dados' / 'traducao', base / 'dados' / 'traducao')          # cópia: o teste não toca nos seus
    env = dict(os.environ, PYTHONUTF8='1', PYTHONIOENCODING='utf-8', PYTHONDONTWRITEBYTECODE='1', WTEX_SEM_SPLASH='1', WTEX_DADOS=str(base / 'dados'),
               WTEX_BIBLIOTECA_PORTA='8856', TEXANALYST_DADOS=str(base / 'texanalyst'), WTEX_TEXANALYST=str(W / 'texanalyst'))
    ruins = pulados = 0
    try:
        for t in quais:
            nome, *args = t.split()
            if nome.startswith('traducao/') and not tem_traducao:
                print('%-34s pulado (sem modelos de tradução em dados/traducao)' % t); pulados += 1; continue
            cmd = (['node'] if nome.endswith('.js') else [sys.executable]) + [str(W / 'testes' / nome)] + args
            ini = time.time()
            try:
                r = subprocess.run(cmd, cwd=str(W), env=env, capture_output=True, timeout=900, encoding='utf-8', errors='replace')
                saida, cod = (r.stdout or '') + (r.stderr or ''), r.returncode
            except (subprocess.TimeoutExpired, OSError) as e:
                saida, cod = str(e), -1
            linhas = [x for x in saida.splitlines() if x.strip()]
            marcas = [x for x in linhas if any(k in x for k in ('FALHOU', 'FALHA ', 'Traceback', 'AssertionError', 'DIFERE'))]
            mal = cod != 0 or bool(marcas)
            ruins += mal
            print('%-34s %-6s %5.1f s  %s' % (t, 'FALHOU' if mal else 'ok', time.time() - ini, (linhas[-1].strip() if linhas else '')[:90]), flush=True)
            for x in marcas[:5] if mal else []:
                print('      > ' + x[:180])
    finally:
        shutil.rmtree(base, ignore_errors=True)
        shutil.rmtree(W / 'testes' / 'tmp_unit', ignore_errors=True)
    print('\n%d teste(s), %d com falha, %d pulado(s)' % (len(quais), ruins, pulados))
    sys.exit(1 if ruins else 0)


main()
