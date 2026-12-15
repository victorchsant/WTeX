// node testes/teste_ajuda.js — a Ajuda não pode ter link nem figura quebrados, e o número da versão fica num lugar só (app/sobre.json)
const fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..'), web = path.join(raiz, 'app', 'web'), ajuda = path.join(web, 'ajuda'), img = path.join(ajuda, 'img');
let falhas = 0, vistos = 0;
const ok = (cond, msg) => { vistos++; if (!cond) { falhas++; console.log('FALHOU:', msg); } };

const js = fs.readFileSync(path.join(web, 'ajuda.js'), 'utf8');
const lista = js.slice(js.indexOf('const ASSUNTOS'), js.indexOf('];', js.indexOf('const ASSUNTOS')));
const assuntos = [...lista.matchAll(/\['([a-z-]+)',/g)].map(m => m[1]);
ok(assuntos.length >= 10, 'não consegui ler a lista de assuntos em ajuda.js');
const textos = assuntos.filter(a => a !== 'atalhos');          // a página de atalhos é montada pelo programa
for (const a of textos) ok(fs.existsSync(path.join(ajuda, a + '.md')), `assunto sem texto: ${a}.md`);
for (const f of fs.readdirSync(ajuda).filter(f => f.endsWith('.md'))) ok(assuntos.includes(f.slice(0, -3)), `texto que não aparece na lista de assuntos: ${f}`);

const usadas = new Set();
const arquivos = fs.readdirSync(ajuda).filter(f => f.endsWith('.md')).map(f => path.join(ajuda, f));
for (const arq of arquivos) {
  const nome = path.basename(arq), t = fs.readFileSync(arq, 'utf8').replace(/\r/g, '');
  t.split('\n').forEach((linha, i) => {
    const onde = `${nome}:${i + 1}`;
    if (/!\[/.test(linha)) {          // figura: só no formato que o programa desenha (linha inteira, pasta img, png ou gif)
      const m = /^!\[([^\]]*)\]\(img\/([a-z0-9-]+)\.(png|gif)\)\s*$/.exec(linha);
      ok(m, `${onde}: figura num formato que a Ajuda não desenha: ${linha}`);
      if (!m) return;
      ok(m[1].trim(), `${onde}: figura sem legenda`);
      const precisa = m[3] === 'gif' ? [m[2] + '.gif', m[2] + '.png'] : [m[2] + '.png'];          // o GIF aparece parado: precisa da capa
      for (const p of precisa) { ok(fs.existsSync(path.join(img, p)), `${onde}: falta a imagem img/${p}`); usadas.add(p); }
      return;
    }
    for (const m of linha.matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g)) {
      const url = m[1];
      if (url.startsWith('#')) ok(assuntos.includes(url.slice(1)), `${onde}: link para um assunto que não existe: ${url}`);
      else ok(/^https:\/\//.test(url), `${onde}: link que a Ajuda mostra como texto comum: ${url}`);
    }
  });
}
for (const f of fs.readdirSync(img)) ok(usadas.has(f), `imagem que nenhum texto usa: img/${f}`);

/* versão num lugar só */
const sobre = JSON.parse(fs.readFileSync(path.join(raiz, 'app', 'sobre.json'), 'utf8'));
ok(/^\d+\.\d+/.test(sobre.versao), 'app/sobre.json sem número de versão');
for (const rel of ['app/servidor.py', 'app/atualizacao.py', 'app/web/ajuda.js', 'app/web/index.html', 'empacotamento/windows/wtex.iss', 'empacotamento/windows/gera_instalador.py']) {
  const p = path.join(raiz, rel); if (!fs.existsSync(p)) continue;
  ok(!/server_version\s*=\s*['"]WTeX\/\d|#define\s+\w*Vers\w*\s+"\d|^\s*AppVersion\s*=\s*\d|versao['"]?\s*[:=]\s*['"]\d+\.\d/m.test(fs.readFileSync(p, 'utf8')), `número de versão repetido em ${rel}`);
}
console.log(falhas ? `ajuda: ${falhas} falha(s) em ${vistos} verificações` : `ajuda: tudo ok (${vistos} verificações, ${textos.length} textos, ${usadas.size} imagens)`);
process.exit(falhas ? 1 : 0);
