"""Survivable Stasis Core: the focused temporal-wave energy is stopped at the wall of a calm room.
Exact static GR (G=c=1, metres). Room radius Ri, empty and flat inside (Birkhoff: zero force, zero tide, one clock rate).
Room wall: thin Temporal Reflector at Ri holding the waves' pressure (Israel junction, dominant energy |S| <= sigma, minimal mass).
Envelope Ri..Ro: trapped temporal-wave energy, averaged stress p = rho/3 (any radiation), exact TOV.
Outer wall at Ro: thin reflector holding the waves in (Israel, |S| <= sigma, minimal mass). Room clock = a(Ri)."""
import math
c=299792458.0; G=6.67430e-11; MSUN=1476.6; EARTH=4.435e-3  # GM/c^2 in metres
def tov(Ri, m0, rho_i, focus, n_per_decade=4000):
    r=Ri; m=m0; p=rho_i/3; lna=0.0; h_log=math.log(10)/n_per_decade
    def f(r,m,p):
        rho=3*p; g=(m+4*math.pi*r**3*p)/(r*(r-2*m)); return 4*math.pi*r*r*rho, -(rho+p)*g, g
    while 3*p > rho_i/focus:
        h=r*(math.exp(h_log)-1)
        k1=f(r,m,p);k2=f(r+h/2,m+h/2*k1[0],p+h/2*k1[1]);k3=f(r+h/2,m+h/2*k2[0],p+h/2*k2[1]);k4=f(r+h,m+h*k3[0],p+h*k3[1])
        m+=h/6*(k1[0]+2*k2[0]+2*k3[0]+k4[0]);p+=h/6*(k1[1]+2*k2[1]+2*k3[1]+k4[1]);lna+=h/6*(k1[2]+2*k2[2]+2*k3[2]+k4[2]); r+=h
    return r, m, p, lna
def inner_wall(R, p):
    """Minimal wall mass m_w at R (flat inside, waves of pressure p outside) with |S| <= sigma."""
    lo,hi=0.0,0.49*R
    for _ in range(100):
        mw=(lo+hi)/2; fo=math.sqrt(1-2*mw/R)
        sigma=(1-fo)/(4*math.pi*R); S=((mw+4*math.pi*R**3*p)/(R*R*fo) + (fo-1)/R)/(8*math.pi)
        if abs(S)<=sigma: hi=mw
        else: lo=mw
    return hi
def outer_wall(R, m, p):
    """Minimal total mass M outside a wall at R holding waves (mass m, pressure p inside) with |S| <= sigma."""
    fi=math.sqrt(1-2*m/R); lo,hi=m,0.4999*R
    for _ in range(100):
        M=(lo+hi)/2; fo=math.sqrt(1-2*M/R)
        sigma=(fi-fo)/(4*math.pi*R); S=((M/(R*R*fo)-(m+4*math.pi*R**3*p)/(R*R*fi)) + (fo-fi)/R)/(8*math.pi)
        if abs(S)<=sigma: hi=M
        else: lo=M
    return hi
def design(Ri, s, focus):
    rho_i=s/Ri**2; p_i=rho_i/3
    mw=inner_wall(Ri,p_i)
    Ro,m,p,lna=tov(Ri,mw,rho_i,focus)
    M=outer_wall(Ro,m,p)
    room=math.sqrt(1-2*M/Ro)*math.exp(-lna)
    return dict(room=room,Ro=Ro,M=M,mw=mw,env=m-mw,C=2*M/Ro,rho_i=rho_i)
if __name__=='__main__':
    Ri=1.5
    # 1. Check against Tolman's exact law (room = wall clock × focus^-1/4 for radiation).
    d=design(Ri,0.017,1e4); r_,m_,p_,lna=tov(Ri,d['mw'],d['rho_i'],1e4)
    print(f"Tolman check: exp(-∫) = {math.exp(-lna):.6f} vs (1/focus)^(1/4) = {1e4**-0.25:.6f}")
    # 2. Which wall density gives the lightest chamber for a given room clock?
    print("\nRoom 1.5 m. s = wave energy density at the room wall × Ri² (geometric units)")
    print(" s       focus   room clock   outer radius   total mass        room-wall mass   2M/R")
    for target in (0.0086, 0.001):
        best=None
        for s in (0.004,0.008,0.012,0.017,0.022,0.03,0.045):
            lo,hi=1.0,1e30
            for _ in range(60):
                fc=math.sqrt(lo*hi); d=design(Ri,s,fc)
                if d['room']>target: lo=fc
                else: hi=fc
            d=design(Ri,s,hi)
            print(f" {s:<6}  {hi:8.2e}  {d['room']:.5f}    {d['Ro']/1000:8.3f} km   {d['M']/MSUN:7.3f} Suns  {d['mw']/EARTH:9.2f} Earths   {d['C']:.3f}")
            if not best or d['M']<best[1]['M']: best=(s,d)
        print(f"   lightest for {target}: s={best[0]}, {best[1]['M']/MSUN:.3f} Suns, {best[1]['Ro']/1000:.2f} km\n")
