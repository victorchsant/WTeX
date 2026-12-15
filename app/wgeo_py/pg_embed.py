# -*- coding: utf-8 -*-
"""pygame embutido nas Simulações do Wgeometry: sessão (programa rodando sem janela, quadros em JPEG, eventos do navegador) e análise do código
para montar os controles (parâmetros, teclas, mouse) a partir do próprio programa.
Anotações que o programa pode usar para personalizar os controles (todas opcionais, são comentários comuns):
    NOME = 9.8            # @param 0 20 "Gravidade"          faixa e rótulo do controle deslizante (sem anotação: faixa automática)
    COR = (30, 90, 200)   # @cor "Cor da bola"                seletor de cor
    NOME = 3              # @fixo                              não vira controle
    if e.key == pygame.K_SPACE:   # pausa                     o comentário vira o rótulo do botão da tecla
    RASTRO = True         # @liga "Mostrar rastro"            chave liga/desliga (vale True/False ou 1/0)
    FORMA = 0             # @opcoes "Círculo|Quadrado" "Forma"  lista de opções: a constante recebe 0, 1, 2…
    SOLTAR = False        # @botao "Soltar bola"              botão: vira True ao clicar; o programa volta para False depois de agir
    # @grupo "Aparência"                                      título que separa os controles seguintes no menu"""
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
DADOS = Path(os.environ.get('WTEX_DADOS') or (AQUI.parent.parent / 'dados')) / 'wgeo' / 'pg'
SEM_JANELA = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
S = {'p': None, 'id': '', 'pasta': None, 'log': [], 'inicio': 0.0}
_TRAVA = threading.Lock()


def python_exe():
    return sys.executable


def _mata():
    p = S.get('p')
    if p and p.poll() is None:
        try:
            p.stdin.write((json.dumps({'t': 'quit'}) + '\n').encode()); p.stdin.flush()
        except Exception:  # noqa: BLE001
            pass
        try:
            p.wait(timeout=1.5)
        except Exception:  # noqa: BLE001
            p.kill()
    S['p'] = None


def iniciar(codigo):
    with _TRAVA:
        _mata()
        sid = str(int(time.time() * 1000))
        pasta = DADOS / sid
        pasta.mkdir(parents=True, exist_ok=True)
        for velha in DADOS.iterdir():
            if velha.is_dir() and velha.name != sid:
                shutil.rmtree(velha, ignore_errors=True)
        prog = pasta / 'programa.py'
        prog.write_text(codigo, encoding='utf-8')
        env = dict(os.environ, PYTHONUTF8='1', PYTHONIOENCODING='utf-8')
        S.update(id=sid, pasta=pasta, log=['iniciando…'], inicio=time.time())
        p = subprocess.Popen([python_exe(), '-u', str(AQUI / 'pg_runner.py'), str(prog), str(pasta)], cwd=str(pasta), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=env, creationflags=SEM_JANELA)
        S['p'] = p

        def le():
            for l in p.stdout:
                S['log'].append(l.decode('utf-8', 'ignore').rstrip())
                del S['log'][:-200]
            p.wait()
            S['log'].append('— terminou (código %s)' % p.returncode)
        threading.Thread(target=le, daemon=True).start()
        return sid


def parar():
    with _TRAVA:
        _mata()


def evento(sid, ev):
    p = S.get('p')
    if sid != S['id'] or not p or p.poll() is not None:
        return False
    try:
        p.stdin.write((json.dumps(ev) + '\n').encode('utf-8')); p.stdin.flush()
        return True
    except Exception:  # noqa: BLE001
        return False


def _ultimo(pasta):
    n = 0
    try:
        for f in os.listdir(pasta):
            m = re.fullmatch(r'f_(\d+)\.jpg', f)
            if m:
                n = max(n, int(m.group(1)))
    except OSError:
        pass
    return n


def proximo(sid, desde, espera=1.0):
    """espera um quadro mais novo que `desde`; {n, ativo}"""
    pasta = S.get('pasta')
    if sid != S['id'] or not pasta:
        return {'n': 0, 'ativo': False}
    t0 = time.time()
    while True:
        n = _ultimo(pasta)
        p = S.get('p'); ativo = bool(p and p.poll() is None)
        if n > desde or not ativo or time.time() - t0 > espera:
            return {'n': n, 'ativo': ativo}
        time.sleep(0.008)


def arquivo_quadro(sid, n):
    p = S['pasta'] / ('f_%d.jpg' % int(n)) if S.get('pasta') and sid == S['id'] else None
    return p if p and p.is_file() else None


def estado_dump(sid, espera=2.5):
    """pede ao programa em execução o estado atual (posições e velocidades) e devolve o dicionário, ou None"""
    pasta = S.get('pasta')
    if sid != S['id'] or not pasta:
        return None
    alvo = Path(pasta) / 'dump.json'
    try:
        alvo.unlink()
    except OSError:
        pass
    if not evento(sid, {'t': 'dump'}):
        return None
    t0 = time.time()
    while time.time() - t0 < espera:
        if alvo.is_file():
            try:
                return json.loads(alvo.read_text(encoding='utf-8'))
            except ValueError:
                pass
        time.sleep(0.03)
    return None


def log():
    p = S.get('p')
    return {'ativo': bool(p and p.poll() is None), 'log': list(S['log'])[-40:]}


# ---------------------------------------------------------------------- análise do código
NOMES_TECLA = {'SPACE': 'Espaço', 'RETURN': 'Enter', 'ESCAPE': 'Esc', 'LEFT': '←', 'RIGHT': '→', 'UP': '↑', 'DOWN': '↓', 'TAB': 'Tab', 'BACKSPACE': 'Backspace', 'LSHIFT': 'Shift', 'RSHIFT': 'Shift', 'LCTRL': 'Ctrl', 'DELETE': 'Delete',
               'PLUS': '+', 'MINUS': '−', 'EQUALS': '+', 'COMMA': ',', 'PERIOD': '.', 'KP_PLUS': '+', 'KP_MINUS': '−', 'PAGEUP': 'PgUp', 'PAGEDOWN': 'PgDn', 'HOME': 'Home', 'END': 'End'}
NOME_JS = {'SPACE': 'space', 'RETURN': 'return', 'ESCAPE': 'escape', 'LEFT': 'left', 'RIGHT': 'right', 'UP': 'up', 'DOWN': 'down', 'TAB': 'tab', 'BACKSPACE': 'backspace', 'LSHIFT': 'left shift', 'RSHIFT': 'right shift', 'LCTRL': 'left ctrl',
           'DELETE': 'delete', 'PLUS': '=', 'MINUS': '-', 'EQUALS': '=', 'COMMA': ',', 'PERIOD': '.', 'KP_PLUS': '[+]', 'KP_MINUS': '[-]', 'PAGEUP': 'page up', 'PAGEDOWN': 'page down', 'HOME': 'home', 'END': 'end'}
RE_NUM = re.compile(r'^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(-?\d+(?:\.\d*)?(?:[eE][-+]?\d+)?)\s*(?:#(.*))?$')
RE_CHAVE = re.compile(r'^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(True|False|-?\d+)\s*#(.*)$')          # @liga, @opcoes, @botao
RE_GRUPO = re.compile(r'^#.*@grupo\s+"([^"]*)"')
RE_COR = re.compile(r'^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)\s*(?:#(.*))?$')
IGNORA = re.compile(r'^(FPS|LARGURA|ALTURA|LARG|ALT|WIDTH|HEIGHT|W|H|FPS_MAX|TELA_LARGURA|TELA_ALTURA|SCREEN_WIDTH|SCREEN_HEIGHT|SEED|N_QUADROS)$', re.I)


def _faixa(v, inteiro):
    if v == 0:
        return 0.0, 10.0
    a, b = (v * 0.25, v * 4) if v > 0 else (v * 4, v * 0.25)
    if v > 0 and v < 1:
        a, b = 0.0, max(1.0, v * 4)
    return a, b


def _rotulo(nome):
    return nome.replace('_', ' ').capitalize()


def _unicas(itens):
    vistos, out = set(), []
    for k in itens:          # K_EQUALS, K_PLUS e K_KP_PLUS aparecem como um só botão "+"
        if k['rotulo'] not in vistos:
            vistos.add(k['rotulo']); out.append(k)
    return out


def analisa(codigo):
    """{params, cores, teclas, mouse, janela, titulo} a partir do código; só lê o código, não o executa"""
    linhas = codigo.replace('\r\n', '\n').split('\n')
    params, cores, vistos = [], [], set()
    ligas, opcoes, botoes, grupo = [], [], [], ''
    for i, lin in enumerate(linhas):          # só no nível do módulo (sem recuo)
        if lin[:1] in (' ', '\t') or not lin.strip():
            continue
        g = RE_GRUPO.match(lin)
        if g:
            grupo = g.group(1)
            continue
        m = RE_CHAVE.match(lin.rstrip())
        if m and re.search(r'@(liga|opcoes|botao)\b', m.group(3)):
            nome, txt, com = m.group(1), m.group(2), m.group(3)
            if nome in vistos:
                continue
            tipo = re.search(r'@(liga|opcoes|botao)\b', com).group(1)
            aspas = re.findall(r'"([^"]*)"', com[com.index('@' + tipo):])
            base = {'nome': nome, 'grupo': grupo, 'linha': i + 1}
            booleano = txt in ('True', 'False')
            valor = txt == 'True' if booleano else int(txt)
            if tipo == 'liga' and (booleano or valor in (0, 1)):
                ligas.append(dict(base, valor=bool(valor), booleano=booleano, rotulo=aspas[0] if aspas else _rotulo(nome)))
            elif tipo == 'opcoes' and not booleano and aspas and aspas[0]:
                itens = [x.strip() for x in aspas[0].split('|')]
                opcoes.append(dict(base, valor=max(0, min(len(itens) - 1, valor)), itens=itens, rotulo=aspas[1] if len(aspas) > 1 else _rotulo(nome)))
            elif tipo == 'botao' and booleano:
                botoes.append(dict(base, rotulo=aspas[0] if aspas else _rotulo(nome)))
            else:
                continue
            vistos.add(nome)
            continue
        m = RE_COR.match(lin.rstrip())
        if m and all(int(m.group(k)) <= 255 for k in (2, 3, 4)):
            com = (m.group(5) or '').strip()
            if '@fixo' in com:
                continue
            rot = re.search(r'@cor\s+"([^"]+)"', com)
            if rot or re.search(r'COR|COLOR|FUNDO|BG|TINTA', m.group(1), re.I):
                cores.append({'nome': m.group(1), 'valor': [int(m.group(k)) for k in (2, 3, 4)], 'rotulo': rot.group(1) if rot else _rotulo(m.group(1)), 'linha': i + 1, 'grupo': grupo})
            continue
        m = RE_NUM.match(lin.rstrip())
        if not m or m.group(1) in vistos:
            continue
        nome, txt, com = m.group(1), m.group(2), (m.group(3) or '').strip()
        if '@fixo' in com:
            continue
        anot = re.search(r'@param\s+(-?[\d.eE+-]+)\s+(-?[\d.eE+-]+)(?:\s+"([^"]+)")?', com)
        if not anot and (IGNORA.match(nome) or not (nome.isupper() and len(nome) >= 2)):          # sem anotação: só constantes EM MAIÚSCULAS e que não sejam a tela
            continue
        inteiro = re.fullmatch(r'-?\d+', txt) is not None
        v = float(txt)
        try:
            lo, hi = (float(anot.group(1)), float(anot.group(2))) if anot else _faixa(v, inteiro)
        except ValueError:
            continue
        if hi <= lo:
            continue
        vistos.add(nome)
        passo = 1 if inteiro and (hi - lo) >= 5 else max((hi - lo) / 200.0, 1e-4)
        params.append({'nome': nome, 'valor': v, 'min': min(lo, v), 'max': max(hi, v), 'passo': passo, 'inteiro': inteiro, 'rotulo': (anot.group(3) if anot and anot.group(3) else _rotulo(nome)), 'anotado': bool(anot), 'linha': i + 1, 'grupo': grupo})
    mD = re.search(r"(?m)^D = json\.loads\(r'''([\s\S]*?)'''\)", codigo)
    if mD and not params:          # programa gerado do modelo (.wsim): os parâmetros ficam no JSON `D`; mudar um reinicia o programa
        try:
            for p in (json.loads(mD.group(1)).get('params') or []):
                v = float(p['valor']); lo, hi = float(p.get('min', v - 1)), float(p.get('max', v + 1))
                params.append({'nome': p['nome'], 'valor': v, 'min': min(lo, v), 'max': max(hi, v), 'passo': float(p.get('passo') or max((hi - lo) / 200.0, 1e-4)), 'inteiro': False, 'rotulo': p.get('rot') or p['nome'], 'anotado': True, 'modoD': True, 'linha': 0})
        except (ValueError, KeyError, TypeError):
            pass
    teclas = {}
    for i, lin in enumerate(linhas):
        for m in re.finditer(r'\bK_([A-Za-z0-9_]+)\b', lin):
            nome = m.group(1)
            if nome in teclas and teclas[nome]['dica']:
                continue
            com = lin.split('#', 1)[1].strip() if '#' in lin else ''
            if not com:
                j = i - 1
                while j >= 0 and linhas[j].strip().startswith('#'):          # comentário na(s) linha(s) de cima
                    com = linhas[j].strip().lstrip('#').strip() + (' ' + com if com else ''); j -= 1
            teclas[nome] = {'nome': nome, 'rotulo': NOMES_TECLA.get(nome, nome.upper() if len(nome) == 1 else nome), 'tecla': NOME_JS.get(nome, nome.lower()), 'dica': com[:60], 'linha': i + 1}
    mouse = {'clique': bool(re.search(r'MOUSEBUTTON(DOWN|UP)|mouse\.get_pressed', codigo)), 'mover': bool(re.search(r'MOUSEMOTION|mouse\.get_pos|get_rel', codigo)), 'roda': bool(re.search(r'MOUSEWHEEL', codigo))}
    jan = re.search(r'set_mode\(\s*\(?\s*(\d+)\s*,\s*(\d+)', codigo)
    cap = re.search(r'set_caption\(\s*[\'"]([^\'"]+)[\'"]', codigo)
    titulo = re.sub(r'^\s*Wgeometry\s*(?:[—–-]\s*|$)', '', cap.group(1) if cap else '').strip()
    if not titulo and mD:          # programa gerado de um modelo: o nome está nos dados
        try:
            titulo = str(json.loads(mD.group(1)).get('nome') or '')
        except (ValueError, AttributeError):
            pass
    return {'params': params[:32], 'cores': cores[:12], 'ligas': ligas[:20], 'opcoes': opcoes[:10], 'botoes': botoes[:12], 'secoes': secoes(linhas), 'teclas': _unicas(teclas.values())[:16], 'mouse': mouse, 'janela': [int(jan.group(1)), int(jan.group(2))] if jan else None, 'titulo': titulo,
            'usa_pygame': bool(re.search(r'\bimport pygame|from pygame', codigo))}


RE_SECAO = re.compile(r'^\s*#\s*(?:═+|─{2,})\s*(.*?)\s*(?:═+|─{2,})?\s*$')


def secoes(linhas):
    """o "mapa do código": os títulos marcados com # ═══ … (ou # ── … recuado); sem títulos, as funções, as classes e o laço principal"""
    out = []
    for i, lin in enumerate(linhas):
        m = RE_SECAO.match(lin)
        if m and re.search(r'[A-Za-zÀ-ÿ]', m.group(1)):
            out.append({'titulo': m.group(1)[:70], 'linha': i + 1, 'nivel': 1 if lin[:1] in (' ', '\t') else 0})
    if out:
        return out[:60]
    for i, lin in enumerate(linhas):
        m = re.match(r'^(def|class)\s+([A-Za-z_]\w*)', lin)
        if m:
            out.append({'titulo': ('função ' if m.group(1) == 'def' else 'classe ') + m.group(2), 'linha': i + 1, 'nivel': 0})
        elif re.match(r'^while\b', lin):
            out.append({'titulo': 'laço principal', 'linha': i + 1, 'nivel': 0})
    return out[:60]


def grava_valor(codigo, nome, valor):
    """troca o valor da constante `nome` no código (nível do módulo), mantendo o comentário; devolve o código novo (ou o mesmo)"""
    def troca(m):
        v = repr(valor) if not isinstance(valor, float) else ('%.6g' % valor)
        return m.group(1) + v + m.group(3)
    novo, n = re.subn(r'(?m)^(%s\s*=\s*)(-?\d+(?:\.\d*)?(?:[eE][-+]?\d+)?)(\s*(?:#.*)?)$' % re.escape(nome), troca, codigo, count=1)
    return novo if n else codigo
