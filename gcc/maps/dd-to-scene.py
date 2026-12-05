"""dd-to-scene.py v1.1.0 - 2026-12-05
Turns a Dungeondraft .dungeondraft_map into a game scene file (walls, doors,
windows, gates, fireplace lights, building outlines), measured in grid squares.
Usage:  py dd-to-scene.py <map.dungeondraft_map> <out.json> [--level Ground] [--ft 5]
                          [--image maps/x_ground.webp] [--roofs maps/x_roofs.webp]
"""
import json, math, re, sys
from collections import deque

CELL = 256.0


def pts(s):
    n = [float(x) for x in re.findall(r'-?\d+(?:\.\d+)?(?:e-?\d+)?', s.split('(', 1)[1])]
    return list(zip(n[0::2], n[1::2]))


def r2(v):
    return round(v, 3)


def kind_of_wall(tex):
    t = tex.lower()
    return 'fence' if ('fence' in t or 'railing' in t) else 'wall'


def kind_of_portal(tex):
    t = tex.lower()
    if 'window' in t:
        return 'window'
    if 'gate' in t:
        return 'gate'
    return 'door'


def nearest_seg(poly, p):
    best = None
    for i in range(len(poly) - 1):
        (ax, ay), (bx, by) = poly[i], poly[i + 1]
        dx, dy = bx - ax, by - ay
        L2 = dx * dx + dy * dy or 1e-9
        t = max(0.0, min(1.0, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L2))
        qx, qy = ax + t * dx, ay + t * dy
        d = math.hypot(p[0] - qx, p[1] - qy)
        if best is None or d < best[0]:
            best = (d, i, t, math.sqrt(L2))
    return best


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(zip([a[2:] for a in argv if a.startswith('--')],
                    [argv[i + 1] for i, a in enumerate(argv) if a.startswith('--')]))
    src, out = args[0], args[1]
    level_name = opts.get('level', 'Ground')
    d = json.load(open(src, encoding='utf-8'))
    w = d['world']
    level = next((L for L in w['levels'].values() if L.get('label') == level_name), None)
    if level is None:
        sys.exit('No level labelled %r; have %s' % (level_name, [L.get('label') for L in w['levels'].values()]))

    walls, doors, buildings = [], [], []
    for wall in level['walls']:
        poly = [(x / CELL, y / CELL) for x, y in pts(wall['points'])]
        if wall.get('loop'):
            poly.append(poly[0])
        wk = kind_of_wall(wall.get('texture', ''))
        if wall.get('loop') and wk == 'wall' and len(poly) >= 4:
            buildings.append([[r2(x), r2(y)] for x, y in poly[:-1]])
        cuts = {}
        for p in wall.get('portals', []):
            pos = pts(p['position'])[0]
            pos = (pos[0] / CELL, pos[1] / CELL)
            half = float(p.get('radius', 128)) / CELL
            ns = nearest_seg(poly, pos)
            if ns is None:
                continue
            _, i, t, seglen = ns
            (ax, ay), (bx, by) = poly[i], poly[i + 1]
            ux, uy = (bx - ax) / (seglen or 1), (by - ay) / (seglen or 1)
            cx, cy = ax + t * (bx - ax), ay + t * (by - ay)
            k = kind_of_portal(p.get('texture', ''))
            doors.append({'id': len(doors) + 1, 'kind': k,
                          'x1': r2(cx - ux * half), 'y1': r2(cy - uy * half),
                          'x2': r2(cx + ux * half), 'y2': r2(cy + uy * half),
                          'closed': bool(p.get('closed', True)) if k != 'window' else True,
                          'in': wk})
            lo, hi = t * seglen - half, t * seglen + half
            cuts.setdefault(i, []).append((lo, hi))
        for i in range(len(poly) - 1):
            (ax, ay), (bx, by) = poly[i], poly[i + 1]
            L = math.hypot(bx - ax, by - ay)
            if L < 1e-6:
                continue
            ux, uy = (bx - ax) / L, (by - ay) / L
            spans, s = [], 0.0
            for lo, hi in sorted(cuts.get(i, [])):
                if lo > s:
                    spans.append((s, min(lo, L)))
                s = max(s, hi)
            if s < L:
                spans.append((s, L))
            for a, b in spans:
                if b - a > 1e-3:
                    walls.append([r2(ax + ux * a), r2(ay + uy * a), r2(ax + ux * b), r2(ay + uy * b), wk])

    lights = []
    for o in level.get('objects', []):
        tex = o.get('texture', '').lower()
        if 'fireplace' in tex or 'brazier' in tex or 'campfire' in tex:
            x, y = pts(o['position'])[0]
            lights.append({'x': r2(x / CELL), 'y': r2(y / CELL), 'r': 6, 'color': '#ffb060', 'kind': 'hearth'})
        elif 'torch' in tex or 'lantern' in tex or 'lamp' in tex or 'candle' in tex:
            x, y = pts(o['position'])[0]
            lights.append({'x': r2(x / CELL), 'y': r2(y / CELL), 'r': 4, 'color': '#ffd080', 'kind': 'lamp'})

    rooms = room_grid(walls, doors, int(w['width']), int(w['height']))
    scene = {
        'format': 'gcc-scene/1',
        'source': src.replace('\\', '/').split('/')[-1],
        'cols': int(w['width']), 'rows': int(w['height']),
        'ftPerSquare': float(opts.get('ft', 5)),
        'image': opts.get('image', ''), 'roofs': opts.get('roofs', ''),
        'walls': walls, 'doors': doors, 'lights': lights, 'buildings': buildings,
        'rooms': rooms,
    }
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(scene, f, separators=(',', ':'))
    print('%s: %d wall segments, %d doors, %d windows, %d gates, %d lights, %d buildings, %d rooms'
          % (out, len(walls), sum(1 for x in doors if x['kind'] == 'door'),
             sum(1 for x in doors if x['kind'] == 'window'), sum(1 for x in doors if x['kind'] == 'gate'),
             len(lights), len(buildings), rooms['count']))


def room_grid(walls, doors, cols, rows, F=4, rad=2):
    # Indoor areas: thicken walls (closing doorway gaps), flood from the map edge,
    # label what stays enclosed, then give each square the label of its centre.
    segs = [x[:4] for x in walls if x[4] != 'fence'] + [[d['x1'], d['y1'], d['x2'], d['y2']] for d in doors if d['in'] != 'fence']
    W, H = cols * F, rows * F
    blk = bytearray(W * H)
    for x1, y1, x2, y2 in segs:
        n = max(2, int(math.hypot(x2 - x1, y2 - y1) * F * 3))
        for i in range(n + 1):
            t = i / n
            cx, cy = (x1 + (x2 - x1) * t) * F, (y1 + (y2 - y1) * t) * F
            for dx in range(-rad, rad + 1):
                for dy in range(-rad, rad + 1):
                    if dx * dx + dy * dy <= rad * rad:
                        X, Y = int(cx + dx), int(cy + dy)
                        if 0 <= X < W and 0 <= Y < H:
                            blk[Y * W + X] = 1
    lab = [0] * (W * H)
    def fill(seed, val):
        q = deque([seed]); lab[seed] = val
        while q:
            k = q.popleft(); x, y = k % W, k // W
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= nx < W and 0 <= ny < H:
                    j = ny * W + nx
                    if not blk[j] and lab[j] == 0:
                        lab[j] = val; q.append(j)
    for i in range(W):
        for x, y in ((i, 0), (i, H - 1)):
            if not blk[y * W + x] and lab[y * W + x] == 0: fill(y * W + x, -1)
    for i in range(H):
        for x, y in ((0, i), (W - 1, i)):
            if not blk[y * W + x] and lab[y * W + x] == 0: fill(y * W + x, -1)
    nxt = 1
    for k in range(W * H):
        if not blk[k] and lab[k] == 0:
            fill(k, nxt); nxt += 1
    grid = []
    for sy in range(rows):
        for sx in range(cols):
            best = {}
            for fy in range(F):
                for fx in range(F):
                    v = lab[(sy * F + fy) * W + sx * F + fx]
                    if v > 0: best[v] = best.get(v, 0) + 1
            grid.append(max(best, key=best.get) if best and sum(best.values()) >= F * F // 4 else 0)
    rle, prev, cnt = [], grid[0], 0
    for v in grid:
        if v == prev: cnt += 1
        else: rle.append([prev, cnt]); prev, cnt = v, 1
    rle.append([prev, cnt])
    return {'count': nxt - 1, 'rle': rle}


if __name__ == '__main__':
    main(sys.argv[1:])
