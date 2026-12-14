"""Trapped radiation (light or any radiation: p = ρ/3) held at the edge by a wall, solved exactly with gr_static.
'focus' = energy density at the core ÷ at the wall. Core zone of radius r0 holds the peak density (uniform zone).
Reports compactness 2M/R, core clock rate (wall's mass not yet added), size and energy for a 1 m uniform zone."""
import math, gr_static as g
MSUN=1476.6  # GM_sun/c^2 in metres
def ball(focus, r0=1.0):
    # integrate in units where the core density is 1 and r0 is scaled out later: choose ρc so the zone r0=1 m
    # shooting not needed: radiation profile from the centre with ρ(0)=ρc; stop where ρ = ρc/focus.
    best=None
    for rhoc in [10**(e/4) for e in range(-40,8)]:
        pass
    return best
def profile(rhoc, rmax, n=200000):
    rho_of=lambda r,p: 3*p
    sol=g.integrate(rho_of, lambda r,rh,p: p, 1e-9, rmax, p0=rhoc/3, n=n)
    return sol
# Self-similar check: the Tolman law a ∝ ρ^(-1/4) is exact, so the core rate inside the wall = a_wall · focus^(-1/4).
print('focus      R_wall(m)   2M/R    radiation energy (Suns)   core rate inside a massless wall')
for logf in (2,4,6,7.78,10):
    focus=10**logf
    # find ρc giving a uniform-ish 1 m zone: use ρc with r0 ~ 1 m scale: zone where ρ stays within 1% of ρc.
    lo,hi=1e-12,1e2
    for _ in range(60):
        rhoc=math.sqrt(lo*hi); sol=profile(rhoc, 5.0, n=20000)
        r1=next((s[0] for s in sol if 3*s[2] < .99*rhoc), 5.0)
        if r1 > 1.0: lo=rhoc
        else: hi=rhoc
    # integrate outward on a log grid until ρ = ρc/focus
    r=1e-9; m=0.0; p=rhoc/3; lna=0.0; R=None
    import numpy as np
    rs=np.logspace(-9, 9, 400000)
    for i in range(1,len(rs)):
        h=rs[i]-rs[i-1]; rr=rs[i-1]
        def f(rr,m,p):
            rho=3*p; gg=(m+4*math.pi*rr**3*p)/(rr*(rr-2*m)); return 4*math.pi*rr*rr*rho, -(rho+p)*gg, gg
        k1=f(rr,m,p); k2=f(rr+h/2,m+h/2*k1[0],p+h/2*k1[1]); k3=f(rr+h/2,m+h/2*k2[0],p+h/2*k2[1]); k4=f(rr+h,m+h*k3[0],p+h*k3[1])
        m+=h/6*(k1[0]+2*k2[0]+2*k3[0]+k4[0]); p+=h/6*(k1[1]+2*k2[1]+2*k3[1]+k4[1]); lna+=h/6*(k1[2]+2*k2[2]+2*k3[2]+k4[2])
        if 3*p <= rhoc/focus: R=rs[i]; break
    C=2*m/R; a_wall=math.sqrt(1-C); core=a_wall*math.exp(-lna)
    print(f"10^{logf:<5}  {R:10.4g}  {C:.4f}   {m/MSUN:12.4g}             {core:.5f}   (Tolman check focus^-1/4·a_wall = {a_wall*focus**-0.25:.5f})")
