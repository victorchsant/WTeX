# -*- coding: utf-8 -*-
"""Executor do pygame embutido (Simulações > pygame): roda o programa do usuário SEM janela (driver "dummy" do SDL), manda cada quadro como JPEG para uma pasta
e recebe eventos (teclas, mouse, valores de parâmetros) como linhas JSON no stdin. Uso: pg_runner.py programa.py pasta_dos_quadros"""
import json
import os
import sys
import threading
import time
import traceback

os.environ['SDL_VIDEODRIVER'] = 'dummy'
os.environ['SDL_AUDIODRIVER'] = 'dummy'
os.environ.setdefault('PYGAME_HIDE_SUPPORT_PROMPT', '1')
import pygame  # noqa: E402

PROG, PASTA = sys.argv[1], sys.argv[2]
ST = {'teclas': set(), 'mouse': [0, 0], 'botoes': [0, 0, 0], 'rel': [0, 0], 'n': 0, 'ult': 0.0, 'g': None, 'mods': 0}
FPS_MAX = 40


class Teclas:
    """no lugar do que pygame.key.get_pressed() devolve: indexável pelas constantes K_*"""
    def __getitem__(self, k):
        return k in ST['teclas']

    def __iter__(self):
        return iter([])

    def __len__(self):
        return 512


def _captura():
    agora = time.time()
    if agora - ST['ult'] < 1.0 / FPS_MAX:
        return
    s = pygame.display.get_surface()
    if s is None:
        return
    ST['ult'] = agora
    ST['n'] += 1
    n = ST['n']
    tmp = os.path.join(PASTA, 'tmp_%d.jpg' % n)
    fim = os.path.join(PASTA, 'f_%d.jpg' % n)
    try:
        pygame.image.save(s, tmp)
        os.replace(tmp, fim)
        for velho in (n - 4, n - 5):
            try:
                os.remove(os.path.join(PASTA, 'f_%d.jpg' % velho))
            except OSError:
                pass
    except Exception:  # noqa: BLE001
        pass


_flip, _update = pygame.display.flip, pygame.display.update


def flip():
    _flip()
    _captura()


def update(*a, **k):
    r = _update(*a, **k)
    _captura()
    return r


pygame.display.flip, pygame.display.update = flip, update
pygame.key.get_pressed = lambda: Teclas()
pygame.key.get_mods = lambda: ST['mods']
pygame.mouse.get_pos = lambda: tuple(ST['mouse'])
pygame.mouse.get_pressed = lambda num_buttons=3, *a, **k: tuple(bool(b) for b in ST['botoes'])[:num_buttons]


def _rel():
    r = tuple(ST['rel']); ST['rel'] = [0, 0]; return r


pygame.mouse.get_rel = _rel
pygame.mouse.set_visible = lambda *a, **k: True
pygame.mouse.set_pos = lambda *a, **k: None


def _evento(e):
    t = e.get('t')
    P = pygame
    if t in ('keydown', 'keyup'):
        try:
            k = P.key.key_code(e['tecla'])
        except Exception:  # noqa: BLE001
            return
        ch = e.get('car', '')
        if t == 'keydown':
            ST['teclas'].add(k)
        else:
            ST['teclas'].discard(k)
        P.event.post(P.event.Event(P.KEYDOWN if t == 'keydown' else P.KEYUP, key=k, mod=0, unicode=ch, scancode=0))
    elif t in ('mousedown', 'mouseup'):
        x, y, b = int(e['x']), int(e['y']), int(e.get('b', 1))
        ST['mouse'] = [x, y]
        if 1 <= b <= 3:
            ST['botoes'][b - 1] = 1 if t == 'mousedown' else 0
        P.event.post(P.event.Event(P.MOUSEBUTTONDOWN if t == 'mousedown' else P.MOUSEBUTTONUP, pos=(x, y), button=b))
    elif t == 'mousemove':
        x, y = int(e['x']), int(e['y'])
        rel = (x - ST['mouse'][0], y - ST['mouse'][1])
        ST['rel'] = [ST['rel'][0] + rel[0], ST['rel'][1] + rel[1]]
        ST['mouse'] = [x, y]
        P.event.post(P.event.Event(P.MOUSEMOTION, pos=(x, y), rel=rel, buttons=tuple(ST['botoes'])))
    elif t == 'wheel':
        P.event.post(P.event.Event(P.MOUSEWHEEL, x=0, y=int(e.get('y', 0)), flipped=False))
    elif t == 'set' and ST['g'] is not None:
        ST['g'][e['nome']] = e['valor'] if not isinstance(e['valor'], list) else tuple(e['valor'])
    elif t == 'dump':          # estado do programa naquele instante (usado pelo “Instantâneo” das cenas de simulação)
        g = ST['g'] or {}
        try:
            est = [{'p': list(x['p']), 'v': list(x['v']), 'a': x.get('a'), 'w': x.get('w')} for x in g.get('est', [])]
            dados = {'est': est, 'az': g.get('az'), 'el': g.get('el'), 'zoom': g.get('zoom'), 'pausa': g.get('pausa')}
            tmp = os.path.join(PASTA, 'dump.tmp'); open(tmp, 'w', encoding='utf-8').write(json.dumps(dados)); os.replace(tmp, os.path.join(PASTA, 'dump.json'))
        except Exception:  # noqa: BLE001
            pass
    elif t == 'quit':
        P.event.post(P.event.Event(P.QUIT))
        threading.Timer(2.0, lambda: os._exit(0)).start()


def _le_stdin():
    for lin in sys.stdin:
        try:
            _evento(json.loads(lin))
        except Exception:  # noqa: BLE001
            pass
    os._exit(0)


threading.Thread(target=_le_stdin, daemon=True).start()
try:
    src = open(PROG, encoding='utf-8').read()
    ST['g'] = {'__name__': '__main__', '__file__': PROG, '__builtins__': __builtins__}
    sys.path.insert(0, os.path.dirname(PROG))
    exec(compile(src, PROG, 'exec'), ST['g'])
except SystemExit:
    pass
except BaseException:  # noqa: BLE001
    traceback.print_exc()
    sys.stdout.flush()
    sys.exit(1)
