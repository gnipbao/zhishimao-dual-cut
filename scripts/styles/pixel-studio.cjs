'use strict';
const toolkit=require('./paper.cjs'),panels=require('./panels.cjs'),{cat}=require('./kitten.cjs');
const {sin,cos,PI}=Math,TAU=2*PI;
const pad=v=>String(v).padStart(2,'0');
function context(o,deck){
 const {W,H,i,F,p}=o,k=Math.min(W/720,H/960),cfg=p.studio;
 const vp={left:360-W/k/2,right:360+W/k/2,top:480-H/k/2,bottom:480+H/k/2};
 const shot=cfg.shots.find(s=>s.start<=i&&i<s.end);
 const t=(i-shot.start)/F,d=(shot.end-shot.start)/F;
 let x={...o,k,viewport:vp,shot,t,d,u:t/d,time:i/F,scene:cfg,deck};
 x.tools=toolkit(x);return x
}
let deck=[];
exports.init=async o=>{
 const {p,N,F,asset,createCanvas}=o;
 deck=[];
 let cards=p.studio.cards||[];
 if(!cards.length)cards=Object.keys(p.media||{}).slice(0,9).map(k=>({clip:k}));
 if(!cards.length&&p.source)cards=Array.from({length:6},(_,j)=>({clip:'source',at:(N/F)*(j+.5)/6}));
 for(const [j,r] of cards.entries()){
   const m=p.cache[r.clip],q=Math.round((r.at||0)*F);if(q>=m[1]&&m[1]>1)throw Error('Card '+r.clip+' is past its last frame');
   const im=await asset(r.clip,m[1]===1?0:q);
   deck.push({...r,label:r.label||'片段 '+pad(j+1),im})
 }
 if(!deck.length)deck=studioFrames(o)
}
function studioFrames(o){
 // Original local shots; avoid representing placeholder copy as source media.
 const list=[],labels=['举手','敲键盘','转身','摊手','挥手','侧面'];
 for(let j=0;j<6;j++){
  const canvas=o.createCanvas(756,432),g=canvas.getContext('2d');
  const f=[31,35,5,33,23,42][j],shot={start:0,end:90,kind:'host',action:['point','type','rest','both','wave','rest'][j],hand:j===4?'right':'left',at:12,until:72,ready:true,hold:true};
  const r={...o,g,c:canvas,shot,k:1.35,i:f,time:f/30,t:f/30,scene:o.p.studio,viewport:{top:0,bottom:960,left:0,right:720},local(fn){g.save();fn();g.restore()}};r.tools=toolkit(r);
  const scale=[1.12,2.19,1.01,1.03,1.0,1.09][j];
  g.save();g.translate(378,216);g.scale(scale,scale);g.translate(-360,-[491,751,452,474,470,443][j]);
  cat(r,{t:r.time,wide:j===2||j===5,typing:j===1,turn:[.066,-.02,.78,.12,-.24,-.81][j],angle:(j-2)*.046,energy:j===4?.42:.13});
  g.restore();
  list.push({im:canvas,label:labels[j],fy:.5})
 }
 return list
}

function neon(r,x=225,y=484,w=305){
 const gr=r.g.createLinearGradient(x,y,x+w,y+20);
 r.scene.theme.neon.forEach((c,j)=>gr.addColorStop(j/2,c));return gr
}
function pop(q){return q<0?0:q>=1?1:1+2.3*(q-1)**3+1.3*(q-1)**2}
function brandmark(r,x,y,size){
 const {g,local,tools:{circle}}=r;
 local(()=>{g.translate(x,y);g.scale(size/80,size/80);let col=neon(r,-39,-15,78);
  circle(g,-29,-9,8,col);circle(g,-11,-23,9,col);circle(g,11,-23,9,col);circle(g,29,-9,8,col);g.fillStyle=col;
  g.beginPath();g.moveTo(-24,16);g.quadraticCurveTo(-17,-4,0,-4);g.quadraticCurveTo(19,-4,25,16);g.quadraticCurveTo(27,31,5,25);g.quadraticCurveTo(0,23,-6,25);g.quadraticCurveTo(-30,31,-24,16);g.fill()
 })
}
function brand(r){
 const {g,viewport:v,tools:{label,circle},scene,shot}=r;
 if(!scene.brand||shot.brand===false||shot.kind==='signoff')return;
 let dark=['source','host','orbit','runway','montage'].includes(shot.kind)||shot.kind==='lesson'&&['seam','checklist'].includes(shot.topic);
 const x=v.left+40,y=v.top+48;
 circle(g,x,y,19,dark?'#111421bb':'#222230ec');brandmark(r,x,y,27);
 label(g,scene.brand,x+27,y+7,19,dark?'#fffcffe6':'#373241c7','bold','left',171,.04,.93);
}
function waitFor(r,j,defaultOffset=.5){const {shot:s,i,F,t,scene}=r;return (s.cues?.[j]!==undefined?(i-s.cues[j])/F:t-defaultOffset*j)*scene.speed}
function sourceView(r,im){const {g,viewport:v,tools:{fit,base}}=r;if(im)fit(g,im,v.left,v.top,v.right-v.left,v.bottom-v.top,0);else base('studio')}
function host(r){
 const {p,g,i,time,t,d,u,F,src,shot:s,scene,local,alpha,S,ease,clamp,deck,tools:{label,depth,chip,fit,circle,box,line,ink,accent,panel,sheet,place,base}}=r;
 const q=s.gesture||'notes',rows=s.lines?.length?s.lines:[s.title||scene.brand],title=s.title||rows[0],wide=s.wide??['flag','typing','strike','notes'].includes(q);
 const speaker=scene.presenter==='cat'||(!src&&scene.presenter!=='source');
 const go=s=>ease(s/.32);
 if(speaker){
   base('studio');
   const a=p.mouth?.[i]??0,b=p.mouth?.[i-1]??0,c=p.mouth?.[i+1]??0;
   const lift=sin(time*2.1)*.04,swivel=sin(time*1.62)*.075;
   const wideAngle=s.wide??wide;
   if(q==='typing'&&(s.pullback||s.title==='Gemini 4   /   看素材')){
    local(()=>{
      const a=S((i-s.start-12)/19),z=3.87-2.87*a,v=350+54*sin((i-s.start-14)*.053);
      g.translate(360,464+16*a);g.rotate(-.066*(1-a));g.scale(z,z);
      g.translate(-v*(1-a)-360*a,-651*(1-a)-480*a);
      cat(r,{t:time,wide:true,typing:true,energy:.66*(p.mouth?.[i]||0),turn:swivel,angle:lift})
    })
   }else if(s.camera==='keys'){
     local(()=>{
      const z=3.69+.29*S(u),center=258+199*S(u);
      g.translate(360,466);g.rotate(-.077+.12*S(u));g.scale(z,z);g.translate(-center,-755);
      cat(r,{t:time,wide:false,typing:true,energy:0,turn:0})
     })
   }else cat(r,{t:time,wide:wideAngle,angle:q==='ask'?-.13:lift,turn:(q==='steps'?-.24*cos(u*PI):swivel),raise:s.raise??(q==='meter'||q==='ask'||q==='strike'||q==='equalizer'),typing:q==='typing',energy:.65*a+.2*b+.15*c,scale:s.zoom||1});
 }else sourceView(r,src);
 const y=s.topY??(speaker?174:140),v=pop(t/.27)*clamp((d-t)/.135)*((q==='typing'&&(s.pullback||s.title==='Gemini 4   /   看素材'))?pop((i-s.start-31)/10):1);if(s.floating){
   const glyph=s.floating.length===1,m=Math.min(1,pop((t-.015)/.35))*clamp((d-t)/.19);
   if(m>0)local(()=>{g.translate(360,y+18*(1-m));g.scale(m,m);g.rotate(-.05+.024*sin(time*3.3));
    if(glyph){depth(g,22,13,1,'#26184b66');label(g,s.floating,0,74,174,scene.theme.accent,'bold','center',232,.08)}
    else chip(s.floating,0,0,1,'',accent,43)
   })
 }
 if(s.leadLine){
   const [a,b]=s.leadLine,h=S((i-a)/(b-a)),up=S((i-a)/8);
   if(h>0)local(()=>{let xx=124+480*h,H=183,rootX=s.hand==='right'?593:128;
     const fade=1-S((i-b+5)/8);
     if(fade>.01){g.save();g.globalAlpha=fade;g.setLineDash([6,8]);
      const level=366;line(g,rootX,level,rootX,level-158*up,'#fff8ed',3);g.restore()}
     if(i>=a+3){line(g,124,H,xx,H,'#fff8ed',5);circle(g,xx,H,10,scene.theme.accent);circle(g,124,H,7,'#ffe9ea');
     for(let j=0;j<=6;j++)if(j/6<h){line(g,124+80*j,H-11,124+80*j,H+11,'#fff8ed',3);
       label(g,j+'s',124+80*j,H-30,22,'#fff8ed','mono')}}
   })
 }
 if(v<=0||q==='off')return;
 local(()=>{
  g.translate(360,y);g.scale(v,v);g.translate(-360,-y);
  if(q==='meter'){
   local(()=>{g.translate(360,y);g.rotate(-.03);
   g.save();depth(g,28,12);circle(g,0,0,84,'#fffefa');g.restore();
   for(let j=0;j<60;j++){let x=sin(j*TAU/60),z=-cos(j*TAU/60);line(g,89*x,89*z,x*(j%5?96:103),z*(j%5?96:103),'#dee1fb',j%5?1:2)}
   g.lineWidth=5;g.strokeStyle=accent;g.beginPath();g.arc(0,0,83,-PI/2,-PI/2+TAU*u);g.stroke();circle(g,83*sin(u*TAU),-83*cos(u*TAU),7,accent);
   label(g,title,-3,17,54,ink,'bold','center',133,.084,.84)})
  }else if(q==='steps'||q==='badges'||q==='ask'){
    const n=Math.min(4,rows.length),w=Math.min(q==='ask'?135:158,510/n);
    for(let j=0;j<n;j++){
     let z=pop(waitFor(r,j,.44)/.23),x=360+(j-(n-1)*.5)*(w+54);
     if(!z)continue;
     if(j)line(g,x-w*.5-39,y,x-w*.5-14,y,'white',3);
     if(j){line(g,x-w*.5-21,y-6,x-w*.5-13,y,'white',3);line(g,x-w*.5-21,y+6,x-w*.5-13,y,'white',3)}
     local(()=>{g.translate(x,y+32*(1-z));g.scale(z,z);g.rotate(q==='ask'?(j-1)*.115:sin(j+time*3)*.018);
      if(q==='ask'){
       fit(g,deck[j%deck.length].im,-w*.55,-w*.36,w*1.1,w*.74,14,'fill',.5,deck[j%deck.length].fy??.42);
       circle(g,w*.51,-w*.36,21,accent);label(g,'?',w*.51,10-w*.36,28,'#fff');
       if(rows[j]){g.save();depth(g,12,2,0,'#0b061f99');label(g,rows[j],0,w*.38+34,27,'white','bold','center',w+30,.05,.88);g.restore()}
      }else if(s.cards?.length && deck[j%deck.length]?.im){
       g.save();depth(g,28,12,0,'#0e092999');box(g,-w*.48,-w*.48,w*.96,w*.96,'#181a24',22);g.restore();
       fit(g,deck[j%deck.length].im,-w*.445,-w*.445,w*.89,w*.89,18,'fill',.5,deck[j%deck.length].fy??.5);
       g.save();g.strokeStyle='#ffffff48';g.lineWidth=2;g.beginPath();g.roundRect(-w*.445,-w*.445,w*.89,w*.89,18);g.stroke();g.restore();
       g.save();depth(g,12,2,0,'#0b061f99');label(g,rows[j],0,w*.48+38,29,'white','bold','center',w+42,.05,.88);g.restore()
      }else{
       const bg=j===1?'#22232f':'#fff';g.save();depth(g,29,13,0,'#130d358c');box(g,-w*.44,-w*.44,w*.88,w*.88,bg,22);g.restore();
       if(j===0)brandmark(r,0,0,w*.55);else if(j===1)for(let z=0;z<6;z++)box(g,-w*.32+(z%2)*11,-w*.24+z*14,[.38,.49,.37,.33,.58,.24][z]*w,6,['#77ecee','#ffbf87','#cbc6fc'][z%3],2);
       else for(let z=0;z<3;z++){box(g,-w*.35,-w*.24+z*23,w*.69,16,'#e9e7f2',3);box(g,-w*.35+z*13,-w*.24+z*23,w*(.51-z*.09),16,['#9474de','#42bc9e','#6483e9'][z],4)}
       g.save();depth(g,12,2,0,'#0b061f99');label(g,rows[j],0,w*.44+40,29,'white','bold','center',w+40,.05,.87);g.restore()
      }
     })
    }
  }else if(q==='typing'){
    const block=sheet('typed',410,146,a=>{panel(a,410,146,true,'Terminal');label(a,'› '+title.slice(0,Math.ceil(t*9))+((i%20)<11?'▊':''),23,102,26,'#b5f9e0','mono','left',369)});
    place(block,355,y,439,154,-.028)
  }else if(q==='flag'){
    label(g,title,317,y+55,143,'#ffffff','cond','center',349,.075);
    if(s.badge){let z=pop((t-.28)/.28);local(()=>{g.translate(515,y+25);g.scale(z,z);g.rotate(-.12);box(g,-73,-40,146,85,accent,15);label(g,s.badge,0,16,43,'white','bold','center',134,.08)})}
  }else if(q==='strike'){
   chip(title,360,y,1,'',accent,42);let a=go(waitFor(r,0)-(!s.cues?.length ? .45 : 0));
   for(let j of [-1,1])if(a)line(g,360-64,y+j*64,360-64+128*a,y+j*(64-128*a),accent,21)
  }else if(q==='equalizer'){
    let a=p.mouth?.[i]||0;
    for(let k=-7;k<=7;k++){let m=13+(37+22*a)*Math.abs(sin(k*.64+time*8.4))*(1-Math.abs(k)*.09);box(g,349+k*29,y-m,20,m*2,neon(r,151,y,430),10)}
    g.save();g.fillStyle='#fff';g.beginPath();g.ellipse(584,y-55,15,11,-.26,0,TAU);g.fill();line(g,596,y-56,596,y-100,'#fff',6);line(g,596,y-97,624,y-105,'#fff',9);g.restore()
  }else if(title)chip(title,360,y,1,'',accent,42)
 })
}
async function signed(r){
 const {g,t,d,tools:{label,base,line,circle},local,alpha,scene,shot:s,ease,S,asset,viewport:vp}=r;
 if(!s.clip)return chapter(r,true);
 const im=await asset(s.clip,s.offset||0);
 const [a,b,w,h]=s.crops?.[0]||[.5,0,.5,1];
 base('night');let W=vp.right-vp.left,H=vp.bottom-vp.top;
 let entry=ease(t/.5);
 local(()=>{
  const size=575-24*entry+7*Math.sin(t);
  g.translate(360,291+30*(1-entry));
  const rectW=size*w*im.width/(h*im.height);
  g.drawImage(im,a*im.width,b*im.height,w*im.width,h*im.height,-rectW/2,-size/2,rectW,size);
  for(let k of [-1,1]){let x=rectW*.5*k;let fade=g.createLinearGradient(x-93*k,0,x,0);fade.addColorStop(0,'#08081100');fade.addColorStop(1,'#080811');g.fillStyle=fade;g.fillRect(x-94*k,-size*.51,96*k,size*1.02)}
  const f=g.createLinearGradient(0,103,0,260);f.addColorStop(0,'#08081100');f.addColorStop(1,'#080811');g.fillStyle=f;g.fillRect(-rectW/2,103,rectW,size/2-101)
 });
 for(let j=-18;j<=18;j++){line(g,360+64*j,vp.top,360+64*j,vp.bottom,'#bcc6e00b',.7);line(g,vp.left,480+64*j,vp.right,480+64*j,'#bcc6e00b',.7)}
 let q=ease((t+.04)/.37);alpha(q,()=>{label(g,s.title||scene.brand,360,631+44*(1-q),109,'#f2f2fc','bold','center',558);label(g,s.label||'K N O W L E D G E   C A T',360,680,21,'#b7b8c9','mono','center',480)});
 let v=ease((t-.14)/.36);alpha(v,()=>{label(g,s.subtitle||'始终，好奇。',360,808+33*(1-v),80,neon(r,-175,0,360),'bold','center',618);
 line(g,183,865,306,865,'#70818c',1);line(g,414,865,537,865,'#70818c',1);brandmark(r,360,863,54)})
}
function chapter(r,end=false){
 const {g,scene,shot:s,t,u,tools:{label,box,circle,base,line,accent,ink},alpha,zoom,local,ease,S}=r;
 base(end?'studio':'paper');let k=1+.33*(1-ease(t/.32))+.56*S((u-.81)/.24);
 if(end){
  g.save();g.translate(360,437);g.scale(1-.11*(1-ease(t/.42)),1-.11*(1-ease(t/.42)));
  brandmark(r,0,-157,114);label(g,s.title||scene.brand,0,20,124,'white','bold','center',612);label(g,s.subtitle||'始终，好奇。',0,125,67,neon(r,-155,0,319),'bold','center',636);
  label(g,s.label||'CODE  /  CREATE  /  CONNECT',0,242,23,'#f4e5c7','mono');g.restore();return
 }
 let head=s.title||'01';
 zoom(360,413,k,()=>{
   let w=Math.min(476,head.length*146),x=360-w*.5-41;
   alpha(ease((t+.06)/.22),()=>{circle(g,x,384,46,accent);label(g,s.badge||'01',x,400,36,'#fff','latin');
   label(g,head,419,460,204,ink,'bold','center',w,.11,.78);
   if(s.subtitle){box(g,119,519,489,50,'#ffffffbc',4);label(g,s.subtitle,360,555,25,ink,'mono','center',451)}})
 })
}
function extras(r){
 const {g,local,alpha,ease,scene,clamp,p,src,deck,time,t,d,u,i,F,shot:s,S,lerp,asset,viewport:v,tools:{base,place,sheet,panel,chip,fit,accent,ink,mint,box,label,circle,line,depth}}=r;
 const rows=s.lines||[],title=s.title||'',take=j=>deck[(j+deck.length*100)%deck.length],h=168;
 function photoCard(j,ratio=1.61){
  return sheet('card'+(j%12),290,Math.round(290/ratio),a=>{let H=290/ratio;box(a,0,0,290,H,'#fff',11);fit(a,take(j).im,4,4,282,H-8,9,'fill',.5,.26)})
 }
 function phone(){
  base();let v=ease(t/.53),flat=S(u*1.65),sel=S((u-.40)/.21),drawer=S((u-.69)/.25);
  let ph=sheet('phone',338,660,a=>{
   box(a,0,0,338,660,'#121216',47);box(a,5,6,328,649,'#27272d',42);box(a,10,11,318,639,'#08090d',39);
   box(a,115,19,107,24,'#25252c',14);label(a,'09:41',60,40,14,'#fefefe','bold');label(a,'图 库',35,88,27,'white','bold','left');label(a,'选择',282,86,16,'#bfc6ff');
   a.save();a.beginPath();a.roundRect(17,105,304,523,19);a.clip();
   for(let j=0;j<18;j++){
    const x=18+j%3*101,y=104+Math.floor(j/3)*105-Math.round(72*flat);
    fit(a,take(j*5+Math.floor(j/3)*2).im,x,y,99,103,1,'fill',.5,.27);
    if(j>=3&&j<12&&sel>(j-3)*.1){circle(a,x+78,y+82,12,'#478bf2');line(a,x+72,y+81,x+77,y+86,'white',2.7);line(a,x+77,y+86,x+84,y+77,'white',2.7)}
   }a.restore();
   if(drawer){box(a,14,621-211*drawer,309,211*drawer,'#22242bf9',16);
    for(let j=0;j<4;j++)circle(a,59+j*73,667-211*drawer,24,['#83bcfa','#37c782','#6a86e3','#614fa1'][j]);label(a,s.subtitle||'发送到电脑',169,755-211*drawer,25,'#fff','bold')}
   box(a,112,637,115,5,'#eee',4)
  },2);
  place(ph,368+300*(1-v),448+94*(1-v),336+93*(1-flat),655+175*(1-flat),-.142*(1-flat),0,-.27*(1-flat),1.45);
  if(title&&flat>.48)chip(title,359,79,ease((flat-.48)*3),'',accent,24)
 }
 async function screen(){
  base();let name=s.clip,im=name==='source'?src:await asset(name,Math.min(p.cache[name][1]-1,Math.floor(t*F+(s.offset||0))));
  let a=ease(t/.41),z=S((u-.23)/.35),out=S((u-.76)/.24);
  const [x,y,w,h]=s.crops?.[0]||[.1,.1,.8,.8],W=652,H=Math.min(548,652*im.height/im.width);
  let obj=sheet('screen',W,H,b=>{
    let q=z*(1-out),k=lerp(1,Math.min(1/h,1/w),q),posx=x+w/2,posy=y+h/2;
    b.beginPath();b.roundRect(0,0,W,H,16);b.clip();b.fillStyle='#22232b';b.fillRect(0,0,W,H);
    let sy=Math.min(H/im.height,W/im.width);
    b.drawImage(im,W/2-im.width*sy*k*lerp(.5,posx,q),H/2-im.height*sy*k*lerp(.5,posy,q),im.width*sy*k,im.height*sy*k)
  },1.7);
  place(obj,360,448+78*(1-a),W*a,H*a,-.08*(1-a));
  if(title)chip(title,360,135,a,'',accent);
  if(s.pointer!==false){
   let q=ease((u-.15)/.42),cx=lerp(571,345,q),cy=lerp(628,435,q);
   local(()=>{g.translate(cx,cy);g.fillStyle=ink;g.strokeStyle='white';g.lineWidth=2.5;g.beginPath();g.moveTo(0,0);g.lineTo(5,47);g.lineTo(17,35);g.lineTo(28,57);g.lineTo(38,52);g.lineTo(27,30);g.lineTo(43,28);g.closePath();g.fill();g.stroke()});
   const r=clamp((u-.55)*4);if(r>0&&r<1)alpha(1-r,()=>circle(g,cx,cy,r*56,'#ffffffcc',4))
  }
 }
 function list(){
  base();chip(title||'CHECKLIST',360,151,ease(t/.28),'',mint,33);
  rows.slice(0,5).forEach((tx,j)=>{let a=pop(waitFor(r,j,.38)/.29),y=282+j*103;
   if(a<=0)return;
   local(()=>{g.translate(360+90*(1-a),y);g.scale(a,a);g.save();depth(g,24,12);box(g,-257,-39,514,79,'#fff',19);g.restore();box(g,-245,-27,55,54,j%2?accent:'#9982d9',14);label(g,pad(j+1),-218,9,23,'white','mono');label(g,tx,-158,13,34,ink,'bold','left',309,.06,.94);circle(g,209,0,22,mint);line(g,198,1,206,9,'#fff',4);line(g,206,9,220,-9,'#fff',4)})
  })
 }
 function select(){
  base();label(g,title||'镜头选择',360,121,58,ink,'bold','center',560,.05,.91);
  let choices=s.choices||[1,5,2,4];const rows=3,cols=5;
  function cell(j){return [86+(j%cols)*137,223+Math.floor(j/cols)*122]}
  for(let j=0;j<rows*cols;j++){
   const [x,y]=cell(j),im=take(Math.floor(j/5)+Math.floor(j/2)).im;
   fit(g,im,x-64,y-40,129,81,4,'fill',.47,.25+.15*(j%cols))
  }
  label(g,s.subtitle||'成片',48,623,28,ink,'bold','left');box(g,37,646,647,116,'#aea6c131',13);
  for(let m=0;m<Math.min(choices.length,5);m++){
   let a=clamp(waitFor(r,m,d/(choices.length+1))/.43);if(!a)continue;
   const j=choices[m]%15,[x,y]=cell(j);g.strokeStyle=accent;g.lineWidth=5;g.strokeRect(x-64,y-40,129,81);
   let endX=111+m*124;
   const w=124+32*sin(a*PI);local(()=>{g.translate(lerp(x,endX,S(a)),lerp(y,704,S(a))-92*sin(a*PI));g.rotate(.2*sin(a*PI));depth(g,12,8);let im=take(Math.floor(j/5)+Math.floor(j/2)).im;box(g,-w/2,-42,w,83,'#fff',5);fit(g,im,-w/2+3,-39,w-6,77,4,'fill',.47,.25+.15*(j%cols))})
  }
 }
 function compare(){
   base();for(let j=0;j<2;j++){const v=ease((t-j*.14+.03)/.37),y=242+j*367,im=photoCard(j,1.86);
    place(im,360,y,615*v,331*v,0);if(v>.83)chip(rows[j]||['原片','成片'][j],164,y-108,v,'',mint,25)
   }
 }
 async function orbit(){
  let mask=s.occlusion===false?null:await asset('mask',i);
  sourceView(r,src);const q=ease((t+.03)/.51)*ease((d-t)/.30);
  let angles=Array.from({length:Math.min(s.count||8,11)},(_,j)=>{let a=j*TAU/(s.count||8)+time*1.13;return{a,z:cos(a),j}}).sort((a,b)=>a.z-b.z);
  function layer(front){
   for(let {a,z,j} of angles){
    if((z>=0)!==front)continue;
    let x=360+sin(a)*393*q,y=564+z*140-52*sin(a)+48*(1-q),w=(153+z*63)*q;
    let start=s.wire?S((u-.09)/.28):1;
    if(start<1){local(()=>{g.strokeStyle='#fff';g.setLineDash([6,4]);g.lineWidth=1.6;g.strokeRect(x-w/2,y-w*.32,w,w*.64)})}
    if(start>0){
     let im=photoCard(j,1.58);
     alpha(start,()=>place(im,x,y,w,w/1.58,.04*sin(a),0,sin(a)*.82,1))
    }
   }
  }
  layer(false);
  if(mask){g.save();g.resetTransform();r.matte(src,mask);g.restore()}
  layer(true)
 }
 function runway(){
  base('night');
  // Ground plane with a common vanishing point and three picture strips.
  let v=t*1.38;for(let m=10;m>=-1;m--){
   const z=m-(v%1)+1.88;if(z<.48)continue;
   const sc=1/(z*.58);let y=248+456*sc;
   for(let x=-1;x<=1;x++){
    const ind=(m-Math.floor(v)+x+111)%deck.length;
    place(photoCard(ind,1.3),360+x*238*sc,y,226*sc,208*sc,0,-1.04,0,0,920);
   }
  }
  r.gradient(0,259,0,503,[[0,'#05060b'],[1,'#05060b00']],[-550,224,1830,287]);
  if(title)label(g,title,361,176,61,'#fcfaff','bold','center',598,.049)
 }
 async function montage(){
  const q=clamp(u),m=Math.floor(q*deck.length),c=take(m),n=c.clip?p.cache[c.clip][1]:1;
  const z=clamp(q*deck.length-m);
  const im=n>1?await asset(c.clip,Math.min(n-1,Math.floor((c.at||0)*F+z*d*F/deck.length))):c.im;
  const k=1+.08*S(z);local(()=>{g.translate(360,480);g.scale(k,k);g.translate(-360,-480);sourceView(r,im)})
 }
 function quote(){
  base();const arr=(rows.length?rows:[title]).slice(0,3);
  let startY=464-(arr.length-1)*68;
  arr.forEach((s,j)=>{let q=pop(waitFor(r,j,.24)/.29);alpha(q,()=>label(g,s,360,startY+j*132+(1-q)*37,97,j===arr.length-1?accent:ink,'bold','center',592,.068,.88))})
 }
 return {phone,screen,list,select,compare,orbit,runway,montage,quote}
}
exports.paint=async o=>{
 let r=context(o,deck);const {g,k,i,p,shot:s,time,t,d,tools,c,W,H,asset,src}=r;
 if(s.cards)r.deck=await Promise.all(s.cards.map(async(name,j)=>deck.find(c=>c.clip===name)||{clip:name,im:await asset(name,0),label:'片段 '+pad(j+1)}));
 if(!r.deck.length)r.deck=deck;
 g.save();g.translate(W/2,H/2);g.scale(k,k);g.translate(-360,-480);
 const a=panels(r),b=extras(r);
 const methods={ring:()=>require('./duo-orbit.cjs')(r),reveal:()=>require('./reveal.cjs')(r),lesson:()=>require('./lessons.cjs')(r),host:()=>host(r),chapter:()=>chapter(r),source:async()=>{
   let frame=src;
   if(s.clip && s.clip!=='source'){
     const n=p.cache[s.clip][1],index=(s.offset||0)+i-s.start;
     if(index>=n&&n>1&&!s.hold)throw Error('Not enough frames in '+s.clip+' to cover the requested shot');
     frame=await asset(s.clip,Math.min(n-1,index));
   }
   if(!s.framed)sourceView(r,frame)
   else{
    tools.base('paper');
    const z=s.framed==='open'?r.S(Math.min(1,t/.60)):s.framed==='close'?1-r.S((t-d+.72)/.72):0;
    let angle=s.framed==='open'?-.11*(1-z):.085*(1-z);
    const wi=454+266*z,hi=785+175*z;
    const img=tools.sheet('window',456,788,a=>{
      tools.box(a,0,0,456,788,'#15131c',33);tools.fit(a,frame,8,8,440,772,27,'fill',.5,.5)
    });
    if(z<1)tools.place(img,358,472,wi,hi,angle,0,(1-z)*-.33,1);
    if(z>0)r.alpha(z,()=>sourceView(r,frame));
    if(s.title&&z<.86)tools.chip(s.title,360,87,1-z,'✓',tools.mint,24)
   }
  },signoff:()=>signed(r),monitor:a.monitor,code:a.code,link:a.link,stack:a.stack,timeline:a.timelineScene,gallery:a.gallery,assemble:a.assemble,export:a.exportFile,...b};
 const q=(d-t)*r.F;
 if(s.pan==='in'||s.pan==='out'){let v=1+.09*Smoothing(s.pan==='in'?r.u:1-r.u);g.translate(360,460);g.scale(v,v);g.translate(-360,-460)}
 g.save();
 if(s.episode)await require('./episode.cjs')(r,{host,chapter,screen:b.screen});
 else await methods[s.kind]();
 g.restore();
 if(s.exit==='whip'&&q<.21*r.F){
   const x=Math.max(0,1-q/(.21*r.F));
   const snap=tools.sheet('blur',720,960,a=>a.drawImage(c,0,0,720,960),1);
   for(let j=0;j<7;j++){g.globalAlpha=x*.17;let sc=1+x*(j+1)*.04;g.drawImage(snap,360-360*sc+28*x,480-480*sc,720*sc,960*sc)}g.globalAlpha=1;
 }
 g.restore();g.save();g.translate(W/2,H/2);g.scale(k,k);g.translate(-360,-480);
 brand(r);if(p.studio.subtitles&&s.captions!==false)tools.caption((p.captions||[]).findIndex(([a,b])=>i>=a&&i<b));g.restore()
}
function Smoothing(a){return a*a*(3-2*a)}


