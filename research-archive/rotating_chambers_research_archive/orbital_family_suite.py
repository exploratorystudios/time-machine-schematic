"""Prescribed weak-field solid-source model. Requires nested_chamber_test.py.
No supports, EM stress, self-consistent gravity or nonlinear backreaction.
All centers recentered on solid-mass barycenter. SI units."""
import numpy as np, json,csv
from scipy.integrate import solve_ivp
from pathlib import Path
from nested_chamber_test import chamber,G,c,w,norm,x,y,z,I,rot
P=Path(__file__).parent
names=['Circular binary','Eccentric binary','Triangle','Dual-axis triangle','Hierarchical triple','P-type prograde','P-type retrograde','P-type polar','S-type prograde','S-type retrograde','Quad 2+2','Quad 3+1','Square','Pentagon','Octahedron','Cube','Figure-eight']
def orbit(t,R,f,inc=0,phase=0,e=0):
 M=w*f*t+phase; E=M.copy()
 for _ in range(9): E-=(E-e*np.sin(E)-M)/(1-e*np.cos(E))
 ed=w*f/(1-e*np.cos(E)); b=np.cos(inc)*y+np.sin(inc)*z
 return R*((np.cos(E)-e)[:,None]*x+np.sqrt(1-e*e)*np.sin(E)[:,None]*b),R*ed[:,None]*(-np.sin(E)[:,None]*x+np.sqrt(1-e*e)*np.cos(E)[:,None]*b)
def setup(name,t):
 O=np.zeros((len(t),3)); pp=[];vv=[];sc=[];ang=[]
 def add(p,v,s=5,a=0):pp.append(p);vv.append(v);sc.append(s);ang.append(a)
 def binary(p,v,R,f,inc=0,e=0,phase=0):
  q,u=orbit(t,R,f,inc,phase,e);add(p+q,v+u);add(p-q,v-u,a=np.pi)
 if name.endswith('binary'):binary(O,O,6,2,e=.3 if name.startswith('Ecc') else 0)
 elif name in ['Triangle','Dual-axis triangle','Square','Pentagon']:
  n={'Triangle':3,'Dual-axis triangle':3,'Square':4,'Pentagon':5}[name]
  for a in np.arange(n)*w/n:
   p,v=orbit(t,6,2,phase=a);add(p,v,a=a)
 elif name in ['Octahedron','Cube']:
  dirs=np.vstack([I,-I]) if name=='Octahedron' else np.array([[a,b,d] for a in [-1,1] for b in [-1,1] for d in [-1,1]])/np.sqrt(3)
  for d in dirs:
   p=rot(6*d,z,w*2*t);add(p,w*2*np.cross(z,p),a=np.arctan2(d[1],d[0]))
 elif name=='Hierarchical triple':
  p,v=orbit(t,40,.5,np.pi/2);binary(p,v,4,2);add(O,O)
 elif name[0:2] in ['P-','S-']:
  binary(O,O,6,2); isp=name[0]=='P'; f=(-1 if 'retrograde' in name else 1)*(.5 if isp else 4);p,v=orbit(t,36 if isp else 3,f,np.pi/2 if 'polar' in name else 0,.3);add(p+(O if isp else pp[0]),v+(O if isp else vv[0]),1)
 elif name=='Quad 2+2':
  p,v=orbit(t,20,.5,np.pi/2);binary(p,v,4,2);binary(-p,-v,4,-2,phase=.7)
 elif name=='Quad 3+1':
  p,v=orbit(t,40,.25,np.pi/2);q,u=orbit(t,12,.5);binary(p+q,v+u,3.5,2);add(p-2*q,v-2*u);add(O,O)
 elif name=='Figure-eight':
  p0=np.array([[-.97000436,.24308753,0],[.97000436,-.24308753,0],[0,0,0]]);v0=np.array([[.466203685,.43236573,0],[.466203685,.43236573,0],[-.93240737,-.86473146,0]])
  def rhs(t,a):
   p,v=a.reshape(2,3,3);d=p[None,:,:]-p[:,None,:];l=norm(d);np.fill_diagonal(l,np.inf);return np.array([v,(d/l[...,None]**3).sum(axis=1)]).ravel()
  k=6.32591398/2;sol=solve_ivp(rhs,[0,t[-1]*k],np.array([p0,v0]).ravel(),t_eval=t*k,rtol=1e-11,atol=1e-12,method='DOP853');p,v=sol.y.T.reshape(-1,2,3,3).transpose(1,0,2,3)
  for i in range(3):add(12*p[:,i],12*k*v[:,i],a=i*w/3)
 else:raise ValueError(name)
 sc=np.array(sc);m=40.4*sc**3;C=np.stack(pp,1);V=np.stack(vv,1);C-=np.average(C,1,weights=m)[:,None,:];V-=np.average(V,1,weights=m)[:,None,:];S=[];env=[]
 for i,s in enumerate(sc):
  L,_,_=chamber(t,s,1/s,1/s);env.append(max(float(norm(p).max()+a) for p,v,m,j,a in L));theta=np.full(len(t),ang[i]);S.extend((C[:,i]+rot(p,z,theta),V[:,i]+rot(v,z,theta),m,rot(j,z,theta),a) for p,v,m,j,a in L)
 if name=='Dual-axis triangle':
  ax=w*.7*t;az=w*.9*t;Q=lambda a:rot(rot(a,z,az),x,ax);W=w*(.7*x+.9*rot(z,x,ax))
  for i in range(len(sc)):C[:,i]=Q(C[:,i]);V[:,i]=Q(V[:,i])+np.cross(W,C[:,i])
  S=[(Q(p),Q(v)+np.cross(W,Q(p)),m,Q(j)+.4*m*a*a*W,a) for p,v,m,j,a in S]
 return C,V,S,np.array(env),sc

def run(name,N,pair=None):
 t=np.linspace(0,4,N);C,V,S,env,sc=setup(name,t);n=len(sc);pairs=[(i,j) for i in range(n) for j in range(i+1,n)];gaps=[float((norm(C[:,i]-C[:,j])-env[i]-env[j]).min()) for i,j in pairs];i,j=pairs[np.argmin(gaps)] if pair is None else pair
 xyz=np.array(np.meshgrid(*[[-.5,0,.5]]*3,indexing='ij')).reshape(3,-1).T; q=np.broadcast_to(xyz,(N,27,3));d=C[:,j]-C[:,i];l=norm(d);a=d/l[:,None];ref=np.where((abs(a[:,2])>.9)[:,None],y,z);b=np.cross(a,ref);b/=norm(b)[:,None];e=np.cross(a,b);uv=np.array(np.meshgrid([.2,.5,.8],[-.25,0,.25],[-.25,0,.25],indexing='ij')).reshape(3,-1).T;f=env[i]+.04+(l[:,None]-env[i]-env[j]-.08)*uv[:,0];gap=C[:,i,None,:]+f[...,None]*a[:,None,:]+uv[None,:,1,None]*b[:,None,:]+uv[None,:,2,None]*e[:,None,:]
 q=np.concatenate([q,gap],1);valid=np.ones(q.shape[:-1],bool)
 for k in range(n):valid &= norm(q-C[:,k,None,:])>=env[k]+.015
 qsafe=np.where(valid[...,None],q,1e4);U=np.zeros(q.shape[:-1]);A=np.zeros_like(q);D=np.zeros_like(q);H=np.zeros_like(q);T=np.zeros(q.shape[:-1]+(6,))
 for p,v,m,jj,r in S:
  d=qsafe-p[:,None,:];l=norm(d);a=d/l[...,None];k=G*m/l**3;v=v[:,None,:];jj=jj[:,None,:];U+=G*m/(c*c*l);A-=k[...,None]*d;D+=2*k[...,None]*np.cross(v,d)/c**2+G/c**2*(3*a*np.sum(a*jj,axis=-1)[...,None]-jj)/l[...,None]**3;H-=4*G*m/c**3*v/l[...,None]+2*G/c**3*np.cross(jj,d)/l[...,None]**3
  for h,(b,e) in enumerate([(0,0),(1,1),(2,2),(0,1),(0,2),(1,2)]):T[...,h]+=k*(3*a[...,b]*a[...,e]-(b==e))
 A,D,H,T=norm(A),norm(D),norm(H),np.sqrt(np.sum(T*T*np.array([1,1,1,2,2,2]),-1))
 for arr in [U,A,D,H,T]:arr[~valid]=np.nan
 def maxv(a):return float(np.nanmax(a)) if np.isfinite(a).any() else None
 def minv(a):return float(np.nanmin(a)) if np.isfinite(a).any() else None
 def mean(a):return float(np.trapezoid(a,t)/4) if np.isfinite(a).all() else None
 v=np.gradient(q[:,40,:],t,axis=0,edge_order=2);b2=norm(v)**2/c**2;sr=b2/(1+np.sqrt(1-b2));center=dict(mean_U=mean(U[:,13]),peak_A=maxv(A[:,13]),peak_T=maxv(T[:,13]),peak_D=maxv(D[:,13]),valid=float(valid[:,13].mean()));res=dict(n=n,mass_kg=float(40.4*sum(sc**3)),sampled_pair=[i+1,j+1],minimum_envelope_gap_m=min(gaps),peak_U=maxv(U),peak_D=maxv(D),peak_T=maxv(T),peak_h0=maxv(H),center=center,gap_mean_U=mean(U[:,40]),gap_mean_SR=mean(sr) if valid[:,40].all() else None,valid_fraction=float(valid.mean()),samples=N,peak_source_speed=max(float(norm(v).max()) for p,v,m,jj,r in S))
 rows=[dict(case=name,region='center' if k<27 else 'moving gap',probe=k,x0=float(q[0,k,0]),y0=float(q[0,k,1]),z0=float(q[0,k,2]),valid=float(valid[:,k].mean()),peak_U=maxv(U[:,k]),peak_D=maxv(D[:,k]),min_A=minv(A[:,k]),peak_T=maxv(T[:,k])) for k in range(54)]
 return res,rows
if __name__=='__main__':
 import sys
 N=int(sys.argv[1]) if len(sys.argv)>1 else 801;cases={};rows=[]
 for name in names:
  r,rr=run(name,N);cases[name]=r;rows.extend(rr);print(name,'gap',round(r['minimum_envelope_gap_m'],3),'U',r['peak_U'],'D',r['peak_D'],'center',r['center'],flush=True)
 M=30300.;R=6.;omega=w*2;ctrl=dict(mass_kg=M,R_m=R,U=G*M/(c*c*R),planar_T=np.sqrt(1.5)*G*M/R**3,planar_D=2*G*M*omega/(c*c*R),octa_T=0.,octa_D=4*G*M*omega/(3*c*c*R))
 (P/f'orbital_family_{N}_results.json').write_text(json.dumps(dict(cases=cases,control=ctrl,limitations=__doc__),indent=2))
 with (P/f'orbital_family_{N}_grid.csv').open('w') as f:wr=csv.DictWriter(f,fieldnames=rows[0]);wr.writeheader();wr.writerows(rows)
