'use strict';

// Orbit camera with perspective. project(p) returns [x, y, depth, scale]:
// depth grows toward the viewer and scale is the perspective size factor.
const labCamera = (() => {
  const axes={xy:[[1,0,0],[0,1,0],[0,0,1]],xz:[[1,0,0],[0,0,1],[0,-1,0]],yz:[[0,1,0],[0,0,1],[1,0,0]]};
  const add=(a,b)=>a.map((v,i)=>v+b[i]);
  const scale=(a,k)=>a.map(v=>v*k);
  const plane=(name,u,v,depth=0)=>{
    const [x,y,z]=axes[name];
    return add(add(scale(x,u),scale(y,v)),scale(z,depth));
  };

  function make(canvas,initial,render,click) {
    const state={...initial};
    let drag=null;
    const changeZoom=amount=>{state.zoom=Math.max(.35,Math.min(8,state.zoom*amount));};
    const move=(dx,dy)=>{
      state.yaw+=dx*.008;
      state.tilt=Math.max(-1.57,Math.min(1.57,state.tilt+dy*.008));
    };
    // unit: pixels per world unit at zoom 1. The camera sits at 3.4 scene
    // half-widths from the target, which gives a moderate perspective.
    function projector(w,h,unit,center=[0,0,0],perspective=true) {
      const c=Math.cos(state.yaw),s=Math.sin(state.yaw),p=Math.cos(state.tilt),t=Math.sin(state.tilt);
      const factor=unit*state.zoom, half=Math.min(w,h)/(2*unit)||1, distance=3.4*half;
      const project=([x,y,z])=>{
        x-=center[0];y-=center[1];z-=center[2];
        const depth=s*x+c*y;
        const toward=p*z-t*depth;
        const k=perspective?distance/Math.max(distance*.15,distance-toward):1;
        return [w/2+state.panX+factor*k*(c*x-s*y),h/2+state.panY-factor*k*(p*depth+t*z),toward,k];
      };
      project.scale=factor;
      project.center=center;
      return project;
    }
    // Solve project(plane(u,v)) = screen point with Newton steps.
    function unproject(project,p,planeName) {
      const center=project.center||[0,0,0];
      const at=(u,v)=>add(center,plane(planeName,u,v));
      let u=0,v=0;
      const h=1/project.scale;
      for(let i=0;i<12;i++){
        const q=project(at(u,v)),qu=project(at(u+h,v)),qv=project(at(u,v+h));
        const ax=(qu[0]-q[0])/h,ay=(qu[1]-q[1])/h,bx=(qv[0]-q[0])/h,by=(qv[1]-q[1])/h;
        const det=ax*by-ay*bx;
        if(Math.abs(det)<1e-9*Math.hypot(ax,ay)*Math.hypot(bx,by)||!det)return null;
        const ex=p[0]-q[0],ey=p[1]-q[1];
        u+=(ex*by-ey*bx)/det;v+=(ax*ey-ay*ex)/det;
      }
      const check=project(at(u,v));
      return Math.hypot(check[0]-p[0],check[1]-p[1])<2?at(u,v):null;
    }
    canvas.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      drag={x:event.clientX,y:event.clientY,travel:0,pan:event.shiftKey};
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove',event=>{
      if(!drag)return;
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      drag.travel+=Math.hypot(dx,dy);
      if(drag.travel>4) {
        if(drag.pan){state.panX+=dx;state.panY+=dy;}else move(dx,dy);
        render();
      }
      drag.x=event.clientX;drag.y=event.clientY;
    });
    canvas.addEventListener('pointerup',event=>{
      if(drag&&drag.travel<=4&&click){const rect=canvas.getBoundingClientRect();click([event.clientX-rect.left,event.clientY-rect.top]);}
      drag=null;
    });
    for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,()=>{drag=null;});
    canvas.addEventListener('wheel',event=>{
      event.preventDefault();changeZoom(Math.exp(-event.deltaY*.0012));render();
    },{passive:false});
    canvas.addEventListener('keydown',event=>{
      const directions={ArrowLeft:[-16,0],ArrowRight:[16,0],ArrowUp:[0,-16],ArrowDown:[0,16]};
      if(event.key in directions)move(...directions[event.key]);
      else if(event.key==='+'||event.key==='=')changeZoom(1.15);
      else if(event.key==='-')changeZoom(1/1.15);
      else if(event.key==='Home')Object.assign(state,initial);
      else return;
      event.preventDefault();render();
    });
    return {projector,unproject,state,reset:()=>Object.assign(state,initial),
      face:name=>Object.assign(state,initial,{tilt:name==='xy'?0:Math.PI/2,yaw:name==='yz'?Math.PI/2:0})};
  }

  return {make,plane};
})();
