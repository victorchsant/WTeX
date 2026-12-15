"""WTeX — vídeo a partir de slides (beamer ou qualquer PDF): slides em imagens, narração por motor de voz (Kokoro ou voz do Windows),
linha do tempo editável e montagem com ffmpeg (com legendas .srt opcionais). Tudo fica em dados/video/<projeto>/."""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import wave
from pathlib import Path

AQUI = Path(__file__).resolve().parent
DADOS = Path(os.environ.get('WTEX_DADOS') or (AQUI.parent / 'dados')) / 'video'
CONFIG = DADOS / 'config.json'
SEM_JANELA = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
VOZES_KOKORO = [('pm_alex', 'Alex (masculina, pt-BR)'), ('pm_santa', 'Santa (masculina, pt-BR)'), ('pf_dora', 'Dora (feminina, pt-BR)')]
_estado = {'fase': '', 'msg': '', 'pct': 0.0, 'erro': '', 'saida': '', 'ativo': False}
_cache_kokoro = {}


def _le_config():
    try:
        return json.loads(CONFIG.read_text(encoding='utf-8'))
    except Exception:
        return {}


def salva_config(novo):
    DADOS.mkdir(parents=True, exist_ok=True)
    c = _le_config(); c.update({k: v for k, v in novo.items() if k in ('python_kokoro', 'modelo', 'vozes')})
    CONFIG.write_text(json.dumps(c, ensure_ascii=False, indent=1), encoding='utf-8')
    _cache_kokoro.clear()
    return c


# ---------------------------------------------------------------------- motores de voz
def ffmpeg():
    exe = shutil.which('ffmpeg')
    if exe:
        return exe
    for c in (Path(os.environ.get('ProgramData', 'C:/ProgramData')) / 'chocolatey' / 'bin' / 'ffmpeg.exe', Path(os.environ.get('LOCALAPPDATA', '')) / 'Microsoft' / 'WinGet' / 'Links' / 'ffmpeg.exe'):
        if c.is_file():
            return str(c)
    return None


def _pythons():
    c = _le_config(); vistos, r = set(), []
    cand = [c.get('python_kokoro'), sys.executable, shutil.which('python'), shutil.which('python3'), 'C:/Python310/python.exe', 'C:/Python311/python.exe', 'C:/Python312/python.exe']
    for pat in ('Python3*',):
        for p in (Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs' / 'Python').glob(pat):
            cand.append(str(p / 'python.exe'))
    for p in cand:
        if p and Path(p).is_file() and str(Path(p).resolve()).lower() not in vistos:
            vistos.add(str(Path(p).resolve()).lower()); r.append(str(p))
    return r


def _acha_modelo():
    """modelo do Kokoro (a busca varre a Área de Trabalho, ~0,25 s): achado, guarda; não achado, tenta de novo só depois de 30 s"""
    c = _cache_kokoro.get('modelo')
    if c and (c[0][0] or time.time() - c[1] < 30):
        return c[0]
    r = _acha_modelo_disco()
    _cache_kokoro['modelo'] = (r, time.time())
    return r


def _acha_modelo_disco():
    c = _le_config()
    pares = []
    if c.get('modelo') and c.get('vozes'):
        pares.append((c['modelo'], c['vozes']))
    if os.environ.get('KOKORO_ONNX_MODEL') and os.environ.get('KOKORO_ONNX_VOICES'):
        pares.append((os.environ['KOKORO_ONNX_MODEL'], os.environ['KOKORO_ONNX_VOICES']))
    import voz_motor
    pares.append((str(voz_motor.KOKORO_DIR / 'kokoro-v1.0.onnx'), str(voz_motor.KOKORO_DIR / 'voices-v1.0.bin')))
    pares.append((str(DADOS / 'kokoro' / 'kokoro-v1.0.onnx'), str(DADOS / 'kokoro' / 'voices-v1.0.bin')))
    desk = Path.home() / 'Desktop'
    for pad in ('*/kokoro_shared', '*/*/kokoro_shared', '*/*/*/kokoro_shared', '*/*/*/*/kokoro_shared', '*/assets', '*/*/assets'):
        try:
            for d in desk.glob(pad):
                pares.append((str(d / 'kokoro-v1.0.onnx'), str(d / 'voices-v1.0.bin')))
        except OSError:
            pass
    for m, v in pares:
        if Path(m).is_file() and Path(v).is_file():
            return m, v
    return None, None


_TRAVA_KOKORO = threading.RLock()


def detecta_kokoro(forca=False):
    """(python, modelo, vozes) se o Kokoro puder ser usado; senão None"""
    with _TRAVA_KOKORO:
        return _detecta_kokoro(forca)


def _detecta_kokoro(forca):
    if forca:
        _cache_kokoro.pop('modelo', None)
    elif 'r' in _cache_kokoro:
        return _cache_kokoro['r']
    m, v = _acha_modelo()
    r = None
    if m:
        for py in _pythons():
            try:
                ok = subprocess.run([py, '-c', 'import kokoro_onnx, soundfile, numpy'], capture_output=True, timeout=40, creationflags=SEM_JANELA).returncode == 0
            except Exception:
                ok = False
            if ok:
                r = (py, m, v); break
    _cache_kokoro['r'] = r
    return r


_VOZES_WIN = {}


def vozes_windows(forca=False):
    """vozes instaladas no Windows (PowerShell leva ~0,5 s): lidas uma vez por sessão"""
    if 'r' not in _VOZES_WIN or forca:
        _VOZES_WIN['r'] = _vozes_windows()
    return _VOZES_WIN['r']


def _vozes_windows():
    try:
        saida = subprocess.run(['powershell', '-NoProfile', '-Command', 'Add-Type -AssemblyName System.Speech; (New-Object System.Speech.Synthesis.SpeechSynthesizer).GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name + "|" + $_.VoiceInfo.Culture.Name }'],
                               capture_output=True, timeout=30, creationflags=SEM_JANELA).stdout.decode('utf-8', 'ignore')
        return [tuple(l.strip().split('|', 1)) for l in saida.splitlines() if '|' in l]
    except Exception:
        return []


def motores():
    import voz_motor
    k = detecta_kokoro()
    w = vozes_windows()
    m, v = _acha_modelo()
    piper_vozes = []
    if voz_motor.piper_exe():
        for chave, d in voz_motor._lista_piper().items():
            if voz_motor.piper_voz_ok(chave):
                lg = d['language']; piper_vozes.append({'id': chave, 'nome': '%s — %s (%s)' % (lg['name_english'], d['name'], d['quality']), 'idioma': lg['family']})
    kv = [{'id': voz, 'nome': voz.split('_')[1].capitalize() + ' (' + ('feminina' if voz[1] == 'f' else 'masculina') + ')', 'idioma': nome} for c, nome, vs in voz_motor.KOKORO_IDIOMAS for voz in vs]
    return {'ffmpeg': bool(ffmpeg()),
            'kokoro': {'disponivel': bool(k), 'python': k[0] if k else '', 'modelo': k[1] if k else (m or ''), 'vozes': kv,
                       'falta': '' if k else ('modelo do Kokoro não baixado (Gerenciar vozes)' if not m else 'nenhum Python com o pacote kokoro_onnx (Gerenciar vozes > instalar o pacote)')},
            'piper': {'disponivel': bool(piper_vozes), 'vozes': piper_vozes, 'falta': '' if piper_vozes else 'baixe o Piper e uma voz em Gerenciar vozes'},
            'windows': {'disponivel': bool(w), 'vozes': [{'id': n, 'nome': n + ' (' + c + ')', 'idioma': c} for n, c in w]}}


def _wav_dur(p):
    with wave.open(str(p), 'rb') as w:
        return w.getnframes() / float(w.getframerate())


def sintetiza_lote(trabalhos, motor, pasta_audio):
    """trabalhos: [{'texto','voz','vel'}]; devolve lista de {'arquivo','dur'|'erro'} na mesma ordem. Usa cache por conteúdo."""
    pasta_audio = Path(pasta_audio); pasta_audio.mkdir(parents=True, exist_ok=True)
    res = [None] * len(trabalhos); falta = []
    for i, t in enumerate(trabalhos):
        h = hashlib.sha1(json.dumps([motor, t['texto'], t.get('voz'), t.get('vel')], ensure_ascii=False).encode('utf-8')).hexdigest()[:16]
        arq = pasta_audio / (h + '.wav')
        if arq.is_file() and arq.stat().st_size > 1000:
            res[i] = {'arquivo': str(arq), 'dur': _wav_dur(arq)}
        else:
            falta.append((i, t, arq))
    if not falta:
        return res
    if motor == 'kokoro':
        k = detecta_kokoro()
        if not k:
            raise RuntimeError('Kokoro indisponível: ' + motores()['kokoro']['falta'])
        job = pasta_audio / '_job.json'
        job.write_text(json.dumps({'modelo': k[1], 'vozes': k[2], 'trabalhos': [{'texto': t['texto'], 'voz': t.get('voz') or 'pm_alex', 'vel': t.get('vel') or 0.98, 'lang': __import__('voz_motor').lang_da_voz_kokoro(t.get('voz') or 'pm_alex'), 'saida': str(a)} for _, t, a in falta]}, ensure_ascii=False), encoding='utf-8')
        p = subprocess.run([k[0], str(AQUI / 'video_kokoro_helper.py'), str(job)], capture_output=True, timeout=1800, creationflags=SEM_JANELA)
        erros = {}
        for l in p.stdout.decode('utf-8', 'ignore').splitlines():
            try:
                d = json.loads(l)
                if not d.get('ok'):
                    erros[d['saida']] = d.get('erro', '')
            except Exception:
                pass
        for i, t, a in falta:
            if a.is_file():
                res[i] = {'arquivo': str(a), 'dur': _wav_dur(a)}
            else:
                res[i] = {'erro': erros.get(str(a)) or p.stderr.decode('utf-8', 'ignore')[-300:] or 'falhou'}
    elif motor == 'piper':
        import voz_motor
        for i, t, a in falta:
            try:
                voz_motor.piper_sintetiza(t['texto'], t.get('voz') or '', t.get('vel'), a)
                res[i] = {'arquivo': str(a), 'dur': _wav_dur(a)}
            except Exception as e:  # noqa: BLE001
                res[i] = {'erro': str(e)}
    else:
        for i, t, a in falta:
            txt = a.with_suffix('.txt'); txt.write_text(t['texto'], encoding='utf-8')
            taxa = max(-10, min(10, round((float(t.get('vel') or 1.0) - 1.0) * 10)))
            ps = ("Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; "
                  "try{$s.SelectVoice('%s')}catch{}; $s.Rate=%d; $s.SetOutputToWaveFile('%s'); $s.Speak([IO.File]::ReadAllText('%s',[Text.Encoding]::UTF8)); $s.Dispose()"
                  % ((t.get('voz') or '').replace("'", ''), taxa, str(a).replace("'", "''"), str(txt).replace("'", "''")))
            subprocess.run(['powershell', '-NoProfile', '-Command', ps], capture_output=True, timeout=300, creationflags=SEM_JANELA)
            res[i] = {'arquivo': str(a), 'dur': _wav_dur(a)} if a.is_file() else {'erro': 'a voz do Windows não gerou o áudio'}
    return res


# ---------------------------------------------------------------------- slides
def chave(caminho):
    return hashlib.sha1(str(caminho or 'sem_nome').lower().encode('utf-8')).hexdigest()[:16]


def pasta_do(caminho):
    p = DADOS / chave(caminho); p.mkdir(parents=True, exist_ok=True); return p


def _chaves(t, i):
    """texto dentro do { } que abre em t[i]; devolve (texto, posição depois do })"""
    d = 0; j = i
    while j < len(t):
        c = t[j]
        if c == '\\':
            j += 2; continue
        if c == '{':
            d += 1
        elif c == '}':
            d -= 1
            if d == 0:
                return t[i + 1:j], j + 1
        j += 1
    return t[i + 1:], len(t)


def notas_dos_frames(texto):
    """para cada frame do documento: título e narração (\\note{…} ou linhas '% fala: …')"""
    sem_com = re.sub(r'(?<!\\)%(?!\s*fala\s*:)[^\n]*', '', texto)
    frames = []
    for m in re.finditer(r'\\begin\{frame\}|\\frame\s*\{', sem_com):
        if m.group(0).startswith('\\begin'):
            fim = sem_com.find('\\end{frame}', m.end()); corpo = sem_com[m.end(): fim if fim > 0 else len(sem_com)]
        else:
            corpo, _ = _chaves(sem_com, m.end() - 1)
        tit = ''
        mt = re.search(r'\\frametitle\s*\{', corpo) or re.search(r'^\s*(?:\[[^\]]*\])?\s*\{', corpo)
        if re.match(r'\s*(?:\[[^\]]*\])?\s*\{', corpo) and not re.search(r'\\frametitle', corpo):
            tit, _ = _chaves(corpo, corpo.index('{'))
        elif mt and 'frametitle' in mt.group(0):
            tit, _ = _chaves(corpo, mt.end() - 1)
        notas = []
        for n in re.finditer(r'\\note\s*(?:\[[^\]]*\])?\s*\{', corpo):
            nt, _ = _chaves(corpo, n.end() - 1); notas.append(nt)
        for n in re.finditer(r'%\s*fala\s*:\s*([^\n]*)', corpo):
            notas.append(n.group(1))
        limpa = ' '.join(re.sub(r'\\[A-Za-z]+\*?\s*(?:\[[^\]]*\])?', ' ', x).replace('{', ' ').replace('}', ' ') for x in notas)
        titulo = re.sub(r'\\[A-Za-z]+\*?\s*', ' ', tit).replace('{', '').replace('}', '').strip()
        frames.append({'titulo': titulo, 'fala': re.sub(r'\s+', ' ', limpa).strip(), 'titlepage': '\\titlepage' in corpo})
    return frames


def _compila(texto, caminho, pasta, dist, handout):
    """compila uma cópia (com handout, se beamer) numa pasta própria; o PDF e os auxiliares do usuário não são tocados"""
    exe = dist['pdflatex'] if dist else None
    if not exe:
        raise RuntimeError('Não encontrei o LaTeX (pdflatex).')
    t = texto
    eh_beamer = bool(re.search(r'\\documentclass(?:\[[^\]]*\])?\{beamer\}', t))
    if eh_beamer and handout:
        t = re.sub(r'\\documentclass(\[[^\]]*\])?\{beamer\}', lambda m: '\\documentclass[' + ((m.group(1) or '[')[1:-1] + ',' if m.group(1) else '') + 'handout]{beamer}', t, 1)
    fonte = pasta / 'slides.tex'; fonte.write_bytes(t.encode('utf-8'))
    for v in pasta.glob('slides.pdf'):
        v.unlink(missing_ok=True)
    cwd = str(Path(caminho).parent) if caminho and Path(caminho).parent.is_dir() else str(pasta)
    flags = ['--disable-installer'] if dist['tipo'] == 'miktex' else []
    log = ''
    for _ in range(2):
        r = subprocess.run([exe, '-interaction=nonstopmode'] + flags + ['-output-directory=' + str(pasta), str(fonte)], cwd=cwd, capture_output=True, timeout=600, creationflags=SEM_JANELA)
        log = r.stdout.decode('utf-8', 'ignore')
    pdf = pasta / 'slides.pdf'
    if not pdf.is_file():
        linhas = log.splitlines(); i = next((k for k, l in enumerate(linhas) if l.startswith('!')), None)
        raise RuntimeError('\n'.join(linhas[i:i + 8]) if i is not None else 'A compilação não gerou PDF.')
    return pdf, eh_beamer


def _pdftoppm():
    exe = shutil.which('pdftoppm')
    if exe:
        return exe
    for base in (Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs' / 'MiKTeX', Path(os.environ.get('ProgramFiles', 'C:/Program Files')) / 'MiKTeX'):
        c = base / 'miktex' / 'bin' / 'x64' / 'pdftoppm.exe'
        if c.is_file():
            return str(c)
    return None


def renderiza_paginas(pdf, pasta, largura=1920):
    sl = pasta / 'slides'; shutil.rmtree(sl, ignore_errors=True); sl.mkdir()
    try:
        import pypdfium2 as pdfium
    except ImportError:          # sem pypdfium2: pdftoppm (poppler/MiKTeX) + Pillow
        from PIL import Image
        exe = _pdftoppm()
        if not exe:
            raise RuntimeError('Faltam o pypdfium2 ou o pdftoppm para gerar as imagens dos slides.')
        subprocess.run([exe, '-png', '-r', '220', str(pdf), str(sl / 'raw')], capture_output=True, timeout=600, creationflags=SEM_JANELA)
        brutos = sorted(sl.glob('raw-*.png'))
        for n, f in enumerate(brutos, 1):
            im = Image.open(f).convert('RGB')
            im.resize((largura, round(im.height * largura / im.width)), Image.LANCZOS).save(sl / ('p%03d.png' % n))
            im.resize((420, round(im.height * 420 / im.width)), Image.LANCZOS).save(sl / ('t%03d.png' % n))
            f.unlink()
        return len(brutos)
    trava = sys.__dict__.setdefault('_wtex_pdfium_trava', threading.RLock())          # trava única do pdfium; solta entre uma página e outra para o visor do PDF não esperar
    with trava:
        doc = pdfium.PdfDocument(pdf.read_bytes()); total = len(doc)
    try:
        for n in range(total):
            with trava:
                pg = doc[n]; w = pg.get_size()[0]; imagens = []
                for destino in (largura, 420):
                    bitmap = pg.render(scale=destino / w)
                    imagens.append(bitmap.to_pil().convert('RGB').copy())
                    bitmap.close()
                pg.close()
            imagens[0].save(sl / ('p%03d.png' % (n + 1)))
            imagens[1].save(sl / ('t%03d.png' % (n + 1)))
    finally:
        with trava:
            doc.close()
    return total


def prepara(caminho, texto, dist, handout=True, largura=1920):
    """compila, gera as imagens e monta (ou atualiza) o projeto de vídeo; devolve o projeto"""
    pasta = pasta_do(caminho)
    if caminho and str(caminho).lower().endswith('.pdf'):          # PDF pronto: cada página é um slide (sem falas nas notas)
        if not Path(caminho).is_file():
            raise RuntimeError('PDF não encontrado.')
        shutil.copyfile(caminho, pasta / 'slides.pdf'); pdf, eh_beamer, texto = pasta / 'slides.pdf', False, ''
    else:
        if texto is None:          # arquivo que não está aberto no Documento: lê do disco
            if not caminho or not Path(caminho).is_file():
                raise RuntimeError('Arquivo não encontrado: %s' % caminho)
            texto = Path(caminho).read_text(encoding='utf-8', errors='replace')
        pdf, eh_beamer = _compila(texto, caminho, pasta, dist, handout)
    n = renderiza_paginas(pdf, pasta, largura)
    frames = notas_dos_frames(texto) if eh_beamer else []
    antigo = carrega_projeto(caminho) or {}
    velhos = {s.get('pagina'): s for s in antigo.get('slides', [])}
    slides = []
    for i in range(n):
        f = frames[i] if i < len(frames) else {'titulo': '', 'fala': ''}
        v = velhos.get(i + 1, {})
        slides.append({'pagina': i + 1, 'titulo': f.get('titulo') or ('Capa' if f.get('titlepage') else 'Página %d' % (i + 1)), 'fala': v.get('fala') if v.get('editado') else f.get('fala', ''), 'editado': bool(v.get('editado')),
                       'ativo': v.get('ativo', True), 'dur_min': v.get('dur_min', 3.0), 'pausa_antes': v.get('pausa_antes', 0.4), 'pausa_depois': v.get('pausa_depois', 0.6), 'dur_fixa': v.get('dur_fixa', 0)})
    proj = {'caminho': str(caminho or ''), 'beamer': eh_beamer, 'handout': handout, 'largura': largura, 'slides': slides,
            'config': antigo.get('config') or {'motor': 'kokoro' if detecta_kokoro() else 'windows', 'voz': '', 'vel': 0.98, 'fps': 30, 'altura': 1080, 'transicao': 0.35, 'legenda_srt': True, 'fundo': '#ffffff'},
            'aviso': '' if not eh_beamer or len(frames) == n else ('O documento tem %d frames e o PDF %d páginas: confira as falas.' % (len(frames), n))}
    salva_projeto(caminho, proj)
    return proj


def carrega_projeto(caminho):
    try:
        return json.loads((pasta_do(caminho) / 'projeto.json').read_text(encoding='utf-8'))
    except Exception:
        return None


def salva_projeto(caminho, proj):
    (pasta_do(caminho) / 'projeto.json').write_text(json.dumps(proj, ensure_ascii=False, indent=1), encoding='utf-8')


# ---------------------------------------------------------------------- montagem
def _srt_tempo(s):
    ms = int(round(s * 1000)); return '%02d:%02d:%02d,%03d' % (ms // 3600000, ms // 60000 % 60, ms // 1000 % 60, ms % 1000)


def _cues(texto, ini, dur):
    frases = [f.strip() for f in re.split(r'(?<=[.!?;:])\s+', texto) if f.strip()]
    blocos, atual = [], ''
    for f in frases:
        if atual and len(atual) + len(f) > 84:
            blocos.append(atual); atual = f
        else:
            atual = (atual + ' ' + f).strip()
    if atual:
        blocos.append(atual)
    total = sum(len(b) for b in blocos) or 1; t = ini; out = []
    for b in blocos:
        d = dur * len(b) / total; out.append((t, t + d, b)); t += d
    return out


def _cor(h):
    return '0x' + (h or '#ffffff').lstrip('#')


def _gravado(pasta, s):
    """áudio gravado pelo usuário para o slide (substitui a voz sintetizada); None se não houver"""
    a = s.get('audio')
    p = (pasta / a) if a else None
    return p if p and p.is_file() else None


def salva_gravacao(caminho, pagina, bruto, ext='webm'):
    """converte a gravação do navegador (webm/ogg/wav) para wav mono 44,1 kHz em <pasta>/gravado/pNNN.wav"""
    ff = ffmpeg()
    if not ff:
        raise RuntimeError('ffmpeg não encontrado.')
    pasta = pasta_do(caminho); d = pasta / 'gravado'; d.mkdir(parents=True, exist_ok=True)
    bruto_arq = d / ('p%03d_raw.%s' % (int(pagina), ext if ext.isalnum() else 'webm')); bruto_arq.write_bytes(bruto)
    destino = d / ('p%03d.wav' % int(pagina))
    r = subprocess.run([ff, '-y', '-v', 'error', '-i', str(bruto_arq), '-ar', '44100', '-ac', '1', str(destino)], capture_output=True, timeout=300, creationflags=SEM_JANELA)
    bruto_arq.unlink(missing_ok=True)
    if r.returncode != 0 or not destino.is_file():
        raise RuntimeError('ffmpeg não converteu a gravação: ' + r.stderr.decode('utf-8', 'ignore')[-200:])
    return 'gravado/' + destino.name, _wav_dur(destino)


def salva_gravacao_continua(caminho, bruto, ext='webm'):
    """converte a gravação contínua (uma fala só, com os cliques de passar os slides marcados à parte) para wav"""
    ff = ffmpeg()
    if not ff:
        raise RuntimeError('ffmpeg não encontrado.')
    pasta = pasta_do(caminho); d = pasta / 'gravado'; d.mkdir(parents=True, exist_ok=True)
    bruto_arq = d / ('continuo_raw.' + (ext if ext.isalnum() else 'webm')); bruto_arq.write_bytes(bruto)
    destino = d / 'continuo.wav'
    r = subprocess.run([ff, '-y', '-v', 'error', '-i', str(bruto_arq), '-ar', '44100', '-ac', '1', str(destino)], capture_output=True, timeout=600, creationflags=SEM_JANELA)
    bruto_arq.unlink(missing_ok=True)
    if r.returncode != 0 or not destino.is_file():
        raise RuntimeError('ffmpeg não converteu a gravação: ' + r.stderr.decode('utf-8', 'ignore')[-200:])
    return 'gravado/continuo.wav', _wav_dur(destino)


def _fatia(ff, origem, ini, dur, destino):
    r = subprocess.run([ff, '-y', '-v', 'error', '-ss', '%.3f' % ini, '-t', '%.3f' % dur, '-i', str(origem), '-ar', '44100', '-ac', '1', str(destino)], capture_output=True, timeout=300, creationflags=SEM_JANELA)
    if r.returncode != 0 or not Path(destino).is_file():
        raise RuntimeError('ffmpeg não cortou a gravação contínua: ' + r.stderr.decode('utf-8', 'ignore')[-200:])


def renderiza_video(caminho, proj, saida=None):
    """gera as vozes e monta o MP4; roda em segundo plano (acompanhe por _estado)"""
    _estado.update(ativo=True, fase='voz', msg='gerando as vozes…', pct=0.0, erro='', saida='')
    try:
        ff = ffmpeg()
        if not ff:
            raise RuntimeError('ffmpeg não encontrado. Instale (https://ffmpeg.org) e abra o WTeX de novo.')
        pasta = pasta_do(caminho); cfg = proj['config']; ativos = [s for s in proj['slides'] if s.get('ativo', True)]
        if not ativos:
            raise RuntimeError('Nenhum slide marcado para o vídeo.')
        cont = proj.get('continuo') or {}
        arq_cont = (pasta / cont['arquivo']) if cont.get('arquivo') and (pasta / cont['arquivo']).is_file() else None
        marcados = [s for s in ativos if arq_cont and s.get('marca')]          # slides sincronizados com a gravação contínua
        ids_marc = {s['pagina'] for s in marcados}
        falas = [s for s in ativos if (s.get('fala') or '').strip() and not _gravado(pasta, s) and s['pagina'] not in ids_marc]          # slide com áudio gravado não usa voz sintetizada
        aud = sintetiza_lote([{'texto': s['fala'].strip(), 'voz': cfg.get('voz') or None, 'vel': cfg.get('vel')} for s in falas], cfg.get('motor', 'windows'), pasta / 'audio') if falas else []
        por = {}
        for s, a in zip(falas, aud):
            if 'erro' in a:
                raise RuntimeError('Voz do slide %d: %s' % (s['pagina'], a['erro']))
            por[s['pagina']] = a
        for s in ativos:
            g = _gravado(pasta, s)
            if g and s['pagina'] not in ids_marc:
                por[s['pagina']] = {'arquivo': str(g), 'dur': _wav_dur(g)}
        for s in marcados:
            m = s['marca']; dd = max(0.2, float(m['fim']) - float(m['ini'])); fat = pasta / 'gravado' / ('cont_p%03d.wav' % s['pagina'])
            _fatia(ff, arq_cont, float(m['ini']), dd, fat)
            por[s['pagina']] = {'arquivo': str(fat), 'dur': _wav_dur(fat), 'exato': True}
        H = int(cfg.get('altura', 1080)); W = H * 16 // 9; fps = int(cfg.get('fps', 30)); tr = float(cfg.get('transicao', 0.35))
        seg = pasta / 'seg'; shutil.rmtree(seg, ignore_errors=True); seg.mkdir()
        lista, cues, t_ini = [], [], 0.0; fala_cues = []
        for k, s in enumerate(ativos):
            a = por.get(s['pagina']); exato = bool(a and a.get('exato')); pre = 0.0 if exato else (float(s.get('pausa_antes', 0.4)) if a else 0.0); pos = 0.0 if exato else float(s.get('pausa_depois', 0.6))
            dur = (a['dur'] if a else 0) + pre + pos
            dur = a['dur'] if exato else max(dur, float(s.get('dur_min', 3.0)), float(s.get('dur_fixa') or 0))          # com gravação contínua, a duração do slide é exatamente o tempo entre os cliques
            img = pasta / 'slides' / ('p%03d.png' % s['pagina']); out = seg / ('s%03d.mp4' % k)
            _estado.update(fase='video', msg='montando o slide %d de %d…' % (k + 1, len(ativos)), pct=0.15 + 0.8 * k / len(ativos))
            vf = ('scale=%d:%d:force_original_aspect_ratio=decrease,pad=%d:%d:(ow-iw)/2:(oh-ih)/2:color=%s,setsar=1,fps=%d' % (W, H, W, H, _cor(cfg.get('fundo')), fps))
            if tr > 0:
                vf += ',fade=t=in:st=0:d=%.2f,fade=t=out:st=%.2f:d=%.2f' % (tr, max(0, dur - tr), tr)
            cmd = [ff, '-y', '-loop', '1', '-framerate', str(fps), '-i', str(img)]
            if a:
                cmd += ['-i', a['arquivo'], '-af', 'aresample=44100,adelay=%d|%d,apad' % (int(pre * 1000), int(pre * 1000))]
            else:
                cmd += ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono']
            cmd += ['-vf', vf + ',format=yuv420p', '-t', '%.3f' % dur, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-c:a', 'aac', '-ar', '44100', '-ac', '1', '-shortest', str(out)]
            r = subprocess.run(cmd, capture_output=True, timeout=900, creationflags=SEM_JANELA)
            if r.returncode != 0 or not out.is_file():
                raise RuntimeError('ffmpeg falhou no slide %d: %s' % (s['pagina'], r.stderr.decode('utf-8', 'ignore')[-300:]))
            lista.append(out)
            if a and (s.get('fala') or '').strip():
                fala_cues += _cues(s['fala'].strip(), t_ini + pre, a['dur'])
            t_ini += dur
        (seg / 'lista.txt').write_text(''.join("file '%s'\n" % str(p).replace('\\', '/').replace("'", "'\\''") for p in lista), encoding='utf-8')
        destino = Path(saida) if saida else (Path(caminho).with_name(Path(caminho).stem + '_video.mp4') if caminho and Path(caminho).parent.is_dir() else pasta / 'video.mp4')
        _estado.update(fase='juntando', msg='juntando os slides…', pct=0.96)
        r = subprocess.run([ff, '-y', '-f', 'concat', '-safe', '0', '-i', str(seg / 'lista.txt'), '-c', 'copy', '-movflags', '+faststart', str(destino)], capture_output=True, timeout=900, creationflags=SEM_JANELA)
        if r.returncode != 0 or not destino.is_file():
            raise RuntimeError('ffmpeg não conseguiu juntar o vídeo: ' + r.stderr.decode('utf-8', 'ignore')[-300:])
        if cfg.get('legenda_srt', True) and fala_cues:
            destino.with_suffix('.srt').write_text(''.join('%d\n%s --> %s\n%s\n\n' % (i + 1, _srt_tempo(a), _srt_tempo(b), t) for i, (a, b, t) in enumerate(fala_cues)), encoding='utf-8')
        _estado.update(fase='pronto', msg='vídeo pronto (%.0f s)' % t_ini, pct=1.0, saida=str(destino))
    except Exception as e:  # noqa: BLE001
        _estado.update(fase='erro', erro=str(e), msg='')
    finally:
        _estado['ativo'] = False
