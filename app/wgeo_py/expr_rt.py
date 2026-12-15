# --- Wgeometry: avaliador de expressões (copiado para dentro dos programas gerados; sem dependências além de math/numpy) ---
import math
import re

try:
    import numpy as _np
except Exception:  # noqa: BLE001
    _np = None


def _sign(x):
    return (x > 0) - (x < 0)


G_MATH = dict(sin=math.sin, cos=math.cos, tan=math.tan, asin=math.asin, acos=math.acos, atan=math.atan, atan2=math.atan2, sinh=math.sinh, cosh=math.cosh, tanh=math.tanh,
              exp=math.exp, ln=math.log, log=math.log10, sqrt=math.sqrt, cbrt=lambda x: math.copysign(abs(x) ** (1 / 3), x), abs=abs, floor=math.floor, ceil=math.ceil,
              round=round, sign=_sign, min=min, max=max, pow=pow, pi=math.pi, e=math.e)
G_NP = dict(sin=_np.sin, cos=_np.cos, tan=_np.tan, asin=_np.arcsin, acos=_np.arccos, atan=_np.arctan, atan2=_np.arctan2, sinh=_np.sinh, cosh=_np.cosh, tanh=_np.tanh,
            exp=_np.exp, ln=_np.log, log=_np.log10, sqrt=_np.sqrt, cbrt=_np.cbrt, abs=_np.abs, floor=_np.floor, ceil=_np.ceil, sign=_np.sign, min=_np.minimum, max=_np.maximum,
            pow=_np.power, pi=_np.pi, e=_np.e) if _np is not None else {}


def prep(s):
    """notação de calculadora → Python: ^ vira **, 2x vira 2*x, )( vira )*( , π e θ"""
    s = str(s).replace('π', 'pi').replace('θ', 'th').replace('^', '**')
    s = re.sub(r'(?<![A-Za-z_\d.])(\d+(?:\.\d+)?)(?=[a-df-zA-Z(])', r'\1*', s)
    return re.sub(r'\)\s*(?=[a-zA-Z(\d])', ')*', s)


def compila(expr, np_mode=False):
    """devolve f(env) que avalia a expressão com as variáveis do dicionário env"""
    code = compile(prep(expr), '<expr>', 'eval')
    g = dict(G_NP if np_mode else G_MATH)
    g['__builtins__'] = {}
    return lambda env: eval(code, g, env)
