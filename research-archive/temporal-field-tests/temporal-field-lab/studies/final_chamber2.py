"""Final calm-room chamber with BOTH walls built from real temporal-charge chambers (Strong-Wave Law, as in
focus-wall.cjs / room_wall_mass.cjs) and their mass included in the exact GR solve.
Wall mass = max(dominant-energy floor, Strong-Wave chamber mass). Strong-Wave wall mass (metres of GM/c²):
  K·(ρ_total R²)·(50 MHz / f_local),  K = 1727 m  (room_wall_mass.cjs: 152 m at ρL² = 0.088, 80% waves, 50 MHz, d = λ/2).
Local wave frequency: f_local(r) = f_inf / a(r) (a wave keeps its frequency at infinity).
Room wall: blocks 28 e-folds; Bragg rate 0.191 /m at 50 MHz scales with frequency (chambers d = λ/2 apart... at 50 MHz
the base chamber's own 4.6 m size limited it to 5 m). Trapped-wave model needs the waves to start ≥ 5 λ_local out."""
import math
from stasis_envelope import wall_in, wall_out
SUN=1476.6; EARTH=4.435e-3; K=1727.0
def run(L, fL, f=0.8, kappa=-0.9, lam=0.9, s=0.088, target=0.0086, cap=0.9, nd=1500, rmax=2e7):
    cr=f/3+kappa*(1-f); ct=f/3+lam*(1-f)
    mw=max(wall_in(1.0,cr*s) or 1e9, K*s*(50e6/fL)/L)
    if 2*mw>=cap: return None
    r=1.0; m=mw; rho=s; lna=0.0; h=math.log(10)/nd; worst=2*mw
    def d(r,m,rho):
        pr=cr*rho; g=(m+4*math.pi*r**3*pr)/(r*(r-2*m)); return 4*math.pi*r*r*rho,(-(1+cr)*rho*g+2*(ct-cr)*rho/r)/cr,g
    while r<rmax:
        dr=r*(math.exp(h)-1); y=(m,rho,lna)
        k1=d(r,m,rho);k2=d(r+dr/2,*[y[i]+dr/2*k1[i] for i in range(2)]);k3=d(r+dr/2,*[y[i]+dr/2*k2[i] for i in range(2)]);k4=d(r+dr,*[y[i]+dr*k3[i] for i in range(2)])
        m,rho,lna=[y[i]+dr/6*(k1[i]+2*k2[i]+2*k3[i]+k4[i]) for i in range(3)]; r+=dr
        if rho<=0 or 2*m/r>=cap: return None
        worst=max(worst,2*m/r)
        Mdec=wall_out(r,m,cr*rho)
        if Mdec is None: continue
        # Strong-Wave outer wall: local frequency there = fL·a(L)/a(r); iterate (a(r) depends on the wall mass)
        M=Mdec
        for _ in range(6):
            aR=math.sqrt(1-2*M/r); room=aR*math.exp(-lna); fo=fL*room/aR
            M=max(Mdec, m+K*rho*r*r*(50e6/fo)/L)
            if 2*M/r>=cap: break
        if 2*M/r>=cap: continue
        aR=math.sqrt(1-2*M/r); room=aR*math.exp(-lna)
        if room<=target:
            return dict(L=L,fL=fL,Ro=r*L,M=M*L,mw=mw*L,m_env=m*L,room=room,cmax=max(worst,2*M/r),fo=fL*room/aR)
    return None
if __name__=='__main__':
    ROOM=5.0
    print("room 5 m · 80% waves · crystal 10% inside its stress limit · room clock 0.0086")
    print(" face freq    λ face   wall thick  L(m)    outer    total mass         room-wall      outer-wall   outer freq")
    for fL in (50e6,500e6,5e9,50e9):
        lam_=299792458/fL; rate=0.191*fL/50e6
        best=None
        Ls=[ROOM+28/rate*1.05]+[ROOM*1.2**i for i in range(1,60)]
        for L in sorted(set(Ls)):
            if L < ROOM+28/rate or L < 5*lam_: continue
            dd=run(L,fL)
            if dd and (best is None or dd['M']<best['M']): best=dd
            if best and L>8*best['L']: break
        if not best: print(f" {fL/1e6:8.0f} MHz  none"); continue
        b=best
        print(f" {fL/1e6:8.0f} MHz {lam_*100:6.1f} cm {28/rate:8.2f} m {b['L']:8.1f} {b['Ro']/1e3:8.2f} km {b['M']/SUN:7.3f} Suns ({b['M']/EARTH:9.3g} E) {b['mw']/EARTH:9.3g} E  {(b['M']-b['m_env'])/EARTH:9.3g} E  {b['fo']/1e6:8.1f} MHz  2m/r≤{b['cmax']:.2f}")
