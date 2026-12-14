"""Weak-field prescribed solid sources; no EM stress, supports, nonlinear GR.
Mass multipliers change density at fixed dimensions and velocities."""
import numpy as np,json,csv
from pathlib import Path
from all_axis_chamber import chamber,G,c,w,norm,x,y,z,rot
P=Path(__file__).parent

def orbit(t,R,f,phase=0):
 a=w*f*t+phase
 return R*(np.cos(a)[:,None]*x+np.sin(a)[:,None]*y),R*w*f*(-np.sin(a)[:,None]*x+np.cos(a)[:,None]*y)
def transform(t,p,v,fx,fz):
 ax=w*fx*t;az=w*fz*t;Q=lambda a:rot(rot(a,z,az),x,ax)
 r=Q(p);W=w*(fx*x+fz*rot(z,x,ax));return r,Q(v)+np.cross(W,r)
def run(N,pattern,extra):
 tilted=True
 t=np.linspace(0,4,N);rates=[(.7,.9),(.35,-.55),(-.4,.6),(.8,-.65)] if tilted else [(0,0)]*4
 b,bv=transform(t,*orbit(t,24,.5),*rates[0]); a,av=-b/9,-bv/9;B,Bv=8*b/9,8*bv/9
 p,pv=transform(t,*orbit(t,60,.25,.4),*rates[1]);s,sv=transform(t,*orbit(t,6,-2,1.1),*rates[2]);C=[];V=[]
 for d in np.array([[i,j,k] for i in [-1,1] for j in [-1,1] for k in [-1,1]])/np.sqrt(3):
  q=rot(6*d,z,w*2*t);q,u=transform(t,q,w*2*np.cross(z,q),*rates[3]);C.append(a+q);V.append(av+u)
 C.extend([B,p,B+s]);V.extend([Bv,pv,Bv+sv]);C=np.stack(C,1);V=np.stack(V,1);sc=[5]*9+[1,1];M=40.4*np.array(sc)**3
 C-=np.average(C,axis=1,weights=M)[:,None];V-=np.average(V,axis=1,weights=M)[:,None]
 
 if extra:
  for i in range(len(M)): C[:,i],V[:,i]=transform(t,C[:,i],V[:,i],.45,-.3)
 cube=C[:,:8].mean(1);cv=V[:,:8].mean(1);b=C[:,8];bv=V[:,8];binary=(8*cube+b)/9;binv=(8*cv+bv)/9
 regions={'stationary lab':(np.zeros_like(cube),np.zeros_like(cv)),'cube center':(cube,cv),'binary gap':((cube+b)/2,(cv+bv)/2),'P-type gap':((binary+C[:,9])/2,(binv+V[:,9])/2),'S-type gap':((b+C[:,10])/2,(bv+V[:,10])/2)}
 offsets=np.array(np.meshgrid(*[[-.3,0,.3]]*3,indexing='ij')).reshape(3,-1).T
 Q=np.concatenate([p[:,None]+offsets for p,v in regions.values()],1);vel=np.concatenate([np.broadcast_to(v[:,None],(N,27,3)) for p,v in regions.values()],1)
 S=[];env=[];local=[];internal_clear=[];velocity_error=[]
 for i,scale in enumerate(sc):
  L,_,_=chamber(t,scale,1/scale,1/scale,pattern,extra);env.append(max(float(norm(r).max()+a) for r,v,m,j,a in L));ang=np.full(N,i*.71)
  
  if i in (0,9):
   A0=np.zeros((N,3));T0=np.zeros((N,3,3));U0=np.zeros(N)
   for r,v,m,j,a in L[:6]:
    l=norm(r);e=r/l[:,None];A0+=G*m*r/l[:,None]**3;T0+=G*m*(3*e[:,:,None]*e[:,None,:]-np.eye(3))/l[:,None,None]**3;U0+=G*m/(c*c*l)
   local.append(dict(scale=scale,peak_U=float(U0.max()),mean_U=float(np.trapezoid(U0,t)/4),U_modulation=float(np.ptp(U0)),peak_A=float(norm(A0).max()),peak_tide=float(np.linalg.norm(T0,axis=(1,2)).max())))
   internal_clear.append(min(float(norm(r-p).min()-a-b) for k,(r,v,m,j,a) in enumerate(L) for p,vel,mm,jj,b in L[k+1:]))
   velocity_error.append(max(float(norm((r[2:]-r[:-2])/(2*(t[1]-t[0]))-v[1:-1]).max()) for r,v,m,j,a in L))
  S.append([(C[:,i]+rot(r,z,ang),V[:,i]+rot(v,z,ang),m,rot(j,z,ang),a) for r,v,m,j,a in L])
 valid=np.ones(Q.shape[:-1],bool)
 for i in range(len(M)):valid &= norm(Q-C[:,i,None])>env[i]+.02
 q=np.where(valid[...,None],Q,1e5);shape=Q.shape[:-1];U=np.zeros(shape);D=np.zeros_like(q);A=np.zeros_like(q);H=np.zeros_like(q);T=np.zeros(shape+(6,));Uc=np.zeros(shape);Dc=np.zeros_like(q);Um=np.zeros(shape);Dm=np.zeros_like(q)
 for i,L in enumerate(S):
  ui=np.zeros(shape);di=np.zeros_like(q);J=np.zeros((N,3))
  for r,v,m,j,a in L:
   d=q-r[:,None];l=norm(d);e=d/l[...,None];k=G*m/l**3;vv=v[:,None];jj=j[:,None]
   ui+=G*m/c**2/l;A-=k[...,None]*d;di+=2*k[...,None]*np.cross(vv,d)/c**2+G/c**2*(3*e*np.sum(e*jj,axis=-1)[...,None]-jj)/l[...,None]**3
   H-=4*G*m/c**3*vv/l[...,None]+2*G/c**3*np.cross(jj,d)/l[...,None]**3
   for h,(aa,bb) in enumerate([(0,0),(1,1),(2,2),(0,1),(0,2),(1,2)]):T[...,h]+=k*(3*e[...,aa]*e[...,bb]-(aa==bb))
   J+=m*np.cross(r-C[:,i],v-V[:,i])+j
  U+=ui;D+=di
  if i<8:Uc+=ui;Dc+=di
  d=q-C[:,i,None];l=norm(d);e=d/l[...,None];k=G*M[i]/l**3;jj=J[:,None];Um+=G*M[i]/c**2/l;Dm+=2*k[...,None]*np.cross(V[:,i,None],d)/c**2+G/c**2*(3*e*np.sum(e*jj,axis=-1)[...,None]-jj)/l[...,None]**3
 b2=norm(vel)**2/c**2;sr=b2/(1+np.sqrt(1-b2));tidal=np.sqrt(np.sum(T*T*np.array([1,1,1,2,2,2]),-1));full=valid.all(0)
 def peak(a,mask=valid):return float(np.max(a[mask])) if mask.any() else None
 def avg(a):return float(np.trapezoid(a,t)/4)
 reg={}
 for k,name in enumerate(regions):
  sl=slice(k*27,(k+1)*27);i=k*27+13;mask=valid[:,sl];reg[name]=dict(peak_U=peak(U[:,sl],mask),peak_D=peak(norm(D[:,sl]),mask),valid_fraction=float(valid[:,i].mean()),mean_U=avg(U[:,i]) if full[i] else None,mean_SR=avg(sr[:,i]) if full[i] else None,mean_monopole_U=avg(Um[:,i]) if full[i] else None,peak_A=peak(norm(A[:,i]),valid[:,i]),peak_tide=peak(tidal[:,i],valid[:,i]))
 minsep=min(float((norm(C[:,i]-C[:,j])-env[i]-env[j]).min()) for i in range(len(M)) for j in range(i))
 res=dict(N=N,pattern=pattern,extra=extra,local=local,min_internal_clearance=min(internal_clear),max_velocity_fd_error=max(velocity_error),regions=reg,base_mass=float(M.sum()),peak_U=peak(U),peak_D=peak(norm(D)),peak_h00=2*peak(U),peak_h0=peak(norm(H)),peak_monopole_U=peak(Um),peak_matched_D=peak(norm(Dm)),cube_only_10x=dict(mass=float(M.sum()+9*M[:8].sum()),peak_U=peak(U+9*Uc),peak_D=peak(norm(D+9*Dc))),min_envelope_gap=minsep,valid_fraction=float(valid.mean()),always_valid=int(full.sum()),candidate_samples=int(valid.size),peak_source_speed=max(float(norm(v).max()) for L in S for r,v,m,j,a in L))
 res['mass_sweep']=[dict(factor=f,total_mass=float(M.sum()*f),peak_U=peak(U)*f,peak_D=peak(norm(D))*f,peak_h00=2*peak(U)*f,peak_h0=peak(norm(H))*f) for f in [1,10,100,1000]]
 rows=[]
 for k,name in enumerate(regions):
  for j in range(27):
   i=k*27+j;mask=valid[:,i];rows.append(dict(pattern=pattern,extra=extra,region=name,probe=j,valid_fraction=float(mask.mean()),peak_U=peak(U[:,i],mask),peak_D=peak(norm(D[:,i]),mask),peak_tide=peak(tidal[:,i],mask),mean_SR=avg(sr[:,i]) if full[i] else None))
 return res,rows
if __name__=='__main__':
 import sys
 N=int(sys.argv[1]) if len(sys.argv)>1 else 401;results={};rows=[]
 for pattern,extra in [('sync',False),('fixed',True),('sync',True),('alternating',True),('traveling',True)]:
  r,rr=run(N,pattern,extra);results[f'{pattern}_{extra}']=r;rows+=rr;print(json.dumps(r),flush=True)
 (P/f'all_axis_radial_{N}.json').write_text(json.dumps(dict(results=results,limitations=__doc__),indent=2))
 with (P/f'all_axis_radial_{N}.csv').open('w') as f:wr=csv.DictWriter(f,fieldnames=rows[0]);wr.writeheader();wr.writerows(rows)
