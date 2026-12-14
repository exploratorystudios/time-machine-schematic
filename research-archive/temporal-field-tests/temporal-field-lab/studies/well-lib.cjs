// Shared machinery: many beams converging on a crystal core, energy-coupled clocks (weak-field GR).
const fs=require('fs'),vm=require('vm');const ctx={Math,Float64Array,Infinity,Set,module:undefined};vm.createContext(ctx);
const D=require('path').resolve(__dirname,'..')+'/';
vm.runInContext(fs.readFileSync(D+'emitted-pulse.js','utf8')+fs.readFileSync(D+'temporal-crystal.js','utf8')+';this.E=emittedPulse;this.T=temporalCrystal;',ctx);
const {E,T}=ctx,c=299792458,G=6.674e-11,f=50e6,k=2*Math.PI*f/c,w=2*Math.PI*f,C=[24,0,0],FOCAL=24;
const beam=E.model({geometry:'disk',timing:'focus',frequency:f,coupling:'linear'},c);
const norm=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// A coupling (beam array): centre A, orthonormal frame e1 (boresight), e2, e3. Beam model has array at local origin, focus at local x=24.
function coupling(dir){const e1=dir.map(v=>-v),t=Math.abs(e1[0])<.9?[1,0,0]:[0,1,0],e2=norm(cross(e1,t)),e3=cross(e1,e2);return {A:C.map((x,i)=>x+FOCAL*dir[i]),e:[e1,e2,e3]};}
const local=(cp,p)=>{const q=[p[0]-cp.A[0],p[1]-cp.A[1],p[2]-cp.A[2]];return [dot(q,cp.e[0]),dot(q,cp.e[1]),dot(q,cp.e[2])];};
// Beam sets: directions from the core to each array.
const phi=(1+Math.sqrt(5))/2;
const sets={
 axes6:[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],
 cube8:[-1,1].flatMap(a=>[-1,1].flatMap(b=>[-1,1].map(d=>norm([a,b,d])))),
 ico12:[[0,1,phi],[0,1,-phi],[0,-1,phi],[0,-1,-phi],[1,phi,0],[1,-phi,0],[-1,phi,0],[-1,-phi,0],[phi,0,1],[-phi,0,1],[phi,0,-1],[-phi,0,-1]].map(norm),
 dodeca20:[...[-1,1].flatMap(a=>[-1,1].flatMap(b=>[-1,1].map(d=>[a,b,d]))),...[-1,1].flatMap(a=>[-1,1].flatMap(b=>[[0,a/phi,b*phi],[a/phi,b*phi,0],[a*phi,0,b/phi]]))].map(norm),
};
// Pair each direction with its opposite.
function pairs(dirs){const used=new Set(),out=[];dirs.forEach((d,i)=>{if(used.has(i))return;const j=dirs.findIndex((e,jj)=>jj!==i&&!used.has(jj)&&dot(d,e)<-.999);used.add(i);used.add(j);out.push([i,j]);});return out;}
// Phasing modes. bright: all in phase. steady: opposed beams half a cycle apart, pairs spread evenly (field still at core, energy steady).
// dark: opposed beams in phase, pairs spread evenly (field AND its slope vanish at core: no energy at the centre).
function phases(dirs,mode){const P=pairs(dirs),ph=new Array(dirs.length).fill(0);if(mode==='bright')return ph;
 P.forEach(([i,j],p)=>{const a=2*Math.PI*p/P.length;ph[i]=a;ph[j]=a+(mode==='steady'?Math.PI:0);});return ph;}
// Total incident field from a list of couplings with phases (complex amplitude).
function incidentOf(cps,ph){const cs=ph.map(Math.cos),sn=ph.map(Math.sin);return p=>{let re=0,im=0;for(let b=0;b<cps.length;b++){const v=beam.steadyWave(local(cps[b],p));if(!v)return null;re+=v[0]*cs[b]-v[1]*sn[b];im+=v[0]*sn[b]+v[1]*cs[b];}return [re,im];};}
function fieldOf(cps,ph,crystal){const inc=incidentOf(cps,ph);if(!crystal)return inc;
 const sites=T.build({pattern:crystal.pattern,spacing:crystal.a,radius:crystal.radius??11,cavity:crystal.cav,unit:'point',center:C});
 if(sites.length>900)return null;return T.solve(sites,k,crystal.strength??5,inc).field;}
// Energy density (J/m³ at the Level 12 beam amplitude): u = c²/(64πG)(ω²|Ψ|² + c²|∇Ψ|²)
function energyOf(fn){return p=>{const h=.04,v=fn(p);if(!v)return null;let g=0;for(let m=0;m<3;m++){const q=p.slice();q[m]+=h;const s=fn(q);if(!s)return null;g+=((s[0]-v[0])/h)**2+((s[1]-v[1])/h)**2;}return c**2/(64*Math.PI*G)*(w*w*(v[0]**2+v[1]**2)+c*c*g);};}
const glCache={};function gl(n){if(glCache[n])return glCache[n];const out=[];for(let i=1;i<=n;i++){let x=Math.cos(Math.PI*(i-.25)/(n+.5)),dp=1;for(let it=0;it<60;it++){let p0=1,p1=x;for(let j=2;j<=n;j++){const p2=((2*j-1)*x*p1-(j-1)*p0)/j;p0=p1;p1=p2;}dp=n*(x*p1-p0)/(x*x-1);x-=p1/dp;}out.push([(x+1)/2,1/((1-x*x)*dp*dp)]);}return glCache[n]=out;}
// Clock lag D, pull and tidal tensor at the core from the energy within radius R (weak-field GR):
// D = (2G/c⁴)∫u/r dV ; c²∂ᵢD = (2G/c²)∫u nᵢ/r² ; c²∂ᵢ∂ⱼD = (2G/c²)[∫(u−u₀)(3nᵢnⱼ−δᵢⱼ)/r³ dV − (4π/3)u₀δᵢⱼ]
function wellAt(u,{R=14,nr=10,nd=110,off=3}={}){const u0=u(C);let Dc=0,Doff=0,E=0;const g=[0,0,0],H=[[0,0,0],[0,0,0],[0,0,0]];const Q=[C[0]+off,0,0];
 for(const [x,wt] of gl(nr)){const r=R*x;for(let j=0;j<nd;j++){const z=1-2*(j+.5)/nd,rho=Math.sqrt(1-z*z),a=j*Math.PI*(3-Math.sqrt(5)),n=[rho*Math.cos(a),rho*Math.sin(a),z];
  const p=[C[0]+r*n[0],r*n[1],r*n[2]],uu=u(p);if(uu===null)continue;const dV=wt*R*r*r*4*Math.PI/nd;
  E+=uu*dV;Dc+=uu*dV/r;const d=Math.hypot(p[0]-Q[0],p[1],p[2]);if(d>.05)Doff+=uu*dV/d;
  for(let i=0;i<3;i++){g[i]+=uu*n[i]*dV/(r*r);for(let jj=0;jj<3;jj++)H[i][jj]+=(uu-u0)*(3*n[i]*n[jj]-(i===jj))*dV/(r**3);}}}
 const K=2*G/c**4;for(let i=0;i<3;i++){g[i]*=K*c*c;for(let jj=0;jj<3;jj++)H[i][jj]=K*c*c*(H[i][jj]-(i===jj?4*Math.PI/3*u0:0));}
 // largest tidal eigenvalue magnitude (symmetric 3×3, Jacobi)
 const A=H.map(r=>r.slice());for(let s=0;s<30;s++)for(let p=0;p<2;p++)for(let q=p+1;q<3;q++){if(Math.abs(A[p][q])<1e-300)continue;const th=.5*Math.atan2(2*A[p][q],A[q][q]-A[p][p]),cs=Math.cos(th),sn=Math.sin(th);
  for(let r=0;r<3;r++){const ap=A[r][p],aq=A[r][q];A[r][p]=cs*ap-sn*aq;A[r][q]=sn*ap+cs*aq;}for(let r=0;r<3;r++){const ap=A[p][r],aq=A[q][r];A[p][r]=cs*ap-sn*aq;A[q][r]=sn*ap+cs*aq;}}
 return {D:K*Dc,Doff:K*Doff,E,u0,pull:Math.hypot(...g),tide:Math.max(...[0,1,2].map(i=>Math.abs(A[i][i]))),eig:[0,1,2].map(i=>A[i][i])};}
// One Level 12 beam's power (W): flux c³ω²|Ψ|²/(32πG) through a plane between array and focus.
let P1=0;for(let y=-30;y<=30;y+=.5)for(let z=-30;z<=30;z+=.5){const v=beam.steadyWave([6,y,z]);P1+=(v[0]**2+v[1]**2)*.25;}P1*=c**3*w*w/(32*Math.PI*G);
module.exports={E,T,c,G,f,k,w,C,FOCAL,beam,sets,pairs,phases,coupling,local,incidentOf,fieldOf,energyOf,wellAt,P1,norm,dot,cross};
