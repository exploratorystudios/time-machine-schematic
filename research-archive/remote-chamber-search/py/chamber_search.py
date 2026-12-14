"""
Time Stasis Chamber: sculpting the charged-chamber design INSIDE its own gravity (PyTorch; GPU if present).

Physics (identical to the JavaScript study scripts, which this reproduces):
  * Each Time Chamber is a lossless resonant temporal-charge scatterer, 1/alpha = (k/4pi)(cot(theta) + i).
    theta is its tuning (springs/magnets of the holding mechanism).
  * 48-fold mirror symmetry: one unknown per symmetric set of chambers (symmetry-reduced Foldy-Lax solve).
  * Masses: Strong-Wave minimum (exact pure-tone strokes, fit-to-gap) at the power the design needs for the
    0.952 wave lag, m = KM * P_target * |U|^2 / P * k / F(k * 0.45 * nearest-neighbour distance).
  * Those masses make a static potential U; waves travel as in index n = 1 + 2U, i.e. every path picks up the
    phase 2k * integral(U dl).
    - Heavy chambers are exact Plummer spheres of their own size (analytic line integral).
    - Light chambers are a smooth radial profile.
  * Gravity is raised gradually (gamma: 0 -> 1 times the self-consistent potential). At each step the design
    adapts with:
    - each set's tuning theta,
    - each set's POSITION (small shifts inside its symmetry plane/line, by the exact gradient), and
    - adding/removing whole sets (all candidates scored at once by exact low-rank updates of the solve).
  * Only the waves are scored (clock lag per watt); the chambers' weight is reported, never counted.
"""
import json, math, time, os, sys, argparse
import numpy as np
import torch
import torch.utils.checkpoint

TWO_PI = 2 * math.pi
GLX = [-.9602898565, -.7966664774, -.5255324099, -.1834346425, .1834346425, .5255324099, .7966664774, .9602898565]
GLW = [.1012285363, .2223810345, .3137066459, .3626837834, .3626837834, .3137066459, .2223810345, .1012285363]
PERMS = [(0, 1, 2), (0, 2, 1), (1, 0, 2), (1, 2, 0), (2, 0, 1), (2, 1, 0)]
SIGNS = [(a, b, c) for a in (1, -1) for b in (1, -1) for c in (1, -1)]
OPS = []
for P in PERMS:
    for s in SIGNS:
        M = np.zeros((3, 3))
        for i in range(3): M[i, P[i]] = s[i]
        OPS.append(M)
OPS = np.array(OPS)          # (48,3,3): member displacement = OPS[o] @ rep displacement


def jsround(v): return math.floor(v * 100 + 0.5)
def key(p): return ','.join(str(jsround(v)) for v in p)


class Model:
    def __init__(self, geo_path, design_override=None, rmax=40.0, pool_dist=1.5, device=None, phase_dtype=None, log=print):
        g = json.load(open(geo_path))
        self.g = g; self.log = log
        self.k = g['k']; self.C = np.array(g['C'], float); self.TH0 = g['TH0']; self.TARGET = g['TARGET']
        self.REF = g['REF']; self.LAGSCALE = g['LAGSCALE']; self.KM = g['KM']
        self.Gc2 = g['G'] / g['c'] ** 2; self.EARTH = g['EARTH']
        self.dev = torch.device(device or ('cuda' if torch.cuda.is_available() else 'cpu'))
        self.pdt = getattr(torch, phase_dtype) if phase_dtype else (torch.float32 if self.dev.type == 'cuda' else torch.float64)
        self.f64 = torch.float64; self.c128 = torch.complex128
        # working-set size (elements per heavy block); scaled to the GPU's memory
        self.budget = (torch.cuda.get_device_properties(self.dev).total_memory / 400) if self.dev.type == 'cuda' else 2e7
        EM = np.array(g['EM']); self.EMp = EM[:, :3]
        self.EM = torch.tensor(EM, dtype=self.f64, device=self.dev)
        LS = np.array(g['LS']); self.LSp = LS[:, :3]; self.LSw = LS[:, 3]; self.LSr = LS[:, 4]; self.NS = len(LS)
        self.FP = np.array(g['FP']); self.nd = g['nd']; self.RR = g['RR']; self.hh = g['hh']
        self.kappa = self.RR ** 2 * 4 * math.pi / (self.nd * self.hh)
        st = np.array(g['stroke']); F = np.maximum.accumulate(st[:, 1]); self.st_kL = st[:, 0]; self.st_F = F; self.st_old = st[:, 2]
        # ---- candidate grid and symmetric sets (same construction and order as the JS scripts)
        H = 1.4; N = math.ceil(rmax / H); C = self.C; grid = []
        for i in range(-N, N + 1):
            for j in range(-N, N + 1):
                for l in range(-N, N + 1):
                    d = np.array([i * H, j * H, l * H]); r = math.sqrt((d * d).sum())
                    if r < 1.4 or r > rmax: continue
                    p = C + d
                    if (np.sqrt(((self.EMp - p) ** 2).sum(1)) < 1.5).any(): continue
                    grid.append(p)
        seen = set(); sets = []
        for p in grid:
            kk = key(p)
            if kk in seen: continue
            mem = self._images(p - C)
            for (q, o) in mem: seen.add(key(C + q))
            Q = np.array([q for q, o in mem]); D = np.sqrt(((Q[:, None] - Q[None]) ** 2).sum(-1)) + np.eye(len(Q)) * 1e9
            if D.min() < 1.0: continue
            sets.append({'d0': p - C, 'ops': np.array([o for q, o in mem])})
        if abs(rmax - 40) < 1e-9 and len(sets) != len(g['allReps']):
            raise RuntimeError(f'grid mismatch: {len(sets)} sets vs {len(g["allReps"])} in the JS export')
        design = design_override if design_override is not None else g['design']
        dkeys = set(key(p) for p in design); dpts = np.array(design)
        def near(p): return (np.abs(dpts - p).max(1) <= pool_dist).any() and (np.sqrt(((dpts - p) ** 2).sum(1)) <= pool_dist + 1e-9).any()
        pool = [s for s in sets if key(C + s['d0']) in dkeys or near(C + s['d0'])]
        for s in pool:
            stab = [M for M in OPS if np.abs(M @ s['d0'] - s['d0']).max() < 1e-9]
            Pm = np.mean(stab, 0); w, v = np.linalg.eigh(Pm); s['B'] = v[:, w > 0.5]   # allowed shift directions
            s['cnt'] = len(s['ops']); s['key'] = key(C + s['d0'])
        self.sets = pool; self.n = len(pool)
        self.sel0 = [i for i, s in enumerate(pool) if s['key'] in dkeys]
        log(f'pool: {self.n} symmetric sets ({sum(s["cnt"] for s in pool)} positions); start design '
            f'{sum(pool[i]["cnt"] for i in self.sel0)} chambers in {len(self.sel0)} sets; device {self.dev}, phase dtype {self.pdt}')

    def _images(self, d):
        out = {};
        for o, M in enumerate(OPS):
            q = M @ d; kk = key(self.C + q)
            if kk not in out: out[kk] = (q, o)
        return list(out.values())

    # ---------------- geometry of the current design
    def members(self, idx, U):
        """positions (torch, differentiable in U) of all members of the given sets, plus set index per member"""
        P, S = [], []
        for j, (a, u) in enumerate(zip(idx, U)):
            s = self.sets[a]
            d = torch.tensor(s['d0'], dtype=self.f64, device=self.dev)
            if u is not None and u.numel(): d = d + torch.tensor(s['B'], dtype=self.f64, device=self.dev) @ u
            ops = torch.tensor(OPS[s['ops']], dtype=self.f64, device=self.dev)
            P.append(torch.tensor(self.C, dtype=self.f64, device=self.dev) + ops @ d)
            S.append(torch.full((len(s['ops']),), j, dtype=torch.long, device=self.dev))
        return torch.cat(P), torch.cat(S)

    def nn_of(self, Pm, Sm, m):
        """nearest distance from each set's chambers to any other chamber (own set included)"""
        D = torch.cdist(Pm, Pm); D.fill_diagonal_(1e9)
        dmin = D.min(1).values
        out = torch.full((m,), 1e9, dtype=self.f64, device=self.dev); out = out.scatter_reduce(0, Sm, dmin, reduce='amin')
        return out

    def stroke_F(self, kL, which='F'):
        tab = self.st_F if which == 'F' else self.st_old
        x = np.clip(kL, self.st_kL[0], self.st_kL[-1])
        return np.exp(np.interp(np.log(x), np.log(self.st_kL), np.log(tab)))

    # ---------------- gravity: potential model and path phases
    def potential(self, Pm, Sm, mass_set, nn_set, hmin, hcap=2000):
        gm = (self.Gc2 * mass_set)[Sm]; a = (0.45 * nn_set)[Sm]
        gmn = gm.detach().cpu().numpy(); order = np.argsort(-gmn, kind='stable')
        thr = hmin * self.EARTH * self.Gc2; nh = 0
        while nh < len(order) and nh < hcap and gmn[order[nh]] > thr: nh += 1
        hv = torch.tensor(order[:nh], device=self.dev); lt = order[nh:]
        NRB, RB = 400, 80.0
        r = np.sqrt(((Pm.detach().cpu().numpy()[lt] - self.C) ** 2).sum(1)); b = np.minimum(NRB, np.floor(r / RB * NRB)).astype(int)
        encl = np.zeros(NRB + 1); outer = np.zeros(NRB + 1)
        np.add.at(encl, b, gmn[lt]); np.add.at(outer, b, gmn[lt] / np.maximum(r, 1e-3))
        own = encl.copy(); encl = np.cumsum(encl); outer = np.cumsum(outer[::-1])[::-1].copy()
        T = lambda x: torch.tensor(x, dtype=self.f64, device=self.dev)
        return {'hv': hv, 'HG': gm[hv].detach(), 'HA': a[hv].detach(), 'nh': nh,
                'prev': T(np.concatenate([[0.0], encl[:-1]])), 'next': T(np.concatenate([outer[1:], [0.0]])), 'own': T(own), 'NRB': NRB, 'RB': RB}

    def Ul(self, pot, r):
        NRB, RB = pot['NRB'], pot['RB']
        b = torch.clamp(torch.floor(r / RB * NRB), max=NRB).long(); rr = torch.clamp(r, min=0.3)
        return pot['prev'][b] / rr + pot['next'][b] + pot['own'][b] / rr

    def _hblock(self, Pd, e, Ld, Hh, HA2, HG):
        pa = Pd[:, None, :] - Hh[None]                                                     # R,h,3
        sa = torch.bmm(e, pa.transpose(1, 2))                                              # R,M,h
        dp = torch.sqrt(torch.clamp((pa * pa).sum(-1)[:, None, :] - sa * sa + HA2[None, None, :], min=1e-6))
        return ((torch.asinh((sa + Ld[..., None]) / dp) - torch.asinh(sa / dp)) * HG).sum(-1).to(self.f64)

    def phase(self, P, Q, pot, HP):
        """2k * integral of U along straight segments P[r] -> Q[m]  (R x M)"""
        dt = self.pdt
        dx = Q[None, :, :] - P[:, None, :]; L2 = (dx * dx).sum(-1); L = torch.sqrt(torch.where(L2 > 1e-18, L2, torch.ones_like(L2))) * (L2 > 1e-18); Lc = torch.clamp(L, min=1e-9)
        e = (dx / Lc[..., None]).to(dt); Ld = L.to(dt)
        s = torch.zeros(Ld.shape, dtype=self.f64, device=self.dev)
        nh = HP.shape[0]; hb = max(1, min(nh, int(self.budget // max(1, P.shape[0] * Q.shape[0]))))
        Pd = P.to(dt); need_grad = torch.is_grad_enabled() and (P.requires_grad or Q.requires_grad or HP.requires_grad)
        for h0 in range(0, nh, hb):
            args = (Pd, e, Ld, HP[h0:h0 + hb].to(dt), (pot['HA'][h0:h0 + hb] ** 2).to(dt), pot['HG'][h0:h0 + hb].to(dt))
            s = s + (torch.utils.checkpoint.checkpoint(self._hblock, *args, use_reentrant=False) if need_grad else self._hblock(*args))
        Cc = torch.tensor(self.C, dtype=self.f64, device=self.dev); l = torch.zeros_like(L)
        for x, w in zip(GLX, GLW):
            t = (x + 1) / 2; pt = P[:, None, :] + t * dx - Cc
            l = l + w * self.Ul(pot, torch.sqrt((pt * pt).sum(-1) + 1e-30))
        out = 2 * self.k * (s + l * L / 2)
        return torch.where(L < 1e-9, torch.zeros_like(out), out)

    def tables(self, rows, Pm, Sm, m, pot, HP, gamma, incident=True, chunk=None):
        """S[r, j] = sum over members of set j of exp(-i(k r + gamma*phi))/(4 pi r), and the lasers' incident field"""
        R = rows.shape[0]; S = torch.zeros((R, m), dtype=self.c128, device=self.dev); I = torch.zeros(R, dtype=self.c128, device=self.dev)
        chunk = chunk or max(1, int(self.budget / 4 // max(1, Pm.shape[0] + self.EM.shape[0])))
        EMp = self.EM[:, :3]; EA = self.EM[:, 3]; EP = self.EM[:, 4]
        for r0 in range(0, R, chunk):
            Pr = rows[r0:r0 + chunk]
            S[r0:r0 + chunk] = self._Schunk(Pr, Pm, Sm, m, pot, HP, gamma)
            if incident: I[r0:r0 + chunk] = self._Ichunk(Pr, pot, HP, gamma, EMp, EA, EP)
        return S, I

    def _Schunk(self, Pr, Pm, Sm, m, pot, HP, gamma):
        dx = Pm[None] - Pr[:, None]; r2 = (dx * dx).sum(-1); ok = r2 > 1e-18; rc = torch.sqrt(torch.where(ok, r2, torch.ones_like(r2)))
        ph = self.k * rc
        if gamma: ph = ph + gamma * self.phase(Pr, Pm, pot, HP)
        val = torch.where(ok, torch.exp(-1j * ph.to(self.c128)) / (4 * math.pi * rc), torch.zeros((), dtype=self.c128, device=self.dev))
        out = torch.zeros((Pr.shape[0], m), dtype=self.c128, device=self.dev)
        return out.index_add(1, Sm, val)

    def _Ichunk(self, Pr, pot, HP, gamma, EMp, EA, EP):
        dx = Pr[:, None] - EMp[None]; r = torch.sqrt((dx * dx).sum(-1)); bad = (r < 0.35).any(1)
        ph = EP[None] + self.k * r
        if gamma: ph = ph + gamma * self.phase(EMp, Pr, pot, HP).T
        val = (EA[None] / r) * torch.exp(-1j * ph.to(self.c128))
        I = val.sum(1)
        return torch.where(bad, torch.zeros_like(I), I)

    # ---------------- solve and objective
    def alpha(self, th):
        a = 4 * math.pi / self.k * torch.sin(th)
        return torch.complex(a * torch.cos(th), -a * torch.sin(th))

    def objective(self, S, I, th, m, skip):
        """S, I: tables for rows [m reps | NS lag samples | far points | core]. skip: bool mask of skipped lag samples."""
        al = self.alpha(th); K = torch.eye(m, dtype=self.c128, device=self.dev) - S[:m] * al[None, :]
        X = torch.linalg.solve(K, I[:m]); U = al * X
        oL = m; oF = m + self.NS
        psiL = I[oL:oF] + S[oL:oF] @ U
        w = torch.tensor(self.LSw / self.LSr, dtype=self.f64, device=self.dev) * (~skip)
        J = (w * (psiL.real ** 2 + psiL.imag ** 2)).sum()
        psiF = I[oF:oF + 2 * self.nd] + S[oF:oF + 2 * self.nd] @ U
        A, B = psiF[0::2], psiF[1::2]
        P = self.kappa * (A.imag * B.real - A.real * B.imag).sum()
        return J / P, J, P, U, K, X


class Design:
    """current selection, tunings and shifts"""
    def __init__(self, M, sel, theta=None, u=None):
        self.M = M; self.sel = list(sel)
        self.th = {a: (theta[i] if theta is not None else M.TH0) for i, a in enumerate(self.sel)}
        self.u = {a: (np.array(u[i]) if u is not None else np.zeros(M.sets[a]['B'].shape[1])) for i, a in enumerate(self.sel)}

    def tensors(self, grad=False):
        M = self.M
        th = torch.tensor([self.th[a] for a in self.sel], dtype=M.f64, device=M.dev, requires_grad=grad)
        U = [torch.tensor(self.u[a], dtype=M.f64, device=M.dev, requires_grad=grad) for a in self.sel]
        return th, U

    def rows(self, Pm):
        M = self.M; m = len(self.sel); starts = np.cumsum([0] + [M.sets[a]['cnt'] for a in self.sel])[:-1]
        reps = Pm[torch.tensor(starts, device=M.dev)]
        T = lambda x: torch.tensor(np.asarray(x), dtype=M.f64, device=M.dev)
        return torch.cat([reps, T(M.LSp), T(M.FP), T(M.C)[None]])

    def skipmask(self, Pm):
        M = self.M; D = torch.cdist(torch.tensor(M.LSp, dtype=M.f64, device=M.dev), Pm)
        return (D < 0.5).any(1)


class Search:
    def __init__(self, M, args, log=print):
        self.M = M; self.a = args; self.log = log; self.t0 = time.time(); self.uid = 0
        self.fast = bool(getattr(args, 'fast', 1))
        if self.fast: self._fast_init()

    def mins(self): return f'{(time.time() - self.t0) / 60:.1f} min'

    # potential from the current masses (gamma applied separately)
    def make_pot(self, D, masses, hmin):
        M = self.M; th, U = D.tensors(); Pm, Sm = M.members(D.sel, U)
        nn = M.nn_of(Pm, Sm, len(D.sel)); ms = torch.tensor([masses[a] for a in D.sel], dtype=M.f64, device=M.dev)
        pot = M.potential(Pm, Sm, ms, nn, hmin, self.a.hcap if hmin == self.a.hmin else 2000); pot['ref'] = (list(D.sel), {a: D.u[a].copy() for a in D.sel})
        pot['HP'] = Pm[pot['hv']].detach(); self.uid += 1; pot['uid'] = self.uid
        return pot

    def heavy_positions(self, pot, Pm, Sm, D):
        """heavy chambers follow their sets' shifts (positions recomputed from the current design)"""
        if pot is None: return None
        sel0, u0 = pot['ref']
        if list(D.sel) == sel0: return Pm[pot['hv']]
        # selection changed since the potential was built: rebuild member positions of the old selection
        M = self.M; U = [torch.tensor(u0[a], dtype=M.f64, device=M.dev) for a in sel0]
        P0, _ = M.members(sel0, U); return P0[pot['hv']]

    def evaluate(self, D, pot, gamma, grad=False):
        M = self.M; th, U = D.tensors(grad=False); m = len(D.sel)
        with torch.no_grad():
            Pm, Sm = M.members(D.sel, U)
            if self.fast: S, I = self._tables_fast(D, pot, gamma, Pm, Sm)
            else:
                HP = self.heavy_positions(pot, Pm, Sm, D); rows = D.rows(Pm); S, I = M.tables(rows, Pm, Sm, m, pot, HP, gamma)
            skip = D.skipmask(Pm)
        if not grad:
            with torch.no_grad():
                ratio, J, P, Uv, K, X = M.objective(S, I, th, m, skip)
            return {'ratio': ratio.item(), 'J': J, 'P': P, 'U': Uv, 'K': K, 'X': X, 'S': S, 'I': I, 'skip': skip, 'Pm': Pm, 'Sm': Sm}
        # gradient: (1) w.r.t. tunings and table entries, (2) table entries -> positions (chunked recompute)
        thg = th.clone().requires_grad_(True); Sl = S.clone().requires_grad_(True); Il = I.clone().requires_grad_(True)
        ratio, J, P, Uv, K, X = M.objective(Sl, Il, thg, m, skip)
        torch.log(ratio).backward()
        gth = thg.grad.detach().cpu().numpy(); gS = Sl.grad.detach(); gI = Il.grad.detach()
        gu = ((self.position_grad_fast if self.fast else self.position_grad)(D, pot, gamma, gS, gI)) if self.a.shift else [np.zeros(0)] * m
        return {'ratio': ratio.item(), 'gth': gth, 'gu': gu}

    def position_grad(self, D, pot, gamma, gS, gI):
        M = self.M; m = len(D.sel); R = gS.shape[0]
        _, U = D.tensors(grad=True)
        usz = [u.numel() for u in U]
        acc = [torch.zeros(n, dtype=M.f64, device=M.dev) for n in usz]
        moving_heavy = pot is not None and list(D.sel) == pot['ref'][0]
        chunk = max(1, int(M.budget / 8 // max(1, sum(M.sets[a]['cnt'] for a in D.sel) + M.EM.shape[0])))
        EMp = M.EM[:, :3]; EA = M.EM[:, 3]; EP = M.EM[:, 4]
        for r0 in range(0, R, chunk):
            Ug = [u.detach().clone().requires_grad_(u.numel() > 0) for u in U]
            Pm, Sm = M.members(D.sel, Ug)
            HP = Pm[pot['hv']] if moving_heavy else self.heavy_positions(pot, Pm.detach(), Sm, D)
            if not gamma: HP = None
            rows = D.rows(Pm)[r0:r0 + chunk]
            Sc = M._Schunk(rows, Pm, Sm, m, pot, HP, gamma); Ic = M._Ichunk(rows, pot, HP, gamma, EMp, EA, EP)
            sur = (gS[r0:r0 + chunk].conj() * Sc).real.sum() + (gI[r0:r0 + chunk].conj() * Ic).real.sum()
            req = [u for u in Ug if u.requires_grad]
            if not req: break
            gr = torch.autograd.grad(sur, req, allow_unused=True)
            it = iter(gr)
            for j, u in enumerate(Ug):
                if u.requires_grad:
                    g = next(it)
                    if g is not None: acc[j] += g
        return [a.detach().cpu().numpy() for a in acc]

    # ================= fast path: gravity phases cached per gravity step =================
    # Gravity paths depend only on where the two end points are and on the potential, which is fixed within a gravity
    # step. They are computed once and reused; tunings, add/remove scoring and the flat part are recomputed exactly.
    def _fast_init(self):
        M = self.M
        T = lambda x: torch.tensor(np.asarray(x), dtype=M.f64, device=M.dev)
        self.FRfix = torch.cat([T(M.LSp), T(M.FP), T(M.C)[None]]); self.nfix = self.FRfix.shape[0]
        allP, _ = M.members(list(range(len(M.sets))), [None] * len(M.sets))
        starts = np.cumsum([0] + [st['cnt'] for st in M.sets])[:-1]
        self.CR = allP[torch.tensor(starts, device=M.dev)]                      # every candidate set's grid representative
        self.FR = torch.cat([self.FRfix, self.CR]); self.gc = None; self.frz = None

    def gphase(self, P, Q, pot):
        M = self.M; out = torch.empty((P.shape[0], Q.shape[0]), dtype=M.pdt, device=M.dev)
        rc = max(1, int(M.budget / 8 // max(1, Q.shape[0])))
        with torch.no_grad():
            for r0 in range(0, P.shape[0], rc): out[r0:r0 + rc] = M.phase(P[r0:r0 + rc], Q, pot, pot['HP']).to(M.pdt)
        return out

    def phase_pairs(self, P, Q, pot):
        """gravity phase along P[i] -> Q[i] (paired), same formulas as Model.phase"""
        M = self.M; dt = M.pdt; HP = pot['HP']
        with torch.no_grad():
            dx = Q - P; L2 = (dx * dx).sum(-1); okL = L2 > 1e-18
            L = torch.sqrt(torch.where(okL, L2, torch.ones_like(L2))) * okL
            e = (dx / torch.clamp(L, min=1e-9)[:, None]).to(dt); Ld = L.to(dt); Pd = P.to(dt)
            s = torch.zeros(L.shape, dtype=M.f64, device=M.dev); nh = HP.shape[0]
            hb = max(1, min(max(nh, 1), int(M.budget // max(1, P.shape[0]))))
            for h0 in range(0, nh, hb):
                Hh = HP[h0:h0 + hb].to(dt); HA2 = (pot['HA'][h0:h0 + hb] ** 2).to(dt); HG = pot['HG'][h0:h0 + hb].to(dt)
                pa = Pd[:, None, :] - Hh[None]; sa = (e[:, None, :] * pa).sum(-1)
                dp = torch.sqrt(torch.clamp((pa * pa).sum(-1) - sa * sa + HA2[None], min=1e-6))
                s = s + ((torch.asinh((sa + Ld[:, None]) / dp) - torch.asinh(sa / dp)) * HG).sum(-1).to(M.f64)
            Cc = torch.tensor(M.C, dtype=M.f64, device=M.dev); l = torch.zeros_like(L)
            for x, w in zip(GLX, GLW):
                t = (x + 1) / 2; pt = P + t * dx - Cc
                l = l + w * M.Ul(pot, torch.sqrt((pt * pt).sum(-1) + 1e-30))
            out = 2 * M.k * (s + l * L / 2)
            return torch.where(L < 1e-9, torch.zeros_like(out), out).to(M.pdt)

    def _gc(self, pot):
        if self.gc is None or self.gc['uid'] != pot['uid']:
            self.gc = None
            if self.M.dev.type == 'cuda': torch.cuda.empty_cache()
            self.gc = {'uid': pot['uid'], 'cols': {}, 'cand': {}, 'self': {}, 'inc': self.gphase(self.M.EM[:, :3], self.FR, pot)}
        return self.gc

    @staticmethod
    def _ukey(a, u): return (a, np.asarray(u, dtype=np.float64).tobytes())

    def cols_phase(self, D, pot, Pm):
        """gravity phases: rows FR (lag samples, far points, core, candidate representatives) x selected members"""
        M = self.M; gc = self._gc(pot)
        keys = self.frz['keys'] if self.frz is not None else [self._ukey(a, D.u[a]) for a in D.sel]
        starts = np.cumsum([0] + [M.sets[a]['cnt'] for a in D.sel])
        miss = [i for i, kk in enumerate(keys) if kk not in gc['cols']]
        if miss:
            if len(gc['cols']) > 3 * len(keys):                                  # drop entries of old positions
                keep = set(keys); gc['cols'] = {kk: v for kk, v in gc['cols'].items() if kk in keep}
            idx = torch.cat([torch.arange(int(starts[i]), int(starts[i + 1]), device=M.dev) for i in miss])
            blk = self.gphase(self.FR, Pm[idx].detach(), pot); o = 0
            for i in miss:
                c = M.sets[D.sel[i]]['cnt']; gc['cols'][keys[i]] = blk[:, o:o + c].clone(); o += c
            del blk
        return torch.cat([gc['cols'][kk] for kk in keys], 1)

    def _phases(self, D, pot, gamma, Pm):
        """gravity phases for the rows [representatives | lag samples | far points | core] and for the lasers"""
        if not gamma or pot is None: return None, None
        M = self.M; m = len(D.sel)
        PHc = self.cols_phase(D, pot, Pm)
        if self.frz is not None: PHr, PHir = self.frz['PHr'], self.frz['PHir']
        else:
            starts = np.cumsum([0] + [M.sets[a]['cnt'] for a in D.sel])[:-1]; reps = Pm[torch.tensor(starts, device=M.dev)].detach()
            PHr = self.gphase(reps, Pm.detach(), pot); PHir = self.gphase(M.EM[:, :3], reps, pot)
        inc = self._gc(pot)['inc']
        return torch.cat([PHr, PHc[:self.nfix]]), torch.cat([PHir, inc[:, :self.nfix]], 1)

    def S_from(self, R, Pm, Sm, m, PH, gamma):
        M = self.M; n = R.shape[0]; chunk = max(1, int(M.budget / 4 // max(1, Pm.shape[0]))); outs = []
        for r0 in range(0, n, chunk):
            dx = Pm[None] - R[r0:r0 + chunk, None]; r2 = (dx * dx).sum(-1); ok = r2 > 1e-18
            rc = torch.sqrt(torch.where(ok, r2, torch.ones_like(r2))); ph = M.k * rc
            if PH is not None and gamma: ph = ph + gamma * PH[r0:r0 + chunk].to(M.f64)
            val = torch.where(ok, torch.exp(-1j * ph.to(M.c128)) / (4 * math.pi * rc), torch.zeros((), dtype=M.c128, device=M.dev))
            outs.append(torch.zeros((val.shape[0], m), dtype=M.c128, device=M.dev).index_add(1, Sm, val))
        return torch.cat(outs)

    def I_from(self, R, PHi, gamma):
        M = self.M; EMp = M.EM[:, :3]; EA = M.EM[:, 3]; EP = M.EM[:, 4]
        chunk = max(1, int(M.budget / 4 // max(1, EMp.shape[0]))); outs = []
        for r0 in range(0, R.shape[0], chunk):
            dx = R[r0:r0 + chunk, None] - EMp[None]; r = torch.sqrt((dx * dx).sum(-1)); bad = (r < 0.35).any(1)
            ph = EP[None] + M.k * r
            if PHi is not None and gamma: ph = ph + gamma * PHi[:, r0:r0 + chunk].T.to(M.f64)
            I = ((EA[None] / r) * torch.exp(-1j * ph.to(M.c128))).sum(1)
            outs.append(torch.where(bad, torch.zeros_like(I), I))
        return torch.cat(outs)

    def _tables_fast(self, D, pot, gamma, Pm, Sm):
        M = self.M; m = len(D.sel)
        starts = np.cumsum([0] + [M.sets[a]['cnt'] for a in D.sel])[:-1]; reps = Pm[torch.tensor(starts, device=M.dev)]
        PH, PHi = self._phases(D, pot, gamma, Pm)
        rows = torch.cat([reps, self.FRfix])
        return self.S_from(rows, Pm, Sm, m, PH, gamma), self.I_from(rows, PHi, gamma)

    def position_grad_fast(self, D, pot, gamma, gS, gI):
        """position gradient with the gravity phases held at their values (exact flat part)"""
        M = self.M; m = len(D.sel)
        _, U = D.tensors(grad=True); Pm, Sm = M.members(D.sel, U)
        with torch.no_grad(): PH, PHi = self._phases(D, pot, gamma, Pm.detach())
        starts = np.cumsum([0] + [M.sets[a]['cnt'] for a in D.sel])[:-1]; reps = Pm[torch.tensor(starts, device=M.dev)]
        rows = torch.cat([reps, self.FRfix]); n = rows.shape[0]
        req = [u for u in U if u.numel()]; acc = [torch.zeros(u.numel(), dtype=M.f64, device=M.dev) for u in U]
        if not req: return [a.cpu().numpy() for a in acc]
        chunk = max(1, int(M.budget / 8 // max(1, Pm.shape[0] + M.EM.shape[0])))
        for r0 in range(0, n, chunk):
            sl = slice(r0, r0 + chunk)
            Sc = self.S_from(rows[sl], Pm, Sm, m, None if PH is None else PH[sl], gamma)
            Ic = self.I_from(rows[sl], None if PHi is None else PHi[:, sl], gamma)
            sur = (gS[sl].conj() * Sc).real.sum() + (gI[sl].conj() * Ic).real.sum()
            gr = torch.autograd.grad(sur, req, retain_graph=True, allow_unused=True); it = iter(gr)
            for j, u in enumerate(U):
                if u.numel():
                    g = next(it)
                    if g is not None: acc[j] += g
        return [a.detach().cpu().numpy() for a in acc]

    def cand_phases(self, D, pot, gamma, cands, Pc, Sc_, Pm):
        """gravity phases needed to score candidate additions (cached per potential)"""
        if not gamma or pot is None: return None, None, None, None
        M = self.M; gc = self._gc(pot); m = len(D.sel)
        miss = [a for a in cands if a not in gc['cand']]
        if miss:
            Pmiss, Smiss = M.members(miss, [None] * len(miss))
            blk = self.gphase(self.FRfix[:-1], Pmiss, pot)
            st = np.cumsum([0] + [M.sets[a]['cnt'] for a in miss])
            selfph = self.phase_pairs(self.CR[torch.tensor(miss, device=M.dev)][Smiss], Pmiss, pot)
            for i, a in enumerate(miss):
                gc['cand'][a] = blk[:, st[i]:st[i + 1]].clone(); gc['self'][a] = selfph[st[i]:st[i + 1]].clone()
            del blk
        starts = np.cumsum([0] + [M.sets[a]['cnt'] for a in D.sel])[:-1]; reps = Pm[torch.tensor(starts, device=M.dev)].detach()
        PH_c = torch.cat([self.gphase(reps, Pc, pot), torch.cat([gc['cand'][a] for a in cands], 1)])
        ci = torch.tensor([self.nfix + a for a in cands], device=M.dev)
        PH_cs = self.cols_phase(D, pot, Pm)[ci]
        return PH_c, PH_cs, gc['inc'][:, ci], torch.cat([gc['self'][a] for a in cands])

    # ---------------- continuous adaptation
    def tune_theta(self, D, ev, iters):
        """tunings only, on fixed tables (cheap): gradient ascent with backtracking"""
        M = self.M; m = len(D.sel); S, I, skip = ev['S'], ev['I'], ev['skip']
        def fg(thv):
            t = torch.tensor(thv, dtype=M.f64, device=M.dev, requires_grad=True)
            r = M.objective(S, I, t, m, skip)[0]; f = torch.log(r); f.backward()
            return f.item(), t.grad.cpu().numpy()
        th = np.array([D.th[a] for a in D.sel]); f, g = fg(th); step = 0.02
        for it in range(iters):
            gn = np.linalg.norm(g)
            if not gn > 0: break
            moved = False
            for bt in range(14):
                tn = np.clip(th + step * g / gn, 1e-3, math.pi - 1e-3); fn, gnew = fg(tn)
                if fn > f + 1e-9:
                    gain = fn - f; th, f, g = tn, fn, gnew; step *= 1.6; moved = True; break
                step /= 2
            if not moved or step < 1e-8 or gain < 1e-8: break
        for i, a in enumerate(D.sel): D.th[a] = float(th[i])
        return math.exp(f)

    def adapt(self, D, pot, gamma, iters, rounds=None):
        """alternate: tunings to convergence on fixed tables, then one position move along the exact gradient"""
        M = self.M; k = M.k
        ev = self.evaluate(D, pot, gamma); best = self.tune_theta(D, ev, iters)
        rounds = self.a.rounds if rounds is None else rounds
        if not self.a.shift or rounds <= 0: return best
        step = getattr(self, 'shift_step', self.a.shiftstep)     # remembered between calls
        freeze = self.fast and pot is not None and bool(gamma)
        if freeze:
            pre = ({a: D.u[a].copy() for a in D.sel}, dict(D.th), best)
            th0, U0 = D.tensors(); Pm0, _ = M.members(D.sel, U0); PH0, PHi0 = self._phases(D, pot, gamma, Pm0); m0 = len(D.sel)
            self.frz = {'keys': [self._ukey(a, D.u[a]) for a in D.sel], 'PHr': PH0[:m0], 'PHir': PHi0[:, :m0]}
        try:
            best = self._shift_rounds(D, pot, gamma, iters, rounds, step, best)
        finally:
            self.frz = None
        if freeze and any(not np.array_equal(D.u[a], pre[0][a]) for a in D.sel):
            ev = self.evaluate(D, pot, gamma); r = self.tune_theta(D, ev, iters)      # exact check with the new positions
            if r < pre[2]: D.u = pre[0]; D.th = pre[1]; best = pre[2]
            else: best = r
        return best

    def _shift_rounds(self, D, pot, gamma, iters, rounds, step, best):
        M = self.M; k = M.k
        for rnd in range(rounds):
            g = self.evaluate(D, pot, gamma, grad=True); gu = g['gu']
            gn = math.sqrt(sum(float((x / k) @ (x / k)) for x in gu))
            if not gn > 0: break
            moved = False
            for bt in range(10):
                old_u = {a: D.u[a].copy() for a in D.sel}
                for i, a in enumerate(D.sel):
                    if len(gu[i]):
                        D.u[a] = D.u[a] + step * gu[i] / gn / k ** 2
                        if np.linalg.norm(M.sets[a]['B'] @ D.u[a]) > self.a.maxshift: D.u[a] = old_u[a]
                if self.collision_free(D):
                    ev = self.evaluate(D, pot, gamma); r = self.tune_theta(D, ev, iters)
                    if r > best * (1 + 1e-6):
                        best = r; step *= 1.5; moved = True; break
                D.u = old_u; step /= 2.5
            self.shift_step = step
            if not moved: break
        return best

    def collision_free(self, D):
        M = self.M; th, U = D.tensors(); Pm, Sm = M.members(D.sel, U)
        dmat = torch.cdist(Pm, Pm); dmat.fill_diagonal_(1e9)
        return dmat.min().item() >= 1.0 - 1e-9

    # ---------------- add/remove whole sets: all candidates scored at once (exact low-rank updates)
    def greedy(self, D, pot, gamma, steps):
        M = self.M
        for st in range(steps):
            ev = self.evaluate(D, pot, gamma); cur = ev['ratio']; m = len(D.sel)
            th, U = D.tensors(); al = M.alpha(th); K, X, S, I = ev['K'], ev['X'], ev['S'], ev['I']
            Kinv = torch.linalg.inv(K); oL = m; oF = m + M.NS; nF = 2 * M.nd
            Srows = torch.cat([S[oL:oF], S[oF:oF + nF]]); Irows = torch.cat([I[oL:oF], I[oF:oF + nF]])
            nearSel = torch.cdist(torch.tensor(M.LSp, dtype=M.f64, device=M.dev), ev['Pm']) < 0.5
            cntSel = torch.zeros((M.NS, m), dtype=M.f64, device=M.dev).index_add(1, ev['Sm'], nearSel.to(M.f64))
            w = torch.tensor(M.LSw / M.LSr, dtype=M.f64, device=M.dev)
            def score(psi, skipmat):     # psi: rows x Nc ; skipmat: NS x Nc bool
                pL = psi[:M.NS]; J = (w[:, None] * (pL.real ** 2 + pL.imag ** 2) * (~skipmat)).sum(0)
                pF = psi[M.NS:]; A, B = pF[0::2], pF[1::2]; P = M.kappa * (A.imag * B.real - A.real * B.imag).sum(0)
                return J / P, P
            best = None
            # removals
            Xr = X[:, None] - Kinv * (X / torch.diagonal(Kinv))[None, :]
            Ur = al[:, None] * Xr
            psi = Irows[:, None] + Srows @ Ur
            cnt = cntSel.sum(1, keepdim=True)
            skipR = (cnt - cntSel) > 0.5
            rat, P = score(psi, skipR)
            for j in range(m):
                if P[j] > 0 and (best is None or rat[j] > best[0]): best = (rat[j].item(), 'remove', D.sel[j])
            # additions (sets not selected, at their grid positions, not colliding)
            cands = self.candidates(D, ev['Pm'])
            if cands:
                Pc, Sc_ = M.members(cands, [None] * len(cands)); nc = len(cands)
                with torch.no_grad():
                  if self.fast:
                    PH_c, PH_cs, PHi_c, PHself = self.cand_phases(D, pot, gamma, cands, Pc, Sc_, ev['Pm'])
                    reps = D.rows(ev['Pm'])[:m]
                    S_c = self.S_from(torch.cat([reps, self.FRfix[:-1]]), Pc, Sc_, nc, PH_c, gamma)
                    crep = self.CR[torch.tensor(cands, device=M.dev)]
                    S_cs = self.S_from(crep, ev['Pm'], ev['Sm'], m, PH_cs, gamma); I_c = self.I_from(crep, PHi_c, gamma)
                    dxs = Pc - crep[Sc_]; r2s = (dxs * dxs).sum(-1); oks = r2s > 1e-18; rcs = torch.sqrt(torch.where(oks, r2s, torch.ones_like(r2s)))
                    phs = M.k * rcs + (gamma * PHself.to(M.f64) if PHself is not None and gamma else 0)
                    vs = torch.where(oks, torch.exp(-1j * phs.to(M.c128)) / (4 * math.pi * rcs), torch.zeros((), dtype=M.c128, device=M.dev))
                    S_cc = torch.zeros(nc, dtype=M.c128, device=M.dev).index_add(0, Sc_, vs)
                  else:
                    HP = self.heavy_positions(pot, ev['Pm'], ev['Sm'], D)
                    rowsAll = torch.cat([D.rows(ev['Pm'])[:m], torch.tensor(M.LSp, dtype=M.f64, device=M.dev), torch.tensor(M.FP, dtype=M.f64, device=M.dev)])
                    S_c, _ = M.tables(rowsAll, Pc, Sc_, nc, pot, HP, gamma, incident=False)          # (m+NS+nF) x nc
                    starts = np.cumsum([0] + [M.sets[a]['cnt'] for a in cands])[:-1]
                    crep = Pc[torch.tensor(starts, device=M.dev)]
                    S_cs, I_c = M.tables(crep, ev['Pm'], ev['Sm'], m, pot, HP, gamma)                 # nc x m
                    S_cc, _ = M.tables(crep, Pc, Sc_, nc, pot, HP, gamma, incident=False)
                    S_cc = torch.diagonal(S_cc)
                  if True:
                    al_c = M.alpha(torch.full((nc,), M.TH0, dtype=M.f64, device=M.dev))
                    Z = Kinv @ (S_c[:m] * al_c[None, :])                                                 # m x nc
                    s_c = 1 - S_cc * al_c - ((S_cs * al[None, :]) * Z.T).sum(1)
                    x_c = (I_c + (S_cs * al[None, :]) @ X) / s_c
                    Xn = X[:, None] + Z * x_c[None, :]; Un = al[:, None] * Xn; Uc = al_c * x_c
                    psi = Irows[:, None] + Srows @ Un + S_c[m:] * Uc[None, :]
                    nearC = torch.cdist(torch.tensor(M.LSp, dtype=M.f64, device=M.dev), Pc) < 0.5
                    nearCs = torch.zeros((M.NS, nc), dtype=M.f64, device=M.dev).index_add(1, Sc_, nearC.to(M.f64)) > 0.5
                    skipA = (cnt > 0.5) | nearCs
                    rat, P = score(psi, skipA)
                for j in range(nc):
                    if P[j] > 0 and (best is None or rat[j] > best[0]): best = (rat[j].item(), 'add', cands[j])
            if best is None or best[0] <= cur * 1.002: break
            _, kind, a = best
            if kind == 'add':
                D.sel.append(a); D.th[a] = M.TH0; D.u[a] = np.zeros(M.sets[a]['B'].shape[1])
            else:
                D.sel.remove(a); D.th.pop(a); D.u.pop(a)
            s = M.sets[a]; r = np.linalg.norm(s['d0'])
            self.log(f'    {kind} {s["cnt"]} at {r:.1f} m -> ratio x{best[0] / M.REF:.4g}')
        return D

    def candidates(self, D, Pm):
        M = self.M; out = []; inS = set(D.sel)
        Pn = Pm.detach().cpu().numpy()
        for a, s in enumerate(M.sets):
            if a in inS: continue
            Q = M.C + (OPS[s['ops']] @ s['d0'])
            if np.sqrt(((Q[:, None] - Pn[None]) ** 2).sum(-1)).min() < 1.0: continue
            out.append(a)
        return out

    # ---------------- masses (Strong-Wave Law at the power the design needs)
    def masses(self, D, ev):
        M = self.M; m = len(D.sel)
        lagW = ev['ratio'] * M.LAGSCALE; Pt = M.TARGET / lagW
        nn = M.nn_of(ev['Pm'], ev['Sm'], m).cpu().numpy()
        U2 = (ev['U'].abs() ** 2).cpu().numpy(); P = ev['P'].item()
        mm = M.KM * Pt * U2 / P * M.k / M.stroke_F(M.k * 0.45 * nn)
        return {a: mm[i] for i, a in enumerate(D.sel)}, lagW, Pt

    def total(self, D, masses): return sum(self.M.sets[a]['cnt'] * masses[a] for a in D.sel)

    def save(self, D, masses, hist, extra=None):
        M = self.M; th, U = D.tensors(); Pm, Sm = M.members(D.sel, U)
        out = {'hist': hist, 'sets': [{'rep_grid': (M.C + M.sets[a]['d0']).tolist(), 'shift': (M.sets[a]['B'] @ D.u[a]).tolist(),
                                       'u': D.u[a].tolist(), 'theta': D.th[a], 'count': M.sets[a]['cnt'], 'massPerChamber': masses.get(a, 0.0)} for a in D.sel],
               'sites': Pm.cpu().numpy().tolist(), 'setSize': [M.sets[a]['cnt'] for a in D.sel], 'theta': [D.th[a] for a in D.sel],
               'massPerChamber': [masses.get(a, 0.0) for a in D.sel]}
        if extra: out.update(extra)
        json.dump(out, open(self.a.out, 'w'))

    def run(self, D, masses=None, hist=None, gamma0=None, step0=None, prev_ratio=None):
        M, A = self.M, self.a
        ev = self.evaluate(D, None, 0)
        self.log((f'this design with gravity switched off: x{ev["ratio"] / M.REF:.4f} of the flat design (it is tuned for gravity, so this is expected to be low)'
                  if hist else f'flat start: ratio x{ev["ratio"] / M.REF:.4f} of the JS flat design') + f' [{self.mins()}]')
        if masses is None:
            if not A.no_flat_adapt:
                self.adapt(D, None, 0, A.tune); self.greedy(D, None, 0, 2 * A.greedy); self.adapt(D, None, 0, A.tune)
            ev = self.evaluate(D, None, 0); masses, lagW, Pt = self.masses(D, ev)
            self.log(f'gamma=0 adapted: x{ev["ratio"] / M.REF:.4f}, lag/W {lagW:.3e}, power {Pt:.3e} W, mass {self.total(D, masses) / M.EARTH:.1f} Earths [{self.mins()}]')
        hist = hist or []; n0 = len(hist); gamma = gamma0 or A.g0; step = step0 or A.step; prev = prev_ratio or self.evaluate(D, None, 0)['ratio']
        while True:
            pot = self.make_pot(D, masses, A.hmin)
            before = self.evaluate(D, pot, gamma)['ratio']
            after = self.adapt(D, pot, gamma, A.tune)
            if A.greedy: self.greedy(D, pot, gamma, A.greedy); after = self.adapt(D, pot, gamma, A.tune, A.rounds_after)
            for it in range(3):          # make the masses consistent with the adapted design
                ev = self.evaluate(D, pot, gamma); mn, lagW, Pt = self.masses(D, ev)
                change = abs(math.log(self.total(D, mn) / max(1e-300, self.total(D, {a: masses.get(a, mn[a]) for a in D.sel}))))
                masses = mn
                if change < 0.01: break
                pot = self.make_pot(D, masses, A.hmin); after = self.adapt(D, pot, gamma, A.tune, A.rounds_after)
            ev = self.evaluate(D, pot, gamma); masses, lagW, Pt = self.masses(D, ev); after = ev['ratio']
            Uc = gamma * self.U_core(D, masses)
            shifts = [np.linalg.norm(M.sets[a]['B'] @ D.u[a]) for a in D.sel]
            hist.append({'gamma': gamma, 'lagW': lagW, 'power': Pt, 'mass': self.total(D, masses) / M.EARTH, 'chambers': sum(M.sets[a]['cnt'] for a in D.sel),
                         'Ucore': Uc, 'weight': math.sqrt(1 - 2 * Uc + 2 * Uc * Uc), 'ratio': after / M.REF, 'maxShift': max(shifts) if shifts else 0})
            self.log(f'== gamma={gamma:.2e}: on arrival x{before / M.REF:.3g} -> adapted x{after / M.REF:.3g} of flat; lag/W {lagW:.3e}, power {Pt:.3e} W, '
                     f'{hist[-1]["chambers"]} chambers, mass {hist[-1]["mass"]:.4g} Earths, core U {Uc:.2e}, largest shift {hist[-1]["maxShift"] * 1000:.2f} mm [{self.mins()}]')
            self.save(D, masses, hist)
            if gamma >= 1 or len(hist) - n0 >= A.maxsteps: break
            arrival = before / max(prev, 1e-300); prev = after
            if arrival >= 0.8: step = min(step * 1.5, 4)
            elif arrival < 0.4: step = max(1.15, step / 1.6)
            gamma = min(1.0, gamma * step)
        if gamma >= 1 and not A.skipcheck:
            pot = self.make_pot(D, masses, 0.02)
            before = self.evaluate(D, pot, 1.0)['ratio']; after = self.adapt(D, pot, 1.0, 2 * A.tune)
            ev = self.evaluate(D, pot, 1.0); masses, lagW, Pt = self.masses(D, ev); Uc = self.U_core(D, masses, 0.02)
            self.log(f'ACCURATE CHECK ({pot["nh"]} chambers exact): arriving x{before / M.REF:.3g} -> adapted x{ev["ratio"] / M.REF:.3g} of flat; lag/W {lagW:.3e}, '
                     f'power {Pt:.3e} W, mass {self.total(D, masses) / M.EARTH:.4g} Earths, core U {Uc:.2e}, weight alone {math.sqrt(1 - 2 * Uc + 2 * Uc * Uc):.4f} s/s [{self.mins()}]')
            self.save(D, masses, hist, {'accurate': {'lagW': lagW, 'power': Pt, 'mass': self.total(D, masses) / M.EARTH, 'Ucore': Uc}})
        self.log('done')
        return D, masses, hist

    def U_core(self, D, masses, hmin=None):
        M = self.M; pot = self.make_pot(D, masses, hmin if hmin is not None else self.a.hmin)
        th, U = D.tensors(); Pm, Sm = M.members(D.sel, U); HP = Pm[pot['hv']]
        Cc = torch.tensor(M.C, dtype=M.f64, device=M.dev)
        u = (pot['HG'] / torch.sqrt(((HP - Cc) ** 2).sum(1) + pot['HA'] ** 2)).sum()
        return (u + M.Ul(pot, torch.zeros(1, dtype=M.f64, device=M.dev))[0]).item()


def load_resume(M, path):
    R = json.load(open(path)); idx = {s['key']: i for i, s in enumerate(M.sets)}
    if 'sets' in R and R['sets'] and 'rep_grid' in R['sets'][0]:
        sel = [idx[key(s['rep_grid'])] for s in R['sets']]; th = [s['theta'] for s in R['sets']]; u = [s['u'] for s in R['sets']]
        masses = {a: s['massPerChamber'] for a, s in zip(sel, R['sets'])}
    else:     # JavaScript run file
        sel = []; p = 0
        for sz in R['setSize']: sel.append(idx[key(R['sites'][p])]); p += sz
        th = R['theta']; u = None; masses = {a: m for a, m in zip(sel, R['massPerChamber'])}
    return Design(M, sel, th, u), masses, R['hist']


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--geometry', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'geometry.json'))
    ap.add_argument('--out', default='run.json'); ap.add_argument('--log', default=None)
    ap.add_argument('--resume', default=None); ap.add_argument('--rmax', type=float, default=40); ap.add_argument('--pool', type=float, default=1.5)
    ap.add_argument('--g0', type=float, default=1e-4); ap.add_argument('--step', type=float, default=1.5)
    ap.add_argument('--tune', type=int, default=300); ap.add_argument('--greedy', type=int, default=8)
    ap.add_argument('--hmin', type=float, default=0.2); ap.add_argument('--hcap', type=int, default=240); ap.add_argument('--maxshift', type=float, default=0.6)
    ap.add_argument('--fast', type=int, default=1); ap.add_argument('--shift', type=int, default=1); ap.add_argument('--rounds', type=int, default=20); ap.add_argument('--rounds-after', dest='rounds_after', type=int, default=3); ap.add_argument('--shiftstep', type=float, default=1e-3); ap.add_argument('--maxsteps', type=int, default=10 ** 9)
    ap.add_argument('--skipcheck', action='store_true'); ap.add_argument('--no-flat-adapt', action='store_true')
    ap.add_argument('--device', default=None); ap.add_argument('--phase-dtype', default=None)
    ap.add_argument('--threads', type=int, default=0)
    A = ap.parse_args(argv)
    if A.threads: torch.set_num_threads(A.threads)
    logf = open(A.log or A.out.replace('.json', '.log'), 'a')
    def log(s): print(s, flush=True); logf.write(s + '\n'); logf.flush()
    M = Model(A.geometry, rmax=A.rmax, pool_dist=A.pool, device=A.device, phase_dtype=A.phase_dtype, log=log)
    S = Search(M, A, log)
    if A.resume:
        D, masses, hist = load_resume(M, A.resume); last = hist[-1]
        log(f'resumed from {A.resume} at gamma={last["gamma"]:.2e} (x{last["ratio"]:.3g} of flat), {sum(M.sets[a]["cnt"] for a in D.sel)} chambers')
        S.run(D, masses, hist, gamma0=last['gamma'] * 1.15, step0=1.15, prev_ratio=last['ratio'] * M.REF)
    else:
        S.run(Design(M, M.sel0))


if __name__ == '__main__':
    main()
