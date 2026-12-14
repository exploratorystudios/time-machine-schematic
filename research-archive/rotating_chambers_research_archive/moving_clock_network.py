import numpy as np, json
from itertools import product
from pathlib import Path
from all_axis_chamber import chamber,rot,x,z,G,c,w
S=np.array(list(product([-1.,1.],repeat=3)))
MUL=1000

def run(N):
 t=np.linspace(0,20,N); ph=w*.2*t
 A=3.5+.7*np.cos(ph); B=3.5+.7*np.cos(ph+2*np.pi/3)
 dA=-.7*w*.2*np.sin(ph); dB=-.7*w*.2*np.sin(ph+2*np.pi/3)
 src,_,_=chamber(t,s=5,rate=.2,globalrate=.2,pattern='traveling',extra=True)
 local=np.stack([a[0] for a in src],axis=1); masses=np.array([a[2] for a in src])*MUL; radii=np.array([a[4] for a in src]); out={}
 for name in ['static','breathing','single_axis','dual_axis']:
  static=name=='static'; aa=np.full(N,3.5) if static else A; bb=np.full(N,3.5) if static else B
  a=np.stack([aa,aa,bb],axis=-1); da=np.zeros_like(a) if static else np.stack([dA,dA,dB],axis=-1)
  center=a[:,None,:]*S; p=(a-np.array([0,0,.15]))[:,None,:]*S; v=da[:,None,:]*S
  # Mirror each internal mass layout across coordinate planes; entire box can then rotate rigidly.
  pos=center[:,:,None,:]+local[:,None,:,:]*S[None,:,None,:]
  U=np.zeros((N,8)); ext=U.copy(); clearance=np.inf
  for i in range(8):
   dist=np.linalg.norm(pos-p[:,i,None,None,:],axis=-1)
   val=G/c**2*masses[None,None,:]/dist
   U[:,i]=val.sum(axis=(1,2)); ext[:,i]=val[:,np.arange(8)!=i,:].sum(axis=(1,2)); clearance=min(clearance,float(np.min(dist-radii)))
  if name in ['single_axis','dual_axis']:
   az=w*.5*t; ax=w*.4*t if name=='dual_axis' else t*0
   for i in range(8):
    pp=rot(p[:,i],z,az); vv=rot(v[:,i],z,az)+w*.5*np.cross(z,pp)
    v[:,i]=rot(vv,x,ax)+(w*.4*np.cross(x,rot(pp,x,ax)) if name=='dual_axis' else 0)
  b=np.sum(v*v,axis=-1)/c**2; k=b/(1+np.sqrt(1-b)); slow=k+U
  avg=lambda q:np.trapz(q,t,axis=0)/20
  # Directly use ranges, avoiding 1 - tiny cancellation.
  out[name]={'mean_gravity':float(avg(U).mean()),'min_gravity':float(U.min()),'max_gravity':float(U.max()),'max_spread_gravity':float(np.ptp(U,axis=1).max()),'external_min':float(ext.min()),'external_max':float(ext.max()),'mean_external':float(avg(ext).mean()),'mean_kinematic':float(avg(k).mean()),'max_spread_kinematic':float(np.ptp(k,axis=1).max()),'max_spread_total':float(np.ptp(slow,axis=1).max()),'mean_clock_spread':float(np.ptp(avg(slow))),'min_clearance':clearance,'min_envelope_gap':float(2*min(aa.min(),bb.min())-2*max(np.max(np.linalg.norm(local,axis=-1)+radii),0)), 'peak_speed':float(np.sqrt(b.max())*c)}
 return out
if __name__=='__main__':
 result={'coarse':run(2001),'fine':run(4001)}
 Path(__file__).with_name('moving_clock_network_results.json').write_text(json.dumps(result,indent=2)); print(json.dumps(result['fine'],indent=2))
