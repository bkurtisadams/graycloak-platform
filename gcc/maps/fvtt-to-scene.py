"""fvtt-to-scene.py v1.0.1 - 2026-12-05
v1.0.1: drops walls that lie under a door, and repeated walls (they kept open doors shut).
Turns a Foundry VTT v14 scene export (Export Data .json) into a game scene file:
one entry per level (walls, doors with locked/secret state, lights, darkness),
stairs between levels, and placed tokens - all measured in grid squares.
Usage:  py fvtt-to-scene.py <fvtt-Scene.json> <out.json> --id moathouse
            --image "1st Floor=maps/moathouse_ground.webp" --image "Dungeon=maps/moathouse_dungeon.webp" ...
Levels without walls (e.g. a roof-only level) are left out.
"""
import json, math, re, sys


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-') or 'level'


def r3(v):
    return round(v, 3)


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    images, opts, i = {}, {}, 0
    while i < len(argv):
        a = argv[i]
        if a == '--image':
            k, v = argv[i + 1].split('=', 1); images[k] = v; i += 2; continue
        if a.startswith('--'):
            opts[a[2:]] = argv[i + 1]; i += 2; continue
        i += 1
    src, out = args[0], args[1]
    S = json.load(open(src, encoding='utf-8'))
    g = S['grid']['size']
    pad = S.get('padding', 0)
    ox = math.ceil(S['width'] * pad / g) * g
    oy = math.ceil(S['height'] * pad / g) * g
    cols, rows = int(round(S['width'] / g)), int(round(S['height'] / g))
    X = lambda v: r3((v - ox) / g)
    Y = lambda v: r3((v - oy) / g)
    names = {l['_id']: l['name'] for l in S.get('levels', [])}
    dark = set()
    for rg in S.get('regions', []):
        if any(b.get('type') == 'adjustDarknessLevel' for b in rg.get('behaviors', [])):
            dark.update(rg.get('levels', []))
    levels = {}
    for l in sorted(S.get('levels', []), key=lambda l: l.get('sort', 0)):
        levels[l['_id']] = {'id': slug(l['name']), 'name': l['name'],
                            'image': images.get(l['name'], ''), 'dark': l['_id'] in dark,
                            'elevation': l.get('elevation', {}).get('bottom', 0),
                            'walls': [], 'doors': [], 'lights': []}
    for w in S.get('walls', []):
        x1, y1, x2, y2 = w['c']
        seg = [X(x1), Y(y1), X(x2), Y(y2)]
        for lid in (w.get('levels') or list(levels)):
            L = levels.get(lid)
            if not L: continue
            if w.get('door', 0):
                L['doors'].append({'id': len(L['doors']) + 1, 'kind': 'door', 'secret': w['door'] == 2,
                                   'x1': seg[0], 'y1': seg[1], 'x2': seg[2], 'y2': seg[3],
                                   'closed': w.get('ds', 0) != 1, 'locked': w.get('ds', 0) == 2, 'in': 'wall'})
            else:
                kind = 'wall' if w.get('sight', 20) else 'fence'
                if w.get('move', 20): L['walls'].append(seg + [kind])
    for lt in S.get('lights', []):
        cfg = lt.get('config', {})
        for lid in (lt.get('levels') or list(levels)):
            L = levels.get(lid)
            if not L: continue
            L['lights'].append({'x': X(lt['x']), 'y': Y(lt['y']), 'r': r3(max(cfg.get('dim', 0), cfg.get('bright', 0)) / S['grid']['distance']),
                                'color': cfg.get('color') or '#ffb060', 'kind': 'torch'})
    stairs = []
    for rg in S.get('regions', []):
        if not any(b.get('type') == 'changeLevel' for b in rg.get('behaviors', [])): continue
        lv = [levels[x]['id'] for x in rg.get('levels', []) if x in levels]
        for sh in rg.get('shapes', []):
            if sh.get('type') != 'rectangle': continue
            stairs.append({'name': rg.get('name', 'Stairs'), 'secret': 'secret' in rg.get('name', '').lower(),
                           'x': X(sh['x']), 'y': Y(sh['y']), 'w': r3(sh['width'] / g), 'h': r3(sh['height'] / g), 'levels': lv})
    tokens = []
    for t in S.get('tokens', []):
        lid = t.get('level')
        hp = (((t.get('delta') or {}).get('system') or {}).get('attributes') or {}).get('hp') or {}
        tokens.append({'name': t.get('name'), 'level': levels[lid]['id'] if lid in levels else None,
                       'x': r3((t['x'] - ox) / g + t.get('width', 1) / 2), 'y': r3((t['y'] - oy) / g + t.get('height', 1) / 2),
                       'size': t.get('width', 1), 'hp': hp.get('max'), 'hostile': t.get('disposition', 0) < 0})
    # Walls lying exactly under a door (and repeated walls) would keep an open door shut: drop them.
    key = lambda q: tuple(sorted([(q[0], q[1]), (q[2], q[3])]))
    for L in levels.values():
        under = {key([d['x1'], d['y1'], d['x2'], d['y2']]) for d in L['doors']}
        seen, kept = set(), []
        for w in L['walls']:
            k = key(w)
            if k in under or k in seen: continue
            seen.add(k); kept.append(w)
        L['walls'] = kept
    lvls = [L for L in levels.values() if L['walls']]
    scene = {'format': 'gcc-scene/2', 'id': opts.get('id', slug(S.get('name', 'scene'))), 'name': S.get('name', ''),
             'source': src.replace('\\', '/').split('/')[-1], 'cols': cols, 'rows': rows,
             'ftPerSquare': float(S['grid'].get('distance', 5)), 'levels': lvls, 'stairs': stairs, 'tokens': tokens}
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(scene, f, separators=(',', ':'))
    print('%s: %dx%d squares' % (out, cols, rows))
    for L in lvls:
        print('  %-10s %3d walls, %2d doors (%d locked, %d secret), %d lights%s' % (
            L['id'], len(L['walls']), len(L['doors']), sum(d['locked'] for d in L['doors']),
            sum(d['secret'] for d in L['doors']), len(L['lights']), ', dark' if L['dark'] else ''))
    print('  %d stairs, %d tokens' % (len(stairs), len(tokens)))


if __name__ == '__main__':
    main(sys.argv[1:])
