import json, random, time, urllib.request


def post(caminho, corpo, timeout=300):
    t0 = time.time()
    req = urllib.request.Request('http://127.0.0.1:8847' + caminho, data=json.dumps(corpo).encode('utf-8'), headers={'Content-Type': 'application/json'})
    r = json.loads(urllib.request.urlopen(req, timeout=timeout).read().decode('utf-8'))
    return time.time() - t0, r


def tikz(n):
    r = random.Random(1)
    L = [r'\begin{tikzpicture}']
    for i in range(n):
        x, y = r.uniform(0, 14), r.uniform(0, 9)
        L.append(r'\draw[blue, thick] (%.2f,%.2f) rectangle ++(0.6,0.4);' % (x, y) if i % 3 else r'\node[draw, circle] at (%.2f,%.2f) {$x_{%d}$};' % (x, y, i))
        if i % 5 == 0:
            L.append(r'\draw[->] (%.2f,%.2f) -- (%.2f,%.2f);' % (x, y, r.uniform(0, 14), r.uniform(0, 9)))
    L.append(r'\end{tikzpicture}')
    return '\n'.join(L)


if __name__ == "__main__":
  for n in (10, 100, 400, 1500):
      a, r1 = post('/api/tikz/compilar', {'codigo': tikz(n), 'preambulo': '', 'dpi': 160})
      b, r2 = post('/api/tikz/compilar', {'codigo': tikz(n), 'preambulo': '', 'dpi': 160})
      print(f'TikZ {n:5d} elementos: 1ª {a:5.1f} s · 2ª {b:5.1f} s · ok={r1.get("ok")}', flush=True)
