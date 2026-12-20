"""Offline release checks. Run python tests/regression22h.py from gcc."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
BROWSER=['combat22c','encounters20e','gameplay22h','defeat22b','camp-resume','recovery22d',
         'death22a','prompts22g','economy22f','dungeon22e','layout20a']

def run(job):
    label,cmd=job
    try:
        result=subprocess.run(cmd,cwd=ROOT,capture_output=True,text=True,timeout=360)
    except (OSError,subprocess.TimeoutExpired) as e:
        print('FAIL',label,e,flush=True)
        return False
    if result.returncode:
        print('FAIL',label,result.stdout,result.stderr,flush=True)
        return False
    print('PASS',label,flush=True)
    return True

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--jobs',type=int,default=1,choices=range(1,5))
    args=parser.parse_args()
    jobs=[(name,[sys.executable,'-u',f'tests/{name}.py']) for name in BROWSER]
    for part in ('heroic_assault','tracker_detaches'):
        jobs.append((part,[sys.executable,'-u','tests/run.py',part]))
    for path in sorted(ROOT.glob('*-test.js'))+sorted((ROOT/'tests').glob('*.cjs')):
        jobs.append((path.name,['node',str(path)]))
    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        results=list(pool.map(run,jobs))
    print(f'{sum(results)}/{len(results)} suites passed')
    return int(not all(results))

if __name__=='__main__':sys.exit(main())
