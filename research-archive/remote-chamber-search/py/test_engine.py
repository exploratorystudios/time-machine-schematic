# Checks the PyTorch engine against values computed by the JavaScript study scripts.
import sys, time, math, json, types, numpy as np, torch
sys.path.insert(0, '.'); import chamber_search as cs
dev = sys.argv[1] if len(sys.argv) > 1 else 'cpu'; pdt = sys.argv[2] if len(sys.argv) > 2 else 'float64'
which = sys.argv[3].split(',') if len(sys.argv) > 3 else ['flat', 'probe']
M = cs.Model('../geometry.json', device=dev, phase_dtype=pdt)
A = types.SimpleNamespace(shift=1, maxshift=0.6, hmin=0.2, hcap=240, tune=50, greedy=8)
S = cs.Search(M, A)
if 'flat' in which:
    D = cs.Design(M, M.sel0); t = time.time(); ev = S.evaluate(D, None, 0)
    print(f'T1 flat: ratio {ev["ratio"]:.12g} vs JS {M.g["flatRatio"]:.12g} -> rel diff {abs(ev["ratio"]/M.g["flatRatio"]-1):.2e} ({time.time()-t:.1f} s)')
if 'probe' in which:
    D, masses, hist = cs.load_resume(M, '../../tests/temporal-field-lab/studies/gsculpt-g3-resume.json')
    gamma = hist[-1]['gamma'] * 1.15; t = time.time()
    pot = S.make_pot(D, masses, 0.2); ev = S.evaluate(D, pot, gamma)
    print(f'T2 gravity probe: heavy {pot["nh"]}, ratio/REF {ev["ratio"]/M.REF:.10f} vs JS 0.4813275066, J {ev["J"].item():.8g} vs 4.57910728, P {ev["P"].item():.8g} vs 1.38792612e-4 ({time.time()-t:.1f} s)')
