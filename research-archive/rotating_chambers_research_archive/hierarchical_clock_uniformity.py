"""Minimax and holdout tests for the 55-probe network. Fixed total source mass."""
import numpy as np,json
from scipy.optimize import linprog
from itertools import combinations
from pathlib import Path
from hierarchical_clock_network import build,coeff,identity,summary,M

def get(t):
 P,V,C,S,mass,rad,cluster,*_=build(t,True)
 U,_=coeff(P,S,mass,rad,cluster,[identity,24+identity,48,54]); return U

t=np.linspace(0,20,2001); U=get(t); A=np.trapezoid(U,t,axis=0)/20; weights=np.linalg.solve(np.vstack([(A[1:]-A[0])/1e-21,[24,24,6,1]]),[0,0,0,48]); D=np.concatenate([(U[:,i]-U[:,j])/1e-21 for i,j in combinations(range(4),2)],axis=0); D=np.concatenate([D,-D],axis=0); res=linprog([0,0,0,0,1],A_ub=np.column_stack([D,-np.ones(len(D))]),b_ub=np.zeros(len(D)),A_eq=[[24,24,6,1,0]],b_eq=[48],bounds=[(0.25,2),(0.25,2),(0,2),(0,2),(0,None)],method='highs'); assert res.success,res.message
# Primary mass constraints to retain meaningful individual chambers. Compare untouched and equal-average tuning.
t2=np.linspace(20,40,2001); U2=get(t2)
out={}
for name,w in [('original',[1,1,0,0]),('equal_mean',weights),('minimax',res.x[:4])]:
 out[name]={'weights':list(w),'mass_kg':(np.array(w)*M).tolist(),'training':summary(U@w,t),'holdout':summary(U2@w,t2)}
print(json.dumps(out,indent=2)); Path(__file__).with_name('hierarchical_clock_uniformity_results.json').write_text(json.dumps(out,indent=2))
