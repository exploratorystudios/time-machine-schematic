# Exact gradients (tunings and position shifts) and fast add/remove scores vs direct calculation.
import sys, time, math, types, numpy as np, torch
sys.path.insert(0, '.'); import chamber_search as cs
M = cs.Model('../geometry.json')
A = types.SimpleNamespace(shift=1, maxshift=0.6, hmin=0.2, hcap=240, tune=50, greedy=8)
S = cs.Search(M, A, log=lambda s: None)
D, masses, hist = cs.load_resume(M, '../../tests/temporal-field-lab/studies/gsculpt-g3-resume.json')
gamma = hist[-1]['gamma'] * 1.15; pot = S.make_pot(D, masses, 0.2)
t = time.time(); g = S.evaluate(D, pot, gamma, grad=True); print(f'gradient evaluation {time.time()-t:.1f} s')
f = lambda: math.log(S.evaluate(D, pot, gamma)['ratio'])
for i in [3, 40]:
    a = D.sel[i]; h = 1e-3; o = D.th[a]
    D.th[a] = o + h; fp = f(); D.th[a] = o - h; fm = f(); D.th[a] = o
    print(f'theta set {i}: exact {g["gth"][i]:.6e}  finite-diff {(fp-fm)/(2*h):.6e}')
done = 0
for i, a in enumerate(D.sel):
    if done >= 3 or not len(D.u[a]): continue
    for c in range(len(D.u[a])):
        h = 1e-3; o = D.u[a].copy(); D.u[a][c] += h; fp = f(); D.u[a] = o.copy(); D.u[a][c] -= h; fm = f(); D.u[a] = o
        print(f'shift set {i} dof {c} (r={np.linalg.norm(M.sets[a]["d0"]):.1f} m, heavy={masses[a]/M.EARTH:.2f} Earths): exact {g["gu"][i][c]:.6e}  finite-diff {(fp-fm)/(2*h):.6e}')
    done += 1
# a heavy inner set too
inner = [i for i, a in enumerate(D.sel) if masses[a] > 1 * M.EARTH and len(D.u[a])]
for i in inner[:1]:
    a = D.sel[i]; h = 1e-3; o = D.u[a].copy(); D.u[a][0] += h; fp = f(); D.u[a] = o.copy(); D.u[a][0] -= h; fm = f(); D.u[a] = o
    print(f'shift HEAVY set {i} (r={np.linalg.norm(M.sets[a]["d0"]):.1f} m, {masses[a]/M.EARTH:.2f} Earths): exact {g["gu"][i][0]:.6e}  finite-diff {(fp-fm)/(2*h):.6e}')
# fast add/remove scores vs direct solves
logs = []; S.log = logs.append
ev = S.evaluate(D, pot, gamma); m = len(D.sel)
import copy
def direct(sel_new):
    D2 = cs.Design(M, sel_new, [D.th.get(a, M.TH0) for a in sel_new], [D.u.get(a, np.zeros(M.sets[a]['B'].shape[1])) for a in sel_new])
    return S.evaluate(D2, pot, gamma)['ratio']
# monkeypatch greedy to capture its candidate table: run one step and compare the chosen move with a direct solve
S2 = cs.Search(M, A, log=logs.append); Dg = copy.deepcopy(D); Dg.M = M
before = list(Dg.sel); S2.greedy(Dg, pot, gamma, 1)
print('greedy move:', logs[-1] if logs else 'none')
if logs:
    rat_fast = float(logs[-1].split('ratio x')[1]) * M.REF
    print(f'fast score {rat_fast/M.REF:.4g} vs direct solve {direct(Dg.sel)/M.REF:.4g}')
