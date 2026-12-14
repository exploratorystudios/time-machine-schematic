import math, final_chamber2 as F
c=299792458.0; ROOM=5.0
for target in (0.001,):
    def best_for(fL):
        rate=0.191*fL/50e6; lo=max(ROOM+28/rate*1.02,5*c/fL); best=None
        for i in range(40):
            d=F.run(lo*1.08**i,fL,target=target)
            if d and (best is None or d['M']<best['M']): best=d
        return best
    fL=3.4e9
    for _ in range(4):
        b=best_for(fL); fL*=50e6/b['fo']
    b=best_for(fL)
    print(f"target {target}: face {fL/1e9:.2f} GHz, outer {b['fo']/1e6:.1f} MHz, L {b['L']:.2f} m, Ro {b['Ro']/1e3:.2f} km, M {b['M']/F.SUN:.3f} Suns ({b['M']/F.EARTH:.4g} Earths), room {b['room']:.5f}, 2m/r {b['cmax']:.3f}")
