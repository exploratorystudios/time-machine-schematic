"""Builds chamber-search-gpu.zip (for a Kaggle dataset) and chamber-search-gpu.ipynb (the Kaggle notebook)."""
import os, json, zipfile, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
STUD = os.path.join(HERE, '..', 'tests', 'temporal-field-lab', 'studies')
zp = os.path.join(HERE, 'chamber-search-gpu.zip')
with zipfile.ZipFile(zp, 'w', zipfile.ZIP_DEFLATED) as z:
    z.write(os.path.join(HERE, 'geometry.json'), 'chamber-search-gpu/geometry.json')
    z.write(os.path.join(HERE, 'py', 'chamber_search.py'), 'chamber-search-gpu/chamber_search.py')
    z.write(os.path.join(HERE, 'py', 'run_local.py'), 'chamber-search-gpu/run_local.py')
    z.write(os.path.join(STUD, 'gsculpt-g3-resume.json'), 'chamber-search-gpu/resume-js-g3.json')

def md(t): return {"cell_type": "markdown", "metadata": {}, "source": t.strip('\n').splitlines(True)}
def code(t): return {"cell_type": "code", "metadata": {}, "execution_count": None, "outputs": [], "source": t.strip('\n').splitlines(True)}
cells = [
md('''
# Time Stasis Chamber: sculpting inside its own gravity (GPU)

This runs the PyTorch version of the gravity-in-the-loop search on Kaggle's GPUs. Each Time Chamber's mass is the minimum its temporal charge needs, at the power the design needs for the 0.952 wave lag. Those masses bend and delay the temporal waves, and gravity is raised gradually from 0 to its full self-consistent strength. At every step the design adapts by:
- **tuning** each symmetric set of chambers (exact gradient);
- **shifting** each set's position slightly within its symmetry plane or line (exact gradient). This dial is new: the 8-core runs could only tune;
- **adding or removing** whole sets, with every candidate scored at once by exact low-rank updates of the solve.

Only the waves are scored. The chambers' weight is reported but never counted as a benefit.

**Setup on Kaggle.**
1. Make a private dataset containing `chamber-search-gpu.zip`.
2. Attach it with **Add Input**.
3. Set **Accelerator** to **GPU T4 x2** (two runs at once) or **GPU P100** (one at a time).
4. For long runs use **Save Version → Save & Run All (Commit)**. Results are packed into `chamber-search-results.zip` under the version's **Output**.

**Reading the log.** Each `== gamma=...` line shows:
- **on arrival:** how much of the flat-space wave effect is left right after gravity is raised;
- **adapted:** how much is left after the design adapts.

It also shows the largest position shift used. A run that keeps "adapted" near ×1 up to gamma = 1 has found a chamber that works in its own gravity.
'''),
code('''
# 1. Find the bundle (Kaggle dataset or local), copy it somewhere writable, show the GPUs
import os, glob, shutil, zipfile, subprocess, sys, time, json, threading
START = time.time()
IN = '/kaggle/input'; WORK = '/kaggle/working' if os.path.isdir('/kaggle/working') else os.path.abspath('.')
find = lambda pat: sorted(glob.glob(pat, recursive=True))
CS = os.path.join(WORK, 'cs'); RES = os.path.join(WORK, 'results'); os.makedirs(RES, exist_ok=True)
if not os.path.exists(os.path.join(CS, 'chamber_search.py')):
    src = [f for f in find(IN + '/**/chamber_search.py') + find(os.path.abspath('.') + '/**/chamber_search.py') if not f.startswith(CS)]
    zips = find(IN + '/**/chamber-search-gpu.zip') + find(os.path.abspath('.') + '/**/chamber-search-gpu.zip')
    if src: shutil.copytree(os.path.dirname(src[0]), CS, dirs_exist_ok=True)
    elif zips:
        zipfile.ZipFile(zips[0]).extractall(WORK); shutil.copytree(os.path.join(WORK, 'chamber-search-gpu'), CS, dirs_exist_ok=True)
    else: raise FileNotFoundError('Bundle not found: attach the dataset containing chamber-search-gpu.zip with "Add Input".')
import torch
NGPU = torch.cuda.device_count()
print('working copy:', CS); print('torch', torch.__version__, '| GPUs:', NGPU)
for i in range(NGPU): print(f'  cuda:{i}', torch.cuda.get_device_name(i), f'{torch.cuda.get_device_properties(i).total_memory/1e9:.0f} GB')
if not NGPU: print('No GPU found: the search will run on the CPU (much slower). Set Accelerator to a GPU.')
'''),
md('''
## 2. Self-test (seconds)
This checks the engine against a value computed by the original JavaScript scripts. It should report a relative difference of about 1e-12.
'''),
code('''
sys.path.insert(0, CS); import chamber_search as cs, types
M = cs.Model(os.path.join(CS, 'geometry.json'))
S = cs.Search(M, types.SimpleNamespace(shift=1, maxshift=.6, hmin=.2, hcap=240, tune=50, greedy=8, rounds=3, shiftstep=1e-3))
r = S.evaluate(cs.Design(M, M.sel0), None, 0)['ratio']
print(f'flat-space check: {r:.10g} vs JS {M.g["flatRatio"]:.10g}  (relative difference {abs(r/M.g["flatRatio"]-1):.1e})')
del M, S; torch.cuda.empty_cache() if NGPU else None
'''),
md('''
## 3. Choose the runs
Runs are spread over the GPUs, and each GPU works through its own queue. Options (command-line flags of `chamber_search.py`):

| flag | meaning | default |
|---|---|---|
| `--pool 1.5` | candidate sets within this distance (m) of the start design; `--pool 99` means all candidate sets | 1.5 |
| `--rmax 40` | outer radius of the candidate grid (m) | 40 |
| `--shift 1` | position-shift dials on (0 = tuning only: exactly the search the 8-core JavaScript runs did, fastest) | 1 |
| `--maxshift 0.6` | largest shift of a set from its grid point (m) | 0.6 |
| `--rounds 20` | position moves in the main adaptation of each gravity step | 20 |
| `--rounds-after 3` | position moves in the follow-up adaptations (after add/remove, mass updates) | 3 |
| `--fast 1` | reuse gravity paths within a gravity step (0 = recompute everything, the slow original) | 1 |
| `--greedy 8` | add/remove moves per gravity step | 8 |
| `--hmin 0.2` | chambers heavier than this (Earths) get exact gravity paths while climbing | 0.2 |
| `--step 1.5` | first gravity step factor (adapts between 1.15 and 4) | 1.5 |
| `--resume resume-js-g3.json` | continue the 8-core run's design | fresh start |
| `--skipcheck` | skip the final full-accuracy check | check on |
'''),
code('''
RUNS = {
    'resume-shifts': '--resume resume-js-g3.json',  # continue the 8-core run's design at gamma 7.7e-4, now with position shifts
    'allsets':       '--pool 99',                   # fresh start with shifts, every candidate set available
    'fresh-shifts':  '',                            # fresh start with shifts, the design's own neighbourhood (queued after the first)
}
# A tuning-only control is '--shift 0'; the 8-core JavaScript runs already showed it collapses near gamma 1/60.
procs = {}
def worker(gpu, tags):
    for tag in tags:
        cmd = [sys.executable, os.path.join(CS, 'chamber_search.py'), '--geometry', os.path.join(CS, 'geometry.json'),
               '--out', os.path.join(RES, f'{tag}.json')] + (['--device', f'cuda:{gpu}'] if NGPU else ['--device', 'cpu']) + RUNS[tag].split()
        if '--resume' in cmd: cmd[cmd.index('--resume') + 1] = os.path.join(CS, cmd[cmd.index('--resume') + 1])
        with open(os.path.join(RES, f'{tag}.out'), 'w') as fo:
            p = subprocess.Popen(cmd, stdout=fo, stderr=subprocess.STDOUT); procs[tag] = p; p.wait()
queues = {g: [] for g in range(max(1, NGPU))}
for i, tag in enumerate(RUNS): queues[i % len(queues)].append(tag)
threads = [threading.Thread(target=worker, args=(g, q), daemon=True) for g, q in queues.items()]
for t in threads: t.start()
print({f'cuda:{g}': q for g, q in queues.items()})
'''),
md('''
## 4. Watch progress
Re-run this cell any time.
'''),
code('''
def status(n=3):
    for tag in RUNS:
        f = os.path.join(RES, f'{tag}.out'); p = procs.get(tag)
        state = 'queued' if p is None else 'running' if p.poll() is None else f'finished ({p.returncode})'
        lines = open(f).read().splitlines() if os.path.exists(f) else []
        steps = [l for l in lines if l.startswith('==') or 'ACCURATE' in l or 'Error' in l or 'error' in l]
        print(f'--- {tag}: {state}')
        for l in (steps[-n:] if steps else lines[-2:]): print('   ', l[:230])
def save_results():
    out = os.path.join(WORK, 'chamber-search-results.zip')
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in glob.glob(os.path.join(RES, '*')): z.write(f, os.path.basename(f))
    return out
status()
'''),
md('''
## 4b. Keep the session alive until the runs finish
This matters for **Save & Run All**. It prints progress and refreshes the results zip every 10 minutes, and stops shortly before Kaggle's session limit (`LIMIT_H`; lower it if your session is shorter). Interrupting it does not stop the runs.
'''),
code('''
LIMIT_H = 11.5
try:
    while any(t.is_alive() for t in threads):
        if time.time() - START > LIMIT_H * 3600:
            print('time limit: stopping runs')
            for p in procs.values():
                if p.poll() is None: p.terminate()
            break
        time.sleep(600); print(time.strftime('%H:%M'), f'({(time.time()-START)/3600:.1f} h)'); status(2); save_results()
except KeyboardInterrupt:
    print('stopped watching; runs continue')
print('saved', save_results())
'''),
md('''
## 5. Compare the runs
'''),
code('''
import matplotlib.pyplot as plt
fig, ax = plt.subplots(1, 2, figsize=(13, 4.5))
for tag in RUNS:
    f = os.path.join(RES, f'{tag}.json')
    if not os.path.exists(f): continue
    d = json.load(open(f)); h = d['hist']
    if not h: continue
    g = [x['gamma'] for x in h]
    ax[0].semilogx(g, [x['ratio'] for x in h], 'o-', ms=3, label=tag); ax[1].loglog(g, [x['power'] for x in h], 'o-', ms=3, label=tag)
    last = h[-1]
    print(f"{tag}: gamma={last['gamma']:.3g}, adapted x{last['ratio']:.3f} of flat, power {last['power']:.3g} W, mass {last['mass']:.4g} Earths, "
          f"{last['chambers']} chambers, largest shift {last.get('maxShift', 0)*1000:.2f} mm" + (f"; ACCURATE: {d['accurate']}" if 'accurate' in d else ''))
ax[0].set_xlabel('gravity strength gamma'); ax[0].set_ylabel('wave effect kept (x flat space)'); ax[0].axhline(1, color='gray', lw=.5); ax[0].legend()
ax[1].set_xlabel('gravity strength gamma'); ax[1].set_ylabel('power for the 0.952 wave lag (W)'); ax[1].legend()
plt.tight_layout(); plt.show()
'''),
md('''
## 6. Stop runs / pack results
`stop_all()` ends every run. The results zip appears in `/kaggle/working` (shown under **Output**).
'''),
code('''
def stop_all():
    for p in procs.values():
        if p.poll() is None: p.terminate()
print('wrote', save_results())
'''),
]
nb = {"cells": cells, "metadata": {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"}, "language_info": {"name": "python"}}, "nbformat": 4, "nbformat_minor": 5}
json.dump(nb, open(os.path.join(HERE, 'chamber-search-gpu.ipynb'), 'w'), indent=1)
print('built', zp, os.path.getsize(zp), 'bytes, and chamber-search-gpu.ipynb')
