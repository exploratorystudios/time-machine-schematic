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

def chamber(t,s=1.,rate=1.,globalrate=1.,pattern="sync",extra=True):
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
        R=.35+amp*np.cos(w*u+phases[i]);dR=-amp*w*np.sin(w*u+phases[i])*rate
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

