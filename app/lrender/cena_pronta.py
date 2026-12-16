"""Gera uma cena Manim pronta (cenas_manim.py) no formato do projeto e guarda o vídeo em midia/ do projeto.
Uso: python -m lrender.cena_pronta --nome projeto --cena pitagoras --params '{...}' --fator 0.667"""
import argparse
import glob
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

from . import projeto


def principal():
    ap = argparse.ArgumentParser()
    ap.add_argument('--nome', required=True)
    ap.add_argument('--cena', required=True)
    ap.add_argument('--params', default='{}')
    ap.add_argument('--fator', type=float, default=0.667)
    a = ap.parse_args()
    proj = projeto.carregar(a.nome)
    W, H = int(round(proj['largura'] * a.fator / 2) * 2), int(round(proj['altura'] * a.fator / 2) * 2)
    fps = int(proj.get('fps') or 30)
    classes = {'pitagoras': 'Pitagoras', 'linear': 'TransformacaoLinear', 'seno': 'SenoNoCirculo', 'taylor': 'Taylor', 'superficie': 'Superficie', 'revolucao': 'SolidoDeRevolucao'}
    if a.cena not in classes:
        raise SystemExit('cena desconhecida: ' + a.cena)
    params = json.loads(a.params)
    params['fundo'] = proj.get('fundo') or '#0b0f1a'
    params['cena'] = a.cena
    media = projeto.dentro(a.nome, 'manim/media')
    media.mkdir(parents=True, exist_ok=True)
    marca = 'cena_%s_%s' % (a.cena, time.strftime('%Y%m%d_%H%M%S'))
    script = Path(__file__).with_name('cenas_manim.py')
    cmd = [sys.executable, '-m', 'manim', 'render', '-r', '%d,%d' % (W, H), '--fps', str(fps), '--media_dir', str(media), '--disable_caching', '-o', marca, str(script), classes[a.cena]]
    env = dict(os.environ, PYTHONUTF8='1', PYTHONIOENCODING='utf-8', LR_CENA=json.dumps(params), PYTHONDONTWRITEBYTECODE='1')
    print('PROGRESSO 0.05', flush=True)
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', env=env)
    achados = glob.glob(str(media / 'videos' / '**' / (marca + '.mp4')), recursive=True)
    if r.returncode != 0 or not achados:
        print((r.stdout or '')[-3000:])
        print((r.stderr or '')[-5000:])
        raise SystemExit(2)
    destino = projeto.dentro(a.nome, 'midia/%s.mp4' % marca)
    destino.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(achados[0], destino)
    print('PROGRESSO 1', flush=True)
    print('ARQUIVO ' + str(destino), flush=True)


if __name__ == '__main__':
    principal()
