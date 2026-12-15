# -*- coding: utf-8 -*-
"""WTeX — janela SEM a barra de título do Windows (modo opcional do menu ☰).

O Edge/Chrome em modo aplicativo sempre desenha a própria barra de título; para tirá-la o programa
precisa de outro anfitrião. Aqui é o WebView2 (o mesmo motor do Edge) dentro de uma janela do pywebview
sem moldura — as bibliotecas ficam em app/libs. A página desenha os botões discretos (minimizar,
maximizar, fechar), a alça para mover e as bordas para redimensionar; este arquivo só mexe na janela."""
import ctypes
import os
import sys
import threading
import time
import urllib.request
from ctypes import wintypes as wt
from pathlib import Path

AQUI = Path(__file__).resolve().parent
if sys.stdout is None or sys.stderr is None:          # pythonw: sem console; registros do pywebview vão para um arquivo (sem isso o WebView2 pode travar)
    try:
        _dados = Path(os.environ.get('WTEX_DADOS') or (AQUI.parent / 'dados'))
        _dados.mkdir(parents=True, exist_ok=True)
        sys.stdout = sys.stderr = open(_dados / 'janela_sem_moldura.log', 'a', encoding='utf-8', buffering=1)
    except Exception:
        pass
sys.path.insert(0, str(AQUI / 'libs'))
import webview  # noqa: E402

u32 = ctypes.windll.user32
u32.GetWindowRect.argtypes = [wt.HWND, ctypes.POINTER(wt.RECT)]
u32.SetWindowPos.argtypes = [wt.HWND, wt.HWND, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_uint]
u32.MonitorFromWindow.restype = wt.HANDLE
u32.MonitorFromWindow.argtypes = [wt.HWND, wt.DWORD]
u32.GetMonitorInfoW.argtypes = [wt.HANDLE, ctypes.c_void_p]
u32.ShowWindowAsync.argtypes = [wt.HWND, ctypes.c_int]
u32.PostMessageW.argtypes = [wt.HWND, ctypes.c_uint, wt.WPARAM, wt.LPARAM]
u32.SendMessageTimeoutW.argtypes = [wt.HWND, ctypes.c_uint, wt.WPARAM, wt.LPCWSTR, ctypes.c_uint, ctypes.c_uint, ctypes.c_void_p]
u32.LoadImageW.restype = wt.HANDLE
u32.LoadImageW.argtypes = [wt.HANDLE, wt.LPCWSTR, ctypes.c_uint, ctypes.c_int, ctypes.c_int, ctypes.c_uint]

SWP_NOZORDER, SWP_NOACTIVATE, SWP_ASYNC = 0x0004, 0x0010, 0x4000     # ASYNC: não espera a thread da janela (evita travar)
MIN_L, MIN_A = 460, 480


class MONITORINFO(ctypes.Structure):
    _fields_ = [('cbSize', wt.DWORD), ('rcMonitor', wt.RECT), ('rcWork', wt.RECT), ('dwFlags', wt.DWORD)]


def registra(f):
    """erros dos métodos chamados pela página vão para dados/janela_sem_moldura.log (o pywebview os engole)"""
    def g(*a, **k):
        try:
            return f(*a, **k)
        except Exception:
            import traceback
            try:
                dados = Path(os.environ.get('WTEX_DADOS') or (AQUI.parent / 'dados'))
                with open(dados / 'janela_sem_moldura.log', 'a', encoding='utf-8') as arq:
                    arq.write(f.__name__ + ': ' + traceback.format_exc() + '\n')
            except Exception:
                pass
            return None
    g.__name__ = f.__name__
    return g


class Api:
    """métodos chamados pela página (window.pywebview.api.*)"""

    def __init__(self):
        self._janela = None
        self._maxim = False
        self._normal = None          # retângulo antes de maximizar
        self._gesto = None           # retângulo ao começar um arraste
        self._hwnd = 0               # guardado quando a janela aparece (ler .native de outra thread pode travar)

    def _h(self):
        return self._hwnd or int(self._janela.native.Handle.ToInt64())

    def _rect(self):
        r = wt.RECT()
        u32.GetWindowRect(self._h(), ctypes.byref(r))
        return r.left, r.top, r.right, r.bottom

    def _area(self):
        mi = MONITORINFO()
        mi.cbSize = ctypes.sizeof(MONITORINFO)
        u32.GetMonitorInfoW(u32.MonitorFromWindow(self._h(), 2), ctypes.byref(mi))
        return mi.rcWork.left, mi.rcWork.top, mi.rcWork.right, mi.rcWork.bottom

    def _poe(self, x, y, w, h):
        u32.SetWindowPos(self._h(), 0, int(x), int(y), int(w), int(h), SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNC)

    @registra
    def minimizar(self):
        u32.ShowWindowAsync(self._h(), 6)

    @registra
    def alternar_maximizar(self):
        if self._maxim:
            if self._normal:
                l, t, r, b = self._normal
                self._poe(l, t, r - l, b - t)
            self._maxim = False
        else:
            self._normal = self._rect()
            l, t, r, b = self._area()          # a área de trabalho (não cobre a barra de tarefas)
            self._poe(l, t, r - l, b - t)
            self._maxim = True
        return self._maxim

    @registra
    def maximizada(self):
        return self._maxim

    @registra
    def fechar(self):
        self._janela.destroy()

    @registra
    def titulo(self, texto):
        res = ctypes.c_size_t(0)          # WM_SETTEXT com tempo limite: nunca trava esperando a thread da janela
        u32.SendMessageTimeoutW(self._h(), 0x000C, 0, str(texto), 0x2, 500, ctypes.byref(res))

    # ---- mover / redimensionar: a página manda o deslocamento (px da tela) desde o início do arraste ----
    @registra
    def gesto_inicio(self):
        self._gesto = self._rect()
        if self._maxim:                       # arrastar a barra de uma janela maximizada a "solta" (como o Windows)
            self._maxim = False
            l, t, r, b = self._normal or self._gesto
            L, A = self._gesto[2] - self._gesto[0], self._gesto[3] - self._gesto[1]
            w, h = r - l, b - t
            self._gesto = (self._gesto[0] + (L - w) // 2, self._gesto[1], self._gesto[0] + (L - w) // 2 + w, self._gesto[1] + h)
            self._poe(self._gesto[0], self._gesto[1], w, h)
        return True

    @registra
    def gesto_mover(self, dx, dy):
        if not self._gesto:
            return
        l, t, r, b = self._gesto
        self._poe(l + dx, t + dy, r - l, b - t)

    @registra
    def gesto_tamanho(self, borda, dx, dy):
        if not self._gesto:
            return
        l, t, r, b = self._gesto
        if 'e' in borda:
            r = max(r + dx, l + MIN_L)
        if 'w' in borda:
            l = min(l + dx, r - MIN_L)
        if 's' in borda:
            b = max(b + dy, t + MIN_A)
        if 'n' in borda:
            t = min(t + dy, b - MIN_A)
        self._poe(l, t, r - l, b - t)


def aviso_fechando(url):
    """avisa o servidor que a janela fechou (ele se encerra sozinho dali a poucos segundos)"""
    try:
        base = url.split('/?')[0].split('?')[0].rstrip('/')
        urllib.request.urlopen(urllib.request.Request(base + '/api/fechando', data=b'{}', method='POST'), timeout=2)
    except Exception:
        pass


def main():
    url = sys.argv[1]
    try:          # identidade própria na barra de tarefas (senão o Windows agrupa com o Python e usa o ícone dele)
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID('WTeX.Editor')
    except Exception:
        pass
    dados = Path(os.environ.get('WTEX_DADOS') or (AQUI.parent / 'dados'))
    api = Api()
    wa = wt.RECT()
    u32.SystemParametersInfoW(0x30, 0, ctypes.byref(wa), 0)          # área de trabalho: a janela nasce dentro dela
    larg, alt = min(1360, int((wa.right - wa.left) * 0.94)), min(860, int((wa.bottom - wa.top) * 0.94))
    w = webview.create_window('WTeX', url, width=larg, height=alt, x=wa.left + (wa.right - wa.left - larg) // 2,
                              y=wa.top + (wa.bottom - wa.top - alt) // 2, min_size=(MIN_L, MIN_A), frameless=True,
                              easy_drag=False, js_api=api, background_color='#1b1d23')
    api._janela = w

    def poe_icone():                         # ícone do WTeX na janela e na barra de tarefas (o pywebview coloca o do Python)
        ico = AQUI.parent / 'WTeX.ico'
        if not ico.exists() or not api._hwnd:
            return
        for tipo, tam in ((0, 16), (1, 32)):          # 0 = pequeno (título), 1 = grande (barra de tarefas, Alt+Tab)
            h = u32.LoadImageW(None, str(ico), 1, tam, tam, 0x10)
            if h:
                u32.PostMessageW(api._h(), 0x80, tipo, h)

    def restaura_quando_pronta():          # a abertura (splash.py) cobre o carregamento; a janela só aparece pronta
        base = url.split('/?')[0].split('?')[0].rstrip('/')
        fim = time.time() + 20
        while time.time() < fim:
            try:
                r = urllib.request.urlopen(base + '/api/splash', timeout=1).read().decode('utf-8', 'ignore')
                if '"pronto": true' in r or '"pronto":true' in r:
                    break
            except Exception:
                pass
            time.sleep(0.1)
        time.sleep(0.25)
        h = api._hwnd
        u32.ShowWindow(h, 9)          # SW_RESTORE
        u32.SetForegroundWindow(h)

    def pronto():
        try:
            api._hwnd = int(w.native.Handle.ToInt64())
            u32.ShowWindowAsync(api._hwnd, 7)          # fica minimizada (sem roubar o foco da abertura) enquanto a página carrega
            threading.Thread(target=restaura_quando_pronta, daemon=True).start()
            poe_icone()
            for atraso in (0.6, 1.5, 3.5):          # o pywebview troca o ícone um pouco depois de mostrar a janela: repete
                threading.Timer(atraso, lambda: poe_icone()).start()
        except Exception:
            pass

    w.events.shown += pronto
    webview.start(storage_path=str(dados / 'janela_sem_moldura'), private_mode=False)
    aviso_fechando(url)


if __name__ == '__main__':
    main()
