"""Same chamber as stasis_envelope.py, solved the standard way: each part's stress is a fixed fraction of its energy
(waves ρ/3 every direction; crystal radial κ·ρ_c, hoop λ·ρ_c with |κ|,|λ| ≤ 1), and the anisotropic TOV equation
gives the density profile. Exact static GR, G=c=1, room radius L=1."""
import math
from stasis_envelope import wall_in, wall_out
def run(f, kappa, lam, s, target, cap=0.9, nd=2000, rmax=1e7):
    cr=f/3+kappa*(1-f); ct=f/3+lam*(1-f)
    if abs(cr)<1e-9: return None
    mw=wall_in(1.0, cr*s)
    if mw is None: return None
    r=1.0; m=mw; rho=s; lna=0.0; h=math.log(10)/nd; prof=[]; worst=0; W=mw
    def d(r,m,rho):
        pr=cr*rho; g=(m+4*math.pi*r**3*pr)/(r*(r-2*m))
        return 4*math.pi*r*r*rho, (-(1+cr)*rho*g+2*(ct-cr)*rho/r)/cr, g
    while r<rmax:
        dr=r*(math.exp(h)-1); y=(m,rho,lna)
        k1=d(r,m,rho); k2=d(r+dr/2,*[y[i]+dr/2*k1[i] for i in range(2)]); k3=d(r+dr/2,*[y[i]+dr/2*k2[i] for i in range(2)])
        k4=d(r+dr,*[y[i]+dr*k3[i] for i in range(2)])
        m,rho,lna=[y[i]+dr/6*(k1[i]+2*k2[i]+2*k3[i]+k4[i]) for i in range(3)]; r+=dr
        if rho<=0 or 2*m/r>=cap: return None
        worst=max(worst,2*m/r); prof.append((r,rho,dr)); W+=4*math.pi*rho*dr/r
        M=wall_out(r,m,cr*rho)
        if M is None: continue
        room=math.sqrt(1-2*M/r)*math.exp(-lna)
        if room<=target:
            return dict(Ro=r,M=M,mw=mw,room=room,cmax=max(worst,2*M/r),E_wave=f*(m-mw),off=off(f,mw,prof,M,m),W=W+(M-m)/r**3)
    return None
def off(f,mw,prof,M,m_on):
    """Waves released: crystal (energy (1-f)ρ) + both walls stay; crystal self-held with p_r=0 (hoop must stay ≤ ρ_c)."""
    m=mw; lna=0.0
    for r,rho,dr in prof:
        rc=(1-f)*rho; m+=4*math.pi*r*r*rc*dr
        if m/(2*(r-2*m))>1: return None          # hoop needed > ρ_c
        lna+=m/(r*(r-2*m))*dr
    R=prof[-1][0]; Mtot=m+(M-m_on)                # outer wall mass kept
    return math.sqrt(1-2*Mtot/R)*math.exp(-lna)
if __name__=='__main__':
    T=0.0086
    print(f"Lightest chamber for room clock {T}; room radius L; masses in units of L (metres of GM/c²); 2m/r capped at 0.9")
    print(" waves f  crystal(κ,λ)   s      Ro/L     M/L    wave E/L   max 2m/r   off clock")
    for f in (1.0,0.95,0.9,0.8,0.7,0.6,0.5,0.4,0.3):
        best=None
        kl=[(0,0)] if f==1 else [(k,l) for k in (1,0.5,0,-0.5,-1) for l in (1,0.5,0)]
        for k,l in kl:
            for s in (0.002,0.005,0.01,0.02,0.03,0.045,0.06,0.08):
                dd=run(f,k,l,s,T)
                if dd and (best is None or dd['M']<best[1]['M']): best=((k,l,s),dd)
        if not best: print(f" {f:<6} none"); continue
        (k,l,s),dd=best
        oc=dd['off']; print(f" {f:<6}  ({k:+.1f},{l:+.1f})   {s:<6} {dd['Ro']:8.1f} {dd['M']:8.2f}  {dd['E_wave']:8.2f}    {dd['cmax']:.3f}     {('%.3f'%oc) if oc else 'n/a'}")
