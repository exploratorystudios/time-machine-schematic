"""Weak-field momentum-source test; not a self-consistent Einstein-Maxwell solution.
Ring is infinitesimally thin; only evaluate in the interior away from source.
The mechanical confinement stresses and their gravity are not modeled.
Coordinates x^0=ct, signature -+++."""
import numpy as np
import json
from pathlib import Path
G=6.67430e-11; c=299792458.; R=.2

def ring(x, n=8192):
    """Return h_0i divided by epsilon=GE/(c^4 R), for x/R."""
    phi=2*np.pi*np.arange(n)/n
    source=np.stack((np.cos(phi),np.sin(phi),np.zeros(n)),axis=1)
    tangent=np.stack((-np.sin(phi),np.cos(phi),np.zeros(n)),axis=1)
    d=np.linalg.norm(np.array(x)-source,axis=1)
    return -4*np.mean(tangent/d[:,None],axis=0)

samples=[]
for r in [.0001,.001,.01,.1,.25,.5]:
    h=ring([r,0,0]); h2=ring([r,0,0],16384)
    samples.append(dict(r_over_R=r,h0y_over_epsilon=float(h[1]),ratio_to_center_approx=float(h[1]/(-2*r)),quadrature_difference=float(np.linalg.norm(h-h2))))
# Central vorticity from numerical derivatives; Omega=-c/2 curl h_0i.
d=1e-4
curl=(ring([d,0,0])[1]-ring([-d,0,0])[1]-ring([0,d,0])[0]+ring([0,-d,0])[0])/(2*d)
energy=[]
for E in [1,1e3,1e6,1e9,1e12]:
    eps=G*E/(c**4*R)
    energy.append(dict(energy_J=E,angular_momentum=E*R/c,epsilon=eps,central_drag_rad_per_s=-c/(2*R)*eps*curl,dimensionless_drag=-eps*curl/2))
result=dict(radius_m=R,normalized_curl=float(curl),samples=samples,energy=energy,order_one_compactness_energy_J=c**4*R/(2*G),order_one_compactness_mass_kg=c**2*R/(2*G))
print(json.dumps(result,indent=2))
Path(__file__).with_name('toroidal_gravity_results.json').write_text(json.dumps(result,indent=2))
