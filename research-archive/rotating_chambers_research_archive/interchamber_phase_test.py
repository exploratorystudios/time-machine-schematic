"""Two nested rotating chambers; prescribed slow solid sources, ideal light rings.
Leading near-zone weak-field model, SI. No supports, recoil, EM backreaction,
standing-wave stress tensor or complete nonlinear Einstein-Maxwell solution.
Ring's unboosted null-source contribution is illustrative, lacks confinement stress.
"""
import numpy as np, json
from pathlib import Path
G=6.67430e-11; c=299792458.; w=2*np.pi
I=np.eye(3); x,y,z=I; axis=np.ones(3)/np.sqrt(3)
norm=lambda a:np.linalg.norm(a,axis=-1)
def rot(v,k,theta):
    v=np.broadcast_to(v,(len(theta),3)); C=np.cos(theta)[:,None]; S=np.sin(theta)[:,None]
    return C*v+S*np.cross(k,v)+(1-C)*(v@k)[:,None]*k

def chamber(t,s=1.,rate=1.,globalrate=1.,pattern="sync",extra=True,radial_phase=0.,radial_rate=None):
    N=len(t); zz=np.zeros((N,3)); u=t*rate
    ax=w*10*globalrate*t; az=ax
    Q=lambda v:rot(rot(v,z,az),x,ax)
    W=w*10*globalrate*(x+rot(z,x,ax)); out=[]
    def add(p,v,m,j,Ip,It,n,a):
        p=Q(p)*s; v=Q(v)*s+np.cross(W,p); n=Q(n)
        j=Q(j)*s**5*rate+s**5*(It*W+(Ip-It)*np.sum(n*W,axis=1)[:,None]*n)
        out.append((p,v,m*s**3,j,a*s))
    M=40/6; a=.07*(M/10)**(1/3); Is=.4*M*a*a
    phases={"fixed":[0,0,0],"sync":[0,0,0],"alternating":[0,np.pi,0],"traveling":[0,2*np.pi/3,4*np.pi/3]}[pattern]; amp=0 if pattern=="fixed" else .05
    ph=w*2*u; n=rot(axis,z,ph)
    for i,e0 in enumerate(I):
        rf=rate if radial_rate is None else radial_rate
        arg=w*rf*t+phases[i]+radial_phase
        R=.35+amp*np.cos(arg);dR=-amp*w*rf*np.sin(arg)
        q=rot(e0,axis,w*10*u); e=rot(q,z,ph)
        de=rate*(rot(w*10*np.cross(axis,q),z,ph)+w*2*np.cross(z,e))
        aa=.09*np.sin(w*.8*u+i*2*np.pi/3)*extra;bb=.12*np.sin(w*1.1*u+i*2*np.pi/3)*extra
        da=.09*w*.8*rate*np.cos(w*.8*u+i*2*np.pi/3)*extra;db=.12*w*1.1*rate*np.cos(w*1.1*u+i*2*np.pi/3)*extra
        e=rot(rot(e,z,bb),x,aa);Wp=da[:,None]*x+db[:,None]*rot(z,x,aa);de=rot(rot(de,z,bb),x,aa)+np.cross(Wp,e);ns=rot(rot(n,z,bb),x,aa)
        j=-w*100*Is*ns+Is*Wp/rate
        for sign in (-1,1):add(sign*R[:,None]*e,sign*(dR[:,None]*e+R[:,None]*de),M,j,Is,Is,ns,a)
    m=.1; rm=.01; L=.02; Ip=.5*m*rm**2; It=m*(3*rm**2+L**2)/12
    n=rot(np.array([2**-.5,0,2**-.5]),z,w*10*u)
    j=It*w*10*z+(Ip-It)*w*10*2**-.5*n+Ip*w*100*n
    add(zz,zz,m,j,Ip,It,n,np.hypot(rm,L/2))
    for i,(R0,b,d,k) in enumerate(zip([.13,.09,.17],[x,y,z],[y,z,x],[x,z,z])):
        th=w*10*u+i*w/3; ph=w*2*u
        p=rot(R0*(np.cos(th)[:,None]*b+np.sin(th)[:,None]*d),k,ph)
        v=rate*(rot(R0*w*10*(-np.sin(th)[:,None]*b+np.cos(th)[:,None]*d),k,ph)+w*2*np.cross(k,p))
        n=rot(np.cross(b,d),k,ph); om=w*(2*k+29*n); j=It*om+(Ip-It)*np.sum(n*om,axis=1)[:,None]*n
        k2=z if i==0 else x
        if extra:
            a2=w*(1.3+.2*i)*u;W2=w*(1.3+.2*i)*k2;p=rot(p,k2,a2);v=rot(v,k2,a2)+rate*np.cross(W2,p);n=rot(n,k2,a2);j=rot(j,k2,a2)+It*W2+(Ip-It)*np.sum(n*W2,axis=1)[:,None]*n
        add(p,v,m,j,Ip,It,n,np.hypot(rm,L/2))
    return out,Q,W


import csv,sys
P=Path(__file__).parent
def orbit(t,R,f,phase=0):
 a=w*f*t+phase
 return R*(np.cos(a)[:,None]*x+np.sin(a)[:,None]*y),R*w*f*(-np.sin(a)[:,None]*x+np.cos(a)[:,None]*y)
def transform(t,p,v,fx,fz):
 ax=w*fx*t;az=w*fz*t;Q=lambda a:rot(rot(a,z,az),x,ax)
 r=Q(p);W=w*(fx*x+fz*rot(z,x,ax));return r,Q(v)+np.cross(W,r)

def geometry(t):
 tilted=True
 rates=[(.7,.9),(.35,-.55),(-.4,.6),(.8,-.65)] if tilted else [(0,0)]*4
 b,bv=transform(t,*orbit(t,24,.5),*rates[0]); a,av=-b/9,-bv/9;B,Bv=8*b/9,8*bv/9
 p,pv=transform(t,*orbit(t,60,.25,.4),*rates[1]);s,sv=transform(t,*orbit(t,6,-2,1.1),*rates[2]);C=[];V=[]
 for d in np.array([[i,j,k] for i in [-1,1] for j in [-1,1] for k in [-1,1]])/np.sqrt(3):
  q=rot(6*d,z,w*2*t);q,u=transform(t,q,w*2*np.cross(z,q),*rates[3]);C.append(a+q);V.append(av+u)
 C.extend([B,p,B+s]);V.extend([Bv,pv,Bv+sv]);C=np.stack(C,1);V=np.stack(V,1);sc=[5]*9+[1,1];M=40.4*np.array(sc)**3
 C-=np.average(C,axis=1,weights=M)[:,None];V-=np.average(V,axis=1,weights=M)[:,None]
 
 if True:
  for i in range(len(M)): C[:,i],V[:,i]=transform(t,C[:,i],V[:,i],.45,-.3)
 cube=C[:,:8].mean(1);cv=V[:,:8].mean(1);b=C[:,8];bv=V[:,8];binary=(8*cube+b)/9;binv=(8*cv+bv)/9
 regions={'stationary lab':(np.zeros_like(cube),np.zeros_like(cv)),'cube center':(cube,cv),'binary gap':((cube+b)/2,(cv+bv)/2),'P-type gap':((binary+C[:,9])/2,(binv+V[:,9])/2),'S-type gap':((b+C[:,10])/2,(bv+V[:,10])/2)}
 return C,V,np.array(sc),M,regions

def phase_settings(t,C,sc,mode):
 rate=1/sc.astype(float);ph=np.zeros(11);internal='traveling';events=[]
 if mode=='all_66_sync':internal='sync';ph[:]=np.pi
 elif mode=='opposite_neighbors':ph[:8]=np.pi*np.array([0,1,1,0,1,0,0,1]);ph[8:]=[np.pi,0,np.pi]
 elif mode=='cube_traveling':
  ph[[0,1,3,2,6,7,5,4]]=np.arange(8)*2*np.pi/8;ph[8:]=[0,2*np.pi/3,4*np.pi/3]
 elif mode=='closest_approach':
  for i,s in enumerate(sc):
   dist=norm(C-C[:,i,None]);dist[:,i]=np.inf;k,j=np.unravel_index(np.argmin(dist),dist.shape)
   L,_,_=chamber(t[k:k+1],s,1/s,1/s,'fixed',True);toward=(C[k,j]-C[k,i])/dist[k,j];ang=np.array([i*.71])
   pair=int(np.argmax([abs(np.dot(rot(L[2*a][0],z,ang)[0]/norm(L[2*a][0])[0],toward)) for a in range(3)]))
   ph[i]=(np.pi-w*rate[i]*t[k]-pair*2*np.pi/3)%(2*np.pi)
   events.append(dict(chamber=i,neighbor=int(j),time=float(t[k]),center_distance=float(dist[k,j]),pair=pair))
 elif mode=='nested_frequencies':rate[8:]=[.3,.7,1.2];ph[8:]=[0,2*np.pi/3,4*np.pi/3]
 elif mode=='fixed':internal='fixed'
 elif mode!='shared_phase':raise ValueError(mode)
 return internal,rate,ph,events

def run(N,mode,duration=20,settings=None):
 t=np.linspace(0,duration,N); C,V,sc,M,regions=geometry(t)
 internal,rate,ph,events=phase_settings(t,C,sc,mode) if settings is None else settings
 off=np.array(np.meshgrid(*[[-.3,0,.3]]*3,indexing='ij')).reshape(3,-1).T
 Q=np.concatenate([np.broadcast_to(off,(N,27,3))]+[p[:,None] for k,(p,v) in regions.items() if k!='stationary lab'],axis=1)
 vel=np.concatenate([np.zeros((N,27,3))]+[v[:,None] for k,(p,v) in regions.items() if k!='stationary lab'],axis=1)
 env=[];S=[];local=[];clear=[]
 for i,s in enumerate(sc):
  L,_,_=chamber(t,s,1/s,1/s,internal,True,ph[i],rate[i]);ang=np.full(N,i*.71)
  env.append(max(float(norm(r).max()+a) for r,v,m,j,a in L))
  clear.append(min(float(norm(r-p).min()-a-b) for k,(r,v,m,j,a) in enumerate(L) for p,vel0,mm,jj,b in L[k+1:]))
  U0=np.zeros(N);A0=np.zeros((N,3));T0=np.zeros((N,3,3))
  for r,v,m,j,a in L[:6]:
   d=norm(r);e=r/d[:,None];U0+=G*m/c**2/d;A0+=G*m*r/d[:,None]**3;T0+=G*m*(3*e[:,:,None]*e[:,None,:]-np.eye(3))/d[:,None,None]**3
  local.append(dict(peak_U=float(U0.max()),mean_U=float(np.trapezoid(U0,t)/duration),peak_A=float(norm(A0).max()),peak_tide=float(np.linalg.norm(T0,axis=(1,2)).max())))
  # Inherited independently controlled lab-frame chamber orientations.
  S.append([(C[:,i]+rot(r,z,ang),V[:,i]+rot(v,z,ang),m,rot(j,z,ang),a) for r,v,m,j,a in L])
 valid=np.ones(Q.shape[:-1],bool)
 for i in range(11):valid &= norm(Q-C[:,i,None])>env[i]+.02
 q=np.where(valid[...,None],Q,1e5);U=np.zeros(valid.shape);D=np.zeros_like(q);H=np.zeros_like(q);T=np.zeros(valid.shape+(6,));A=np.zeros_like(q)
 for L in S:
  for r,v,m,j,a in L:
   d=q-r[:,None];l=norm(d);e=d/l[...,None];k=G*m/l**3;vv=v[:,None];jj=j[:,None]
   U+=G*m/c**2/l;A-=k[...,None]*d
   D+=2*k[...,None]*np.cross(vv,d)/c**2+G/c**2*(3*e*np.sum(e*jj,axis=-1)[...,None]-jj)/l[...,None]**3
   H-=4*G*m/c**3*vv/l[...,None]+2*G/c**3*np.cross(jj,d)/l[...,None]**3
   for h,(aa,bb) in enumerate([(0,0),(1,1),(2,2),(0,1),(0,2),(1,2)]):T[...,h]+=k*(3*e[...,aa]*e[...,bb]-(aa==bb))
 D=norm(D);H=norm(H);T=np.sqrt(np.sum(T*T*np.array([1,1,1,2,2,2]),-1));A=norm(A);b2=norm(vel)**2/c**2;sr=b2/(1+np.sqrt(1-b2))
 def pk(a,mask):return float(np.max(a[mask])) if mask.any() else None
 def av(a):return float(np.trapezoid(a,t)/duration)
 rows=[];names=['stationary lab']*27+[k for k in regions if k!='stationary lab']
 for i,name in enumerate(names):
  ok=valid[:,i];rows.append(dict(mode=mode,probe=i,region=name,valid_fraction=float(ok.mean()),peak_U=pk(U[:,i],ok),mean_U=av(U[:,i]) if ok.all() else None,peak_D=pk(D[:,i],ok),peak_tide=pk(T[:,i],ok),mean_SR=av(sr[:,i]) if ok.all() else None))
 gap=min(float((norm(C[:,i]-C[:,j])-env[i]-env[j]).min()) for i in range(11) for j in range(i))
 peak_idx=np.unravel_index(np.argmax(np.where(valid,U,-1)),U.shape)
 res=dict(mode=mode,N=N,duration=duration,radial_rates=rate.tolist(),phases_deg=np.degrees(ph).tolist(),events=events,base_mass=float(M.sum()),peak_U=pk(U,valid),peak_D=pk(D,valid),peak_h0=pk(H,valid),peak_tide=pk(T,valid),peak_time=float(t[peak_idx[0]]),peak_probe=int(peak_idx[1]),stationary=rows[13],moving=rows[27:],peak_local_tide=max(a['peak_tide'] for a in local[:9]),max_local_acceleration=max(a['peak_A'] for a in local),min_internal_clearance=min(clear),min_envelope_gap=gap,valid_fraction=float(valid.mean()),valid_samples=int(valid.sum()),candidate_samples=int(valid.size),peak_source_speed=max(float(norm(v).max()) for L in S for r,v,m,j,a in L))
 return res,rows

if __name__=='__main__':
 N=int(sys.argv[1]) if len(sys.argv)>1 else 2001
 modes=sys.argv[2:] or ['fixed','all_66_sync','shared_phase','opposite_neighbors','cube_traveling','closest_approach','nested_frequencies']
 results=[];rows=[]
 for mode in modes:
  # Fit closest approach phase at fixed training grid, then hold it for convergence.
  tt=np.linspace(0,20,2001);CC,VV,ss,MM,rr=geometry(tt);settings=phase_settings(tt,CC,ss,mode)
  a,b=run(N,mode,settings=settings);results.append(a);rows+=b
  print(mode, 'peak',a['peak_U'],'mean',a['stationary']['mean_U'],'drag',a['peak_D'],'tide',a['peak_local_tide'],'clear',a['min_internal_clearance'],a['min_envelope_gap'],'valid',a['valid_fraction'],flush=True)
 (P/f'interchamber_phase_{N}.json').write_text(json.dumps(dict(results=results,limitations='Prescribed slow solid sources; no supporting machinery, EM stress, backreaction or nonlinear GR. Chamber orientations independent in lab; outer rotation applied to center trajectories. 27 fixed lab probes and 4 moving gap centers. Mass scaling linear at fixed geometry.'),indent=2))
 with (P/f'interchamber_phase_{N}.csv').open('w') as f:
  wr=csv.DictWriter(f,fieldnames=rows[0]);wr.writeheader();wr.writerows(rows)
