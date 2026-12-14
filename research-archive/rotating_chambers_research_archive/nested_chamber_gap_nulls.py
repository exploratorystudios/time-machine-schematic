"""Refine candidate instantaneous Newtonian acceleration nulls in the mapped gap."""
import json,numpy as np
from pathlib import Path
from scipy.optimize import root
from nested_chamber_test import chamber,G,c,w
P=Path(__file__).parent; data=json.loads((P/'nested_chamber_3d_results.json').read_text()); results={}
for name,flip,guess,t0 in [('large_fixed',False,[2.52806788,-.18005238,.01249662],4.97263294),('large_orbiting',True,[.47189841,.18019987,-.01193575],4.97261799)]:
 t=np.array([t0]); small,_,_=chamber(t);large,_,_=chamber(t,5,.2,.2);e=np.array([np.cos(w*10*t0),np.sin(w*10*t0),0]);q=np.array([-e[1],e[0],0]); fixed,moving=(small,large) if flip else (large,small);V=3*w*10*q
 ss=list(fixed)+[(r+3*e,v+V,m,j,a) for r,v,m,j,a in moving]
 def fields(P):
  p=P[0]*e+P[1]*q+[0,0,P[2]]; A=np.zeros(3);T=np.zeros((3,3));D=np.zeros(3);U=0.;cl=np.inf
  for r,v,m,j,a in ss:
   d=p-r[0];l=np.linalg.norm(d);n=d/l;gm=G*m; A-=gm*d/l**3;T+=gm*(3*np.outer(n,n)-np.eye(3))/l**3;D+=2*gm/c**2*np.cross(v[0],d)/l**3+G/c**2*(3*n*np.dot(n,j[0])-j[0])/l**3;U+=gm/(c**2*l);cl=min(cl,l-a)
  return A,T,D,U,cl
 fit=root(lambda p:fields(p)[0]/1e-8,guess,tol=1e-10); A,T,D,U,cl=fields(fit.x);L=data['refined']['large_envelope'];S=data['refined']['small_envelope'];lo,hi=(S+.01,3-L-.01) if flip else (L+.01,3-S-.01)
 results[name]=dict(time_s=t0,xyz_m=fit.x.tolist(),success=bool(fit.success),inside_grid=bool(lo<=fit.x[0]<=hi and max(abs(fit.x[1:]))<=.5),acceleration=float(np.linalg.norm(A)),tidal_frobenius=float(np.linalg.norm(T)),tidal_eigenvalues=np.linalg.eigvalsh(T).tolist(),frame_dragging=float(np.linalg.norm(D)),gravity_deficit=U,clearance=cl)
print(json.dumps(results,indent=2));data['instantaneous_null_refinement']=results;(P/'nested_chamber_3d_results.json').write_text(json.dumps(data,indent=2))
