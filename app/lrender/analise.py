# -*- coding: utf-8 -*-
"""Qual motor serve melhor para ESTE projeto? Olha a edição (efeitos, quadros-chave, tipos de elemento, fórmulas) e diz, antes do
render, quem desenharia cada elemento e o que recomendar. Usa as mesmas regras do render com Manim (render_manim.principal)."""
import re

from . import manim_gen, projeto

NOMES_FX = {'luz': 'brilho luminoso', 'blur': 'desfoque', 'brilho': 'claridade', 'contraste': 'contraste', 'satur': 'saturação', 'matiz': 'matiz', 'cinza': 'tons de cinza',
            'sepia': 'sépia', 'inverter': 'cores invertidas', 'sombra': 'sombra', 'opac': 'opacidade', 'giro': 'rotação', 'entrada': 'efeito de entrada', 'saida': 'efeito de saída', 'laco': 'movimento contínuo'}
NOMES_TIPO = {'formula': 'Fórmula', 'texto': 'Texto', 'passos': 'Passos de equação', 'transformar': 'Transformar fórmula', 'contador': 'Contador', 'curva': 'Traçar função',
              'ponto': 'Ponto na curva', 'tangente': 'Tangente', 'riemann': 'Área (Riemann)', 'circulo': 'Círculo trigonométrico', 'imagem': 'Imagem', 'video': 'Vídeo'}
# o que NENHUM dos dois desenha dentro de uma fórmula: o LaTeX do Manim carrega só os pacotes de matemática, e a prévia (KaTeX) também não
NENHUM_DESENHA = re.compile(r'\\(?:usepackage|begin\{(?:tikzpicture|tikzcd|circuitikz)\}|xymatrix|ce\{|chemfig|SI\{|si\{|tikz\b)')


def motivos_chromium(c, proj):
    """por que, no render com Manim, este elemento iria para o navegador (lista vazia = o Manim desenha)"""
    m = []
    if c.get('tipo') not in manim_gen.SUPORTADOS:
        m.append('este elemento não tem versão no Manim')
    if projeto.peso_animado(c):
        m.append('peso da fonte animado só existe no HTML')
    elif projeto.so_html(c):
        if (c.get('mascara') or {}).get('forma') not in (None, '', 'nenhuma'):
            m.append('máscara em forma só existe no HTML')
        elif c.get('params', {}).get('sentido') == 'reverso':
            m.append('vídeo em reverso só existe no HTML')
        else:
            m.append('animação de texto "%s" só existe no HTML' % c.get('params', {}).get('anim'))
    f = c.get('fx') or {}
    usados = [NOMES_FX.get(k, k) for k, v in projeto.FX_PAD.items() if k in f and f[k] is not None and f[k] != v and k in NOMES_FX]
    if c.get('chavesCor'):
        usados.append('cor animada')
    if usados:
        m.append('efeitos: ' + ', '.join(dict.fromkeys(usados)))
    if c.get('chaves') or c.get('chavesPar'):
        m.append('animação por quadros-chave')
    if (proj.get('camera') or {}).get('chaves'):
        m.append('câmera animada')
    if c.get('rot') or c.get('blur') or (c.get('opac') is not None and float(c.get('opac')) != 1):
        m.append('giro, opacidade ou desfoque no elemento')
    return m


def analisa(proj, amb):
    from .render_manim import pode_ffmpeg
    clipes = []
    for c in projeto.visuais(proj):
        porque = motivos_chromium(c, proj)
        if c.get('tipo') in manim_gen.SUPORTADOS and not projeto.fx_ativo(c) and not projeto.animado(c, proj) and not projeto.so_html(c):
            quem, porque = 'manim', []
        elif pode_ffmpeg(c, proj):
            quem, porque = 'ffmpeg', []
        else:
            quem = 'chromium'
        clipes.append({'id': c['id'], 'tipo': c.get('tipo'), 'nome': NOMES_TIPO.get(c.get('tipo'), c.get('tipo')), 'ini': c.get('ini', 0), 'quem': quem, 'porque': porque})
    n = {q: sum(1 for x in clipes if x['quem'] == q) for q in ('manim', 'chromium', 'ffmpeg')}
    textos = ' '.join(str(v) for c in proj['clipes'] for k, v in (c.get('params') or {}).items() if k in ('latex', 'linhas', 'a', 'b', 'rotulo', 'prefixo', 'texto', 'itens'))
    escrever = any(x['quem'] == 'manim' and next(c for c in proj['clipes'] if c['id'] == x['id']).get('params', {}).get('anim') == 'escrever' for x in clipes if x['tipo'] == 'formula')
    com_efeito = [x for x in clipes if x['quem'] == 'chromium' and any(p.startswith(('efeitos', 'animação', 'câmera', 'giro', 'cor')) for p in x['porque'])]
    motivos, alertas = [], []
    if not amb.get('manim'):
        rec = 'html'
        motivos.append('O pacote Manim não está instalado neste computador.')
    elif not n['manim']:
        rec = 'html'
        motivos.append('No modo Manim, nenhum elemento deste projeto seria desenhado pelo Manim: ele só acrescentaria etapas.')
    elif n['chromium']:
        rec = 'html'
        if com_efeito:
            motivos.append('%d elemento(s) usam efeitos, quadros-chave ou câmera, que são desenhados pelo navegador. No HTML tudo sai como na prévia.' % len(com_efeito))
        else:
            motivos.append('%d elemento(s) não têm versão no Manim e iriam para o navegador. No HTML tudo sai de uma vez, como na prévia.' % n['chromium'])
        motivos.append('Misturando os dois motores, as fontes das fórmulas ficam um pouco diferentes entre um elemento e outro.' if any(x['quem'] == 'chromium' and x['tipo'] in manim_gen.SUPORTADOS for x in clipes) else 'O Manim desenharia só %d de %d elementos.' % (n['manim'], len(clipes)))
    else:
        rec = 'html'
        motivos.append('Os dois servem: todos os elementos têm versão no Manim e não há efeitos.')
        motivos.append('O HTML é igual à prévia e costuma ser mais rápido.')
        motivos.append('Prefira o Manim se quiser a tipografia do LaTeX' + (' e a fórmula escrita traço a traço (a entrada “escrever” só é assim no Manim).' if escrever else '.'))
    if any(c.get('params', {}).get('anim') == 'maquina' for c in proj['clipes'] if c.get('tipo') == 'texto'):
        alertas.append('A entrada “máquina de escrever” pode ter um ritmo um pouco diferente no Manim.')
    if NENHUM_DESENHA.search(textos):
        alertas.append('Há TikZ ou pacotes extras dentro de um texto ou fórmula: nem o HTML nem o Manim desenham isso. Exporte o desenho como imagem (por exemplo, no Wgeometry) e importe aqui.')
    empate = amb.get('manim') and n['manim'] and not n['chromium']
    return {'recomendado': rec, 'empate': bool(empate), 'motivos': motivos, 'alertas': alertas, 'clipes': clipes, 'contagem': n, 'manim_instalado': bool(amb.get('manim'))}
