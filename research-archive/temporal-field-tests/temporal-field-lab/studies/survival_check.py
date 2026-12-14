"""Can a person stand in it? Exact GR numbers for the passenger zone.
Held-body acceleration g = c^2 d(ln a)/dr (proper), tide across the body ≈ dg/dr. Survivable: g ≲ 30 m/s^2 (3 g),
tide ≲ 10 s^-2 (1 g per metre). Temporal-wave shaking: a clock swing A of wavenumber k accelerates matter by ~c^2 k A
(equivalence principle: whatever swings clocks swings matter), tidal ~c^2 k^2 A across 1 m."""
import math, numpy as np
c=299792458.0; G=6.67430e-11
def focus_ball(focus, zone=1.0):
    # radiation ball, uniform-within-1% zone of radius `zone` (same construction as radiation_ball.py)
    def run(rhoc, rmax, stop=None):
        rs=np.logspace(-9, math.log10(rmax), 200000); m=0.0; p=rhoc/3; lna=0.0; out=[]
        for i in range(1,len(rs)):
            h=rs[i]-rs[i-1]; r=rs[i-1]
            def f(r,m,p): rho=3*p; g=(m+4*math.pi*r**3*p)/(r*(r-2*m)); return 4*math.pi*r*r*rho,-(rho+p)*g,g
            k1=f(r,m,p);k2=f(r+h/2,m+h/2*k1[0],p+h/2*k1[1]);k3=f(r+h/2,m+h/2*k2[0],p+h/2*k2[1]);k4=f(r+h,m+h*k3[0],p+h*k3[1])
            m+=h/6*(k1[0]+2*k2[0]+2*k3[0]+k4[0]);p+=h/6*(k1[1]+2*k2[1]+2*k3[1]+k4[1]);lna+=h/6*(k1[2]+2*k2[2]+2*k3[2]+k4[2])
            out.append((rs[i],m,p,lna))
            if stop and 3*p<=stop: break
        return out
    lo,hi=1e-12,1e2
    for _ in range(60):
        rhoc=math.sqrt(lo*hi); sol=run(rhoc,5.0); r1=next((s[0] for s in sol if 3*s[2]<.99*rhoc),5.0)
        if r1>zone: lo=rhoc
        else: hi=rhoc
    sol=run(rhoc,1e9,stop=rhoc/focus)
    r_,m_,p_,_=min(sol,key=lambda s:abs(s[0]-zone))
    gacc=c**2*(m_+4*math.pi*r_**3*p_)/(r_*(r_-2*m_))/math.sqrt(1-2*m_/r_)   # proper acceleration of a held body at r
    return rhoc, gacc
rhoc,gacc=focus_ball(10**7.78)
print(f"Old hyper-focus ball (focus 10^7.78, 1 m zone): core energy density {rhoc*c**4/G:.2e} J/m^3 ({rhoc*c**2/G:.2e} kg/m^3 equivalent)")
print(f"   holding a body 1 m from the centre takes {gacc:.2e} m/s^2 = {gacc/9.81:.1e} g; tide ≈ {gacc:.1e} s^-2  -> NOT survivable")
print("   (Level 14's best wave preset reported centre tides of ~1e12–1e14 s^-2: also NOT survivable)")
k=2*math.pi*50e6/c
for A in (2e-3, 1e-6, 1e-12, 1e-16):
    print(f"Temporal-wave swing A={A:g} at 50 MHz on a passenger: shaking ~{c**2*k*A:.1e} m/s^2, tide across 1 m ~{c**2*k*k*A:.1e} s^-2")
print(f"Survivable shaking (≲10 m/s^2) needs A ≲ {10/(c**2*k):.0e} at the passenger -> the passenger must sit where the waves are not.")
