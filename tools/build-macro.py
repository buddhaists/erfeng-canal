"""烘焙流域宏觀圖層與大潮州人工湖輪廓（網站執行時不需要；僅供重製 data/macro.* 之用）
用法：python tools/build-macro.py <raw 資料夾>   需要 Pillow
raw 內需有：
  dem/<x>-<y>.png    AWS Terrain Tiles（terrarium，z11，x 1708–1711、y 889–893）
  macro.jpg          EOX s2cloudless 2016，EPSG:4326，範圍如下 B
  osm/q2.json        Overpass：範圍內 waterway=river（out tags geom）
  osm/lake2.json     Overpass：relation 17666357 大潮州人工湖（out geom）
"""
import json, math, struct, sys, pathlib
from PIL import Image, ImageFile, ImageEnhance
ImageFile.LOAD_TRUNCATED_IMAGES = True
raw = pathlib.Path(sys.argv[1]); out = pathlib.Path(__file__).resolve().parent.parent / 'data'
LON0, LAT0, KX, KZ = 120.642, 22.527, 102850, 110750      # 與 build-data.mjs 相同的原點
B = dict(lon0=120.28, lon1=120.92, lat0=22.36, lat1=23.02); NX, NZ = 241, 269; Z = 11
X = lambda lon: (lon - LON0) * KX
Zz = lambda lat: -(lat - LAT0) * KZ
tiles = {}
for f in (raw / 'dem').glob('*.png'):
    a, b = f.stem.split('-'); tiles[int(a), int(b)] = Image.open(f).convert('RGB').load()
def px(x, y):
    t = tiles.get((x >> 8, y >> 8))
    if not t: return 0
    r, g, b = t[x & 255, y & 255]; return r * 256 + g + b / 256 - 32768
def elev(lat, lon):
    n = 2 ** Z; r = math.radians(lat); x = (lon + 180) / 360 * n * 256 - .5; y = (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n * 256 - .5
    a, b = int(x), int(y); u, v = x - a, y - b
    return (px(a, b) * (1 - u) + px(a + 1, b) * u) * (1 - v) + (px(a, b + 1) * (1 - u) + px(a + 1, b + 1) * u) * v
H = [elev(B['lat1'] + (B['lat0'] - B['lat1']) * j / (NZ - 1), B['lon0'] + (B['lon1'] - B['lon0']) * i / (NX - 1)) for j in range(NZ) for i in range(NX)]
# 由西南角海面漫填，分辨「海」與「低於海平面的陸地」
sea = set(); st = [(0, NZ - 1)]
while st:
    i, j = st.pop()
    if (i, j) in sea or not (0 <= i < NX and 0 <= j < NZ) or H[j * NX + i] > .2: continue
    sea.add((i, j)); st += [(i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)]
H = [-60 if (k % NX, k // NX) in sea else max(1.5, h) for k, h in enumerate(H)]
(out / 'macro.bin').write_bytes(struct.pack(f'<{len(H)}h', *[round(h * 4) for h in H]))
im = Image.open(raw / 'macro.jpg').convert('RGB').resize((1024, 1141), Image.LANCZOS)
im = im.point([round(255 * (i / 255) ** (1 / 1.35)) for i in range(256)] * 3); im = ImageEnhance.Color(im).enhance(1.2)
im.save(out / 'macro.jpg', quality=80, optimize=True)
osm = json.loads((raw / 'osm/q2.json').read_text(encoding='utf8'))['elements']; W = {e['id']: e['geometry'] for e in osm}
def thin(g, d):
    p = [(X(q['lon']), Zz(q['lat'])) for q in g if B['lon0'] < q['lon'] < B['lon1'] and B['lat0'] < q['lat'] < B['lat1']]; r = p[:1]
    for q in p[1:-1]:
        if math.dist(q, r[-1]) > d: r.append(q)
    return [[round(a), round(b)] for a, b in r + p[-1:]]
rivers = [dict(name=n, w=w, pts=sum([thin(W[i], 260) for i in ids], [])) for n, w, ids in [
    ('高屏溪', 5.2, [761247715]), ('荖濃溪', 3.6, [223231496]), ('旗山溪', 2.8, [188821193, 570699099]),
    ('隘寮溪', 2.6, [225097173]), ('東港溪', 1.8, [367412928]), ('林邊溪', 2.4, [228773781])]]
lk = next(e for e in json.loads((raw / 'osm/lake2.json').read_text(encoding='utf8'))['elements'] if e['id'] == 17666357)
ring = {m['ref']: [[round(X(p['lon']), 1), round(Zz(p['lat']), 1)] for p in m['geometry']] for m in lk['members']}
lake = dict(intake=ring[922780025], settle=ring[922780024], recharge=ring[949631343])
(out / 'macro.json').write_text(json.dumps(dict(x0=X(B['lon0']), x1=X(B['lon1']), z0=Zz(B['lat1']), z1=Zz(B['lat0']), nx=NX, nz=NZ, k=4, rivers=rivers, lake=lake), ensure_ascii=False, separators=(',', ':')), encoding='utf8')
def area(p): return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))) / 2 / 1e4
print('max', max(H), 'sea', len(sea), {k: round(area(v), 1) for k, v in lake.items()}, [(r['name'], len(r['pts'])) for r in rivers])
