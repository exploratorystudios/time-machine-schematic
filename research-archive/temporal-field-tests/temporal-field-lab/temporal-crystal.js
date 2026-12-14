'use strict';

// Temporal crystal: a lattice of chamber icosahedra that scatters the
// Level 12 beam (the hypothetical scalar field ψ). Exact multiple
// scattering for point scatterers (Foldy–Lax), solved by dense LU:
//   ψ_j = ψ_inc(r_j) + Σ_{l≠j} α G(r_j − r_l) ψ_l,   G(r) = e^{−ikr}/(4πr)
// Both fields use Re[ψ exp(iωt)]. The optical theorem gives 1/α = 1/α₀ + ik/4π, so
// the crystal can redirect and store the wave but never create energy.
// Strength s = kα₀/4π; cross-section σ = (4π/k²)·s²/(1+s²).
function createTemporalCrystal() {
  const TAU=2*Math.PI, PHI=(1+Math.sqrt(5))/2;
  const ICOSA=[-1,1].flatMap(a=>[-1,1].flatMap(b=>[[0,a,b*PHI],[b*PHI,0,a],[a,b*PHI,0]]))
    .map(p=>p.map(v=>v/Math.hypot(...p)));

  // Sites of each pattern, centred on the origin, with nearest-neighbour spacing a.
  function cubic(basis,cell,a,R) {
    const out=[], n=Math.ceil(R/cell)+1;
    for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)for(let k=-n;k<=n;k++)
      for(const b of basis){const p=[(i+b[0])*cell,(j+b[1])*cell,(k+b[2])*cell];if(Math.hypot(...p)<=R+1e-9)out.push(p);}
    return out;
  }
  function mackay(a,R) {
    // Shells of an icosahedral (Mackay) cluster: shell n has 10n²+2 sites.
    const edge=ICOSA.reduce((m,p,i)=>Math.min(m,...ICOSA.slice(i+1).map(q=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]))),9);
    const faces=[];
    for(let i=0;i<12;i++)for(let j=i+1;j<12;j++)for(let k=j+1;k<12;k++){
      const d=(u,v)=>Math.hypot(...ICOSA[u].map((x,m)=>x-ICOSA[v][m]));
      if([d(i,j),d(j,k),d(i,k)].every(x=>Math.abs(x-edge)<1e-6))faces.push([i,j,k]);
    }
    const out=[[0,0,0]], seen=new Set(['0,0,0']);
    for(let n=1;n*a<=R+1e-9;n++){
      const scale=n*a/edge;
      for(const [i,j,k] of faces)for(let u=0;u<=n;u++)for(let v=0;u+v<=n;v++){
        const p=[0,1,2].map(m=>scale*(ICOSA[i][m]+(u/n)*(ICOSA[j][m]-ICOSA[i][m])+(v/n)*(ICOSA[k][m]-ICOSA[i][m])));
        const key=p.map(x=>Math.round(x*1e4)).join(',');
        if(!seen.has(key)){seen.add(key);out.push(p);}
      }
    }
    return out;
  }
  const patterns={
    sc:{label:'Simple cubic',sites:(a,R)=>cubic([[0,0,0]],a,a,R)},
    bcc:{label:'Body-centred cubic',sites:(a,R)=>cubic([[0,0,0],[.5,.5,.5]],2*a/Math.sqrt(3),a,R)},
    fcc:{label:'Face-centred cubic',sites:(a,R)=>cubic([[0,0,0],[.5,.5,0],[.5,0,.5],[0,.5,.5]],a*Math.SQRT2,a,R)},
    diamond:{label:'Diamond',sites:(a,R)=>{const c=4*a/Math.sqrt(3);return cubic([[0,0,0],[.5,.5,0],[.5,0,.5],[0,.5,.5],[.25,.25,.25],[.75,.75,.25],[.75,.25,.75],[.25,.75,.75]],c,a,R);}},
    mackay:{label:'Icosahedral cluster (Mackay shells)',sites:mackay},
  };
  // Lattice-plane spacing facing the beam (along x) and the Bragg condition
  // for strong back-reflection: 2·d = m·λ.
  const planeSpacing={sc:a=>a,bcc:a=>a/Math.sqrt(3),fcc:a=>a*Math.SQRT2/2,diamond:a=>a/Math.sqrt(3),mackay:a=>a*.85};
  function braggSpacing(pattern,lambda) {
    const d=planeSpacing[pattern](1);
    return lambda/(2*d);
  }

  function build({pattern,spacing,radius,cavity,unit,center}) {
    let sites=patterns[pattern].sites(spacing,radius).filter(p=>Math.hypot(...p)>=cavity-1e-9);
    if(unit==='icosahedron'){
      const r=.28*spacing;
      sites=sites.flatMap(p=>ICOSA.map(v=>p.map((x,m)=>x+r*v[m])));
    }
    return sites.map(p=>p.map((x,m)=>x+center[m]));
  }

  // Dense complex LU with partial pivoting (row-major split re/im arrays).
  function solve(sites,k,strength,incident) {
    const n=sites.length, alpha0=4*Math.PI*strength/k;
    // α = α₀/(1 + ikα₀/4π)
    const dRe=1, dIm=k*alpha0/(4*Math.PI), dd=dRe*dRe+dIm*dIm;
    const aRe=alpha0*dRe/dd, aIm=-alpha0*dIm/dd;
    const Re=new Float64Array(n*n), Im=new Float64Array(n*n), bRe=new Float64Array(n), bIm=new Float64Array(n);
    for(let j=0;j<n;j++){
      const inc=incident(sites[j]);bRe[j]=inc[0];bIm[j]=inc[1];
      for(let l=0;l<n;l++){
        if(l===j){Re[j*n+l]=1;continue;}
        const r=Math.hypot(sites[j][0]-sites[l][0],sites[j][1]-sites[l][1],sites[j][2]-sites[l][2]);
        const gRe=Math.cos(k*r)/(4*Math.PI*r), gIm=-Math.sin(k*r)/(4*Math.PI*r);
        Re[j*n+l]=-(aRe*gRe-aIm*gIm);Im[j*n+l]=-(aRe*gIm+aIm*gRe);
      }
    }
    for(let c=0;c<n;c++){
      let piv=c,best=-1;
      for(let r=c;r<n;r++){const m=Re[r*n+c]**2+Im[r*n+c]**2;if(m>best){best=m;piv=r;}}
      if(piv!==c){
        for(let q=0;q<n;q++){let t=Re[c*n+q];Re[c*n+q]=Re[piv*n+q];Re[piv*n+q]=t;t=Im[c*n+q];Im[c*n+q]=Im[piv*n+q];Im[piv*n+q]=t;}
        let t=bRe[c];bRe[c]=bRe[piv];bRe[piv]=t;t=bIm[c];bIm[c]=bIm[piv];bIm[piv]=t;
      }
      const pr=Re[c*n+c], pi=Im[c*n+c], pm=pr*pr+pi*pi;
      for(let r=c+1;r<n;r++){
        const xr=Re[r*n+c], xi=Im[r*n+c];
        if(!xr&&!xi)continue;
        const fr=(xr*pr+xi*pi)/pm, fi=(xi*pr-xr*pi)/pm;
        for(let q=c;q<n;q++){
          const ur=Re[c*n+q], ui=Im[c*n+q];
          Re[r*n+q]-=fr*ur-fi*ui;Im[r*n+q]-=fr*ui+fi*ur;
        }
        bRe[r]-=fr*bRe[c]-fi*bIm[c];bIm[r]-=fr*bIm[c]+fi*bRe[c];
      }
    }
    const xRe=new Float64Array(n), xIm=new Float64Array(n);
    for(let r=n-1;r>=0;r--){
      let sr=bRe[r], si=bIm[r];
      for(let q=r+1;q<n;q++){const ur=Re[r*n+q], ui=Im[r*n+q];sr-=ur*xRe[q]-ui*xIm[q];si-=ur*xIm[q]+ui*xRe[q];}
      const pr=Re[r*n+r], pi=Im[r*n+r], pm=pr*pr+pi*pi;
      xRe[r]=(sr*pr+si*pi)/pm;xIm[r]=(si*pr-sr*pi)/pm;
    }
    // Total field anywhere: incident plus every scatterer's outgoing wave.
    function field(p,inc=incident(p)) {
      if(!inc)return null;
      let re=inc[0], im=inc[1];
      for(let j=0;j<n;j++){
        const r=Math.hypot(p[0]-sites[j][0],p[1]-sites[j][1],p[2]-sites[j][2]);
        if(r<.15)return null;
        const gRe=Math.cos(k*r)/(4*Math.PI*r), gIm=-Math.sin(k*r)/(4*Math.PI*r);
        const sRe=aRe*xRe[j]-aIm*xIm[j], sIm=aRe*xIm[j]+aIm*xRe[j];
        re+=sRe*gRe-sIm*gIm;im+=sRe*gIm+sIm*gRe;
      }
      return [re,im];
    }
    return {field,n};
  }

  return {patterns,planeSpacing,braggSpacing,build,solve,ICOSA};
}
const temporalCrystal=createTemporalCrystal();
if(typeof module!=='undefined')module.exports=temporalCrystal;
