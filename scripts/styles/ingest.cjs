'use strict';
/* Contact sheet -> code -> real image track. Window geometry and wire sockets share a layout.
   The media stay visible on arrival, so the eye can check what just landed. */
const {mix,ease,clamp,smooth,smoother,interpolate,projectCard}=require('./projection.cjs');
const {cable,arc,trace,dot,edge}=require('./links.cjs');
const {PI,abs,min,max,cos,sin,floor,round}=Math;
const C=['#49b999','#5a92df','#ce6450','#8267bd','#d99039','#4589a3'],off='#f7f4eb',coal='#25242e';
const pad=n=>String(n).padStart(2,'0');
function build(o){
 const {g,i,F,t,u,scene,deck,shot:s,tools:{box:B,label:T,line:L,base,chip,sheet,fit,place,depth,panel,ink,mint,accent},alpha,local}=o;
 const card=j=>deck[j%deck.length];
 const photo=(a,j,x,y,w,h,r=0)=>fit(a,card(j).im,x,y,w,h,r,'fill',.5,card(j).fy??.48);
 function plate(j,tr=0,mark=false){
  return sheet('broll'+j,294,164,a=>{
   B(a,0,0,294,164,'#ffffff',13);
   photo(a,j,3,3,288,158,11);
   if(tr>0){
    a.save();a.globalAlpha*=tr;
    const x=[77,104,69,104,85,93][j],y=[22,37,40,42,14,35][j],w=112,h=85;
    if(mark){
     edge(a,x,y,w,h,'#aeffdd',1.9,6);
     for(let l of [0,1])for(let k of [0,1]){
      let z=x+l*w,m=y+k*h;
      L(a,z,m,z+(l?-13:13),m,off,3.9);L(a,z,m,z,m+(k?-13:13),off,3.9)
     }
    }
    B(a,14,116,119,33,'#090c17db',6);T(a,card(j).label,25,139,18,off,'bold','left',98);
    a.restore()
   }
  },1.5)
 }
 const row=j=>[80+112*j,704];
 function grid(){
  base();const f=u*180,d=180/(s.end-s.start),scan=clamp((f-61)/63);
  const val=s.collect?smooth((f-135)/43):0;
  if(s.badge||s.title)chip(s.badge||s.title,360,113,(1-val)*ease((f-10)/13),'✓',mint,28);
  let cards=[];
  for(let j=0;j<6;j++){
   const m=plate(j,smooth((scan-j/7)*7)*(1-val),s.scan!==false),[X,Y]=row(j);
   const x=203+314*(j%2),y=265+192*floor(j/2),direction=j%2?1:-1;
   const pose=dt=>{
    let time=f+dt*d;
    let a=smoother((time+13-j*1.98)/22),exit=s.collect?smoother((time-133-j*3)/31):0;
    const z=a*(1-exit),pulse=sin(PI*a),pivot=sin(PI*exit);
    let w=mix(354-60*a,101,exit);
    return {x:mix(x+direction*435*(1-a),X,exit)+direction*pivot*38,
     y:mix(y+287*(1-a)-156*pulse,Y,exit)-99*pivot,w,h:w*.558,
     roll:direction*(1-a)*.45+direction*.115*pivot-.0125*cos(j*7)*z,
     yaw:-direction*.68*(1-a)+direction*.33*pivot,pitch:-.55*(1-a)-pivot*.6,focal:1120,thickness:2.9}
   };
   cards.push([m,pose,j])
  }
  if(val>.025){
    const code=makeCode(.16+val*.133);
    projectCard(o,code,null,dt=>({x:360,y:302-407*(1-val),w:584,h:269,pitch:-.94*(1-val),roll:-.05*(1-val),thickness:4}),{shutter:scene.shutter})
  }
  for(const [m,fn,j] of cards){
    let q=fn(0);
    if(q.x< -222||q.x>942)continue;
    if(abs(q.yaw)+abs(q.pitch)<.01)place(m,q.x,q.y,q.w,q.h,q.roll,0,0,.87);
    else projectCard(o,m,null,fn,{samples:4,shutter:scene.shutter,shadow:.68})
  }
  if(scan>0&&scan<1&&s.scan!==false){let Y=178+scan*562;
   g.save();g.shadowBlur=17;g.shadowColor='#71fdbc';L(g,56,Y,665,Y,'#afffe7',3);g.restore()}
 }
 function makeCode(progress){
  return sheet('autoCode',584,269,a=>{
   panel(a,584,269,true,(s.codeName||'timeline')+'.py',43);
   let fg='#f9f7f1';
   const rows=s.code||['v = Track("视频")',...Array.from({length:6},(_,j)=>'v.clip("'+card(j).label+'.mp4", dur='+[1.4,1.2,1,1.7,1.2,1.5][j]+')')];
   for(let j=0;j<rows.length;j++){
    let st=clamp(rows.length*progress-j);
    if(st<=0)continue;
    let l=rows[j].slice(0,Math.ceil(rows[j].length*st)),y=71+j*min(29,185/Math.max(1,rows.length-1));
    T(a,pad(j+1),35,y,15,'#868196','mono','right');
    T(a,l,54,y,19,j>0?'#f3d3aa':'#88efe2','mono','left',506);
    if(st<1){a.font='19px '+o.getfont('mono');B(a,58+a.measureText(l).width,y-18,2,21,'#f6e8d4')}
   }
  },1.62)
 }
 function assemble(){
  base();
  const f=u*207,df=207/(s.end-s.start),up=smoother((f-63)/32),down=smoother((f-126)/35),reveal=smooth((f-73)/16),prog=clamp(.22+f/61*.78);
  let laneY=660-175*up-214*down;
  const code=makeCode(prog);
  if(down<1)projectCard(o,code,null,dt=>{
     const ff=f+dt*df,a=smoother((ff-63)/32),v=smoother((ff-126)/35);
     return {x:360,y:302-a*138-438*v,w:584-84*a,h:269-39*a,pitch:-.11*sin(PI*a)-.68*v,roll:.053*sin(PI*v),thickness:3}
   },{shadow:.8,shutter:scene.shutter});
  const X=113,Y=laneY-81;
  const dest=j=>[X+17+86.3*j+41,laneY+2];
  const moves=Array.from({length:6},(_,j)=>{
    const cue=s.landAt?.[j]!=null?(s.landAt[j]-s.start)*df:109+j*6.12;
    const a=clamp((f-cue+15)/15);
    return {id:j,cue,a};
  });
  if(reveal>0){
   alpha(reveal,()=>{
    g.save();depth(g,21,13,0,'#38223f2b');B(g,44,laneY-144,632,282,'#fffef9f9',14);g.restore();
    B(g,51,laneY-138,615,31,'#efedf4',7);for(let j=0;j<3;j++)dot(g,70+j*12,laneY-122,4.3,['#f97f6a','#eebe67','#67c7af'][j]);
    T(g,'时间线',348,laneY-118,16,coal);
    for(let n=0;n<9;n++){
     L(g,129+n*64.65,Y,129+n*64.65,Y+199,'#d0c9d65e',1);T(g,n+'s',129+n*64.65,Y-5,13,'#847a8e','mono');
    }
    for(let j=0;j<3;j++)T(g,['T','V','A'][j],83,Y+40+60*j,21,coal,'mono');
    const b=smooth((f-86)/12);
    if(b){
     B(g,149,Y+8,198*b,46,'#f9dad4',5);
     if(b>.7)T(g,s.subject||'口播',162,Y+38,21,'#933e30','bold','left',167)
    }
    for(let {a,id:j} of moves){
      let [x,y]=dest(j);
      B(g,x-42,y-26,84,56,'#dbede7',4);
      if(a===1){photo(g,j,x-41,y-25,82,54,4);edge(g,x-42,y-26,84,56,mint,1.32)}
    }
    const w=518*smooth((f-113)/28);if(w){
     B(g,130,Y+128,w,49,'#dfe5f7',4);
     for(let n=2;n<w-3;n+=3){const e=2+10*abs(sin(n*2.52)*sin(n*.083));L(g,130+n,Y+152-e,130+n,Y+152+e,'#7e9bdf',2)}
    }
    const x=130+515*smooth((f-95)/99);
    L(g,x,laneY-86,x,laneY+108,accent,2);dot(g,x,laneY-86,4.34,accent)
   })
  }
  for(let {a,id:j,cue} of moves){
    let [sx,sy]=row(j),[dx,dy]=dest(j);
    const m=plate(j),hit=f-cue;
    const point=(dt)=>{
      const v=smoother((f+dt*df-cue+15)/15),z=sin(PI*v);
      let W=mix(101,82,v)+z*78;
      return {x:mix(sx,dx,v)+40*sin(PI*v+j)*z,y:mix(sy,dy,v)-43*z,w:W,h:mix(57,54,v)+42*z,
      roll:z*.24*cos(j),pitch:z*-.59,yaw:sin(j+1)*.61*z,thickness:2.1}
    };
    if(a>0&&hit<=5){
      const p=arc([[sx,sy],[sx,sy-110],[dx,dy+80],[dx,dy]]);
      alpha(1-smooth((hit+2)/7),()=>{trace(g,p,C[j],3.5,ease(a*2),smooth((a-.68)/.38));dot(g,dx,dy,5.8,C[j])})
    }
    if(a===0){
     place(m,sx,sy,101,57,.005,0,0,.57);
     if(f<66&&j<5){
      const p=clamp((f-(6+j*9))/12);
      if(p>0&&p<1){
       const z=sin(PI*p),xx=mix(sx,271,smooth(p)),yy=mix(sy-44,238+j*27,smooth(p));
       local(()=>{g.globalAlpha=z;g.translate(xx,yy);g.rotate(.057*sin(PI*p));B(g,-69,-20,138,40,'#ffdccb',7);T(g,card(j).label+'.mp4',0,8,18,coal,'mono','center',126)})
      }
     }
    }else if(a<1)projectCard(o,m,null,point,{shutter:scene.shutter,samples:4,shadow:.64});
    if(hit>0&&hit<7)alpha(1-hit/7,()=>edge(g,dx-43,dy-27,86,58,fgColor(j),3,5))
  }
  if(down>0){
    let p=smooth((f-144)/58);
    alpha(down,()=>{
     T(g,s.label||'渲染器',73,541,25,ink,'bold','left');
     T(g,'Frame '+String(round(p*240)).padStart(3,'0')+' / 240',650,541,19,ink,'mono','right');
     L(g,72,563,649,563,'#c2b9bf',3);L(g,72,563,72+577*p,563,ink,4);
     for(let j=0;j<6;j++){
      const v=ease((f-149-j*7)/13);if(v<=0)continue;
      let m=plate(j),[x,y]=dest(j);place(m,mix(x,80+j*112,v),mix(y,671,v),91+11*v,55+3*v,.46*(1-v)-.033*sin(j),-.28*(1-v),.17*(1-v),1)
     }
    })
  }
 }
 const fgColor=j=>C[j];
 function finish(){
   base();
   const f=u*100,collapse=smoother((f-35)/24),zoom=1-.19*collapse;
   const show=o.scene.shots.find(t=>t.kind==='assemble'&&t.end===s.start);
   if(show&&collapse<1){
    local(()=>{g.translate(360,268-434*collapse);g.scale(zoom,zoom);g.translate(-360,-268);
      build({...o,tools:{...o.tools,base:()=>{}},u:1,i:show.end-1,shot:show}).assemble()
    })
   }
   if(collapse<1){
    const v=ease((f+2)/9);
    const terminal=sheet('terminal-export',584,135,a=>{
     panel(a,584,135,true,'Terminal    /    ffmpeg');
     const command='› ffmpeg -i frame_%04d.png '+(s.name||'clip')+'.mp4';
     T(a,command.slice(0,Math.ceil(clamp(f/26)*command.length))+(f<26?'▌':''),22,94,22,'#b2eacb','mono','left',527)
    });
    place(terminal,360,556+(1-v)*630-360*collapse,584-215*collapse,135-51*collapse,-.016+.23*collapse,-.35*(1-v),.24*collapse,.86)
   }
   if(collapse>0){
     const spin=1-collapse;
     local(()=>{g.translate(360,448+294*spin);g.rotate(.38*spin);g.scale(collapse,collapse);
     g.save();depth(g,35,19);B(g,-119,-151,238,303,'#fff',22);g.restore();
     B(g,41,-151,78,79,'#e2daf9',20);C2(g,0,-19,57,accent);
     g.beginPath();g.moveTo(-15,-44);g.lineTo(28,-19);g.lineTo(-15,7);g.fillStyle='#fff';g.fill();
     T(g,(s.name||'output')+'.mp4',0,95,34,ink,'mono','center',220);
     T(g,'MP4  /  '+o.F+' FPS',0,126,15,'#77717b','mono','center',215)
     })
   }
 }
 function C2(a,x,y,d,c){dot(a,x,y,d,c)}
 return {grid,assemble,finish}
}
module.exports=build;

