"""WTeX — OCR de PDF: texto + matemática -> LaTeX.

Junta o que o TexAnalyst já faz (texto reconstruído pela camada de texto do PDF, equações destacadas lidas por rapid_latex_ocr/pix2tex)
com um leitor de TEXTO para páginas escaneadas (OCR do Windows, offline, com acentos; RapidOCR como reserva) e com melhorias na leitura de fórmulas:
várias hipóteses de recorte/escala, escolha pela concordância com a camada de texto e por plausibilidade, limpeza de lixo conhecido.

Vem do ambiente do TexAnalyst (pasta irmã "Leitor de Enunciados"): numpy, opencv, pypdfium2, pdfplumber, rapid_latex_ocr (+ rapidocr_onnxruntime, opcional).
"""
import re, sys, threading, types, tempfile, json, time, base64
from ocr_corrige import corrige_formula
from pathlib import Path

_RAIZ = Path(__file__).resolve().parent.parent
LEITOR = next((p for p in (_RAIZ / 'texanalyst' / 'app', _RAIZ.parent / 'Leitor de Enunciados' / 'app') if (p / 'extrator.py').is_file()), _RAIZ / 'texanalyst' / 'app')
_trava_pdf = sys.__dict__.setdefault('_wtex_pdfium_trava', threading.RLock())          # o pdfium não é thread-safe: a mesma trava do visor, do TikZ e dos slides
_trava_formula = threading.Lock()
_trava_texto = threading.Lock()
_mods = {}
_docs = {}


class OcrIndisponivel(RuntimeError):
    pass


def _leitor():
    """importa texto.py/extrator.py/ocr.py do TexAnalyst (com um 'db' de mentira: eles só querem a pasta de dados)"""
    if _mods:
        return _mods
    if not LEITOR.is_dir():
        raise OcrIndisponivel(f'Não achei o TexAnalyst em {LEITOR}. O OCR usa as ferramentas dele (pasta "Leitor de Enunciados" ao lado do WTeX).')
    if 'db' not in sys.modules:
        db = types.ModuleType('db'); db.DADOS = Path(tempfile.gettempdir()); sys.modules['db'] = db
    if str(LEITOR) not in sys.path:
        sys.path.append(str(LEITOR))
    try:
        import numpy, cv2, pdfplumber, pypdfium2          # noqa: F401
        import texto, extrator, ocr
    except Exception as e:
        raise OcrIndisponivel('Faltam componentes do OCR (numpy, opencv, pdfplumber, pypdfium2, rapid_latex_ocr): ' + str(e))
    texto.GATILHO_EXTRA = suspeito_inline          # matemática em linha mal reconstruída (frações, somatórios…) também vai para o OCR de fórmulas
    _mods.update(texto=texto, extrator=extrator, ocr=ocr)
    return _mods


def suspeito_inline(miolo):
    """matemática em linha reconstruída pelos caracteres que tem cara de estrutura perdida: índice/expoente sem base (frações, limites de ∑ e ∫ viram `=_{k}` ou `_{n}^{1}`)"""
    return bool(re.match(r'\s*[_^]', miolo) or re.search(r'(?<![\w}\])\\])\s*[_^]\{', miolo) or re.search(r'\}\^\{[^}]*\}[A-Za-z0-9(]', miolo) and re.search(r'(?<![\w}\])])_\{', miolo))


def estado():
    r = {'camada': False, 'formula': False, 'texto': None, 'erro': ''}
    try:
        _leitor(); r['camada'] = True
        r['motor'] = motor_formula(); r['motor_nome'] = nome_motor()
        if r['motor'] == 'pix2tex':
            import rapid_latex_ocr  # noqa: F401
        r['formula'] = True
    except Exception as e:
        r['erro'] = str(e)
    return r


# ------------------------------------------------------------------ PDF -> imagem / caracteres
def _abre(pdf):
    import pypdfium2 as pdfium
    chave = (str(pdf), Path(pdf).stat().st_mtime_ns)
    d = _docs.get(chave)
    if d is None:
        if len(_docs) >= 3:
            _docs.pop(next(iter(_docs))).close()
        d = _docs[chave] = pdfium.PdfDocument(str(pdf))
    return d


def tamanho_pagina(pdf, pagina):
    with _trava_pdf:
        pg = _abre(pdf)[pagina - 1]
        w, h = pg.get_size()
        pg.close()
    return float(w), float(h)


def renderiza(pdf, pagina, dpi=200):
    """imagem BGR da página inteira"""
    import numpy as np
    with _trava_pdf:
        pg = _abre(pdf)[pagina - 1]
        bmp = pg.render(scale=dpi / 72)
        a = np.array(bmp.to_numpy(), copy=True)          # cópia: o to_numpy só aponta para a memória do pdfium
        bmp.close(); pg.close()
        del bmp, pg
    if a.ndim == 3 and a.shape[2] == 4:
        a = a[:, :, :3]
    return np.ascontiguousarray(a)


def recorta(img, dpi, box, pad=3):
    """box em pontos (x0, topo, x1, base) -> recorte da imagem renderizada a `dpi`"""
    s = dpi / 72
    H, W = img.shape[:2]
    x0, t, x1, b = box
    return img[max(0, int((t - pad) * s)):min(H, int((b + pad) * s) + 1), max(0, int((x0 - pad) * s)):min(W, int((x1 + pad) * s) + 1)]


def chars_da_pagina(pdf, pagina):
    import pdfplumber
    with pdfplumber.open(str(pdf)) as doc:
        return [c for c in doc.pages[pagina - 1].chars if c['text'].strip()], float(doc.pages[pagina - 1].height)


def regras_do_pdf(pdf, pagina):
    import pdfplumber
    with pdfplumber.open(str(pdf)) as doc:
        return regras_da_pagina(doc.pages[pagina - 1])


# ------------------------------------------------------------------ fórmulas (pix2tex) com hipóteses
def _png(img):
    import cv2
    ok, buf = cv2.imencode('.png', img)
    return buf.tobytes()


def _com_margem(img, m=14):
    import cv2
    return cv2.copyMakeBorder(img, m, m, m, m, cv2.BORDER_CONSTANT, value=(255, 255, 255))


def _balanceado(t):
    n = 0
    for ch in re.sub(r'\\[{}]', '', t):
        n += (ch == '{') - (ch == '}')
        if n < 0:
            return False
    return n == 0 and t.count('\\left') == t.count('\\right')


def _alnum(s):
    return re.findall(r'[A-Za-z0-9]', s)


def _pontua(tex, ref, largura_px, alt_px):
    """quanto mais alto, melhor: concorda com os caracteres da camada de texto (se houver), estrutura válida, tamanho plausível, sem lixo conhecido"""
    p = 0.0
    if not tex.strip():
        return -9
    if not _balanceado(tex):
        p -= 2
    if '\\begin{array}' in tex and '\\begin' not in (ref or ''):
        p -= 1.5
    p -= 0.4 * max(0, tex.count('\\!') - 2) + (1 if '\\slash' in tex else 0)
    esperado = largura_px / 12.0 + 12
    if len(tex) > 5 * esperado:
        p -= 2
    if ref:
        a, b = _alnum(ref), _alnum(tex)
        if a:
            from collections import Counter
            ca, cb = Counter(a), Counter(b)
            comum = sum((ca & cb).values())
            p += 3.0 * comum / max(len(a), 1) - 1.0 * (sum(cb.values()) - comum) / max(len(b), 1)
    return p


def motor_formula():
    """motor de fórmulas em uso: 'texteller', 'mfr' ou 'pix2tex' (o rapid_latex_ocr do TexAnalyst). Vem da escolha em Motores de OCR (ocr_motores); 'auto' = o melhor instalado.
    Um motor que dá erro em tempo de execução é pulado nesta sessão (ocr_motores._FALHOU)."""
    try:
        import ocr_motores
        i = ocr_motores.em_uso()
    except Exception:
        i = None
    return i if i in ('texteller', 'mfr') else 'pix2tex'


def nome_motor():
    return {'texteller': 'TexTeller', 'mfr': 'pix2text-mfr', 'pix2tex': 'pix2tex'}[motor_formula()]


def latex_formula(img, ref_texto='', rapido=True):
    """LaTeX de uma imagem de fórmula. Tenta variações (margem, escala/ajuste) e fica com a melhor pontuada. Devolve (tex, pontos)."""
    import cv2
    from ocr_pos import pos
    h, w = img.shape[:2]
    leituras = []          # funções sem argumento que devolvem o LaTeX bruto
    motor = motor_formula()
    if motor == 'texteller':
        import ocr_texteller
        leituras = [lambda: ocr_texteller.latex(img, 'pad'), lambda: ocr_texteller.latex(img, 'squash')]
    elif motor == 'mfr':
        import ocr_mfr
        leituras = [lambda: ocr_mfr.latex(img, 'squash'), lambda: ocr_mfr.latex(img, 'padc'), lambda: ocr_mfr.latex(_com_margem(img, 14), 'padc')]
    else:
        ocr = _leitor()['ocr']
        base = _com_margem(img)
        variantes = [base]
        if h < 120:
            variantes.append(_com_margem(cv2.resize(img, None, fx=1.5, fy=1.5, interpolation=cv2.INTER_CUBIC)))
        else:
            variantes.append(_com_margem(cv2.resize(img, None, fx=0.75, fy=0.75, interpolation=cv2.INTER_AREA)))
        # o pix2tex é instável: 1 pixel de margem muda a leitura. Mais hipóteses só entram se as anteriores não concordaram com o PDF.
        variantes.append(_com_margem(img, 28))
        variantes.append(_com_margem(cv2.resize(img, None, fx=1.25, fy=1.25, interpolation=cv2.INTER_CUBIC), 20))
        variantes.append(_com_margem(img, 6))

        def _pix(v):
            with _trava_formula:
                return ocr.latex(_png(v))
        leituras = [(lambda v=v: _pix(v)) for v in variantes]
    inicio = time.time()
    melhor, mp = '', -99
    latex_formula.ultimas = []
    for k, le in enumerate(leituras):
        t0 = time.time()
        try:
            tex = le()
        except Exception:
            if motor != 'pix2tex' and k == 0:          # o motor não rodou: marca como falho e tenta o próximo (MFR, depois pix2tex)
                try:
                    import ocr_motores
                    ocr_motores._FALHOU.add(motor)
                except Exception:
                    pass
                return latex_formula(img, ref_texto, rapido)
            continue
        bruto = tex
        tex = pos(tex, motor, ref_texto)
        p = _pontua(tex, ref_texto, w, h)
        latex_formula.ultimas.append((bruto, tex, p))          # para os testes de qualidade (testes/ocr_gabarito)
        if p > mp:
            melhor, mp = tex, p
        if rapido and p >= 2.0:        # já concorda bem com o PDF: poupa as outras leituras
            break
        if rapido and not ref_texto and k >= (0 if motor == 'texteller' else 1):        # sem camada de texto não há como julgar: uma leitura do TexTeller (3 s) ou duas dos outros bastam
            break
        if time.time() - inicio > 9:
            break
        if time.time() - t0 > 6 and p < 0:        # leitura longa e ruim = recorte com várias linhas: não insiste
            break
    return melhor, mp


def limpa_formula(t):
    t = t.strip()
    t = re.sub(r'\\(mathrm|rm|text)\{\s*\}', '', t)
    t = re.sub(r'(\\,|\\;|\\!|\\ )+$', '', t)
    t = re.sub(r'(\\(it|rm)\s*\d?\s*)?[\\ ]*\(\s*\d+(\.\d+)*\s*\)\s*$', '', t)          # número da equação "(2.1)" que veio junto: o LaTeX numera sozinho
    t = re.sub(r'\{\}', '', t)
    t = re.sub(r'(\\(?:mathrm|text|textrm|mbox)\s*\{[^{}]*\})|(~\s*)+', lambda m: m.group(1) or ' ', t)
    t = re.sub(r'\\left\s*\.\s*', '', t) if t.count('\\left') != t.count('\\right') else t
    return re.sub(r'\s+', ' ', t).strip()


# ------------------------------------------------------------------ texto de imagem (Windows OCR; RapidOCR de reserva)
_PS_OCR = r"""
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, $tipo) { $t = $asTask.MakeGenericMethod($tipo).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
$arq = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync('@@ARQ@@')) ([Windows.Storage.StorageFile])
$str = Await ($arq.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$dec = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($str)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bmp = Await ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if ($eng -eq $null) { Write-Output 'SEM_MOTOR'; return }
$res = Await ($eng.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
$saida = foreach ($l in $res.Lines) {
  $x0 = 1e9; $y0 = 1e9; $x1 = 0; $y1 = 0
  foreach ($w in $l.Words) { $r = $w.BoundingRect; if ($r.X -lt $x0) { $x0 = $r.X }; if ($r.Y -lt $y0) { $y0 = $r.Y }; if ($r.X + $r.Width -gt $x1) { $x1 = $r.X + $r.Width }; if ($r.Y + $r.Height -gt $y1) { $y1 = $r.Y + $r.Height } }
  [pscustomobject]@{ t = $l.Text; x0 = $x0; y0 = $y0; x1 = $x1; y1 = $y1 }
}
$json = ConvertTo-Json -InputObject @($saida) -Compress -Depth 3
Write-Output ('JSON:' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json)))
"""


def _linhas_windows(img, ps):
    """linhas [{t, x0, y0, x1, y1}] (pixels da imagem) pelo OCR do Windows; None se indisponível"""
    import cv2
    if ps is None:
        return None
    pasta = Path(tempfile.gettempdir()) / 'wtex_ocr'
    pasta.mkdir(exist_ok=True)
    arq = pasta / f'l_{threading.get_ident()}_{int(time.time() * 1000)}.png'
    cv2.imwrite(str(arq), img) if arq.parent.as_posix().isascii() else arq.write_bytes(_png(img))
    try:
        with _trava_texto:
            saida = ps(_PS_OCR.replace('@@ARQ@@', str(arq).replace("'", "''")))
    except Exception:
        return None
    finally:
        arq.unlink(missing_ok=True)
    if not saida or 'SEM_MOTOR' in saida:
        return None
    m = re.search(r'JSON:(\S+)', saida)
    if not m:
        return None
    try:
        dados = json.loads(base64.b64decode(m.group(1)).decode('utf-8'))
    except ValueError:
        return None
    return [d for d in dados if d.get('t')]


_rapid = None


def _linhas_rapid(img):
    global _rapid
    try:
        from rapidocr_onnxruntime import RapidOCR
    except Exception:
        return None
    if _rapid is None:
        _rapid = RapidOCR()
    with _trava_texto:
        res, _ = _rapid(img)
    if not res:
        return []
    itens = []
    for box, tx, sc in res:
        xs, ys = [p[0] for p in box], [p[1] for p in box]
        itens.append({'t': tx, 'x0': min(xs), 'y0': min(ys), 'x1': max(xs), 'y1': max(ys)})
    return _agrupa(itens)


def _agrupa(itens):
    """junta pedaços na mesma linha (RapidOCR devolve trechos)"""
    itens = sorted(itens, key=lambda d: (d['y0'] + d['y1']) / 2)
    linhas = []
    for d in itens:
        cy, h = (d['y0'] + d['y1']) / 2, max(d['y1'] - d['y0'], 1)
        for ln in linhas:
            if abs(cy - ln['cy']) < 0.5 * max(h, ln['h']):
                ln['ps'].append(d); ln['cy'] = (ln['cy'] + cy) / 2; ln['h'] = max(ln['h'], h); break
        else:
            linhas.append({'cy': cy, 'h': h, 'ps': [d]})
    out = []
    for ln in sorted(linhas, key=lambda l: l['cy']):
        ps = sorted(ln['ps'], key=lambda d: d['x0'])
        out.append({'t': ' '.join(p['t'] for p in ps), 'x0': min(p['x0'] for p in ps), 'y0': min(p['y0'] for p in ps), 'x1': max(p['x1'] for p in ps), 'y1': max(p['y1'] for p in ps)})
    return out


def linhas_texto(img, ps):
    """(linhas, motor): Windows OCR (acentos, rápido); se faltar, RapidOCR"""
    h, w = img.shape[:2]
    if min(h, w) < 40:
        import cv2
        img = cv2.resize(img, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    r = _linhas_windows(img, ps)
    if r is not None:
        return _agrupa(r), 'windows'          # o Windows quebra a linha onde há matemática: junta os pedaços da mesma linha física
    r = _linhas_rapid(img)
    if r is not None:
        return r, 'rapidocr'
    raise OcrIndisponivel('Nenhum leitor de texto disponível (OCR do Windows ou rapidocr-onnxruntime) para páginas sem camada de texto.')


# ------------------------------------------------------------------ montagem do LaTeX
_ESP = re.compile(r'(?<!\\)([%&#_])')
_MAT = re.compile(r'(\$[^$]*\$|\\\[.*?\\\])', re.S)


def escapa_texto(s):
    """escapa % & # _ fora da matemática ($…$ e \\[…\\])"""
    partes = _MAT.split(s)
    return ''.join(p if i % 2 else _ESP.sub(r'\\\1', p) for i, p in enumerate(partes))


def _simbolico(t):
    """linha que parece matemática: muitos símbolos / letras soltas"""
    s = t.strip()
    if not s:
        return False
    outros = sum(1 for c in s if not (c.isalnum() or c.isspace() or c in ".,;:'’\"-?!()"))
    palavras = re.findall(r'[^\W\d_]{4,}', s)
    if len(palavras) >= 3:          # prosa (com matemática no meio): fica o texto lido; reler a linha como fórmula estragaria as palavras
        return False
    soltas = len(re.findall(r'(?<!\w)\w(?!\w)', s))
    return outros / len(s) > 0.2 or (len(palavras) == 0 and (outros > 0 or soltas >= 2)) or ('=' in s and len(palavras) <= 1)


def _paragrafos(itens, alt_media):
    """[(tipo, texto, y0, y1)] -> texto com parágrafos em branco onde o espaço vertical é maior que o normal; 'e' = equação (própria linha)"""
    out, par, ult = [], [], None
    for tipo, tx, y0, y1 in itens:
        if tipo == 'e':
            if par:
                out.append(' '.join(par)); par = []
            out.append(tx); ult = y1; continue
        if ult is not None and par and y0 - ult > 0.9 * alt_media:
            out.append(' '.join(par)); par = []
        if par and par[-1].endswith('-') and tx[:1].islower():
            par[-1] = par[-1][:-1] + tx
        else:
            par.append(tx)
        ult = y1
    if par:
        out.append(' '.join(par))
    return '\n\n'.join(p for p in out if p.strip())


def ler_imagem(img, ps, dpi=200):
    """página/região SEM camada de texto: leitor de texto por linha; linhas com cara de matemática são relidas como fórmula (pix2tex)"""
    linhas, motor = linhas_texto(img, ps)
    H, W = img.shape[:2]
    if not linhas:
        return {'tex': '', 'metodo': 'imagem/' + motor, 'formulas': 0}
    alt = sorted(l['y1'] - l['y0'] for l in linhas)[len(linhas) // 2]
    pr = [l for l in linhas if len(re.findall(r'[^\W\d_]{4,}', l['t'])) >= 3] or linhas          # coluna de texto = extensão das linhas de prosa
    cx0, cx1 = min(l['x0'] for l in pr), max(l['x1'] for l in pr)
    cc = (cx0 + cx1) / 2
    itens, n = [], 0
    for l in sorted(linhas, key=lambda x: x['y0']):
        tx = l['t'].strip()
        if re.fullmatch(r'[(\[]\s*\d+(\.\d+)*\s*[)\]]', tx):          # número de equação "(2.1)": o LaTeX numera sozinho
            continue
        prosa = len(re.findall(r'[^\W\d_]{4,}', tx)) >= 3
        centro = abs((l['x0'] + l['x1']) / 2 - cc) < 0.1 * (cx1 - cx0) and (l['x1'] - l['x0']) < 0.75 * (cx1 - cx0)
        if not prosa and (_simbolico(tx) or (centro and re.search(r'[=<>≤≥∑∫]', tx))):
            c = recorta(img, 72, (l['x0'] - 4, l['y0'] - 4, l['x1'] + 4, l['y1'] + 4), pad=0)          # já em pixels: escala 1
            if c.size:
                try:
                    lx, p = latex_formula(c, tx)
                except OcrIndisponivel:
                    lx, p = '', -9
                if lx and p > -1:
                    n += 1
                    itens.append(('e', ('\\[ ' + lx + ' \\]') if centro else ('$' + lx + '$'), l['y0'], l['y1'])); continue
        itens.append(('t', escapa_texto(tx), l['y0'], l['y1']))
    return {'tex': _paragrafos(itens, alt), 'metodo': 'imagem/' + motor, 'formulas': n}


def _aparar_prosa(chars, e, ex):
    """a faixa de tinta de uma equação às vezes inclui o pedaço de uma linha de texto colada em cima/embaixo: tira do topo e da base as linhas que são só prosa"""
    x0, t, x1, b = e
    cs = sorted((c for c in chars if t - 1 <= (c['top'] + c['bottom']) / 2 <= b + 1 and c['x0'] >= x0 - 3 and c['x1'] <= x1 + 3), key=lambda c: (c['top'] + c['bottom']) / 2)
    linhas = []
    for c in cs:
        cy = (c['top'] + c['bottom']) / 2
        if linhas and abs(cy - linhas[-1]['cy']) < 0.45 * c['size']:
            linhas[-1]['cs'].append(c); linhas[-1]['cy'] = (linhas[-1]['cy'] + cy) / 2
        else:
            linhas.append({'cy': cy, 'cs': [c]})

    def prosa(ln):
        fm = sum(1 for c in ln['cs'] if ex._matematica(c)) / len(ln['cs'])
        s = ''
        for k, c in enumerate(sorted(ln['cs'], key=lambda c: c['x0'])):
            s += (' ' if k and c['x0'] - sorted(ln['cs'], key=lambda c: c['x0'])[k - 1]['x1'] > 0.18 * c['size'] else '') + (c['text'] if not ex._matematica(c) else ' ')
        return fm < 0.3 and len(re.findall(r'[A-Za-zÀ-ÿ]{4,}', s)) >= 2
    def palavra_solta(ln, resto):
        """uma palavra só ("Then", "Logo,") inteiramente à ESQUERDA do que sobra: é o fim da frase anterior, não parte da equação"""
        if any(ex._matematica(c) for c in ln['cs']):
            return False
        s = ''.join(c['text'] for c in sorted(ln['cs'], key=lambda c: c['x0'])).strip(' ,.:;')
        return bool(re.fullmatch(r'[A-ZÀ-Ý][a-zà-ÿ]{2,}', s)) and max(c['x1'] for c in ln['cs']) < min(c['x0'] for o in resto for c in o['cs'])
    while len(linhas) > 1 and (prosa(linhas[0]) or palavra_solta(linhas[0], linhas[1:])):
        linhas.pop(0)
    while len(linhas) > 1 and prosa(linhas[-1]):
        linhas.pop()
    if not linhas:
        return e
    ys = [c for ln in linhas for c in ln['cs']]
    return (e[0], min(c['top'] for c in ys) - 1, e[2], max(c['bottom'] for c in ys) + 1)


# pares de delimitadores grandes da fonte cmex (esquerdo, direito): parênteses e colchetes de vários tamanhos
_PARES_CMEX = {0: 1, 16: 17, 18: 19, 32: 33, 2: 3, 104: 105, 20: 21, 34: 35}
# até onde, abaixo do topo do delimitador, pode haver conteúdo (em múltiplos do tamanho da letra): ig, \Big, igg, \Bigg
_FUNDO_CMEX = {0: 1.15, 2: 1.15, 16: 1.6, 104: 1.6, 18: 2.1, 20: 2.1, 32: 2.7, 34: 2.7}


def _cid(c):
    m = re.fullmatch(r'\(cid:(\d+)\)', c['text'])
    return int(m.group(1)) if m and 'cmex' in c['fontname'].lower() else None


def matrizes_na_frase(chars, regras, H, eqs, latex_da_caixa):
    """matriz (ou binomial) no meio de uma frase: o texto é reconstruído linha a linha e as linhas da matriz se espalhavam. Aqui cada uma é lida
    pela geometria e trocada, na linha, por um caractere-marcador. Devolve (chars com os marcadores, {marcador: LaTeX})."""
    marcas, fora, novos = {}, set(), []
    for esq in chars:
        k = _cid(esq)
        if k not in _PARES_CMEX or id(esq) in fora:
            continue
        direitos = [c for c in chars if _cid(c) == _PARES_CMEX[k] and abs(c['top'] - esq['top']) < 1.5 and c['x0'] > esq['x1']]
        if not direitos:
            continue
        dir_ = min(direitos, key=lambda c: c['x0'])
        tam = esq['size']
        dentro = [c for c in chars if c is not esq and c is not dir_ and c['x0'] >= esq['x1'] - 1 and c['x1'] <= dir_['x0'] + 1 and esq['top'] - 2 <= c['top'] <= esq['top'] + _FUNDO_CMEX[k] * tam]
        if len(dentro) < 2 or max(c['top'] for c in dentro) - min(c['top'] for c in dentro) < 0.7 * tam:          # uma linha só: é um parêntese comum em volta de uma expressão
            continue
        base = max(c['bottom'] for c in dentro)
        caixa = (esq['x0'] - 0.8, esq['top'] - 1, dir_['x1'] + 0.8, base + 1)
        centro = (caixa[1] + caixa[3]) / 2
        if any(e[1] - 2 <= centro <= e[3] + 2 for e in eqs):          # já está numa equação destacada
            continue
        lx = latex_da_caixa(dentro + [esq, dir_], regras, caixa, H)          # só o que está entre os delimitadores: a linha de baixo não entra
        if not lx or 'matrix}' not in lx or '\\\\' not in lx:
            continue
        m = re.fullmatch(r'\\begin\{pmatrix\}([^&]*?)\\\\([^&]*?)\\end\{pmatrix\}', lx.strip())
        if m and '\\\\' not in m.group(2):
            lx = '\\binom{%s}{%s}' % (m.group(1).strip(), m.group(2).strip())
        meio = [c for c in chars if (c['x1'] <= esq['x0'] + 0.5 or c['x0'] >= dir_['x1'] - 0.5) and c['size'] >= 0.85 * tam and _cid(c) is None and abs((c['top'] + c['bottom']) / 2 - centro) < 1.2 * tam]
        if not meio:          # sem texto na mesma linha: não é "no meio da frase"
            continue
        ref = min(meio, key=lambda c: (abs((c['top'] + c['bottom']) / 2 - centro), abs(c['x0'] - esq['x0'])))
        marca = chr(0xE100 + len(marcas))
        marcas[marca] = lx.strip()
        tira = [c for c in chars if c['x0'] >= esq['x0'] - 0.5 and c['x1'] <= dir_['x1'] + 0.5 and esq['top'] - 2 <= c['top'] <= base - 0.5 * tam + 0.5]
        fora.update(id(c) for c in tira)
        novo = dict(ref, text=marca, x0=esq['x0'], x1=dir_['x1'], fontname='CMMI12')
        novo['width'] = novo['x1'] - novo['x0']
        novos.append(novo)
    if not marcas:
        return chars, {}
    return [c for c in chars if id(c) not in fora] + novos, marcas


def _faixas_recuadas(sub_img, tinta, y0, y1, x_margem):
    """dentro de uma faixa que juntou texto e matemática (uma integral alta quase encostada na linha de cima): os trechos seguidos de linhas de tinta
    que NÃO começam na margem do texto. [(y0, y1)] em pixels"""
    import numpy as np
    cheias = tinta[y0:y1].sum(axis=1) > 0
    linhas, ini = [], None
    for y, v in enumerate(list(cheias) + [False]):
        if v and ini is None:
            ini = y
        if not v and ini is not None:
            linhas.append((y0 + ini, y0 + y)); ini = None
    grupos, atual = [], None
    for a, b in linhas:
        cols = np.where(tinta[a:b].sum(axis=0) > 0)[0]
        if len(cols) and cols.min() > x_margem:
            atual = [a, b] if atual is None else [atual[0], b]
        elif atual:
            grupos.append(tuple(atual)); atual = None
    if atual:
        grupos.append(tuple(atual))
    return grupos if len(linhas) > 1 else []


_OPERADORES_ESCRITOS = {'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'sen', 'sinh', 'cosh', 'tanh', 'arcsin', 'arccos', 'arctan', 'log', 'exp', 'lim', 'liminf', 'limsup', 'max', 'min',
                        'sup', 'inf', 'det', 'div', 'ker', 'dim', 'deg', 'arg', 'mod', 'gcd', 'supp', 'grad', 'rot', 'curl', 'diam', 'dist', 'vol', 'loc', 'ess', 'osc', 'sgn',
                        'Ric', 'Hess', 'Re', 'Im', 'tr'}


def _so_equacao(chars, regras, box, ex, tam_char):
    """A seleção inteira é UMA equação (recorte justo)? Então ela é lida como fórmula, de uma vez. A busca por equações destacadas compara a largura
    de cada faixa com a largura da seleção (menos de 85%): num recorte justo a equação ocupa tudo, era recusada e saía aos pedaços, como texto.
    Devolve a caixa da equação, ou None."""
    dentro = [c for c in chars if box[0] - 2 <= (c['x0'] + c['x1']) / 2 <= box[2] + 2 and box[1] - 1 <= (c['top'] + c['bottom']) / 2 <= box[3] + 1 and c['text'].strip()]
    if len(dentro) < 3:
        return None
    alto = max(c['bottom'] for c in dentro) - min(c['top'] for c in dentro)
    if alto > 6.5 * tam_char:          # várias linhas: segue o caminho normal
        return None
    # nenhuma palavra de prosa (nomes de operadores não contam)
    texto, ant = '', None
    for c in sorted(dentro, key=lambda c: (round(c['top'] / 4), c['x0'])):
        if ant is not None and (c['x0'] - ant['x1'] > 0.18 * c['size'] or abs(c['top'] - ant['top']) > 0.3 * c['size']):
            texto += ' '
        texto += ' ' if ex._matematica(c) else c['text']
        ant = c
    if any(p not in _OPERADORES_ESCRITOS for p in re.findall(r'[A-Za-zÀ-ÿ]{3,}', texto)):
        return None
    tem_barra = any(r['x0'] >= box[0] - 2 and r['x1'] <= box[2] + 2 and box[1] - 2 <= (r['top'] + r['bottom']) / 2 <= box[3] + 2 for r in regras)
    tem_relacao = any(c['text'] in '=<>≤≥≠≈≡∼≃≅∝⊂⊆∈→⇒⇔↦∫∑∏' for c in dentro)
    fm = sum(1 for c in dentro if ex._matematica(c)) / len(dentro)
    if not (tem_barra or tem_relacao) or fm < 0.2 or (alto <= 1.7 * tam_char and not tem_relacao):
        return None
    return (min(c['x0'] for c in dentro), min(c['top'] for c in dentro), max(c['x1'] for c in dentro), max(c['bottom'] for c in dentro))


_RELACAO = re.compile(r'(=|<|>|\\leq?(?![a-z])|\\geq?(?![a-z])|\\neq|\\approx|\\equiv|\\sim(?![a-z]))')


def _linhas_alinhadas(chars, regras, caixa, H, tam_char, latex_da_caixa):
    """duas ou mais linhas, cada uma com a sua relação (um align): lê linha por linha pela geometria, sem o OCR de imagem (que leva ~13 s). None se não for isso."""
    dentro = sorted((c for c in chars if caixa[0] - 2 <= (c['x0'] + c['x1']) / 2 <= caixa[2] + 2 and caixa[1] - 1 <= (c['top'] + c['bottom']) / 2 <= caixa[3] + 1 and c['text'].strip()),
                    key=lambda c: c['top'])
    relacoes = sorted((c for c in dentro if c['text'] in '=<>≤≥≠≈≡∼' and c['size'] > 0.85 * tam_char), key=lambda c: c['top'])
    centros = []
    for c in relacoes:
        m = (c['top'] + c['bottom']) / 2
        if not centros or m - centros[-1] > 1.3 * tam_char:
            centros.append(m)
    if len(centros) < 2:
        return None
    # o corte entre duas linhas é o maior vão vertical entre os caracteres que ficam entre as duas relações
    cortes = [caixa[1] - 4]
    for a, b in zip(centros, centros[1:]):
        meios = sorted((c['top'] + c['bottom']) / 2 for c in dentro if a <= (c['top'] + c['bottom']) / 2 <= b)
        vaos = [(y - x, (x + y) / 2) for x, y in zip(meios, meios[1:])]
        if not vaos or max(vaos)[0] < 0.55 * tam_char:
            return None
        cortes.append(max(vaos)[1])
    cortes.append(caixa[3] + 4)
    saida = []
    for a, b in zip(cortes, cortes[1:]):
        parte = [c for c in dentro if a < (c['top'] + c['bottom']) / 2 <= b]
        if not parte:
            return None
        lx = latex_da_caixa(parte, [r for r in regras if a < (r['top'] + r['bottom']) / 2 <= b],
                            (min(c['x0'] for c in parte) - 4, min(c['top'] for c in parte), max(c['x1'] for c in parte) + 4, max(c['bottom'] for c in parte)), H)
        m = _RELACAO.search(lx or '')
        if not lx or not m or r'\begin' in lx:
            return None
        saida.append(lx[:m.start()] + '&' + lx[m.start():])
    return r'\begin{aligned}' + r' \\ '.join(saida) + r'\end{aligned}'


def ler_camada(pdf, pagina, box, ps=None, formulas=True, dpi=200, progresso=None, recorte=False):
    """região COM camada de texto: texto/matemática em linha pelos caracteres (TexAnalyst) + equações destacadas lidas por OCR"""
    m = _leitor(); tx, ex = m['texto'], m['extrator']
    import numpy as np, cv2
    chars, H = chars_da_pagina(pdf, pagina)
    regras = regras_do_pdf(pdf, pagina)
    from ocr_geom import latex_da_caixa
    img = renderiza(pdf, pagina, 150)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    s = 72 / 150
    # equações destacadas (faixas de tinta com cara de matemática), como no TexAnalyst
    eqs = []
    from collections import Counter
    tam_char = Counter(round(c['size'], 1) for c in chars).most_common(1)[0][0] if chars else 10
    unica = _so_equacao(chars, regras, box, ex, tam_char) if formulas and recorte else None
    if unica:
        eqs = [unica]
    elif formulas:
        sub = gray[max(0, int(box[1] / s)):int(box[3] / s) + 1, max(0, int(box[0] / s)):int(box[2] / s) + 1]
        fund, tinta = ex._bandas(sub)
        W = sub.shape[1]
        fila = [(a, b, True) for a, b in fund]

        def divide(y0, y1, pode):
            if pode and (y1 - y0) * s > 2.2 * tam_char:          # faixa alta recusada: talvez tenha juntado a linha de texto com uma equação alta logo abaixo
                for a, b in _faixas_recuadas(sub, tinta, y0, y1, 3.0 * tam_char / s):
                    if (b - a) * s > 1.2 * tam_char and (a, b) != (y0, y1):
                        fila.append((a, b, False))
        while fila:
            y0, y1, pode = fila.pop(0)
            lim = ex._tira_numero(tinta[y0:y1], W)
            if lim is None:
                continue
            x0, x1 = lim
            top, bot = box[1] + y0 * s, box[1] + y1 * s
            dentro = [c for c in chars if top - 1 <= (c['top'] + c['bottom']) / 2 <= bot + 1 and c['x0'] >= box[0] - 2 and c['x1'] <= box[2] + 2]          # pelo centro: a caixa do caractere passa da tinta (ascendentes/descendentes)
            if len(dentro) < 3:
                continue
            fm = sum(1 for c in dentro if ex._matematica(c)) / len(dentro)
            def _palavras(chave):
                cs, out = sorted(dentro, key=chave), ''
                for k, c in enumerate(cs):
                    if k and c['x0'] - cs[k - 1]['x1'] > 0.18 * c['size']:          # os espaços não são caracteres do PDF: a lacuna separa as palavras
                        out += ' '
                    out += c['text'] if not ex._matematica(c) else ' '
                return re.findall(r'[A-Za-zÀ-ÿ]{4,}', out)
            pal = max(_palavras(lambda c: c['x0']), _palavras(lambda c: (round(c['top'] / 6), c['x0'])), key=len)
            ha_regra = any(r['x0'] >= box[0] - 2 and r['x1'] <= box[2] + 2 and top - 4 <= (r['top'] + r['bottom']) / 2 <= bot + 4 for r in regras)          # barra de fração/raiz: é equação mesmo com um "para todo" no meio
            if fm < 0.5 and (len(pal) >= 2 or any(len(w) >= 10 for w in pal)) and not (ha_regra and fm >= 0.3):          # mais texto que matemática: é prosa, não uma equação
                divide(y0, y1, pode)
                continue
            larg, alt, rl = (x1 - x0) * s, (y1 - y0) * s, box[2] - box[0]
            recuo = x0 * s > 0.05 * rl or abs((x0 + x1) / 2 * s - rl / 2) < 0.15 * rl
            if (recuo or ha_regra) and alt < ((3.9 if ha_regra else 3.0) if pode else 4.8) * tam_char and ((fm > 0.30 and larg < rl * 0.85) or (fm > 0.55 and alt > 14)):
                eqs.append(_aparar_prosa(chars, (box[0] + x0 * s, top, box[0] + x1 * s, bot), ex))
            else:
                divide(y0, y1, pode)
        eqs.sort(key=lambda e: e[1])
    nform = 0
    ngeo = [0]
    lxs, boas = [], []
    big = renderiza(pdf, pagina, dpi)
    for k_eq, e in enumerate(eqs):
        if progresso:
            progresso(f'equação {k_eq + 1}/{len(eqs)}')
        ref = ''.join(c['text'] for c in sorted((c for c in chars if e[1] - 2 <= (c['top'] + c['bottom']) / 2 <= e[3] + 2 and e[0] - 2 <= c['x0'] <= e[2] + 2), key=lambda c: c['x0']))
        lx, p = (_linhas_alinhadas(chars, regras, e, H, tam_char, latex_da_caixa) if unica else None), 9.0
        lx = lx or latex_da_caixa(chars, regras, (e[0] - 4, e[1], e[2] + 4, e[3]), H)         # 1º a geometria (símbolos exatos do PDF + estrutura pelas posições); só se ela não entender vai para o OCR de imagem
        if lx:
            ngeo[0] += 1
        c = recorta(big, dpi, e, pad=3)
        if not lx and c.size:
            try:
                lx, p = latex_formula(c, ref)
            except OcrIndisponivel:
                lx = ''
        # leitura ruim (várias linhas coladas, lixo): fica o texto da camada, não a "fórmula" inventada. No recorte que é só a equação, o "texto da camada"
        # seria pior ainda (pedaços soltos): vale a melhor leitura
        if lx and (unica or p >= (0.0 if ref else -1.0)):
            nform += 1; boas.append(e); lxs.append(lx)
    eqs = boas

    def resolve(caixa):
        cy = (caixa[1] + caixa[3]) / 2
        if any(e[1] - 2 <= cy <= e[3] + 2 for e in eqs):
            return None
        larg, alt = caixa[2] - caixa[0], max(caixa[3] - caixa[1], 1)
        if larg / alt > 16 or larg > 0.9 * (box[2] - box[0]):
            return None
        g = latex_da_caixa(chars, regras, caixa, H)
        if g:
            ngeo[0] += 1
            return g
        c = recorta(big, dpi, caixa, pad=2)
        if not c.size:
            return None
        ref = ''.join(ch['text'] for ch in chars if caixa[1] - 1 <= (ch['top'] + ch['bottom']) / 2 <= caixa[3] + 1 and caixa[0] - 1 <= ch['x0'] <= caixa[2] + 1 and not ch['text'].startswith('(cid'))
        try:
            lx, p = latex_formula(c, ref)
        except OcrIndisponivel:
            return None
        return lx if lx and p > 1.0 else None
    chars_texto, marcas = matrizes_na_frase(chars, regras, H, eqs, latex_da_caixa)
    ngeo[0] += len(marcas)
    linhas = sorted(tx.reconstruir_regiao(chars_texto, H, box, resolve), key=lambda l: l['top'])
    for l in linhas:
        for marca, lx in marcas.items():
            l['texto'] = l['texto'].replace(marca, lx)
    itens, usadas = [], set()
    for l in linhas:
        cy = (l['top'] + l['bottom']) / 2
        k = next((i for i, e in enumerate(eqs) if e[1] - 2 <= cy <= e[3] + 2), None)
        if k is None:
            itens.append(('t', escapa_texto(l['texto'].strip()), l['top'], l['bottom']))
        elif k not in usadas:
            usadas.add(k)
            if lxs[k]:
                itens.append(('e', '\\[ ' + lxs[k] + ' \\]', l['top'], l['bottom']))
    alts = sorted(it[3] - it[2] for it in itens if it[0] == 't')
    alt = alts[len(alts) // 2] if alts else 10
    return {'tex': _paragrafos(itens, alt), 'metodo': 'camada de texto' + (f' + geometria ({ngeo[0]})' if ngeo[0] else ''), 'formulas': nform}


def _ler_regiao(pdf, pagina, fbox, modo='auto', ps=None):
    """fbox = frações da página (x0, y0, x1, y1). modo: auto | camada | imagem | formula | texto"""
    w, h = tamanho_pagina(pdf, pagina)
    box = (min(fbox[0], fbox[2]) * w, min(fbox[1], fbox[3]) * h, max(fbox[0], fbox[2]) * w, max(fbox[1], fbox[3]) * h)
    if box[2] - box[0] < 4 or box[3] - box[1] < 4:
        raise ValueError('seleção pequena demais')
    if modo == 'auto' or modo == 'camada':
        chars, _ = chars_da_pagina(pdf, pagina)
        dentro = [c for c in chars if c['x0'] >= box[0] - 2 and c['x1'] <= box[2] + 2 and c['top'] >= box[1] - 3 and c['bottom'] <= box[3] + 3]
        if len(dentro) >= 4 or modo == 'camada':
            if not dentro:
                raise ValueError('não há camada de texto nesta região (PDF escaneado): use a leitura por imagem')
            return ler_camada(pdf, pagina, box, ps, recorte=True)          # um trecho escolhido à mão (não a página inteira)
        modo = 'imagem'
    img = recorta(renderiza(pdf, pagina, 220), 220, box, pad=2)
    if modo == 'formula':
        chars, _ = chars_da_pagina(pdf, pagina)
        ref = ''.join(c['text'] for c in sorted((c for c in chars if box[0] - 2 <= c['x0'] <= box[2] and box[1] - 2 <= c['top'] <= box[3]), key=lambda c: (round(c['top']), c['x0'])))
        lx, p = latex_formula(img, ref, rapido=False)
        return {'tex': ('\\[ ' + lx + ' \\]') if lx else '', 'metodo': 'fórmula (imagem)', 'formulas': 1 if lx else 0}
    r = ler_imagem(img, ps, 220)
    if modo == 'texto':
        r['tex'] = r['tex']
    return r


def _ler_pagina(pdf, pagina, ps=None):
    w, h = tamanho_pagina(pdf, pagina)
    chars, _ = chars_da_pagina(pdf, pagina)
    if len(chars) >= 30:
        xs0 = min(c['x0'] for c in chars); xs1 = max(c['x1'] for c in chars); ts = min(c['top'] for c in chars); bs = max(c['bottom'] for c in chars)
        return ler_camada(pdf, pagina, (xs0 - 2, ts - 2, xs1 + 2, bs + 2), ps)
    return ler_imagem(renderiza(pdf, pagina, 200), ps, 200)


PREAMBULO = ('\\documentclass[11pt]{article}\n\\usepackage[utf8]{inputenc}\n\\usepackage[T1]{fontenc}\n\\usepackage{amsmath,amssymb,amsthm}\n\\usepackage[a4paper,margin=2.5cm]{geometry}\n'
             '\n\\begin{document}\n\n')


def ler_regiao(pdf, pagina, fbox, modo='auto', ps=None, ambientes=True):
    """trecho escolhido -> LaTeX; um "Lema 2.2. …" no começo vira \\begin{lemma} … \\end{lemma} (ocr_amb)"""
    r = _ler_regiao(pdf, pagina, fbox, modo, ps)
    if ambientes and r.get('tex'):
        from ocr_amb import envolve_enunciados
        r['tex'], usados, idioma = envolve_enunciados(r['tex'], regiao=True)
        r['ambientes'] = sorted(usados); r['idioma'] = idioma
    return r


def ler_pagina(pdf, pagina, ps=None):
    r = _ler_pagina(pdf, pagina, ps)
    if r.get('tex'):
        from ocr_amb import envolve_enunciados
        r['tex'], usados, idioma = envolve_enunciados(r['tex'], regiao=False)
        r['ambientes'] = sorted(usados); r['idioma'] = idioma
    return r


def documento_tex(paginas, usados=(), idioma='en'):
    """paginas: [(n, tex)] -> arquivo .tex completo, com os \\newtheorem dos enunciados que apareceram"""
    from ocr_amb import declaracoes
    corpo = ''
    for n, t in paginas:
        corpo += f'% ---------- página {n} ----------\n{t.strip()}\n\n'
    decl = declaracoes(set(usados), idioma)
    babel = '\\usepackage[brazil]{babel}\n' if idioma == 'pt' else ''
    pre = PREAMBULO.replace('\\usepackage[T1]{fontenc}\n', '\\usepackage[T1]{fontenc}\n' + babel)
    pre = pre.replace('\n\\begin{document}', ('\n' + decl + '\n' if decl else '') + '\n\\begin{document}')
    return pre + corpo + '\\end{document}\n'


def regras_da_pagina(pg):
    """traços horizontais finos da página (barras de fração, vinculum de raiz, \\overline): [{x0, x1, top, bottom}] — `pg` é uma página do pdfplumber"""
    out = []
    for o in list(pg.lines) + list(pg.rects):
        w, h = o['x1'] - o['x0'], abs(o['bottom'] - o['top'])
        if h <= 1.6 and w >= 2.5:
            out.append({'x0': o['x0'], 'x1': o['x1'], 'top': o['top'], 'bottom': o['bottom']})
    return out
