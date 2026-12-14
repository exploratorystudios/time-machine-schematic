import sys, math, types, numpy as np, torch
sys.path.insert(0, '.'); import chamber_search as cs
M = cs.Model('../geometry.json', log=lambda s: None)
A = types.SimpleNamespace(shift=1, maxshift=0.6, hmin=0.2, hcap=240, tune=300, greedy=0, rounds=3, shiftstep=0.05)
S = cs.Search(M, A, log=print)
D, masses, hist = cs.load_resume(M, '../../tests/temporal-field-lab/studies/gsculpt-g3-resume.json')
gamma = hist[-1]['gamma'] * 1.15; pot = S.make_pot(D, masses, 0.2)
print('collision free at start:', S.collision_free(D))
th, U = D.tensors(); Pm, Sm = M.members(D.sel, U); dm = torch.cdist(Pm, Pm); dm.fill_diagonal_(1e9); print('min member distance', dm.min().item())
ev = S.evaluate(D, pot, gamma); r0 = S.tune_theta(D, ev, 300); print('tuned', r0 / M.REF)
g = S.evaluate(D, pot, gamma, grad=True); gu = g['gu']; k = M.k
gn = math.sqrt(sum(float((x / k) @ (x / k)) for x in gu)); print('gn', gn, 'ratio at grad', g['ratio'] / M.REF)
for step in [0.05, 0.01, 0.002, 4e-4]:
    old = {a: D.u[a].copy() for a in D.sel}
    for i, a in enumerate(D.sel):
        if len(gu[i]): D.u[a] = D.u[a] + step * gu[i] / gn / k ** 2
    cf = S.collision_free(D); r_before_tune = S.evaluate(D, pot, gamma)['ratio']
    print(f'step {step}: collision free {cf}, ratio right after move {r_before_tune / M.REF:.6f} (predicted +{step * gn / k:.2e} in log)')
    D.u = old
