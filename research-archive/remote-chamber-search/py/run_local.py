"""
Run the gravity-in-the-loop search on this computer (uses the GPU if PyTorch can see one) and pack the results.

  python run_local.py                      # default run: tuning + position shifts
  python run_local.py --pool 99            # any chamber_search.py flags pass straight through

Results (log + design JSON) go to ./results/<tag>.*, and everything is zipped into ./chamber-search-results.zip
when the run ends, including on Ctrl-C.
"""
import os, sys, time, glob, zipfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import chamber_search as cs


def pack(outdir, zpath):
    with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in glob.glob(os.path.join(outdir, '*')): z.write(f, os.path.basename(f))
    print('results packed into', zpath)


if __name__ == '__main__':
    args = sys.argv[1:]
    tag = time.strftime('run-%Y%m%d-%H%M%S')
    if '--tag' in args: i = args.index('--tag'); tag = args[i + 1]; del args[i:i + 2]
    outdir = os.path.abspath('results'); os.makedirs(outdir, exist_ok=True)
    geo = os.path.join(HERE, 'geometry.json') if os.path.exists(os.path.join(HERE, 'geometry.json')) else os.path.join(HERE, '..', 'geometry.json')
    if '--geometry' not in args: args = ['--geometry', geo] + args
    if '--out' not in args: args += ['--out', os.path.join(outdir, tag + '.json')]
    try:
        cs.main(args)
    except KeyboardInterrupt:
        print('\ninterrupted: packing what has been saved so far')
    finally:
        pack(outdir, os.path.abspath('chamber-search-results.zip'))
