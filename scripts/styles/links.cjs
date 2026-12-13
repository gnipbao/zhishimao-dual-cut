'use strict';
/* Editable timeline <-> code. Each wire knows the owner rectangle at both ends.
   Never infer a token coordinate from a frame number. Use measured glyph widths and the
   same layout data as the clips. Paths are trimmed along their length in screen space. */
const {clamp,mix,smooth,smoother,ease,interpolate,frame,projectCard}=require('./projection.cjs');
const {min,max,abs,sin,cos,PI,round,hypot}=Math;
const fg='#f6f4f3',ink='#1e2027',mint='#36af96',red='#e57854',blue='#4895dc',gold='#ffd272';
const pale=['#fbdccd','#beeae1','#c9e7fe','#dfe9a5','#efd4f6','#ede4b6'];
const rgba=(c,a)=>c+Math.round(clamp(a)*255).toString(16).padStart(2,'0');
function bezier(p,t){
 const [a,b,c,d]=p,s=1-t;
 return [0,1].map(k=>a[k]*s**3+3*b[k]*t*s*s+3*c[k]*s*t*t+d[k]*t**3)
}
function arc(p,n=64){
 const out=[...Array(n+1)].map((_,i)=>bezier(p,i/n)),length=[0];
 for(let i=1;i<out.length;i++)length.push(length[i-1]+hypot(out[i][0]-out[i-1][0],out[i][1]-out[i-1][1]));
 function at(u){
  let d=clamp(u)*length[n],i=1;while(i<n&&length[i]<d)i++;
  const k=(d-length[i-1])/(length[i]-length[i-1]||1);
  return [mix(out[i-1][0],out[i][0],k),mix(out[i-1][1],out[i][1],k),i]
 }
 return {pts:out,at}
}
function trace(g,p,color,stroke,run=1,from=0){
 if(run<=from)return;
 const a=p.at(from),b=p.at(run);
 g.beginPath();g.moveTo(a[0],a[1]);
 for(let n=a[2];n<b[2];n++)g.lineTo(p.pts[n][0],p.pts[n][1]);
 g.lineTo(b[0],b[1]);g.strokeStyle=color;g.lineWidth=stroke;g.lineCap='round';g.lineJoin='round';g.stroke()
}
function dot(g,x,y,r,c){if(r<.01)return;g.beginPath();g.arc(x,y,r,0,PI*2);g.fillStyle=c;g.fill()}
function edge(g,x,y,w,h,c,t=2,r=6){
 g.save();g.beginPath();g.roundRect(x,y,w,h,r);g.strokeStyle=c;g.lineWidth=t;g.stroke();g.restore()
}
function layout(d1,d2,d3,base,alt,change){
 const xx=95,unit=58.1,wave=465;
 const values=[mix(d1,alt,change),d2,d3];let x=xx;
 let clips=values.map((d,j)=>{let a={id:'v'+j,x:x+1,y:174,w:d*unit-3,h:48,seconds:d};x+=d*unit;return a});
 const subtitle={id:'title',x:xx+.5*unit,y:93,w:unit*3,h:49};
 const audio={id:'audio',x:xx,y:253,w:wave,h:48};
 return {unit,xx,clips,subtitle,audio,items:[subtitle,...clips,audio],values};
}
function timeline(r,a,G,labels,deck,progress,flashes,edit,now){
 const {box:B,label:txt,circle:C,line:L,fit,gradient}=r.tools;
 const {clips,items,values,xx,x0,unit}=G;
 a.save();a.beginPath();a.roundRect(0,0,600,366,17);a.clip();
 B(a,0,0,600,366,gradient(a,0,0,600,366,'#20212a','#12141d'));B(a,0,0,600,42,'#1b1b23');
 for(let n=0;n<3;n++)C(a,20+16*n,21,4.85,['#fd6159','#f6c43b','#60cc76'][n]);
 txt(a,'时间线',82,27,15.5,'#d8d9e4','body','left');
 for(let q=0;q<=8;q++){
   let X=xx+q*unit;
   txt(a,String(q).padStart(2,'0')+'s',X+4,65,12.4,'#b3b3c1','mono','left');
   L(a,X,72,X,335,'#b4b8d815',.95);
   if(q<8)for(let j=0;j<4;j++)L(a,X+j*unit/4,72,X+j*unit/4,76,'#a9a6bd28',.7)
 }
 for(let j=0;j<3;j++){
  const y=88+j*80;
  B(a,91,y,480,58,'#ffffff09',5);
  txt(a,['字幕','视频','音乐'][j],44,y+36,17.25,fg,'bold','center',64)
 }
 for(let j=0;j<5;j++){
  const b=items[j],x=b.x,y=b.y,w=b.w,h=b.h,col=j===0?red:j===4?blue:mint;
  const active=flashes[j],isvideo=j>0&&j<4;
  if(active>0){a.save();a.shadowBlur=18*active;a.shadowColor=rgba(fg,.8*active);B(a,x-2,y-2,w+4,h+4,rgba(fg,.96*active),6);a.restore()}
  if(!j){
   B(a,x,y,w,h,gradient(a,x,y,w,h,'#98452b','#b85032'),6);
   txt(a,'T  '+labels[0],x+10,y+31,19.5,fg,'bold','left',w-19,.055,.92);
  }else if(isvideo){
   a.save();a.beginPath();a.roundRect(x,y,w,h,5);a.clip();
   const asset=deck[(j-1)%deck.length];
   B(a,x,y,w,h,'#24533f');
   const cnt=w<129?2:3;
   for(let n=0;n<cnt;n++){
    let pic=asset.im;
    fit(a,pic,x+w*n/cnt,y,w/cnt+.3,h,0,'fill',.5+.2*(n-1),(asset.fy??.436)+.021*n)
   }
   let shadow=a.createLinearGradient(x,y,x,y+37);shadow.addColorStop(0,'#0a0b10dc');shadow.addColorStop(1,'#0a0b1000');B(a,x,y,w,37,shadow);
   txt(a,labels[j]+'.mp4',x+5,y+16,12.2,fg,'bold','left',w-9);
   a.restore();
   if(j===1&&edit>.01){
     B(a,x+w-3,y,5,h,gold,3);B(a,x+w-5,y+15,10,18,gold,2);
     let text=values[0].toFixed(1)+'s';
     B(a,x+w-49,y+24,43,20,'#181b26da',4);txt(a,text,x+w-27,y+38,13.8,gold,'mono')
   }
  }else{
   B(a,x,y,w,h,gradient(a,x,y,w,h,'#284571','#315d99'),6);
   for(let u=3;u<w-2;u+=1.7){
    const e=3+9*abs(sin(u*.43)+.21*sin(u*4.27))*abs(.86*cos(u*.056)+.20*cos(u*.111))*1.45;
    L(a,x+u,y+29-e,x+u,y+29+e,'#8ab5eb',1.02)
   }
   txt(a,'♪  '+labels[4]+'.wav',x+8,y+16,13.3,fg,'mono','left',285)
  }
  edge(a,x,y,w,h,active>.4?'#fff':col,1.62+active*1.95,5)
 }
 const X=xx+8*unit*progress;
 L(a,X,56,X,340,'#ff926f',1.75);
 B(a,X-8,48,16,10,'#ff9777',3);a.beginPath();a.moveTo(X-7,57);a.lineTo(X+7,57);a.lineTo(X,63);a.fillStyle='#ff9777';a.fill();
 a.restore()
}
function drawCode(r,a,strings,values,phase,hit,gate,flashes){
 const {box:B,label:T,line:L}=r.tools,anchors={};
 a.save();a.beginPath();a.roundRect(0,0,536,330,14);a.clip();B(a,0,0,536,330,'#fffefe');B(a,0,0,536,37,'#f0eef3');
 B(a,33,10,17,17,'#3974b5',3);T(a,'Py',41.5,22,10.8,'#fff','mono');T(a,'timeline.py',58,24.5,14.2,ink,'mono','left');
 B(a,468,8,54,23,'#8a8398',5);T(a,'TXT',495,24,13,'#fff','mono');
 const id=(text,k,c=1)=>({text,k,c}),code=[
   [id('from',null,0),' ',id('cut',null,2),' ',id('import',null,0),' *'],
   ['t = Track("字幕")'],
   ['t.at(0.5).sub("',id(strings[0],'title',0),'", dur=3.0)'],
   ['v = Track("视频")'],
   ['v.clip("',id(strings[1]+'.mp4','v0'),'", dur=',id(values[0].toFixed(1),'duration',5),')'],
   ['v.fade(0.3).clip("',id(strings[2]+'.mp4','v1'),'", dur='+values[1].toFixed(1)+')'],
   ['v.transition(0.3).clip("',id(strings[3]+'.mp4','v2'),'", dur='+values[2].toFixed(1)+')'],
   ['a = Track("音乐")'],
   ['a.vol(0.8).fade_in(0.5).bgm("',id(strings[4]+'.wav','audio',2),'")'],
   ['render("output.mp4", tracks=[t, v, a])']];
 for(let j=0;j<code.length;j++){
  const y=70+j*26.1;T(a,j+1,38,y,14.6,'#9d98ad','mono','right');
  let word=[];
  for(let part of code[j]){
   if(typeof part!=='string'){word.push(part);continue}
   const toks=part.match(/[\u4e00-\u9fff]+|[a-zA-Z_]+|\d+(?:\.\d+)?|\s+|./g)||[];
   for(let l of toks){
    let n=/^\d/.test(l)?2:/^[a-zA-Z_]+/.test(l)?(j+l.charCodeAt(0))%6:3;
    word.push(id(l,null,n))
   }
  }
  a.font='16px '+r.getfont('mono');const widths=word.map(w=>a.measureText(w.text).width);
  let width=widths.reduce((x,y)=>x+y,0),stretch=min(1,(536-65)/width),x=53;
  for(let [k,w] of word.entries()){
   const W=widths[k]*stretch,active=w.k?flashes[['title','v0','v1','v2','audio'].indexOf(w.k)]||0:0;
   const label=w.text,visible=clamp(.02+phase*11-j);
   if(w.k){const rect={x:x-.4,y:y-16,w:W+.7,h:21.7,mid:x+W*.5};anchors[w.k]=rect}
   if(label.trim()&&visible>0){
    let selected=w.k==='duration'?hit:0;
    let normal=gate&&w.k?gate:0;
    B(a,x-.4,y-15,W+1,19.6,selected>.1?gold:normal>.5?(w.c===1?'#b9ebe2':pale[w.c]):pale[w.c]+(w.k||j<2?'ae':'8b'),2.8);
    if(w.k&&(active>0||normal))edge(a,x-.9,y-15.8,W+1.8,21.8,w.c===0?'#d8724a':w.c===1?'#24977b':'#588bcb',normal*1.4+active,3);
    a.save();a.translate(x,y);a.scale(stretch,1);a.textAlign='left';a.fillStyle='#19192c';
    a.fillText(label.slice(0,Math.ceil(label.length*visible)),0,0);
    if(w.k&&(selected>.1||active>.2)){a.fillText(label,.27,0)}
    a.restore()
   }x+=W
  }
 }
 a.restore();
 return anchors
}
function cable(g,A,B,c,progress,style={}){
 const [x,y]=A,[u,v]=B,d=v-y;
 const fall=style.flex||0,head=ease(progress);
 const curve=arc([[x,y],[x+fall*.33,y+d*.45],[u+fall,v-d*.43],[u,v]]);
 const size=style.size||1;
 if(progress<=0)return;
 const dotEnd=curve.at(head);
 g.save();
 trace(g,curve,'#0c101642',5.2*size,head);
 trace(g,curve,c,3.75*size,head);
 if(progress<1.32)trace(g,curve,'#ffffffd2',1.92*size,head,max(0,head-.088));
 const amount=ease(progress*6.2);
 for(let [u,v,scale] of [[x,y,amount],[dotEnd[0],dotEnd[1],min(1,progress*4)]]){
  const r=size*scale;dot(g,u,v,8.27*r,'#12213236');
  dot(g,u,v,7.22*r,'#fffcf9');dot(g,u,v,5.06*r,c)
 }
 if(progress<1.15){
   g.shadowBlur=8;g.shadowColor=c;dot(g,dotEnd[0],dotEnd[1],4.8*size,c);dot(g,dotEnd[0],dotEnd[1],2.1*size,'#ffffff');
 }
 const spill=smooth((progress-.67)*3.8);
 if(spill>0&&spill<1)edge(g,u-9*spill,v-9*spill,18*spill,18*spill,rgba(c,1-spill),2,9)
 if(style.pulse>=0&&style.pulse<1){
   const q=style.pulse;
   trace(g,curve,'#fffbddeb',2*size,1-q,min(1-1.2*q,1-q-.081));let p=curve.at(1-q);
   dot(g,p[0],p[1],3.1*size,'#fffbe5')
 }
 g.restore()
}
function show(r,options={}){
 const {i,F,scene,g,deck,shot:s,tools:T,alpha}=r;
 const {sheet,base,box:B,circle:C,label:txt,line:L,chip}=T;
 const {start=s.start,end=s.end,tag=false}=options;
 const f=(i-start)*237/(end-start),speed=237/(end-start);
 const blend=smoother(f/13),fall=smoother((f-228)/14);
 const cfg=s.wires||{},names=cfg.names||[s.subject||'口播剪辑',...deck.slice(0,3).map((q,j)=>q.label||'片段'+(j+1)),s.musicLabel?.replace(/\.wav$/i,'')||'Theme'];
 while(names.length<5)names.splice(names.length-1,0,'片段'+(names.length-1));
 const a=cfg.lengths||[2.3,1.9,2],target=cfg.changeTo??3.5;
 const hits=cfg.hits||(s.kind==='link'&&s.cues?.length===5?s.cues:null);
 const phases=hits?hits.map(x=>(x-start)*speed):[110,105,115,120,125];
 const moment=cfg.changeAt!=null?(cfg.changeAt-start)*speed:155;
 const anim=smoother((f-moment)/19),inkFlash=smooth((f-moment+13)/6)*(1-smooth((f-moment-23)/26));
 const attention=phases.map((e,j)=>smooth((f-e+35)/3)*(1-smooth((f-e+19)/7)));
 const gate=smooth((f-110)/13);
 const data=layout(...a,0,target,anim);
 const prog=.22+.68*ease(f/136);
 const im=sheet('paired-top',600,366,o=>timeline(r,o,data,names,deck,prog,attention,anim,f),1.88);
 let tokens;
 const code=sheet('paired-bottom',536,330,o=>{tokens=drawCode(r,o,names,data.values,1,inkFlash,gate,attention)},1.94);
 const cameraA=dt=>{
  let t=f+dt*speed,roll=smoother(t/13),drop=1-roll,z=1+.016*smooth((t-155)/25);
  let fly=smoother((t-226)/18);
  return {x:356-217*fly,y:212+(cfg.turn?223:-470)*drop-478*fly,w:600*z+(cfg.turn?65:0)*drop+233*fly,h:366*z+(cfg.turn?79:0)*drop+136*fly,roll:(cfg.turn?-.022*sin(PI*roll):-.046*drop)-.08*fly,yaw:.07*drop-.22*fly,pitch:(cfg.turn?-.18*sin(PI*roll):-.21*drop)-.46*fly,focal:1180,thickness:1.9}
 };
 const cameraB=dt=>{
  let t=f+dt*speed,roll=smoother(t/13),drop=1-roll,z=1+.013*smooth((t-155)/25);
  let fly=smoother((t-226)/18);
  let flip=cfg.turn?smoother((t-48)/28):1;
  return {x:356+237*fly,y:620-210*drop+427*fly,w:536*z+71*drop+300*fly,h:330*z+49*drop+151*fly,roll:.013*drop+.073*fly-.057*sin(PI*flip),yaw:-.065*drop+.30*fly+PI*(flip-1),pitch:.09*drop+.41*fly,thickness:2}
 };
 if(!options.keepBG)base();
 if(tag){alpha(1-smooth(f/9),()=>chip(tag,360,130,1,'',red,29))}
 const draw=(im,cam,back=null)=>projectCard(r,im,back,cam,{shadow:.78,shadowColor:'#29163d4f',shadowBlur:27,shadowY:16,shutter:scene.shutter??.43,samples:5});
 if(cfg.turn&&f<78){
   const back=sheet('tapeContact',536,330,a=>{
     r.tools.panel(a,536,330,true,'媒体池    /    素材',38);
     for(let j=0;j<6;j++){
      let q=deck[j%deck.length];r.tools.fit(a,q.im,14+j%3*172,50+(j/3|0)*137,162,101,4,'fill',.5,q.fy??.5);
      txt(a,q.label,15+j%3*172,171+(j/3|0)*137,14,'#c6c8d8','bold','left',153)
     }
   });
   draw(code,cameraB,back);draw(im,cameraA);
  }else if(f<15||f>225){draw(im,cameraA);draw(code,cameraB)}else{
   // Face-on plates: reuse projected centres & extents for both texture and cable anchors.
   for(let [img,cam] of [[im,cameraA],[code,cameraB]]){
    let k=cam(0);g.save();g.shadowColor='#2b173c4c';g.shadowOffsetY=16;g.shadowBlur=28;g.drawImage(img,k.x-k.w/2,k.y-k.h/2,k.w,k.h);g.restore()
   }
 }
 if(f<Math.min(...phases)-1)return;
 const upper=frame(cameraA(0)),lower=frame(cameraB(0));
 const point=(c,x,y,w,h)=>c.project((x/w-.5)*c.w,(y/h-.5)*c.h,0);
 const links=data.items.map((el,j)=>{
   const pos=tokens[el.id],x=el.x+el.w*(j===4?.88:.5),y=el.y+el.h;
   return {start:point(upper,x,y,600,366),end:point(lower,pos.mid,pos.y-.2,536,330),id:el.id,
    col:j===0?red:j===4?blue:mint,progress:(f-phases[j])/18}
 });
 alpha(1-smooth((f-222)/11),()=>{
  for(let j of [1,0,2,3,4]){
   const q=links[j];
   cable(g,q.start,q.end,q.col,q.progress,{flex:-(j===1?19:j>1&&j<4?36:0)*sin(PI*anim),pulse:(f-moment-3*j)/13,size:cfg.size??1})
  }
  if(inkFlash>.08){
   let d=tokens.duration,p1=point(lower,d.x,d.y,536,330),p2=point(lower,d.x+d.w,d.y+d.h,536,330);
   edge(g,p1[0]-3,p1[1]-2,p2[0]-p1[0]+6,p2[1]-p1[1]+3,rgba(red,inkFlash),1.69,5);
   const v=smooth((f-moment+12)/4)*(1-smooth((f-moment-16)/5));
   if(v>0){
    let x=p2[0]+8,y=p2[1]+1;
    g.save();g.globalAlpha*=v;g.translate(x,y);g.rotate(-.32);g.beginPath();g.moveTo(0,0);g.lineTo(1,28);g.lineTo(9,19);g.lineTo(14,30);g.lineTo(20,27);g.lineTo(14,16);g.lineTo(24,15);g.closePath();g.lineWidth=2.5;g.strokeStyle='#fff';g.stroke();g.fillStyle='#211c31';g.fill();g.restore()
   }
  }
 });
 return {links,clips:data.clips,progress:anim,fields:tokens}
}
module.exports={show,layout,arc,bezier,trace,dot,edge,cable}


