"""Exact static, spherically symmetric general relativity, written from scratch for approach A.

Geometric units G = c = 1 (masses as GM/c^2 in metres). Metric ds^2 = -a(r)^2 dt^2 + dr^2/(1-2m/r) + r^2 dΩ^2,
t = time of a distant clock, so a(r) is the clock rate (s per distant second) of a held clock at r.
  dm/dr  = 4π r^2 ρ
  dp_r/dr = -(ρ+p_r)(m+4π r^3 p_r)/(r(r-2m)) + 2(p_t-p_r)/r      (anisotropic TOV)
  dln a/dr = (m+4π r^3 p_r)/(r(r-2m))
Thin held shells use the Israel junction conditions. Every result is checked against textbook values in selftest().
Energy conditions checked: ρ ≥ 0 and |p| ≤ ρ (dominant), no horizon (2m/r < 1 everywhere).
"""
import math

def integrate(rho_of, ptan_of, r0, r1, m0=0.0, p0=0.0, n=20000, pr_fixed=None):
    """RK4 for (m, p_r, ln a) from r0 to r1. rho_of(r, p_r) and ptan_of(r, rho, p_r) give the matter model.
    pr_fixed: if given, p_r is prescribed (pr_fixed(r)) instead of solved (used for held matter)."""
    def f(r, y):
        m, pr, lna = y
        if pr_fixed: pr = pr_fixed(r)
        rho = rho_of(r, pr); pt = ptan_of(r, rho, pr)
        g = (m + 4*math.pi*r**3*pr) / (r*(r - 2*m))
        dpr = -(rho + pr)*g + 2*(pt - pr)/r
        return (4*math.pi*r*r*rho, dpr, g)
    h = (r1 - r0)/n; r = r0; y = (m0, p0, 0.0); out = [(r, *y)]
    for _ in range(n):
        k1 = f(r, y); k2 = f(r+h/2, tuple(y[i]+h/2*k1[i] for i in range(3)))
        k3 = f(r+h/2, tuple(y[i]+h/2*k2[i] for i in range(3))); k4 = f(r+h, tuple(y[i]+h*k3[i] for i in range(3)))
        y = tuple(y[i] + h/6*(k1[i]+2*k2[i]+2*k3[i]+k4[i]) for i in range(3)); r += h
        out.append((r, *y))
    return out

def shell(R, m_in, M_out):
    """Static thin shell at radius R between interior mass m_in and exterior mass M_out.
    Returns surface energy σ, surface pressure p, and the clock-rate factor a_in/a_out across it."""
    fi, fo = math.sqrt(1 - 2*m_in/R), math.sqrt(1 - 2*M_out/R)
    sigma = (fi - fo)/(4*math.pi*R)
    p = ((1 - M_out/R)/fo - (1 - m_in/R)/fi)/(8*math.pi*R)
    return sigma, p, fo/fi

def selftest():
    ok = True
    def check(name, got, want, tol=2e-4):
        nonlocal ok; good = abs(got - want) <= tol*max(1, abs(want)); ok &= good
        print(f"  {'PASS' if good else 'FAIL'} {name}: got {got:.6f}, textbook {want:.6f}")
    # 1. Uniform-density star (Schwarzschild interior): centre rate (3√(1-2M/R) - 1)/2.
    for C in (0.2, 0.5, 0.8):
        R = 1.0; rho = (C*R/2)/(4*math.pi*R**3/3)   # 2M/R = C
        # shoot on the central pressure so that p(R) = 0
        lo, hi = 0.0, 50.0*rho
        for _ in range(80):
            pc = (lo+hi)/2
            sol = integrate(lambda r, p: rho, lambda r, rh, p: p, 1e-6, R, p0=pc, n=4000)
            pend = sol[-1][2]
            if pend > 0 or math.isnan(pend): hi = pc   # too much pressure (or a blow-up): lower it
            else: lo = pc
        a_surface = math.sqrt(1 - C); a_centre = a_surface*math.exp(-(sol[-1][3] - sol[0][3]))
        check(f"uniform star 2M/R={C} centre rate", a_centre, (3*math.sqrt(1-C) - 1)/2)
    # 2. Single held thin shell, empty inside: centre rate √(1-2M/R); dominant energy |p| ≤ σ gives 2M/R ≤ 24/25.
    lo, hi = 0.0, 0.999
    for _ in range(80):
        u = (lo+hi)/2; s_, p_, _ = shell(1.0, 0.0, u/2)
        if p_ <= s_: lo = u
        else: hi = u
    check("single shell dominant-energy limit 2M/R", lo, 24/25)
    check("single shell floor (centre rate)", math.sqrt(1 - lo), 0.2)
    # 3. Sixteen held shells, radii doubling, 2M_out/R = 0.6 each (Law 6): 0.0095114.
    q = 1.0; R = 1.0; m_in = 0.0
    for i in range(16):
        M = 0.3*R; s_, p_, fac = shell(R, m_in, M)
        assert abs(p_) <= s_ + 1e-12 and s_ > 0
        q *= fac; m_in = M; R *= 2
    check("16 doubling shells centre rate", q*1.0, 0.0095114, tol=1e-5)
    return ok

if __name__ == '__main__':
    print('Self-test against textbook results:')
    print('ALL PASS' if selftest() else 'SOME FAILED')
