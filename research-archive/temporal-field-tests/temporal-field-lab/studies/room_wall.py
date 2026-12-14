"""Room wall that blocks temporal waves: a Bragg stack of sheets of scatterers (the lab's Foldy–Lax scatterer,
α0 = 4π·s/k, s = 5 assumed), one sheet every a metres, scatterers d apart in each sheet. 1D transfer matrix:
across a sheet ψ is continuous and ψ' jumps by −g ψ, g = α0/d². Returns e-folds of decay per metre."""
import math, cmath
k=2*math.pi*50e6/299792458.0
def efolds_per_m(s, d, a):
    g=4*math.pi*s/k/d**2
    # one period: sheet then free propagation a; trace of transfer matrix
    T=2*math.cos(k*a)-(g/k)*math.sin(k*a)
    return math.acosh(abs(T)/2)/a if abs(T)>2 else 0.0
if __name__=='__main__':
    print(f"wavelength {2*math.pi/k:.2f} m")
    for d in (1.0,2.5,5.0):
        best=max(((efolds_per_m(5,d,a/100),a/100) for a in range(20,600)),key=lambda x:x[0])
        print(f" scatterers {d} m apart in a sheet: best sheet spacing {best[1]:.2f} m -> {best[0]:.2f} e-folds per metre; 28 e-folds needs {28/best[0]:.1f} m of wall")
