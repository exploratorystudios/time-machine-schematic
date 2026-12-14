import math
G=6.674e-11;c=2.998e8;mu0=1.2566e-6;f=50e6;w=2*math.pi*f;k=w/c
eps=1.25e-5          # temporal (scalar) force ÷ gravity for ordinary matter: Cassini bound 1/(2ω+3), ω>40,000
need=1e7             # Q·g needed (full 4,738-unit chamber solve keeps 83% at loss ratio 1e-7)
R=0.35*5             # radius the chamber's parts move at (m), s=5
Renv=0.46115*5
sq=math.sin(k*R)**2  # breathing-shell radiation factor (kR)²·j0(kR)²
Vs=4/3*math.pi*(0.06115*5)**3   # one Mass Sphere's volume
Vm=4/3*math.pi*(0.01*5)**3      # one magnet's volume (lab: ideal dipole sphere r = 0.01 s)
def field(B,V,n): return n*B*B/(2*mu0)*V
def g_mass(M): return eps*G*M/c**2*k*sq
def g_field(E): return eps*G*E/c**4*k*(k*R)**2*sq*0.5**2/8
best={'steel supports':1e4,'magnetic levitation':1e8,'best crystal resonators':1e10,'superconducting cavity':1e11}
rows=[]
def add(name,M,E,gm=None):
    g=(g_mass(M) if M else 0)+g_field(E)
    s=k*G*(M+2*E/c**2)/c**2
    rows.append((name,M,E,s,g,need/g))
add('Research chamber: 6 Mass Spheres + 4 magnets at 1 T',5.05e6,field(1,Vm,4))
add('Mass Spheres only',5.0e6,0)
add('Magnets only, 1 T (their 50 t of iron moving)',5.0e4,field(1,Vm,4))
add('Magnets only, field energy alone, 1 T',0,field(1,Vm,4))
add('All electromagnets, 45 T (best steady lab field), sphere-sized',5.05e6,field(45,Vs,10))
add('Electromagnet fields alone, 1,200 T (pulsed record)',0,field(1200,Vs,10))
add('Electromagnet fields alone, 1e9 T (magnetar-class, held)',0,field(1e9,Vs,10))
add('Superconducting cavity filling the chamber, 0.2 T',0,0.04/(2*mu0)*4/3*math.pi*Renv**3)
cap=4/9*40/(56856*Renv)      # heaviest chamber the 40 m, 56,856-chamber structure holds without collapse
for C,lab in [(1e-9,'held, compactness 1e-9'),(1e-6,'held, compactness 1e-6'),(cap,f'held, structure limit {cap:.1e}'),(4/9,'held, one chamber at the black-hole limit')]:
    add('Dense chamber, '+lab,C*Renv*c**2/G,0)
print(f"k={k:.3f}/m  kR={k*R:.2f}  sin²={sq:.2f}  cap compactness={cap:.2e}")
print(f"{'design':62s} {'mass kg':>9s} {'field J':>9s} {'static s':>9s} {'g=Γrad/ω':>9s} {'Q needed':>9s} {'ring/wave':>9s} {'fill':>10s}")
for n,M,E,s,g,Q in rows:
    fill=2e6/(w*g); ft=f"{fill:.1e} s" if fill<3e7 else f"{fill/3.156e7:.1e} yr"
    print(f"{n:62s} {M:9.2e} {E:9.2e} {s:9.1e} {g:9.1e} {Q:9.1e} {1.24e-3/g:9.1e} {ft:>10s}")
print('real Q:',best)
# coupling a special material would need with the research chamber's mass and the best real Q
gneed=need/1e11; print('temporal coupling needed (×gravity) for research chamber at Q=1e11:',f"{gneed/(G*5.05e6/c**2*k*sq):.1e}", '= x Cassini bound', f"{gneed/(G*5.05e6/c**2*k*sq)/eps:.1e}")
