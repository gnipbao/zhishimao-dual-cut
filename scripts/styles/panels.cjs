'use strict';
const {sin,cos,PI,abs,max}=Math;
const {frame,projectCard,smoother,smooth,flip}=require('./projection.cjs');
const C=['#e77857','#35ac92','#5e9de5','#a16fdf','#ffc66b'];
const pad=(v)=>String(v).padStart(2,'0');
function panels(o){
 const {g,t,d,u,deck,tools,shot:s,time,ease,S,clamp,alpha,local,lerp,zoom,p}=o;
 const {box,circle,line,label,fit,place,chip,sheet,gradient,base,panel,depth,ink,accent,mint}=tools;
 const title=s.title||'',clock=u,subject=s.subject||s.label||deck[0]?.label||'主画面';
 const use=(j)=>deck[j%deck.length],tile=(a,k,x,y,w,h,r=5)=>fit(a,use(k).im,x,y,w,h,r,'fill',.5,.255);
 const rows=s.lines?.length?s.lines:deck.map(x=>x.label).slice(0,3);
 function timeline(a,w,h,light=false,progress=clock,build=1,header=true){
  const k=w/640,fg=light?ink:'#efeef3';a.save();a.scale(k,h/354);
  if(header)panel(a,640,354,!light,'时间线   /   '+(s.name||'Timeline'));
  if(!light&&header)box(a,0,44,640,270,'#1c1a23');
  let sx=100;const bands=[110,184,256];
  for(let j=0;j<9;j++){
   let x=101+j*61;
   line(a,x,80,x,325,light?'#918da517':'#a9a5b514',1.15);
   label(a,pad(j)+'s',x+1,72,12,light?'#685d70':'#b3abba','mono')
  }
  for(let j=0;j<3;j++){
   let y=bands[j]-10;label(a,['字幕','视频','音频'][j],51,y+32,19,fg);
   box(a,sx,y,490,56,light?'#eeeaf055':'#34313d77',6);
   if(!j&&build>.56){box(a,sx+24,y,226*ease((build-.56)/.22),55,light?'#ffe4d8':'#aa5033',6);
    if(build>.67)label(a,'T   '+subject,sx+34,y+34,19,light?'#a64129':'#fff','bold','left',193)}
   if(j===1){
    for(let m=0;m<3;m++){
      const x=sx+155*m,z=ease((build-m*.17)/.13);
      if(z<=0)continue;
      a.save();a.beginPath();a.rect(x,y,150*z,58);a.clip();
      box(a,x,y,151,57,light?'#d5eeeb':'#5fceac',5);
      if(!light){tile(a,m,x+1,y+2,149,53,5);box(a,x+1,y+2,148,23,'#0a1627aa',4)}
      label(a,use(m).label,x+7,y+(light?33:20),light?16:15,light?'#225b55':'#fff','bold','left',133);
      a.restore()
    }
   }
   if(j===2&&build>.71){
    const end=484*ease((build-.71)/.26);box(a,sx,y,end,55,light?'#dfe5fb':'#335ba0',5);
    for(let m=2;m<end-3;m+=3){let amp=(.15+.85*Math.abs(sin(m*4.2)*sin(m*.061)))*21;line(a,sx+m,y+28-amp,sx+m,y+28+amp,light?'#95a5dc':'#8bbef6',1.65)}
    if(build>.82)label(a,s.musicLabel||'BGM.wav',sx+12,y+20,14,light?'#314482':'#fff','mono','left',155)
   }
  }
  const x=sx+clamp(progress)*480;line(a,x,73,x,322,'#f29578',2.3);box(a,x-10,60,20,16,'#fe997a',7);
  a.restore()
 }
 function timelineSheet(light=false,progress=clock,build=1,header=true){
  return sheet('track',640,354,a=>timeline(a,640,354,light,progress,build,header))
 }
 function codeSheet(light=false,xml=false,reveal=1,hl=0,short=false){
  const n=short?205:388;
  const lines=s.code||[
    'from cut import *','t = Track("字幕")','t.at(0.5, sub("'+subject+'"))',
    'v = Track("视频")',
    'v.clip("'+use(0).label+'.mp4", 2.3)',
    'v.clip("'+use(1).label+'.mp4", 1.9)',
    'v.clip("'+use(2).label+'.mp4", 2.0)',
    'a = Track("音乐")','a.fade_in("'+(s.musicLabel||'BGM.wav')+'", 0.5)',
    'render("'+(s.name||'final')+'.mp4", [t,v,a])'];
  const arr=xml?['<timeline>','  <track name="字幕">','     <text start="0.5">'+subject+'</text>','  </track>','  <track name="视频">',...deck.slice(0,3).map(k=>'     <clip src="'+k.label+'.mp4" />'),'  </track>','</timeline>']:lines;
  return sheet('code'+xml+light+short,576,n,a=>{
   panel(a,576,n,!light,(s.codeName||'timeline')+(xml?'.xml':'.py'));
   if(light){box(a,493,9,63,24,'#9591a1',6);label(a,'TXT',523,26,15,'#fff','mono')}
   let visible=0;
   for(let j=0;j<(short?4:10);j++){
     const row=arr[j]||'',y=76+j*31.2,source=String(row).slice(0,Math.ceil(clamp(reveal*(short?4:10)-j)*row.length));
     if(!source)continue;visible=j;
     label(a,pad(j+1),32,y,15,light?'#9a96a5':'#817d90','mono','right');
     const index=[2,4,5,6,8].indexOf(j),shade=index<0?'':C[index===0?0:index===4?2:1];
     if(shade&&hl>index){box(a,48,y-20,Math.min(469,source.length*12),26,shade+'39',4)}
     let x=54;
     const parts=source.match(/"[^"]*"|[\d.]+|[a-z_]+|[\u4e00-\u9fa5]+|./gi)||[];
     for(let part of parts){
       const pal=part.startsWith('"')?1:/^(\d|\.)/.test(part)?2:/^(from|Track|import|render|timeline|track|clip|text)$/.test(part)?3:0;
       let c=light?['#352d49','#b13f32','#215899','#8135a0'][pal]:['#eeedf8','#ffbf94','#80e0c6','#bba0ed'][pal];
       a.font='19px "mono","body"';let width=a.measureText(part).width;
       if(x+width>562)break;label(a,part,x,y,19,c,'mono','left',Math.max(3,width+.25));x+=width;
     }
     if(reveal<.999&&j===Math.floor(reveal*(short?4:10)))box(a,x+2,y-18,2,21,accent);
   }
  })
 }
 const at=o.scene.shots.indexOf(s),prev=o.scene.shots[at-1],next=o.scene.shots[at+1];
 function paired(hit,tag){
  const f=(o.i-hit)*30/o.F;
  const q=timelineSheet(false,.84),r=codeSheet(false,false,clamp((f-4)/25));
  chip(tag||'剪辑时间线',360,104,1,'✦','#be8ac3',26);
  flip(o,q,r,i=>smoother(.5+(i-hit)*30/o.F/14.7),
    {x:360,y:419,w:660,h:402,tilt:.003,drift:22,thickness:6,focal:1200,shutter:abs(f)<.51?.085:.41,samples:5})
 }
 function code(){
  base();let q=prev?.kind==='timeline'&&prev.flip!==false&&s.flip!==false;
  if(q&&t<.32)return paired(s.start,prev.badge);
  if(q){
    chip(prev.badge||'剪辑时间线',360,104,1-S((t-d+.14)/.15),'✦','#be8ac3',26);
    place(codeSheet(false,false,clamp((t*30-4)/25)),360,419,660,402,0,0,0,1);return
  }
  let a=ease(t/.33),exit=s.exit==='pair'&&next?.kind!=='stack'?ease((t-d+.38)/.38):0;
  place(codeSheet(false,false,clamp(.07+t/1.04)),360-105*exit,438-95*exit,638-173*exit,434-115*exit,-.12*(1-a)-.075*exit,.36*(1-a),0,1)
 }
 function link(){return require('./links.cjs').show(o)}
 function stack(){
  base();const f=u*288;
  // Collapse one code card, bring in the second with delayed swing; refocus on the question.
  const q=s.question?S((f-62)/9)*(1-S((f-96)/8)):0;
  const hull=F=>{
    const a=smoother(F/11),h=smoother((F-116)/17);
    return {x:lerp(360,228,a*(1-h)),y:419-101*a-79*h,w:660-240*a+35*h,h:402-124*a+24*h,
      yaw:.17*sin(PI*a),roll:-.092*a*(1-h),pitch:.065*sin(PI*a),thickness:4}
  };
  const nest=F=>{
    const a=smoother((F-23)/18),h=smoother((F-116)/17);
    return {x:lerp(943-457*a,360,h),y:599-50*a+31*h,w:421+36*h,h:275+27*h,yaw:-.75*(1-a),pitch:.12*(1-a),roll:(.305-.212*a)*(1-h)+.041*sin(PI*2*a),thickness:4}
  };
  const light=S((f-192)/12),scale=f>195?S((f-219)/17):0;
  const A=codeSheet(false,false,1),B=codeSheet(false,true,clamp((f-37)/23));
  const kc=288/(s.end-s.start);
  const make=(x,p)=>projectCard(o,x,null,dt=>p(f+dt*kc),{samples:4,shutter:.49});
  local(()=>{
    if(q>.02)g.filter='blur('+q*7+'px)';
    if(!light||light<1){make(A,hull);if(f>=22)make(B,nest)}
    if(light){
     const fg=codeSheet(true,false,1),bg=codeSheet(true,true,1);
     g.save();g.beginPath();g.rect(0,0,720,960*light);g.clip();base();
     place(fg,360,239+9*scale,455+14*scale,302+9*scale);place(bg,360,580+5*scale,457,302);
     if(scale){
      for(let j=0;j<6;j++){let a=S((f-226-j*4)/6);if(a)alpha(a*.20,()=>box(g,184+((j*6)%4)*42,149+j*24,43+(j*17)%129,19,'#f48c6e',3))}
     }
     g.restore()
    }
  });
  alpha(q,()=>local(()=>{g.translate(360,436);g.rotate(-.1*(1-q));g.scale(q,q);depth(g,18,5);label(g,'?',0,113,298,accent,'cond','center',370,-.065)}))
 }
 function timelineScene(){
  base();const q=next?.kind==='code'&&s.flip!==false&&next.flip!==false;
  if(q&&(s.end-o.i)*30/o.F<=8)return paired(s.end,s.badge);
  chip(s.badge||'剪辑时间线',360,104,ease((t+.05)/.28),'✦','#be8ac3',26);
  const screen=timelineSheet(false,.84*clamp((t+.12)/max(.46,d-.38)));
  if(t>1.72)place(screen,360,419,660,402,0,0,0,1);
  else projectCard(o,screen,null,dt=>{
    const w=1-ease((t+dt/o.F)/1.72),j=1-ease((t+dt/o.F)/.34);
    return {x:360+73*w,y:419+161*w+353*j,w:660+376*w,h:402+220*w,roll:-.087*w,pitch:-.275*w,thickness:5}
  },{samples:4,shutter:.44})
 }
 function monitor(){return require('./nle.cjs').show(o)}
 function gallery(){return require('./ingest.cjs')(o).grid()}
 function assemble(){return require('./ingest.cjs')(o).assemble()}
 function exportFile(){
  if(prev?.kind==='assemble')return require('./ingest.cjs')(o).finish();
  base();let v=ease(t/.45),b=ease((u-.49)/.21);place(timelineSheet(true,Math.min(1,.78+u),1,false),360,267-457*b,615,333,0,0,0,0);
  if(b<1){let img=sheet('terminal',584,126,a=>{panel(a,584,126,true,'终端  /  render');
   label(a,('› ffmpeg -i %04d.png  '+(s.name||'final')+'.mp4').slice(0,Math.floor(v*43)),24,92,23,'#9aead8','mono','left',537)});
   place(img,360,563-399*b,584,126,-.02)}
  for(let j=0;j<6;j++){let im=sheet('exp',168,96,a=>tile(a,j,0,0,168,96,6));let q=ease((v-j*.105)*2.7);place(im,lerp(78+j*112,360,b),lerp(728-60*q,444,b),102*(1-b),58*(1-b),-.18*(1-q))}
  if(b>0)local(()=>{g.translate(360,447);g.scale(b,b);g.rotate((1-b)*.34);g.save();depth(g,37,22);box(g,-119,-152,238,304,'#ffffff',25);g.restore();
  box(g,20,-152,99,79,'#e0daff',17);circle(g,0,-13,62,accent);g.fillStyle='white';g.beginPath();g.moveTo(-14,-41);g.lineTo(28,-13);g.lineTo(-14,14);g.fill();
  label(g,(s.name||'final')+'.mp4',0,109,30,ink,'mono','center',212)})
 }
 return {monitor,timelineScene,code,stack,link,gallery,assemble,exportFile,timelineSheet,codeSheet}
}
module.exports=panels;




