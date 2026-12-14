'use strict';

const latticeInspection = (() => {
  const reference = inspectionData;
  const model = latticeTest;
  const fullTurn = 2*Math.PI;
  const zero = [0,0,0];
  const xAxis = [1,0,0], yAxis = [0,1,0], zAxis = [0,0,1];
  const plus = (a,b) => a.map((v,i)=>v+b[i]);
  const times = (p,k) => p.map(v=>v*k);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const circle = (center,r,u=xAxis,v=yAxis) => Array.from({length:49},(_,i)=>{
    const angle=fullTurn*i/48;
    return plus(center,plus(times(u,r*Math.cos(angle)),times(v,r*Math.sin(angle))));
  });
  const integer = new Intl.NumberFormat(undefined,{maximumFractionDigits:0});
  const tones = {
    core: ['#ffdda7','#a85b28','#e7a866'],
    star: ['#fff4c4','#c47838','#f2c88a'],
    planet: ['#d3fff1','#2a8e86','#9ee1cc'],
    gravity: ['#fff2c9','#88572b','#e6b774'],
    central: ['#ffc4d0','#aa4b62','#f3a2b2'],
    outer: ['#ddf6ff','#287b9c','#a4e5ff'],
  };
  const label = (key,text,p,r,kind) => ({key,text,p,r,kind});
  const shell = (r,color) => [[xAxis,yAxis],[xAxis,zAxis],[yAxis,zAxis]]
    .map(([u,v])=>({path:circle(zero,r,u,v),color}));
  function chamberPose(site, planet) {
    const seed=site.address.reduce((value,index)=>(value*17+index)%29,planet);
    return reference.poses[(seed+29)%29];
  }

  function scene(path) {
    if (path[0]==='star') return {
      title:'Central primary', info:'The central mass supplies most of the pull in the gravity-only orbit. It is modeled as a spherical body.',
      radius:1.5, bodies:[label(null,'Central primary',zero,1,'star')],
    };
    const ring=Number(path[0]);
    const planet=Number(path[1]);
    if (path.length===1) return {
      title:'Ring '+(ring+1), info:'Seven planet-sized lattices orbit a central mass in this assembly. Select a lattice to open its layers.',
      radius:1.22, guides:[{path:circle(zero,1),color:'#5d819f'}],
      bodies:[
        label('core','Central mass',zero,.20,'core'),
        ...model.ring.map(([x,y],i)=>label(String(i),'Lattice '+(i+1),[x,y,0],.066,'planet')),
      ],
    };
    if (path[1]==='core') return {
      title:'Ring '+(ring+1)+' · Central mass', info:'This mass is modeled as a sphere. The chambers are in the seven surrounding lattices.',
      radius:1.5, bodies:[label(null,'Central mass',zero,1,'core')],
    };
    if (path.length===2) return {
      title:'Lattice '+(planet+1), info:reference.sites.length+' sampled FCC sites across two layers. Select a site to open its chamber.',
      radius:1.15,
      guides:[...shell(1,'#526b81'),...shell(reference.inner/reference.radius,'#e1b07699'),...shell(reference.boundary/reference.radius,'#547b8e99')],
      edges:reference.edges.map(edge=>edge.map(p=>times(p,1/reference.radius))),
      bodies:reference.sites.map((site,i)=>label(String(i),'Site '+site.address.join(', '),times(site.p,1/reference.radius),.016,site.inner?'inner':'outerBand')),
    };
    const site=reference.sites[Number(path[2])];
    const parts=chamberPose(site,planet);
    if (path.length===3) return {
      title:'Chamber at '+site.address.join(', '),
      info:'A frozen chamber pose from the simulator. Six mass spheres and four magnets share this site.',
      radius:reference.chamberRadius*1.08,
      guides:[
        ...shell(reference.chamberRadius,'#36506891'),
        ...parts.flatMap(part=>part.orbit?[{path:circle(zero,part.orbit.r,part.orbit.b,part.orbit.d),color:'#6284aa88'}]:[]),
      ],
      bodies:parts.map((part,i)=>({...label(String(i),reference.names[i],part.p,part.r,part.type),solid:part})),
    };
    const id=Number(path[3]);
    const part={...parts[id],p:zero};
    const info=part.type==='gravity'
      ? 'Mass sphere. Its marker shows the frozen spin orientation.'
      : 'Magnet. Its circular ends and axis show the frozen body orientation.';
    const diameter=integer.format(part.r*200)+ ' cm diameter';
    const name=reference.names[id];
    return {
      title:name[0].toUpperCase()+name.slice(1),
      info:info+' '+diameter+(part.len?' · '+integer.format(part.len*100)+' cm long.':'.'),
      radius:Math.max(part.r,part.len?part.len/2:0)*1.75,
      bodies:[{...label(null,reference.names[id],zero,part.r,part.type),solid:part}],
    };
  }

  function paint(view, context) {
    for (const guide of view.guides??[]) context.line(guide.path.map(context.project),guide.color);
    for (const edge of view.edges??[]) context.line(edge.map(context.project),'#53748f37');
    const ordered=view.bodies.map(body=>({body,point:context.project(body.p)})).sort((a,b)=>a.point[2]-b.point[2]);
    for (const {body,point:p} of ordered) {
      const r=Math.max(body.kind==='inner'||body.kind==='outerBand'?2.3:3.5,body.r*context.pixelScale);
      if (body.kind==='inner'||body.kind==='outerBand') {
        const fill=body.kind==='inner'?'#b9e3ba':'#6ba4bf';
        context.dot(p,r,fill);
      } else if (body.solid && body.solid.type!=='gravity') {
        cylinder(body.solid, context);
      } else {
        context.sphere(p,r,...tones[body.kind]);
        if(body.solid) {
          const mark=context.project(plus(body.p,times(body.solid.stripe,body.r*.88)));
          if (mark[2]>=p[2]) context.dot(mark,Math.max(2,r*.08),'#ffedc2');
        }
      }
      if (body.key!==null) {
        const hit=body.solid?.len?Math.hypot(r,body.solid.len*context.pixelScale*.5):r;
        context.addTarget(body,p,hit);
      }
    }
    if (view.bodies.length===1 && view.bodies[0].solid) {
      const part=view.bodies[0].solid;
      const ends=[times(part.n,-view.radius),times(part.n,view.radius)].map(context.project);
      context.line(ends,'#f2dfb19c',1,[4,5]);
    }
  }

  function cylinder(part,view) {
    const a=part.stripe,b=cross(part.n,a);
    const sides=16;
    const ends=[-1,1].map(sign=>{
      const center=plus(part.p,times(part.n,sign*part.len/2));
      return circle(center,part.r,a,b).filter((_,i)=>i<48&&i%3===0).map(view.project);
    });
    const central=part.type==='central';
    const faces=ends.map((points,i)=>({points,fill:central?(i?'#ee8d9b':'#a05b88'):(i?'#a1dcf7':'#35718e')}));
    for(let i=0;i<sides;i++) {
      const j=(i+1)%sides;
      faces.push({points:[ends[0][i],ends[0][j],ends[1][j],ends[1][i]],
        fill:central?(i%2?'#bf6375':'#a94c65'):(i%2?'#4789aa':'#316f91')});
    }
    const depth=face=>face.points.reduce((sum,p)=>sum+p[2],0)/face.points.length;
    for(const face of faces.sort((a,b)=>depth(a)-depth(b))) view.polygon(face.points,face.fill);
  }

  return {scene,paint};
})();
