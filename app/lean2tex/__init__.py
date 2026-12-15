# -*- coding: utf-8 -*-
"""WTeX · Lean → LaTeX: roda o extrator (no próprio Lean, com ou sem Mathlib) e o redator."""
import json
import os
import re
import shutil
import subprocess
import threading
import time
from pathlib import Path

from .redige import conferir, redige          # noqa: F401  (conferir é usado pelo WLean)

AQUI = Path(__file__).resolve().parent
_TRAVA = threading.Lock()          # um Lean por vez: com Mathlib cada um ocupa muita memória


def converte(codigo, arquivo='prova.lean', tempo=420):
    """código Lean -> {ok, tex, manifesto, nao_traduzidos, formulas_nao, erros_lean, sorries, segundos} ou {ok: False, erro}"""
    import wlean
    if not wlean.acha():
        return {'ok': False, 'erro': 'O Lean ainda não está instalado (WLean › Verificar em Lean › “Instalar Lean”).'}
    codigo = codigo.replace('\r\n', '\n')
    if not codigo.strip():
        return {'ok': False, 'erro': 'Não há código Lean para converter.'}
    usa_ml = bool(re.search(r'^\s*import\s+Mathlib', codigo, re.M))
    if usa_ml and not (wlean.PASTA_ML / '.mathlib_ok').exists():
        return {'ok': False, 'erro': 'Este código usa Mathlib, que ainda não está instalado no WLean.'}
    pasta = wlean.PASTA / 'tmp' / ('l2t_%d_%d' % (int(time.time() * 1000), threading.get_ident() % 100000))
    pasta.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    try:
        shutil.copyfile(AQUI / 'extrai.lean', pasta / 'extrai.lean')
        (pasta / 'prova.lean').write_bytes(codigo.encode('utf-8'))
        args = ['--run', str(pasta / 'extrai.lean'), str(pasta / 'prova.lean'), str(pasta / 'dados.json')]
        with _TRAVA:
            try:
                if usa_ml:
                    saida, erro = wlean._roda([str(wlean.ELAN / 'bin' / 'lake.exe'), 'env', 'lean'] + args, tempo, str(wlean.PASTA_ML))
                else:
                    saida, erro = wlean._roda([wlean.acha()] + args, tempo, str(pasta))
            except subprocess.TimeoutExpired:
                return {'ok': False, 'erro': 'O Lean passou de %d s lendo as demonstrações: divida o arquivo.' % tempo}
        if not (pasta / 'dados.json').is_file():
            return {'ok': False, 'erro': 'Não consegui ler as demonstrações pelo Lean:\n' + (saida + b'\n' + erro).decode('utf-8', 'replace').strip()[-2500:]}
        dados = json.loads((pasta / 'dados.json').read_text(encoding='utf-8'))
    finally:
        shutil.rmtree(pasta, ignore_errors=True)
    if not dados.get('declaracoes'):
        erros = [m['msg'] for m in dados.get('mensagens', []) if m['nivel'] == 'erro']
        return {'ok': False, 'erro': 'Não achei teoremas nem definições no código.' + (('\nO Lean diz: ' + erros[0][:600]) if erros else '')}
    r = redige(codigo, dados, arquivo)
    return dict(r, ok=True, segundos=round(time.time() - t0, 1))
