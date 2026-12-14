"""Prescribed phase / quadrature detector model, not Maxwell or GR time reversal.
Run: python rotating_wave_counter.py. Outputs CSV and JSON beside script.
"""
import numpy as np
from scipy.integrate import cumulative_trapezoid
from pathlib import Path
import json,csv
P=Path(__file__).resolve().parent
G=6.67430e-11; c=299792458.; M=10.; R=.2; a=.05; L=.05; f0=3e9; m=2
# Wave mode: intensity harmonic cos(2*m*phi - 2*pi*phase_cycles).
# Positive phase winding gives positive quadrature count, four counts per cycle.
order=[3,2,0,1] # (I>0,Q>0) encoded as 2*I+Q: ++,-? see lookup below
# actual positive order ++, -+, --, +-
order=[3,1,0,2]

def simulate(dt,geom,spin,rot,stationary=0.,fade=False):
    t=np.linspace(0,10,round(10/dt)+1)
    # Rotation is added as a pattern-control phase, not an autonomous mechanical prediction.
    # Continuous angular displacement; reverse or co-rotate after five seconds.
    alpha=rot*np.maximum(t-5,0) # turns
    rx=R+a*np.cos(2*np.pi*t); ry=R-a*np.cos(2*np.pi*t)
    Q=6*G*M*(rx**-3-ry**-3)
    # illustrative differential redshift bound, not a calibrated cavity response
    tidal=f0*Q*L**2/(2*c**2)*np.cos(4*np.pi*alpha) if geom=='perpendicular' else np.zeros_like(t)
    # imposed positive baseline plus opposing frequency modulation and small magnetic perturbations
    # center magnet orientation relative to outer orbital reference (10 Hz)
    fbeat=1+.3*np.sin(2*np.pi*t)+.08*np.cos(2*np.pi*19*t)+.04*np.cos(2*np.pi*29*t)+.06*np.cos(2*np.pi*(spin-10)*t)
    # preserve small tidal term separately: below resolution in summed phase
    phase=.125+cumulative_trapezoid(fbeat,t,initial=0)+2*m*alpha
    beta=1.2*np.sin(2*np.pi*t)
    vis=1/np.cosh(beta)
    if fade: vis=vis.copy(); vis[(t>=6)&(t<7)]=0
    z=vis*np.exp(2j*np.pi*phase)+stationary*np.exp(2j*np.pi*.125)
    # deterministic bounded readout perturbations, same continuous waveform at both sampling rates
    x=z.real+.012*np.sin(2*np.pi*137*t+.3)
    y=z.imag+.012*np.cos(2*np.pi*173*t+.2)
    # Schmitt comparator; phase transitions only, no time/rotation/direction input to decoder
    count=0; prev=None; A=x[0]>0; B=y[0]>0; invalid=0; gaps=0; missing=False; counts=[]; events=[]
    for i in range(len(t)):
        if np.hypot(x[i],y[i])<.2:
            if not missing: gaps+=1
            missing=True; prev=None; counts.append(count); continue
        if x[i]>.04: A=True
        elif x[i]<-.04: A=False
        if y[i]>.04: B=True
        elif y[i]<-.04: B=False
        curr=order.index(2*int(A)+int(B))
        if prev is not None:
            d=(curr-prev)%4
            if d==1: count+=1; events.append((float(t[i]),count))
            elif d==3: count-=1; events.append((float(t[i]),count))
            elif d==2: invalid+=1
        prev=curr; counts.append(count)
    counts=np.array(counts)
    exact=np.floor(4*phase).astype(int)-int(np.floor(4*phase[0]))
    sample=[int(counts[round(s/dt)]) for s in range(11)]
    return dict(geometry=geom,central_magnet_hz=spin,pattern_rotation_hz_after_5s=rot,stationary_reference_amplitude=stationary,fade=fade,counts_at_integer_seconds=sample,final_count=int(count),positive_edges=sum(v>(events[j-1][1] if j else 0) for j,(_,v) in enumerate(events)),negative_edges=sum(v<(events[j-1][1] if j else 0) for j,(_,v) in enumerate(events)),invalid_transitions=invalid,signal_gaps=gaps,peak_tidal_detuning_hz=float(np.max(np.abs(tidal))),min_contrast=float(np.min(np.abs(z))),ideal_final_count=int(exact[-1])),(t,phase,x,y,counts,events)

if __name__=='__main__':
    results=[]; traces={}
    for geom in ('overlapping','perpendicular'):
        for spin in (0,10,-10,29,-29):
            for rot in (0,-.5,.5):
                r,trace=simulate(.001,geom,spin,rot); fine,_=simulate(.0005,geom,spin,rot)
                r['converged_integer_counts']=r['counts_at_integer_seconds']==fine['counts_at_integer_seconds']; results.append(r)
                if geom=='overlapping' and spin==0: traces[str(rot)]=trace
    for stationary,fade in ((.2,False),(1.,False),(0.,True)):
        r,_=simulate(.001,'overlapping',0,-.5,stationary,fade); fine,_=simulate(.0005,'overlapping',0,-.5,stationary,fade)
        r['converged_integer_counts']=r['counts_at_integer_seconds']==fine['counts_at_integer_seconds']; results.append(r)
    (P/'rotating_wave_counter_results.json').write_text(json.dumps(results,indent=2))
    with (P/'rotating_wave_counter_trace.csv').open('w',newline='') as f:
        w=csv.writer(f); w.writerow(['time_s','rotation_hz','phase_cycles','I','Q','count','binary_8bit'])
        for key,(t,phase,x,y,count,events) in traces.items():
            for i in range(0,len(t),10): w.writerow([t[i],key,phase[i],x[i],y[i],count[i],format(int(count[i])%256,'08b')])
    for r in results:
        if r['geometry']=='overlapping' and r['central_magnet_hz']==0 or r['geometry']=='perpendicular' and r['central_magnet_hz']==10 and r['pattern_rotation_hz_after_5s']==-.5: print(r)
    print('converged',sum(r['converged_integer_counts'] for r in results),'of',len(results))
