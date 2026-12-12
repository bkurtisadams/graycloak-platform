import asyncio, subprocess, sys, os, time
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scenarios

HERE = os.path.dirname(os.path.abspath(__file__))
GCC = os.path.abspath(os.path.join(HERE, '..'))


async def main(only):
    bad = 0
    async with async_playwright() as p:
        for f in scenarios.REG:
            if only and only not in f.__name__:
                continue
            t = time.time()
            try:
                errs = await f(p)
                if errs:
                    raise AssertionError('page errors: ' + '; '.join(errs[:3]))
                print('PASS  %-48s %.1fs' % (f.__name__, time.time() - t))
            except Exception as e:
                bad += 1
                print('FAIL  %-48s %s' % (f.__name__, repr(e)[:300]))
    return bad


def node_tests():
    bad = 0
    for name in ('adnd-chargen-test.js', 'adnd-companions-test.js', 'adnd-locations-test.js', 'gcc-subhex-travel-test.js'):
        path = os.path.join(GCC, name)
        if not os.path.isfile(path):
            continue
        r = subprocess.run(['node', path], capture_output=True, text=True)
        ok = r.returncode == 0
        print('%s  %s' % ('PASS' if ok else 'FAIL', name))
        if not ok:
            bad += 1
            print((r.stdout + r.stderr)[-600:])
    return bad


if __name__ == '__main__':
    only = sys.argv[1] if len(sys.argv) > 1 else ''
    bad = asyncio.run(main(only))
    if not only:
        bad += node_tests()
    print('\n%s' % ('ALL PASSED' if not bad else '%d FAILED' % bad))
    sys.exit(1 if bad else 0)
