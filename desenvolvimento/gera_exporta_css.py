"""Gera app/web/exporta.css (estilo da folha para o HTML exportado) a partir do trecho "folha" de estilo.css."""
from pathlib import Path

web = Path(__file__).resolve().parent.parent / 'app' / 'web'
s = (web / 'estilo.css').read_text(encoding='utf-8')
a = s.index('/* ---- folha (cópia do PDF) */')
b = s.index('/* ---- edição de bloco */')
folha = s[a:b]
cab = (':root{--bg:#f5f4f0;--card:#fff;--ink:#1d1f24;--muted:#5b6070;--line:#dedbd1;--chip:#eeece4;--soft:#faf9f5;--accent:#2b4c9b;'
       '--shadow:0 1px 2px rgba(0,0,0,.05),0 8px 24px rgba(0,0,0,.08);--papel:#fff;--papel-ink:#111;--zoom:1;'
       '--out:#7c6f9b;--out-bg:#ece8f5;--out-ink:#4a3f6b;color-scheme:light}\n'
       '*{box-sizing:border-box}\n'
       'html,body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 "Segoe UI",system-ui,sans-serif}\n'
       'body{padding:24px 12px}\n')
extra = ('\n/* exportação: só leitura */\n'
         '.bl{cursor:default}.bl:hover{background:none}.mj,.mdisp{cursor:default}.mj:hover{background:none;outline:0}\n'
         '.papel.colorir .bl.k-enunciado{border-left:4px solid var(--cor);background:color-mix(in srgb,var(--cor) 9%,transparent);padding-left:12px;border-radius:0 6px 6px 0}\n'
         '@media print{body{background:#fff;padding:0}.papel{box-shadow:none;border:0;width:100%;padding:0}}\n')
(web / 'exporta.css').write_text(cab + folha + extra, encoding='utf-8')
print('exporta.css', len(cab + folha + extra), 'bytes')
