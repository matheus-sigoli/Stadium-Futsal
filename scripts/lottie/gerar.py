"""Gera as animações Lottie do site (assets/lottie/*.json).

    python3 scripts/lottie/gerar.py

Cores exatas do escudo: amarelo #FFEB00 e preto #000. Sem efeitos (brilho,
gradiente, sombra): só forma, escala, posição e traço — o idioma do escudo.
"""
import json, math, os

AMARELO = [1, 235 / 255, 0, 1]
PRETO = [0, 0, 0, 1]
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'lottie')

# Curvas por comportamento: entrada forte (sai rápido, assenta devagar),
# saída (acelera) e mola (ultrapassa e volta).
ENTRA = ({'x': [0.16], 'y': [1]}, {'x': [0.3], 'y': [0]})
SAI = ({'x': [0.7], 'y': [1]}, {'x': [0.6], 'y': [0]})
SUAVE = ({'x': [0.45], 'y': [1]}, {'x': [0.55], 'y': [0]})


def kf(pares, curva=ENTRA):
    """pares: [(frame, valor), ...] → propriedade animada."""
    k = []
    for i, (t, v) in enumerate(pares):
        v = v if isinstance(v, list) else [v]
        item = {'t': t, 's': v}
        if i < len(pares) - 1:
            item['i'], item['o'] = curva
        k.append(item)
    return {'a': 1, 'k': k}


def fixo(v):
    return {'a': 0, 'k': v}


def ks(pos=(0, 0), anc=(0, 0), esc=100, rot=0, op=100):
    to = lambda v: v if isinstance(v, dict) else fixo(list(v) if isinstance(v, tuple) else v)
    return {
        'o': op if isinstance(op, dict) else fixo(op),
        'r': rot if isinstance(rot, dict) else fixo(rot),
        'p': to(pos), 'a': to(anc),
        's': esc if isinstance(esc, dict) else fixo([esc, esc, 100]),
    }


def caminho(pontos, fechado=True, curvas=None):
    """pontos: [(x,y)], curvas opcionais: [(in, out)] relativos."""
    n = len(pontos)
    i = [c[0] for c in curvas] if curvas else [[0, 0]] * n
    o = [c[1] for c in curvas] if curvas else [[0, 0]] * n
    return {'ty': 'sh', 'ks': fixo({'c': fechado, 'v': [list(p) for p in pontos], 'i': [list(x) for x in i], 'o': [list(x) for x in o]})}


def svg_path(d):
    """Converte um path simples (M, C, L, Z absolutos) em forma Lottie."""
    import re
    tok = re.findall(r'[MLCZ]|-?\d+(?:\.\d+)?', d)
    v, ii, oo = [], [], []
    k = 0
    cur = None
    while k < len(tok):
        c = tok[k]; k += 1
        if c == 'M':
            cur = (float(tok[k]), float(tok[k + 1])); k += 2
            v.append(cur); ii.append([0, 0]); oo.append([0, 0])
        elif c == 'L':
            cur = (float(tok[k]), float(tok[k + 1])); k += 2
            v.append(cur); ii.append([0, 0]); oo.append([0, 0])
        elif c == 'C':
            c1 = (float(tok[k]), float(tok[k + 1])); c2 = (float(tok[k + 2]), float(tok[k + 3])); p = (float(tok[k + 4]), float(tok[k + 5])); k += 6
            oo[-1] = [c1[0] - cur[0], c1[1] - cur[1]]
            v.append(p); ii.append([c2[0] - p[0], c2[1] - p[1]]); oo.append([0, 0]); cur = p
        elif c == 'Z':
            pass
    # o último ponto repete o primeiro: funde
    if len(v) > 1 and abs(v[-1][0] - v[0][0]) < .5 and abs(v[-1][1] - v[0][1]) < .5:
        ii[0] = ii[-1]; v.pop(); ii.pop(); oo.pop()
    return {'ty': 'sh', 'ks': fixo({'c': True, 'v': [list(p) for p in v], 'i': ii, 'o': oo})}


def preench(cor):
    return {'ty': 'fl', 'c': fixo(cor), 'o': fixo(100), 'r': 1}


def traco(cor, larg, fim='round'):
    return {'ty': 'st', 'c': fixo(cor), 'o': fixo(100), 'w': fixo(larg), 'lc': 2 if fim == 'round' else 1, 'lj': 2 if fim == 'round' else 1}


def trim(ini, fim):
    return {'ty': 'tm', 's': ini if isinstance(ini, dict) else fixo(ini), 'e': fim if isinstance(fim, dict) else fixo(fim), 'o': fixo(0), 'm': 1}


def grupo(*itens, tr=None):
    t = {'ty': 'tr', 'p': fixo([0, 0]), 'a': fixo([0, 0]), 's': fixo([100, 100]), 'r': fixo(0), 'o': fixo(100)}
    if tr:
        t.update(tr)
    return {'ty': 'gr', 'it': list(itens) + [t]}


def elipse(cx, cy, w, h=None):
    return {'ty': 'el', 'p': fixo([cx, cy]), 's': fixo([w, h or w])}


def camada(nome, formas, transf, ip=0, op=999, ind=1):
    return {'ddd': 0, 'ind': ind, 'ty': 4, 'nm': nome, 'sr': 1, 'ks': transf, 'ao': 0, 'shapes': formas, 'ip': ip, 'op': op, 'st': 0, 'bm': 0}


def cena(nome, w, h, op, camadas, fr=30):
    for i, c in enumerate(camadas, 1):
        c['ind'] = i
        c['op'] = op
    return {'v': '5.12.0', 'fr': fr, 'ip': 0, 'op': op, 'w': w, 'h': h, 'nm': nome, 'ddd': 0, 'assets': [], 'layers': camadas}


def salvar(nome, dados):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, nome + '.json'), 'w') as f:
        json.dump(dados, f, separators=(',', ':'))
    print(nome, os.path.getsize(os.path.join(OUT, nome + '.json')), 'bytes')


# ---------------------------------------------------------------- escudo
# Coordenadas no espaço do Logo.png (1080 × 1080).
ESCUDO = 'M175 8 C230 60 300 75 360 72 C440 70 500 45 540 10 C580 45 640 70 720 72 C780 75 850 60 905 8 C1010 140 1075 300 1072 460 C1065 760 800 980 540 1075 C280 980 15 760 8 460 C5 300 70 140 175 8 Z'
MIOLO = 'M78 255 L1000 255 C1040 380 1040 500 1030 560 C990 800 780 960 540 1040 C300 960 90 800 50 560 C40 500 40 380 78 255 Z'
RAIO_E = [(150, 368), (600, 292), (382, 372), (597, 466)]
RAIO_D = [(478, 372), (930, 450), (483, 548), (698, 453)]


def logo_intro():
    op = 54
    centro = (540, 560)
    contorno = camada('escudo', [grupo(svg_path(ESCUDO), preench(PRETO))],
                      ks(pos=centro, anc=centro, esc=kf([(0, [62, 62, 100]), (16, [103, 103, 100]), (24, [100, 100, 100])], ENTRA), op=kf([(0, 0), (6, 100)], SUAVE)))
    miolo = camada('miolo', [grupo(svg_path(MIOLO), preench(AMARELO))],
                   ks(pos=(540, 650), anc=(540, 650), esc=kf([(8, [0, 0, 100]), (24, [100, 100, 100])], ENTRA)))
    raio_e = camada('raio esquerdo', [grupo(caminho(RAIO_E), preench(PRETO))],
                    ks(pos=kf([(20, [-320, 0]), (32, [0, 0])], ENTRA), esc=kf([(32, [100, 100, 100]), (36, [104, 104, 100]), (42, [100, 100, 100])], SUAVE), anc=(0, 0)))
    raio_d = camada('raio direito', [grupo(caminho(RAIO_D), preench(PRETO))],
                    ks(pos=kf([(24, [320, 0]), (36, [0, 0])], ENTRA), anc=(0, 0)))
    for c, ip in ((raio_e, 20), (raio_d, 24)):
        c['ip'] = ip
    # ordem: primeira camada fica por cima
    camadas = [raio_d, raio_e, miolo, contorno]
    d = cena('Stadium escudo', 1080, 1080, op, camadas)
    for c, ip in ((camadas[0], 24), (camadas[1], 20), (camadas[2], 8)):
        c['ip'] = ip
    return d


# ---------------------------------------------------------------- bola
def pentagono(cx, cy, r, rot=-90):
    return [(cx + r * math.cos(math.radians(rot + 72 * i)), cy + r * math.sin(math.radians(rot + 72 * i))) for i in range(5)]


def loader_bola():
    op = 36
    gomos = [grupo(caminho(pentagono(0, 0, 13)), preench(PRETO))]
    for i in range(5):  # costuras saindo de cada vértice
        a = math.radians(-90 + 72 * i)
        gomos.append(grupo(caminho([(13 * math.cos(a), 13 * math.sin(a)), (30 * math.cos(a), 30 * math.sin(a))], fechado=False), traco(PRETO, 5)))
    corpo = grupo(*gomos, elipse(0, 0, 76), preench(AMARELO))
    quique = [(0, [100, 54]), (14, [100, 138]), (18, [100, 140]), (22, [100, 138]), (36, [100, 54])]
    # sobe e desce com curvas de gravidade: desacelera no alto, acelera na queda
    pos = {'a': 1, 'k': [
        {'t': 0, 's': [100, 54], 'o': {'x': [0.55], 'y': [0]}, 'i': {'x': [0.9], 'y': [1]}},
        {'t': 16, 's': [100, 140], 'o': {'x': [0.1], 'y': [0]}, 'i': {'x': [0.45], 'y': [1]}},
        {'t': 20, 's': [100, 140], 'o': {'x': [0.1], 'y': [0]}, 'i': {'x': [0.45], 'y': [1]}},
        {'t': 36, 's': [100, 54]}]}
    pos['k'][0]['o'], pos['k'][0]['i'] = {'x': [0.33], 'y': [0]}, {'x': [0.67], 'y': [1]}
    pos['k'][2]['o'], pos['k'][2]['i'] = {'x': [0.33], 'y': [0]}, {'x': [0.67], 'y': [1]}
    esc = {'a': 1, 'k': [
        {'t': 0, 's': [100, 100, 100], 'o': {'x': [0.4], 'y': [0]}, 'i': {'x': [0.6], 'y': [1]}},
        {'t': 15, 's': [100, 100, 100], 'o': {'x': [0.4], 'y': [0]}, 'i': {'x': [0.6], 'y': [1]}},
        {'t': 18, 's': [116, 84, 100], 'o': {'x': [0.4], 'y': [0]}, 'i': {'x': [0.6], 'y': [1]}},
        {'t': 21, 's': [100, 100, 100]}]}
    bola = camada('bola', [corpo], {'o': fixo(100), 'r': kf([(0, 0), (36, 360)], ({'x': [1], 'y': [1]}, {'x': [0], 'y': [0]})), 'p': pos, 'a': fixo([0, 38]), 's': esc})
    bola['ks']['a'] = fixo([0, 0])
    sombra = camada('sombra', [grupo(elipse(0, 0, 70, 12), preench([1, 235 / 255, 0, 1]))],
                    {'o': kf([(0, 20), (17, 55), (36, 20)], SUAVE), 'r': fixo(0), 'p': fixo([100, 184]), 'a': fixo([0, 0]), 's': kf([(0, [50, 50, 100]), (17, [100, 100, 100]), (36, [50, 50, 100])], SUAVE)})
    return cena('Bola quicando', 200, 200, op, [bola, sombra])


# ---------------------------------------------------------------- gol
def gol():
    op = 54
    # trave (vista de frente) em amarelo, rede em amarelo mais fino
    trave = grupo(caminho([(40, 190), (40, 60), (200, 60), (200, 190)], fechado=False), traco(AMARELO, 12, 'square'))
    linhas = []
    for x in range(64, 200, 24):
        linhas.append(caminho([(x, 66), (x, 186)], fechado=False))
    for y in range(84, 190, 24):
        linhas.append(caminho([(46, y), (194, y)], fechado=False))
    rede = camada('rede', [grupo(*linhas, traco([1, 1, 1, 1], 3))],
                  ks(pos=(120, 125), anc=(120, 125), esc=kf([(18, [100, 100, 100]), (24, [108, 112, 100]), (34, [100, 100, 100])], SUAVE), op=fixo(55)))
    trave_c = camada('trave', [trave], ks())
    # bola: arco do canto até o meio do gol, encolhendo (profundidade)
    gomos = [grupo(caminho(pentagono(0, 0, 8)), preench(PRETO)), elipse(0, 0, 40), preench(AMARELO)]
    caminho_bola = {'a': 1, 'k': [
        {'t': 0, 's': [10, 250], 'o': {'x': [0.2], 'y': [0]}, 'i': {'x': [0.3], 'y': [1]}, 'to': [40, -120], 'ti': [-30, -10]},
        {'t': 18, 's': [134, 118]}]}
    bola = camada('bola', [grupo(*gomos)], {'o': fixo(100), 'r': kf([(0, 0), (18, 300)], ENTRA), 'p': caminho_bola, 'a': fixo([0, 0]),
                                             's': kf([(0, [150, 150, 100]), (18, [90, 90, 100]), (22, [80, 80, 100])], ENTRA)})
    # comemoração: seis traços saem do gol, desenhando e se apagando
    raios = []
    for i in range(6):
        a = math.radians(-160 + i * 28)
        p1 = (120 + 70 * math.cos(a), 110 + 70 * math.sin(a))
        p2 = (120 + 104 * math.cos(a), 110 + 104 * math.sin(a))
        raios.append(caminho([p1, p2], fechado=False))
    festa = camada('festa', [grupo(*raios, trim(kf([(30, 0), (44, 100)], SAI), kf([(22, 0), (34, 100)], ENTRA)), traco(AMARELO, 8))], ks())
    festa['ip'] = 22
    camadas = [bola, festa, trave_c, rede]
    d = cena('Gol', 240, 240, op, camadas)
    camadas[1]['ip'] = 22
    return d


# ---------------------------------------------------------------- troféu
def trofeu():
    op = 40
    taca = svg_path('M34 22 L86 22 C86 52 76 68 60 72 C44 68 34 52 34 22 Z')
    alcas = [caminho([(34, 30), (20, 30), (22, 50), (40, 56)], fechado=False, curvas=[([0, 0], [0, 0]), ([0, 0], [-4, 12]), ([-2, -6], [0, 0]), ([0, 0], [0, 0])]),
             caminho([(86, 30), (100, 30), (98, 50), (80, 56)], fechado=False, curvas=[([0, 0], [0, 0]), ([0, 0], [4, 12]), ([2, -6], [0, 0]), ([0, 0], [0, 0])])]
    haste = caminho([(55, 72), (65, 72), (65, 86), (55, 86)])
    base = caminho([(40, 86), (80, 86), (80, 98), (40, 98)])
    corpo = camada('taça', [grupo(*alcas, traco(PRETO, 7)), grupo(taca, haste, base, preench(PRETO))],
                   ks(pos=(60, 98), anc=(60, 98), esc=kf([(0, [0, 0, 100]), (12, [112, 112, 100]), (18, [100, 100, 100])], ENTRA)))
    raios = []
    for x1, y1, x2, y2 in ((60, 12, 60, 2), (34, 14, 26, 6), (86, 14, 94, 6)):
        raios.append(caminho([(x1, y1), (x2, y2)], fechado=False))
    brilho = camada('raios', [grupo(*raios, trim(kf([(24, 0), (36, 100)], SAI), kf([(14, 0), (24, 100)], ENTRA)), traco(PRETO, 6))], ks())
    camadas = [brilho, corpo]
    d = cena('Troféu', 120, 120, op, camadas)
    camadas[0]['ip'] = 14
    return d


if __name__ == '__main__':
    salvar('logo-intro', logo_intro())
    salvar('loader-bola', loader_bola())
    salvar('gol', gol())
    salvar('trofeu', trofeu())
