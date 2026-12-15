# -*- coding: utf-8 -*-
"""WLean + IA: uma IA (na nuvem por API, ou local) escreve a prova em Lean e o Lean confere. Quem decide é sempre o Lean.

Provedores: os de ia_provedores.py (Anthropic, Google Gemini e compatíveis com a OpenAI, inclusive locais), os mesmos da aba IA.

Modos
  provar      recebe um código Lean (enunciado com `sorry`) e devolve a prova completa; o Lean confere; se falhar, os erros voltam para a IA (até max_iter vezes)
  formalizar  recebe um enunciado em LaTeX/português e devolve o enunciado em Lean (com `sorry`), conferindo que compila
  explicar    explica em português os erros do Lean para o código dado

Trabalhos longos rodam em segundo plano (thread) e a interface consulta o andamento (ia-status).
A chave fica em dados/wlean/ia.json (texto simples, só neste computador), presa ao endereço, ou nas variáveis de ambiente (WLEAN_IA_CHAVE, ANTHROPIC_API_KEY, GEMINI_API_KEY, OPENAI_API_KEY…).
Aviso: com provedor na nuvem o enunciado e o código vão para o serviço escolhido; com provedor local nada sai do computador."""
import re
import threading
import time

import ia_provedores as P
import wlean
from ia_provedores import ErroIA

PASTA = wlean.PASTA
ARQ_CONFIG = PASTA / 'ia.json'

PRESETS = P.PRESETS
PADRAO = {'preset': 'anthropic', 'tipo': 'anthropic', 'base_url': 'https://api.anthropic.com', 'modelo': 'claude-sonnet-5-5', 'temperatura': 0.2, 'max_tokens': 8192,
          'max_iter': 5, 'taticas': True, 'tempo_chamada': 300}
_CONFIG = P.Config(ARQ_CONFIG, PADRAO, 'WLEAN_IA_CHAVE')


# ====================================================================== configuração
def le_config(com_chave=False):
    return _CONFIG.completa() if com_chave else _CONFIG.publica()


def _limites(c):
    c['max_iter'] = max(1, min(int(c.get('max_iter') or 5), 12))
    c['temperatura'] = max(0.0, min(float(c.get('temperatura') or 0.2), 1.5))
    c['max_tokens'] = max(500, min(int(c.get('max_tokens') or 8192), 32000))
    c['tempo_chamada'] = max(20, min(int(c.get('tempo_chamada') or 300), 1800))


def salva_config(novo):
    return _CONFIG.salva(novo, _limites)


# ====================================================================== chamadas ao modelo (ia_provedores.py)
def chama(cfg, sistema, mensagens):
    """uma chamada ao modelo; mensagens = [{'role': 'user'|'assistant', 'content': str}]; devolve o texto"""
    return P.chama_detalhado(cfg, sistema, mensagens, 'WLean')['texto']


def lista_modelos(cfg=None):
    return P.lista_modelos(cfg or le_config(com_chave=True), 'WLean')


def testa(cfg=None):
    cfg = dict(cfg or le_config(com_chave=True))
    t0 = time.time()
    try:
        r = chama(dict(cfg, max_tokens=1024), 'Responda apenas com a palavra: pronto', [{'role': 'user', 'content': 'Teste de conexão.'}])
        return {'ok': True, 'resposta': r[:120], 'segundos': round(time.time() - t0, 1)}
    except ErroIA as e:
        return {'ok': False, 'erro': str(e)}


# ====================================================================== prompts
def _sistema(modo):
    est = wlean.estado()
    ver = re.search(r'version (\d+\.\d+\.\d+)', est.get('versao', ''))
    ml = bool(est.get('mathlib'))
    base = ('Você é um especialista em Lean 4%s. O Lean %s está instalado%s. ' % (' e Mathlib' if ml else '', ver.group(1) if ver else '4', ' junto com a Mathlib (importe SÓ os módulos específicos necessários, como `import Mathlib.Tactic.Linarith`; nunca `import Mathlib` inteiro, que não cabe na memória de computadores modestos)' if ml else ', SEM Mathlib (use só o núcleo do Lean: omega, simp, decide, induction…)'))
    if modo == 'provar':
        return base + ('Sua tarefa: completar a prova. Responda com UM único bloco ```lean contendo o arquivo COMPLETO e compilável. Regras: não altere o enunciado dos teoremas; '
                       'não use `sorry`, `admit`, `axiom`, `native_decide` nem `unsafe`; prefira táticas robustas e passos curtos com `have`; se o Lean devolver erros, corrija exatamente o que eles apontam. '
                       'Fora do bloco escreva no máximo duas linhas.')
    if modo == 'formalizar':
        return base + ('Sua tarefa: escrever o ENUNCIADO em Lean 4 (definições e `theorem`/`lemma` com `:= by sorry`) fiel ao texto matemático dado, sem prova. Responda com UM único bloco ```lean completo e compilável '
                       '(apenas o `sorry` das provas é permitido). Use nomes e tipos da Mathlib quando existirem. Fora do bloco, no máximo duas linhas dizendo as hipóteses que você assumiu.')
    return base + 'Sua tarefa: explicar, em português claro e curto, o que cada erro do Lean significa e como corrigir, sem reescrever o código inteiro.'


def extrai_codigo(texto):
    blocos = re.findall(r'```(?:lean4?|Lean)?[ \t]*\n(.*?)```', texto, re.S)
    if blocos:
        return max(blocos, key=len).strip() + '\n'
    return texto.strip() + '\n'


def _itens_txt(itens, limite=8):
    return '\n'.join('linha %d:%d %s: %s' % (i['linha'], i['coluna'], i['nivel'], i['msg'][:600]) for i in itens[:limite])


_PROIBIDO = re.compile(r'^\s*(?:@\[[^\]]*\]\s*)?(?:axiom|opaque|unsafe|private\s+axiom)\b|\badmit\b|\bnative_decide\b|\bimplemented_by\b|\bunsafe\b', re.M)


def checa_trapaca(codigo):
    """True se o código tenta enganar o verificador (axioma novo, admit, native_decide…)"""
    sem_coment = re.sub(r'--.*', '', codigo)
    return bool(_PROIBIDO.search(sem_coment))


_INICIO = re.compile(r'^(?:@\[[^\]]*\]\s*)?(?:(?:private|protected|noncomputable|nonrec|partial)\s+)*(theorem|lemma|def|abbrev|structure|inductive|class|instance|example|variable|universe|open|namespace|section|end|set_option|'
                     r'notation|macro_rules|macro|syntax|infixl|infixr|infix|prefix|postfix|attribute|axiom|opaque|import)\b', re.M)
_MUDAM_SENTIDO = {'variable', 'notation', 'macro_rules', 'macro', 'syntax', 'infixl', 'infixr', 'infix', 'prefix', 'postfix', 'attribute', 'open', 'namespace', 'set_option', 'instance'}


def _sem_comentarios(codigo):
    return re.sub(r'--[^\n]*', '', re.sub(r'/-.*?-/', ' ', codigo, flags=re.S))


def _blocos(codigo):
    """[(palavra-chave, texto do bloco)] dos comandos de nível de topo"""
    c = _sem_comentarios(codigo)
    marcas = list(_INICIO.finditer(c))
    return [(m.group(1), c[m.start():(marcas[i + 1].start() if i + 1 < len(marcas) else len(c))]) for i, m in enumerate(marcas)]


def _assinatura(bloco):
    """o enunciado de um teorema: até o `:=` (ou o primeiro `|`) de fora de parênteses"""
    prof, i = 0, 0
    while i < len(bloco):
        ch = bloco[i]
        if ch in '([{⟨':
            prof += 1
        elif ch in ')]}⟩':
            prof -= 1
        elif prof == 0 and (bloco.startswith(':=', i) or (ch == '\n' and bloco[i + 1:].lstrip().startswith('| '))):
            return bloco[:i]
        i += 1
    return bloco


def mudou_enunciado(original, novo):
    """a IA só pode escrever a PROVA. Devolve '' se os teoremas continuam com o mesmo enunciado, as definições são as mesmas e não apareceu
    comando que mude o sentido (variable, notation, open…); senão, o motivo da recusa."""
    limpa = lambda s: ' '.join(s.split())
    antes, depois = _blocos(original), _blocos(novo)
    teoremas_novos = {limpa(_assinatura(b)) for k, b in depois if k in ('theorem', 'lemma')}
    for k, b in antes:
        if k in ('theorem', 'lemma') and 'sorry' not in _assinatura(b) and limpa(_assinatura(b)) not in teoremas_novos:          # (sorry : Prop) no enunciado ainda é para preencher
            return 'o enunciado de um teorema foi alterado ou sumiu: “%s”' % limpa(_assinatura(b))[:160]
    inteiros = {limpa(b) for k, b in depois}
    for k, b in antes:
        if k in ('def', 'abbrev', 'structure', 'inductive', 'class') and 'sorry' not in b and limpa(b) not in inteiros:
            return 'uma definição usada no enunciado foi alterada: “%s”' % limpa(b)[:160]
    ja = {limpa(b) for k, b in antes}
    for k, b in depois:
        if k in _MUDAM_SENTIDO and limpa(b) not in ja:
            return 'apareceu um comando que pode mudar o sentido do enunciado: “%s”' % limpa(b)[:120]
    nomes = {limpa(b).split()[1] for k, b in antes if k in ('theorem', 'lemma', 'def', 'abbrev') and len(limpa(b).split()) > 1}
    for k, b in depois:          # definição nova com nome que o enunciado usa (esconderia a original)
        partes = limpa(b).split()
        if k in ('def', 'abbrev', 'structure', 'inductive', 'class') and limpa(b) not in ja and len(partes) > 1:
            usado = any(re.search(r'(?<![\w.])' + re.escape(partes[1]) + r'(?![\w])', _assinatura(t)) for kk, t in antes if kk in ('theorem', 'lemma'))
            if usado and partes[1] not in nomes:
                return 'foi criada uma definição com um nome usado no enunciado: “%s”' % partes[1]
    return ''


_AXIOMAS_OK = {'propext', 'Classical.choice', 'Quot.sound'}


def axiomas_usados(codigo):
    """roda `#print axioms` nos teoremas do código; devolve (lista_de_axiomas_fora_do_padrão, nomes)"""
    nomes = re.findall(r'^\s*(?:@\[[^\]]*\]\s*)?(?:theorem|lemma)\s+([A-Za-z_][\w.\']*)', re.sub(r'--.*', '', codigo), re.M)
    if not nomes:
        return [], []
    extra = '\n' + '\n'.join('#print axioms %s' % n for n in nomes) + '\n'
    r = wlean.verifica(codigo + extra, tempo=300)
    fora = set()
    for m in re.finditer(r'depends on axioms: \[([^\]]*)\]', r.get('bruto', '')):
        for a in [x.strip() for x in m.group(1).split(',') if x.strip()]:
            if a not in _AXIOMAS_OK:
                fora.add(a)
    return sorted(fora), nomes


# ====================================================================== trabalhos em segundo plano
_JOBS = {}
_LOCK = threading.Lock()


def _novo_job(modo):
    jid = 'j%d' % int(time.time() * 1000)
    with _LOCK:
        for k in [k for k, v in _JOBS.items() if v['fim'] and time.time() - v['fim'] > 3600]:
            del _JOBS[k]
        _JOBS[jid] = {'id': jid, 'modo': modo, 'estado': 'rodando', 'passos': [], 'atual': 'começando…', 'resultado': None, 'cancelar': False, 'inicio': time.time(), 'fim': 0, 'erro': ''}
    return _JOBS[jid]


def _passo(job, titulo, **kw):
    job['passos'].append(dict({'titulo': titulo, 't': round(time.time() - job['inicio'], 1)}, **kw))
    job['atual'] = titulo


def _fecha(job, estado, **kw):
    job.update(kw)
    job['estado'] = estado
    job['fim'] = time.time()


def _tenta_sorries(codigo, job):
    """troca cada `sorry` restante pela primeira tática automática que fecha a meta (o Lean confere)"""
    for _ in range(6):
        pos = wlean._posicoes_sorry(codigo)
        if not pos or job['cancelar']:
            break
        _passo(job, 'Testando táticas automáticas no sorry restante…')
        r = wlean.tenta_fechar(codigo, 0)
        if not r.get('ok') or not r.get('fecharam'):
            break
        cand = next(c for c in r['candidatas'] if c.get('ok'))
        tat = cand.get('dica') or cand['tatica']
        ini = pos[0]
        codigo = codigo[:ini] + tat + codigo[ini + 5:]
        _passo(job, 'Uma tática automática fechou um sorry: %s' % tat)
    return codigo


def _roda_provar(job, cfg, codigo, instrucao):
    sistema = _sistema('provar')
    msg = [{'role': 'user', 'content': 'Complete a prova deste arquivo Lean.\n%s\n```lean\n%s\n```' % (('Instruções extras: ' + instrucao) if instrucao else '', codigo.strip())}]
    atual = codigo
    for k in range(1, int(cfg['max_iter']) + 1):
        if job['cancelar']:
            return _fecha(job, 'cancelado')
        _passo(job, 'Tentativa %d de %d: pedindo a prova ao modelo (%s)…' % (k, cfg['max_iter'], cfg['modelo']))
        try:
            resp = chama(cfg, sistema, msg)
        except ErroIA as e:
            return _fecha(job, 'falhou', erro=str(e))
        atual = extrai_codigo(resp)
        msg.append({'role': 'assistant', 'content': resp})
        if checa_trapaca(atual):
            _passo(job, 'O modelo usou algo proibido (axioma/admit/native_decide): recusado.', codigo=atual)
            msg.append({'role': 'user', 'content': 'Isso não vale: não use axiom, admit, native_decide nem unsafe. Refaça a prova de verdade.'})
            continue
        mudanca = mudou_enunciado(codigo, atual)
        if mudanca:
            _passo(job, 'Recusado: %s.' % mudanca, codigo=atual)
            msg.append({'role': 'user', 'content': 'Isso não vale: %s. Devolva o arquivo com os enunciados e as definições EXATAMENTE como eram e escreva só a prova.' % mudanca})
            atual = codigo
            continue
        _passo(job, 'Conferindo no Lean…', codigo=atual)
        r = wlean.verifica(atual, tempo=600)
        if not r.get('ok'):
            return _fecha(job, 'falhou', erro=r.get('erro', 'O Lean não rodou.'))
        if cfg.get('taticas') and r['erros'] == 0 and r['sorries'] > 0:
            atual = _tenta_sorries(atual, job)
            r = wlean.verifica(atual, tempo=600)
        if r.get('verificado'):
            fora, nomes = axiomas_usados(atual)
            if fora:
                _passo(job, 'Recusado: a prova usa axiomas fora do padrão (%s).' % ', '.join(fora), codigo=atual)
                msg.append({'role': 'user', 'content': 'A prova usa axiomas extras (%s). Refaça sem eles.' % ', '.join(fora)})
                continue
            _passo(job, '✓ Verificado pelo Lean (sem erros, sem sorry, só axiomas padrão).', codigo=atual, itens=r['itens'])
            return _fecha(job, 'ok', resultado={'codigo': atual, 'verificado': True, 'tentativas': k})
        _passo(job, 'O Lean encontrou %d erro(s)%s.' % (r['erros'], ' e %d sorry' % r['sorries'] if r['sorries'] else ''), codigo=atual, itens=r['itens'][:8])
        msg.append({'role': 'user', 'content': 'O Lean respondeu:\n%s\n\nCorrija e devolva o arquivo completo de novo.' % (_itens_txt(r['itens']) or r.get('bruto', '')[:1500])})
    _fecha(job, 'nao_provou', resultado={'codigo': atual, 'verificado': False, 'tentativas': int(cfg['max_iter'])})


def _roda_formalizar(job, cfg, texto, instrucao):
    sistema = _sistema('formalizar')
    msg = [{'role': 'user', 'content': 'Formalize em Lean 4 este enunciado:\n\n%s\n%s' % (texto.strip(), ('\nInstruções extras: ' + instrucao) if instrucao else '')}]
    for k in range(1, 4):
        if job['cancelar']:
            return _fecha(job, 'cancelado')
        _passo(job, 'Formalizando (tentativa %d)…' % k)
        try:
            resp = chama(cfg, sistema, msg)
        except ErroIA as e:
            return _fecha(job, 'falhou', erro=str(e))
        cod = extrai_codigo(resp)
        msg.append({'role': 'assistant', 'content': resp})
        _passo(job, 'Conferindo se o enunciado compila…', codigo=cod)
        r = wlean.verifica(cod, tempo=600)
        if not r.get('ok'):
            return _fecha(job, 'falhou', erro=r.get('erro', ''))
        if r['erros'] == 0:
            _passo(job, '✓ O enunciado compila (as provas ficam com sorry).', codigo=cod)
            return _fecha(job, 'ok', resultado={'codigo': cod, 'verificado': False, 'tentativas': k, 'nota': 'Confira se o enunciado em Lean diz o mesmo que o texto: o Lean só garante que compila.'})
        msg.append({'role': 'user', 'content': 'O Lean respondeu:\n%s\n\nCorrija o enunciado.' % _itens_txt(r['itens'])})
    _fecha(job, 'nao_provou', resultado={'codigo': cod, 'verificado': False, 'tentativas': 3, 'nota': 'Não consegui um enunciado que compile em 3 tentativas.'})


def _roda_explicar(job, cfg, codigo):
    _passo(job, 'Rodando o Lean para ver os erros…')
    r = wlean.verifica(codigo, tempo=600)
    if not r.get('ok'):
        return _fecha(job, 'falhou', erro=r.get('erro', ''))
    if not r['itens']:
        return _fecha(job, 'ok', resultado={'texto': 'O Lean não apontou erros nem avisos neste código.'})
    _passo(job, 'Pedindo a explicação ao modelo…')
    try:
        t = chama(cfg, _sistema('explicar'), [{'role': 'user', 'content': 'Código:\n```lean\n%s\n```\n\nMensagens do Lean:\n%s' % (codigo.strip(), _itens_txt(r['itens'], 12))}])
    except ErroIA as e:
        return _fecha(job, 'falhou', erro=str(e))
    _fecha(job, 'ok', resultado={'texto': t})


def inicia(modo, codigo='', texto='', instrucao='', hibrido_ligado=False, contexto=''):
    cfg = le_config(com_chave=True)
    if modo not in ('provar', 'formalizar', 'explicar'):
        return {'ok': False, 'erro': 'Modo desconhecido.'}
    if modo == 'provar' and not wlean._posicoes_sorry(codigo) and not codigo.strip():
        return {'ok': False, 'erro': 'Escreva (ou abra) o código Lean com o enunciado e um `sorry` no lugar da prova.'}
    if modo == 'formalizar' and not texto.strip():
        return {'ok': False, 'erro': 'Cole o enunciado em LaTeX ou em português.'}
    if modo in ('provar', 'explicar') and not codigo.strip():
        return {'ok': False, 'erro': 'Escreva o código Lean primeiro.'}
    if hibrido_ligado and modo == 'formalizar' and not instrucao.strip():
        import hibrido          # (com instrução extra a pessoa quer a IA)
        a = hibrido.analisa(texto, contexto=contexto)
        if a['dispensa']:
            job = _novo_job(modo)
            _passo(job, 'Conta pura: resolvido só com o SymPy (sem IA e sem Lean).')
            _fecha(job, 'ok', resultado={'texto': a['relatorio'], 'sympy': True, 'decisao': a['decisao']})
            return {'ok': True, 'id': job['id']}
    if not wlean.estado().get('instalado'):
        return {'ok': False, 'erro': 'O Lean ainda não está instalado (WLean › Instalação).'}
    job = _novo_job(modo)
    alvo = {'provar': lambda: _roda_provar(job, cfg, codigo, instrucao), 'formalizar': lambda: _roda_formalizar(job, cfg, texto, instrucao), 'explicar': lambda: _roda_explicar(job, cfg, codigo)}[modo]

    def corre():
        try:
            alvo()
        except Exception as e:  # noqa: BLE001
            _fecha(job, 'falhou', erro='%s: %s' % (type(e).__name__, e))
    threading.Thread(target=corre, daemon=True).start()
    return {'ok': True, 'id': job['id']}


def status(jid):
    j = _JOBS.get(jid)
    if not j:
        return {'ok': False, 'erro': 'Trabalho não encontrado (o servidor reiniciou?).'}
    return {'ok': True, 'id': jid, 'modo': j['modo'], 'estado': j['estado'], 'atual': j['atual'], 'passos': j['passos'], 'resultado': j['resultado'], 'erro': j['erro'],
            'segundos': int((j['fim'] or time.time()) - j['inicio'])}


def cancela(jid):
    j = _JOBS.get(jid)
    if j and j['estado'] == 'rodando':
        j['cancelar'] = True
        j['atual'] = 'cancelando (termina o passo atual)…'
    return {'ok': True}


# ====================================================================== rotas
def trata(acao, b):
    if acao == 'ia-config':
        if b.get('salvar'):
            try:
                return {'ok': True, 'config': salva_config(b['salvar']), 'presets': PRESETS}
            except ErroIA as e:
                return {'ok': False, 'erro': str(e)}
        return {'ok': True, 'config': le_config(), 'presets': PRESETS}
    if acao == 'ia-testar':
        return testa(_CONFIG.completa(b.get('config')))          # a chave é a do endereço que está na tela
    if acao == 'ia-modelos':
        try:
            return {'ok': True, 'modelos': lista_modelos(_CONFIG.completa(b.get('config')))}
        except ErroIA as e:
            return {'ok': False, 'erro': str(e)}
    if acao == 'ia-iniciar':
        return inicia(b.get('modo') or 'provar', b.get('codigo') or '', b.get('texto') or '', b.get('instrucao') or '', bool(b.get('hibrido')), b.get('contexto') or '')
    if acao == 'ia-status':
        return status(b.get('id') or '')
    if acao == 'ia-cancelar':
        return cancela(b.get('id') or '')
    return None
