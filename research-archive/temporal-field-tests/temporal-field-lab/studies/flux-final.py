"""Temporal-wave swings inside the finished Time Stasis Chamber (Option A), from the exact GR solve.
Re-runs final_chamber2.run with the accepted parameters, keeps the profile, and turns the stored wave
energy (80% of the local energy) into the clock-rate swing A with the paper's wave-energy law
u = (2ω+3) c² w² A² / 8πG (ω = 40,000), at the local frequency f∞/α(r)."""
import math, final_chamber2 as fc
from stasis_envelope import wall_in, wall_out
G=6.6743e-11; c=299792458.0; OMEGA=4e4
L=7.279632092053167; fL=3279669476.7716694
# replay run() and record the profile
f=0.8;kappa=-0.9;lam=0.9;s=0.088;cap=0.9;nd=1500
cr=f/3+kappa*(1-f); ct=f/3+lam*(1-f)
mw=max(wall_in(1.0,cr*s) or 1e9, fc.K*s*(50e6/fL)/L)
r=1.0;m=mw;rho=s;lna=0.0;h=math.log(10)/nd;prof=[]
def d(r,m,rho):
    pr=cr*rho; g=(m+4*math.pi*r**3*pr)/(r*(r-2*m)); return 4*math.pi*r*r*rho,(-(1+cr)*rho*g+2*(ct-cr)*rho/r)/cr,g
res=fc.run(L,fL); Ro=res['Ro']/L
while r<Ro*0.9999:
    prof.append((r,m,rho,lna)); dr=r*(math.exp(h)-1); y=(m,rho,lna)
    k1=d(r,m,rho);k2=d(r+dr/2,*[y[i]+dr/2*k1[i] for i in range(2)]);k3=d(r+dr/2,*[y[i]+dr/2*k2[i] for i in range(2)]);k4=d(r+dr,*[y[i]+dr*k3[i] for i in range(2)])
    m,rho,lna=[y[i]+dr/6*(k1[i]+2*k2[i]+2*k3[i]+k4[i]) for i in range(3)]; r+=dr
lnaR=lna; aR=res['room']*math.exp(lnaR)   # α just outside the envelope
print(f"check: room clock {res['room']:.6f} s/s, outer radius {res['Ro']:.1f} m, mass {res['M']/1476.6:.4f} Suns")
finf=fL*res['room']
print(f"wave frequency at infinity {finf/1e6:.2f} MHz")
print("  radius     clock rate α    local freq     energy density     wave swing A     A²·(2ω+3) check")
for target in (1.0,1.02,1.1,1.5,3,10,30,100,Ro*0.999):
    p=min(prof,key=lambda q:abs(q[0]-target)); r,m,rho,lna=p
    alpha=aR*math.exp(lna-lnaR); flocal=finf/alpha; wl=2*math.pi*flocal
    eps=rho*c**4/(G*L*L)          # J/m³ (rho is geometric, per L²)
    u=f*eps; A=math.sqrt(8*math.pi*G*u/((2*OMEGA+3)*c*c*wl*wl))
    print(f"  {r*L:8.1f} m   {alpha:.5f}      {flocal/1e6:9.1f} MHz   {eps:.3e} J/m³    ±{A:.2e}")

# Plain-relativity swings from the lattice chambers themselves (everything in flux).
# Every chamber is the base design scaled to its local wave (size ∝ 1/f, same 0.26c breath), one per
# (λ/2)³ cell, and the crystal + machinery carry 20% of the local energy (an upper bound on chamber mass).
# A chamber's swing scales as (m/R) at fixed shape; the base chamber (flux-levels.cjs) gives, per 5,050 t at R = 1.75 m:
#   centre ±3.79e-22 (energy only) … ±4.97e-21 (with spring stress), one spacing away ±1.12e-23.
print("\n  radius    chamber mass     chamber size   gravity swing: chamber centre      one spacing away   | ψ wave swing")
for target in (1.0,1.1,1.5,3,10,30,100,Ro*0.999):
    p=min(prof,key=lambda q:abs(q[0]-target)); r,m,rho,lna=p
    alpha=aR*math.exp(lna-lnaR); flocal=finf/alpha; wl=2*math.pi*flocal; lam_=c/flocal
    eps=rho*c**4/(G*L*L); mch=0.2*eps/c**2*(lam_/2)**3; Rb=1.75*50e6/flocal
    k=(mch/5.05e6)*(1.75/Rb)
    A=math.sqrt(8*math.pi*G*f*eps/((2*OMEGA+3)*c*c*wl*wl))
    print(f"  {r*L:7.1f} m  {mch:9.2e} kg   {Rb*100:7.2f} cm    ±{3.79e-22*k:.1e} … ±{4.97e-21*k:.1e}        ±{1.12e-23*k:.1e}       | ±{A:.1e}")
