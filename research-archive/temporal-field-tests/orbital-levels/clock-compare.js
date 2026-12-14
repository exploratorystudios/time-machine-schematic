'use strict';

// Side-by-side clocks: a distant observer at rest far away, and the probe clock the level is timing.
// Each level reports its probe's lag rate (seconds behind per distant hour) and the distant time.
// The widget adds up that lag over the distant time that has actually played.
const clockCompare = (() => {
  const units=[[31557600,'years'],[86400,'days'],[3600,'h'],[60,'min'],[1,'s'],[1e-3,'ms'],[1e-6,'µs'],[1e-9,'ns'],[1e-12,'ps'],[1e-15,'fs'],[1e-18,'as']];
  const sig=new Intl.NumberFormat(undefined,{maximumSignificantDigits:4});
  let state={key:null,distant:0,lag:0,rate:0};
  let latest=null;

  function duration(seconds) {
    if(!seconds)return '0 s';
    const abs=Math.abs(seconds);
    for(const [size,name] of units)if(abs>=size)return sig.format(seconds/size)+' '+name;
    return seconds.toExponential(2)+' s';
  }

  function scientific(value) {
    const [mantissa,exponent]=value.toExponential(3).split('e');
    const superscript=String(+exponent).replace(/[-0-9]/g,c=>'⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]);
    return mantissa+'×10'+superscript;
  }

  // Distant time as d:hh:mm:ss, the way a wall clock would show it.
  function wallTime(seconds) {
    const whole=Math.floor(seconds);
    const days=Math.floor(whole/86400),h=Math.floor(whole/3600)%24,m=Math.floor(whole/60)%60,s=whole%60;
    const pad=v=>String(v).padStart(2,'0');
    return (days?days.toLocaleString()+' d ':'')+pad(h)+':'+pad(m)+':'+pad(s);
  }

  // Powers of ten stay powers of ten: 100 s, not 1.667 min.
  function decimalDuration(seconds) {
    for(const [size,name] of units.slice(4))if(seconds>=size)return sig.format(seconds/size)+' '+name;
    return seconds.toExponential(0)+' s';
  }

  // One full turn of the lag dial is the next power of ten above the lag.
  function dialScale(lag) {
    if(!(lag>0))return 1e-9;
    return 10**Math.ceil(Math.log10(lag)+1e-9);
  }

  function face(ctx,x,y,r,seconds,title,tint,subtitle) {
    ctx.save();
    ctx.translate(x,y);
    const g=ctx.createRadialGradient(-r*.3,-r*.35,r*.1,0,0,r);
    g.addColorStop(0,'#1d3550');g.addColorStop(1,'#0c1828');
    ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI);ctx.fillStyle=g;ctx.fill();
    ctx.lineWidth=2;ctx.strokeStyle=tint;ctx.stroke();
    for(let i=0;i<60;i++){
      const a=i/60*2*Math.PI,long=i%5===0;
      ctx.beginPath();
      ctx.moveTo(Math.sin(a)*r*(long?.80:.88),-Math.cos(a)*r*(long?.80:.88));
      ctx.lineTo(Math.sin(a)*r*.94,-Math.cos(a)*r*.94);
      ctx.strokeStyle=long?'#cfe3f5':'#58718b';ctx.lineWidth=long?1.6:1;ctx.stroke();
    }
    const hand=(turns,length,width,color)=>{
      const a=turns*2*Math.PI;
      ctx.beginPath();ctx.moveTo(-Math.sin(a)*r*.12,Math.cos(a)*r*.12);
      ctx.lineTo(Math.sin(a)*r*length,-Math.cos(a)*r*length);
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke();
    };
    if(seconds!==null){
      hand(seconds/43200%1,.5,3.2,'#edf5fc');
      hand(seconds/3600%1,.72,2.2,'#edf5fc');
      hand(seconds/60%1,.86,1.2,tint);
    }
    ctx.beginPath();ctx.arc(0,0,3,0,2*Math.PI);ctx.fillStyle=tint;ctx.fill();
    ctx.restore();
    ctx.textAlign='center';
    ctx.fillStyle='#edf5fc';ctx.font='600 13px system-ui,sans-serif';
    ctx.fillText(title,x,y+r+18);
    ctx.fillStyle='#afc0d0';ctx.font='12px system-ui,sans-serif';
    ctx.fillText(subtitle,x,y+r+34);
  }

  function lagDial(ctx,x,y,r,lag) {
    const scale=dialScale(lag);
    ctx.save();ctx.translate(x,y);
    ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI);ctx.fillStyle='#160f26';ctx.fill();
    ctx.lineWidth=2;ctx.strokeStyle='#c19bff';ctx.stroke();
    // Shade the part of the turn the probe has fallen behind.
    const turn=Math.min(lag/scale,1);
    ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,r*.9,-Math.PI/2,-Math.PI/2+turn*2*Math.PI);ctx.closePath();
    ctx.fillStyle='#c19bff44';ctx.fill();
    for(let i=0;i<10;i++){
      const a=i/10*2*Math.PI;
      ctx.beginPath();ctx.moveTo(Math.sin(a)*r*.8,-Math.cos(a)*r*.8);ctx.lineTo(Math.sin(a)*r*.94,-Math.cos(a)*r*.94);
      ctx.strokeStyle='#9d84c8';ctx.lineWidth=1.4;ctx.stroke();
    }
    const a=turn*2*Math.PI;
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.sin(a)*r*.84,-Math.cos(a)*r*.84);
    ctx.strokeStyle='#efe2ff';ctx.lineWidth=2.4;ctx.lineCap='round';ctx.stroke();
    ctx.restore();
    ctx.textAlign='center';
    ctx.fillStyle='#efe2ff';ctx.font='600 13px system-ui,sans-serif';
    ctx.fillText('Probe is behind by',x,y+r+18);
    ctx.fillStyle='#afc0d0';ctx.font='12px system-ui,sans-serif';
    ctx.fillText('one turn = '+decimalDuration(scale),x,y+r+34);
  }

  function paint() {
    const canvas=document.getElementById('clockCanvas');
    if(!canvas||!latest||canvas.closest('[hidden]'))return;
    const ratio=window.devicePixelRatio||1,w=canvas.clientWidth,h=canvas.clientHeight;
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    const ctx=canvas.getContext('2d');
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,w,h);
    const r=Math.max(30,Math.min(h*.33,w/9));
    const y=r+10;
    face(ctx,w*.18,y,r,state.distant,'Distant observer',latest.distantTint,wallTime(state.distant));
    face(ctx,w*.5,y,r,state.distant-state.lag,latest.label,'#7ed8b4',wallTime(state.distant-state.lag));
    lagDial(ctx,w*.82,y,r*.86,state.lag);
  }

  function text(id,value) {
    const el=document.getElementById(id);
    if(el&&el.textContent!==value)el.textContent=value;
  }

  // lagPerHour: seconds the probe falls behind per distant hour. distant: distant-clock seconds.
  function update({key,label,note,lagPerHour,distant,distantTint='#62c6f3'}) {
    const rate=Number.isFinite(lagPerHour)?lagPerHour/3600:0;
    if(state.key!==key||distant<state.distant){
      // New probe or rewound time: assume the current rate held since zero.
      state={key,distant,lag:rate*distant,rate};
    }else{
      state.lag+=(state.rate+rate)/2*(distant-state.distant);
      state.distant=distant;state.rate=rate;
    }
    latest={label,distantTint};
    text('clockProbeNote',note);
    text('clockRate',duration(lagPerHour)+' per distant hour');
    text('clockBehind',duration(state.lag));
    text('clockDistant',duration(state.distant)+' elapsed');
    text('clockYear',duration(rate*31557600));
    text('clockRatio',rate>0?'1 − '+scientific(rate):'1');
    paint();
  }

  window.addEventListener('resize',paint);
  return {update,duration,paint};
})();
