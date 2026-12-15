# -*- coding: utf-8 -*-
"""Guarda do servidor local: só a própria página do programa manda nele.

O servidor escuta apenas em 127.0.0.1, mas o NAVEGADOR da pessoa está no mesmo computador: sem esta guarda, um site
qualquer aberto nele poderia mandar pedidos para cá (salvar, apagar, compilar, mudar configuração), mesmo sem ler a resposta.

Regras
  1. Host tem de ser o endereço local com a porta do servidor (barra o "DNS rebinding", que também permitiria LER respostas).
  2. Pedidos que agem (POST, PUT, DELETE…) e qualquer pedido a /api/: se vierem de um navegador, têm de vir da própria página
     (Origin igual ao endereço local e Sec-Fetch-Site "same-origin" ou "none").
  3. Arquivos estáticos por GET continuam livres (o TexAnalyst, em outra porta, carrega um script do WTeX).
Programas locais (abertura, segunda janela, renderizadores) não mandam Origin nem Sec-Fetch-Site e continuam funcionando.
Isto não protege contra outro PROGRAMA instalado no computador: esse já pode fazer o que quiser com os arquivos da pessoa.
Usado pelo WTeX e copiado no TexAnalyst (app/guarda_local.py)."""


def _locais(porta):
    return {'127.0.0.1:%d' % porta, 'localhost:%d' % porta, '[::1]:%d' % porta}


def motivo_da_recusa(metodo, caminho, cabecalhos, porta):
    """'' = pode passar; senão o motivo (para o registro e a resposta 403). caminho já sem a consulta e decodificado."""
    locais = _locais(porta)
    if (cabecalhos.get('Host') or '').strip().lower() not in locais:
        return 'endereço (Host) estranho'
    if metodo in ('GET', 'HEAD') and not (caminho.startswith('/api/') or caminho == '/api'):
        return ''
    origem = cabecalhos.get('Origin')
    if origem is not None and origem.strip().lower() not in {'http://' + h for h in locais}:
        return 'pedido de outra origem'
    if (cabecalhos.get('Sec-Fetch-Site') or 'same-origin').strip().lower() not in ('same-origin', 'none'):
        return 'pedido de outro site'
    return ''


def recusa(h, metodo, caminho):
    """para um BaseHTTPRequestHandler: se o pedido não pode passar, responde 403 e devolve True"""
    motivo = motivo_da_recusa(metodo, caminho, h.headers, h.server.server_address[1])
    if not motivo:
        return False
    print('[guarda] recusado: %s %s (%s)' % (metodo, caminho[:120], motivo), flush=True)
    try:          # lê o corpo antes de responder: no Windows, fechar com dados por ler faz o cliente ver "conexão reiniciada"
        resta = min(int(h.headers.get('Content-Length') or 0), 8_000_000)
        while resta > 0:
            pedaco = h.rfile.read(min(resta, 65536))
            if not pedaco:
                break
            resta -= len(pedaco)
    except (OSError, ValueError):
        pass
    h._resp(403, {'ok': False, 'erro': 'Pedido recusado: não veio da página do programa (%s).' % motivo})
    return True
