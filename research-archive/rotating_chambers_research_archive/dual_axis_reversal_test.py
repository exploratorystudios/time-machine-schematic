"""Local field model, not a Maxwell/GR cavity solver. Reuses existing coherent port."""
import numpy as np,json
from pathlib import Path
from scipy.integrate import cumulative_trapezoid
from itertools import product
T=3.5; END=7.7; bits=np.array([1,0,1,1,0]); target=np.sqrt(44)
I=np.eye(2); P=np.array([[[0,1],[1,0]],[[0,-1j],[1j,0]],[[1,0],[0,-1]]],complex)
A=np.array([np.kron(p,I) for p in P]); B=np.array([np.kron(I,p) for p in P]); XX=sum(np.kron(p,p) for p in P)
J=.4; drift=.35; even=.8

def pulse(t):
 x=(np.asarray(t)[...,None]-.5)/.6-np.arange(5)
 return np.sum(np.where((x>0)&(x<1),np.sin(np.pi*x)**2*(.65+.7*x),0)*(2*bits-1),axis=-1)

def receiver(dt=.0005,erase=False,reverse=True):
 t=np.linspace(0,END,round(END/dt)+1); u=pulse(t); um=pulse((t[1:]+t[:-1])/2)
 def qf(t):return 11-np.sqrt(100+((target if reverse else 0)*(-np.expm1(-np.maximum(t-T,0)/.12)))**2)
 q=qf(t);qm=qf((t[1:]+t[:-1])/2);w=2*np.pi*np.linspace(-8,8,321);v=np.sqrt(64/321);a=np.zeros(321,complex);y=np.zeros(len(t),complex);en=np.zeros(len(t));dumped=0.
 def f(a,q,u):return -1j*w*q*a+v*(u-v*a.sum()/2)
 for i in range(len(t)):
  if erase and i==round(T/dt):dumped=np.vdot(a,a).real;a[:]=0
  y[i]=u[i]-v*a.sum();en[i]=np.vdot(a,a).real
  if i==len(t)-1:break
  k1=f(a,q[i],u[i]);k2=f(a+dt*k1/2,qm[i],um[i]);k3=f(a+dt*k2/2,qm[i],um[i]);k4=f(a+dt*k3,q[i+1],u[i+1]);a+=dt*(k1+2*k2+2*k3+k4)/6
 E=np.trapz(u*u,t);off=t>=T;S=cumulative_trapezoid(q,t,initial=0);decoded=[]
 for j in range(4,-1,-1):
  m=off&(q<0)&(S>=.5+.6*j)&(S<.5+.6*(j+1));yy=y[m].real
  if yy.size and np.max(abs(yy))>.1:decoded.append(int(yy[np.argmax(abs(yy))]<0))
 stats=dict(dt=dt,erase=erase,reverse=reverse,decoded=decoded,post_energy=float(np.trapz(abs(y[off])**2,t[off])/E),remaining=float(en[-1]/E),balance_error=float((E-np.trapz(abs(y)**2,t)-en[-1]-dumped)/E))
 return t,u,y,stats

def H(t,e,cfg,full=True):
 # arrays time x configurations; transverse field rotates about local wave axis
 t=np.atleast_1d(t)[:,None];e=np.atleast_1d(e)[:,None,None];orb,s1,s2,geom=cfg.T;a=2*np.pi*orb*t;z=np.array([0.,0.,1.]);out=[]
 for ang,spin in [(a,s1),(a+geom,s2)]:
  c=2*np.pi*spin*t;n=np.stack([np.cos(ang),np.sin(ang),np.zeros_like(ang)],-1);p=np.stack([-np.sin(ang),np.cos(ang),np.zeros_like(ang)],-1)
  b=p*np.cos(c[...,None])+z*np.sin(c[...,None]);out.extend([b,np.cross(n,b)])
 b1,d1,b2,d2=out;h1=3*e*b1+5*e**3*d1;h2=2*e*b2+2*e**3*d2
 if full:h1[...,2]+=(even*e*e+drift)[...,0];h2[...,2]+=(.6*even*e*e-.7*drift)[...,0]
 hh=(np.einsum('...i,ijk->...jk',h1,A)+np.einsum('...i,ijk->...jk',h2,B))/2
 return hh+J*XX/4 if full else hh

def fid(U,V):return np.abs(np.sum(U.conj()*V,axis=(-2,-1))/4)**2

def experiment(cfg,dt=.002,full=True,protocol='actual',rx=None):
 cfg=np.asarray(cfg,float);n=len(cfg);N=round((END if protocol=='actual' else 2*T)/dt);M=round(T/dt);dt=T/M if protocol!='actual' else END/N
 U=np.broadcast_to(np.eye(4,dtype=complex),(n,4,4)).copy();U0=U.copy();hist=[U.copy()];minimum=np.ones(n);trace=[];maxerr=0.;residual=0.
 w0,v0=np.linalg.eigh(H(0,0,cfg,full)[0]); times=(np.arange(N)+.5)*dt
 for lo in range(0,N,100):
  hi=min(N,lo+100);t=times[lo:hi]
  if protocol=='actual':
   rt,ru,ry,_=rx;h=H(t,np.interp(t,rt,ru+ry.real),cfg,full)
  else:
   tm=np.where(t<T,t,2*T-t);em=pulse(tm);hm=H(tm,em,cfg,full);rev=t>=T
   h=hm.copy()
   if protocol=='inverse':h[rev]=-hm[rev]
   else:h[rev]=H(tm[rev] if protocol=='mirror' else t[rev],-em[rev],cfg,full) if rev.any() else h[rev]
   if rev.any():residual=max(residual,float(np.max(np.sqrt(np.sum(abs(h[rev]+hm[rev])**2,axis=(-2,-1))/4))))
  w,v=np.linalg.eigh(h);steps=(v*np.exp(-1j*dt*w)[...,None,:])@v.conj().swapaxes(-1,-2)
  for k,step in enumerate(steps):
   i=lo+k;U=step@U
   if i<M and protocol!='actual':hist.append(U.copy())
   if i>=M and protocol!='actual':minimum=np.minimum(minimum,fid(hist[2*M-i-1],U))
   if (i+1)%max(1,round(.1/dt))==0 or i==N-1:
    elapsed=(i+1)*dt;base=(v0*np.exp(-1j*elapsed*w0)[:,None,:])@v0.conj().swapaxes(-1,-2)
    trace.append([elapsed,*fid(U,base).tolist()]);maxerr=max(maxerr,float(np.max(abs(U.conj().swapaxes(-1,-2)@U-np.eye(4)))))
 results=[]
 for k,c in enumerate(cfg):results.append(dict(orbit=c[0],axial1=c[1],axial2=c[2],geometry='overlap' if c[3]==0 else 'perpendicular',final_identity=float(fid(U,U0)[k]),final_no_message=float(fid(U,base)[k]),min_retrace=float(minimum[k]) if protocol!='actual' else None))
 return dict(protocol=protocol,full=full,dt=dt,max_unitarity_error=maxerr,max_inverse_residual=residual if protocol!='actual' else None,results=results,trace=trace)

def dipolar_test():
 from scipy.linalg import expm
 D=[J/4*(3*np.kron(p,p)-XX) for p in P]; Z=drift*(A[2]-.7*B[2])/2
 def get(T,dr=0):
  u=expm(-1j*(D[1]+dr*Z)*T)@expm(-1j*(D[0]+dr*Z)*T)@expm(-1j*(D[2]+dr*Z)*T)
  return float(fid(u,np.eye(4)))
 return dict(sum_norm=float(np.linalg.norm(sum(D))),commutator_norm=float(np.linalg.norm(D[0]@D[1]-D[1]@D[0])),durations=[dict(T=t,fidelity=get(t),drift_fidelity=get(t,1)) for t in [.5,1,2,3.5]])

if __name__=='__main__':
 rx=receiver();erased=receiver(erase=True);no=receiver(reverse=False);print('receiver',*[x[-1] for x in [rx,erased,no]],flush=True)
 cfg=list(product([0,2,10],[-2,-1,0,1,2],[-2,-1,0,1,2],[0,np.pi/2]));selected=[(2,0,0,0),(2,1,1,0),(2,1,-1,0),(2,1,2,0),(2,1,-1,np.pi/2),(0,0,0,0)];runs={}
 for name,c,full,proto,dt,r in [('sweep',cfg,True,'actual',.00385,rx),('actual',selected,True,'actual',.001,rx),('actual_fine',selected,True,'actual',.0005,rx),('odd_only',selected,False,'actual',.001,rx),('erased',selected,True,'actual',.001,erased),('no_reverse',selected,True,'actual',.001,no),('ideal_continuous',selected,True,'continuous',.001,None),('ideal_mirrored_odd',selected,False,'mirror',.001,None),('ideal_mirrored_full',selected,True,'mirror',.001,None),('exact_inverse',selected,True,'inverse',.001,None)]:
  runs[name]=experiment(c,dt,full,proto,r);print(name,'best',max(runs[name]['results'],key=lambda x:x['final_no_message']),'unitarity',runs[name]['max_unitarity_error'],flush=True)
 top=sorted(runs['sweep']['results'],key=lambda x:x['final_no_message'],reverse=True)[:5];tc=[(x['orbit'],x['axial1'],x['axial2'],0 if x['geometry']=='overlap' else np.pi/2) for x in top];runs['top_refined']=experiment(tc,.0005,True,'actual',rx)
 rx_fine=receiver(.00025);runs['receiver_refined']=experiment(selected,.0005,True,'actual',rx_fine);print('top refined',runs['top_refined']['results'],flush=True)
 cfg2=[(10,-1,0,np.pi/2),(2,1,2,np.pi/2)]
 for name,rr in [('best_candidate_echo',rx_fine),('best_candidate_erased',erased),('best_candidate_no_reverse',no)]:runs[name]=experiment(cfg2,.0005,True,'actual',rr)
 dipolar=dipolar_test()
 Path(__file__).with_name('dual_axis_reversal_results.json').write_text(json.dumps(dict(parameters=dict(T=T,END=END,J=J,drift=drift,even=even,bits=bits.tolist()),receiver=[x[-1] for x in [rx,erased,no,rx_fine]],runs=runs,dipolar=dipolar),indent=2))
