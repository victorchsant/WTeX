# -*- coding: utf-8 -*-
"""Monta programas Python independentes (pygame ou matplotlib) a partir de dados do Wgeometry (.wsim, .wfun, .w3d).
O programa gerado = comentário de cabeçalho + DADOS (JSON) + avaliador de expressões + núcleo + interface; roda sozinho em qualquer Python com pygame/numpy/matplotlib."""
import json
from pathlib import Path

AQUI = Path(__file__).resolve().parent
PECAS = {'wsim': {'pygame': ['expr_rt', 'sim_core', 'sim_pygame'], 'mpl': ['expr_rt', 'sim_core', 'sim_mpl']},
         'wfun': {'pygame': ['expr_rt', 'fun_pygame']}, 'w3d': {'pygame': ['expr_rt', 'w3d_pygame']}}


def gera(tipo, alvo, dados, nome=''):
    if tipo not in PECAS or alvo not in PECAS[tipo]:
        raise ValueError('combinação não suportada: %s → %s' % (tipo, alvo))
    d = dados if isinstance(dados, dict) else json.loads(dados)
    if nome and not d.get('nome'):
        d['nome'] = nome
    cab = '# wgeo: %s\n# Gerado pelo WTeX / Wgeometry (%s → %s). Pode editar à vontade; os dados da simulação estão na variável D.\n' % ('pygame' if alvo == 'pygame' else 'matplotlib', tipo, alvo)
    cab += ('# Permissão adicional (GNU AGPL v3, seção 7): o que o WTeX copia para este arquivo pode ser usado, modificado e\n'
            '# distribuído por quem o gerou sob quaisquer termos (ver LICENSE-EXCEPTION.md do WTeX).\n')
    corpo = [cab, 'import json\n', "D = json.loads(r'''%s''')\n" % json.dumps(d, ensure_ascii=False, indent=1).replace("'''", "' ' '")]
    for p in PECAS[tipo][alvo]:
        txt = (AQUI / (p + '.py')).read_text(encoding='utf-8')
        corpo.append('\n# ' + '-' * 70 + '\n' + txt)
    return ''.join(corpo)
