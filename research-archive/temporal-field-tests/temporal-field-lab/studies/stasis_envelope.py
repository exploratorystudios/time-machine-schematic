"""Best calm-room Time Stasis Chamber, exact static GR (G=c=1; lengths in units of the room radius L=1).
Envelope L..Ro = Temporal Crystal holding temporal-wave energy.
  waves: energy f·ρ, averaged stress f·ρ/3 in every direction (any trapped radiation)
  crystal (the Hyper Time Cubes and their holding machinery): energy (1-f)·ρ, stresses within ±(1-f)·ρ (dominant energy)
Profile ρ = s·r^(q-2). The crystal's radial stress is κ·(1-f)·ρ; its hoop stress is whatever balance (TOV) needs,
and the design is kept only if that hoop stress stays within ±(1-f)ρ everywhere.
Walls: room wall at L and outer wall at Ro, thin, minimal mass with |S| <= σ (Israel junctions).
'Off' = waves released, crystal and walls stay (self-held, κ=0). Room clock = a(L)."""
import math
def wall_in(R, pr):
    lo,hi=0.0,0.4999*R
    for _ in range(80):
        mw=(lo+hi)/2; fo=math.sqrt(1-2*mw/R); sig=(1-fo)/(4*math.pi*R)
        S=((mw+4*math.pi*R**3*pr)/(R*R*fo)+(fo-1)/R)/(8*math.pi)
        if abs(S)<=sig: hi=mw
        else: lo=mw
    return hi if hi<0.4998*R else None
def wall_out(R, m, pr):
    fi=math.sqrt(1-2*m/R); lo,hi=m,0.4999*R
    for _ in range(80):
        M=(lo+hi)/2; fo=math.sqrt(1-2*M/R); sig=(fi-fo)/(4*math.pi*R)
        S=((M/(R*R*fo)-(m+4*math.pi*R**3*pr)/(R*R*fi))+(fo-fi)/R)/(8*math.pi)
        if abs(S)<=sig: hi=M
        else: lo=M
    return hi if hi<0.4998*R else None
def run(f, s, q, kappa, target, cap=0.9, nd=1500, rmax=1e6, off=False):
    """Integrate outward; return the first Ro where the room clock reaches target (or None)."""
    c=(0 if off else f/3)+(0 if off else kappa*(1-f)); fe=(1-f) if off else 1.0   # off: only crystal energy remains
    rho=lambda r: fe*s*r**(q-2)
    mw=wall_in(1.0, c*rho(1.0))
    if mw is None: return None
    r=1.0; m=mw; lna=0.0; h=math.log(10)/nd; worst=2*m; best=None
    while r<rmax:
        def deriv(r,m):
            rh=rho(r); pr=c*rh; g=(m+4*math.pi*r**3*pr)/(r*(r-2*m)); return 4*math.pi*r*r*rh, g
        dr=r*(math.exp(h)-1)
        k1=deriv(r,m); k2=deriv(r+dr/2,m+dr/2*k1[0]); k3=deriv(r+dr/2,m+dr/2*k2[0]); k4=deriv(r+dr,m+dr*k3[0])
        m+=dr/6*(k1[0]+2*k2[0]+2*k3[0]+k4[0]); lna+=dr/6*(k1[1]+2*k2[1]+2*k3[1]+k4[1]); r+=dr
        if 2*m/r>=cap: return None
        rh=rho(r); pr=c*rh; g=(m+4*math.pi*r**3*pr)/(r*(r-2*m))
        pt=pr+0.5*r*(c*(q-2)*rh/r+(rh+pr)*g)                      # hoop stress the balance needs
        hoop_c=pt-(0 if off else f*rh/3); allow=(1-f)*rh
        if abs(hoop_c)>allow*(1+1e-9): return None                 # crystal can't carry it
        worst=max(worst,2*m/r)
        M=wall_out(r,m,pr)
        if M is None: continue
        room=math.sqrt(1-2*M/r)*math.exp(-lna)
        if target and room<=target: return dict(Ro=r,M=M,mw=mw,room=room,cmax=max(worst,2*M/r),E_wave=f*(m-mw))
        best=dict(Ro=r,M=M,mw=mw,room=room,cmax=max(worst,2*M/r),E_wave=f*(m-mw))
    return None if target else best
def off_clock(f,s,q,Ro):
    d=run(f,s,q,0.0,None,off=True,rmax=Ro); return d['room'] if d else None
if __name__=='__main__':
    import itertools
    T=0.0086
    print(f"Lightest envelope reaching room clock {T} (room radius L; mass in units of L in metres·c²/G; 2m/r ≤ 0.9)")
    print(" waves f   Ro/L     M/L    wave energy/L   max 2m/r   off clock   (s, q, κ)")
    for f in (0.95,0.9,0.8,0.7,0.6,0.5,0.4):
        best=None
        for s,q,k in itertools.product([0.005,0.01,0.02,0.04,0.07,0.1],[-0.5,-0.25,0.0,0.25],[0.0,-0.5,-1.0]):
            d=run(f,s,q,k,T)
            if d and (best is None or d['M']<best[1]['M']): best=((s,q,k),d)
        if not best: print(f" {f:<6} none"); continue
        (s,q,k),d=best; oc=off_clock(f,s,q,d['Ro'])
        print(f" {f:<6} {d['Ro']:8.1f} {d['M']:8.2f}   {d['E_wave']:8.2f}      {d['cmax']:.3f}     {oc if oc is None else round(oc,3)}     ({s}, {q}, {k})")
    print(" pure waves (hollow_core.py, f=1): Ro/L = 3700, M/L = 900  (room 0.0086)")
