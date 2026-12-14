"""Gap scan of the existing two chamber model. Prescribed weak field sources.
Gap probes follow line of centers. 'gravity only' is instantaneous stationary
clock rate in the model's lab coordinates, not a single stationary clock in gap.
Small chamber bulk translation is included for solid mass current; light ring
bulk boosts and all supports omitted as in original. No full GR solution.
"""
import numpy as np, json
from pathlib import Path
from nested_chamber_test import chamber, fields, ring, G,c,w,x,y,norm

def run(N=8001):
 t=np.linspace(0,5,N); small,Q,W=chamber(t); large,LQ,LW=chamber(t,5,.2,.2)
 e=np.cos(w*10*t)[:,None]*x+np.sin(w*10*t)[:,None]*y
 tang=-np.sin(w*10*t)[:,None]*x+np.cos(w*10*t)[:,None]*y
 center=3*e; vo=3*w*10*tang
 envelope=lambda ss:max(float(norm(r).max()+a) for r,v,m,j,a in ss)
 a,b=envelope(large),3-envelope(small)
 avg=lambda q:float(np.trapezoid(q,t)/5)
 out=[]
 for r in np.linspace(a+.01,b-.01,9):
  p=r*e; q=p-center
  U1,D1,h1,T1,cl1=fields(p,large)
  U2,D2,h2,T2,cl2=fields(q,small)
  # mass translation contribution to lab-coordinate gravitomagnetic field
  for rs,vs,m,j,rad in small:
   d=q-rs; l=norm(d)
   D2+=2*G*m/c**2*np.cross(vo,d)/l[:,None]**3
   h2-=4*G*m/c**3*vo/l[:,None]
  for p0,Q0,s in [(p,LQ,5),(q,Q,1)]:
   u,d,h=ring(p0,Q0,s,n=32)
   if s==5: U1+=u;D1+=d;h1+=h
   else: U2+=u;D2+=d;h2+=h
  U=U1+U2; D=D1+D2
  acceleration=np.zeros_like(p)
  for pp,ss in [(p,large),(q,small)]:
   for rs,vs,m,j,rad in ss:
    d=rs-pp;acceleration+=G*m*d/norm(d)[:,None]**3
  beta2=(r*w*10/c)**2; sr=beta2/(1+np.sqrt(1-beta2))
  out.append(dict(radius_m=float(r),mean_gravity=avg(U),min_gravity=float(U.min()),max_gravity=float(U.max()),large_mean=avg(U1),small_mean=avg(U2),peak_drag=float(norm(D).max()),mean_radial_acceleration=avg(np.sum(acceleration*e,axis=1)),min_acceleration=float(norm(acceleration).min()),peak_tide=float(np.abs(np.linalg.eigvalsh(T1+T2)).max()),orbit_clock_delay_ps_hour=(avg(U)+sr)*3600e12,gravity_delay_s_hour=avg(U)*3600,min_probe_clearance=min(cl1,cl2)))
 return dict(large_envelope_m=a,small_inner_envelope_m=b,rows=out)
if __name__=='__main__':
 a=run(4001); b=run(8001)
 res={'coarse':a,'refined':b,'limitations':__doc__}
 Path(__file__).with_name('nested_chamber_gap_results.json').write_text(json.dumps(res,indent=2))
 print(json.dumps(b,indent=2))
 print('max relative mean gravity change',max(abs(x['mean_gravity']/y['mean_gravity']-1) for x,y in zip(a['rows'],b['rows'])))
