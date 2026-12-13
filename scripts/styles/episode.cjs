'use strict';
const {PI,sin,cos,abs,min,max,sqrt,floor,ceil,round}=Math,TAU=2*PI;
const {cat}=require('./kitten.cjs');
const {projectCard,frame,interpolate:clock,clamp,ease,smooth,smoother,mix}=require('./projection.cjs');
const {arc,trace,edge,cable}=require('./links.cjs');
const white='#fcfaf4',ink='#1a1923',dark='#101420',red='#d12b2b',tomato='#f16e56',grey='#797786',fog='#eae7e2',yellow='#ffdc6a',sea='#64e6d4',lilac='#b2aefd',blue='#6893de',cloud='#b6b7c6';
const pop=t=>t<=0?0:t>=1?1:1+2.38*(t-1)**3+1.38*(t-1)**2;
const pad=(k,z=2)=>String(k).padStart(z,'0');
const ss=n=>pad(floor(n/1800))+':'+pad(floor(n/30)%60)+':'+pad(n%30);
module.exports=async function episode(r,core){
 const {i,F,N,p,g,local,alpha,scene,tools:T,shot:s,time,t,d,u,deck}=r;
 const {box:B,line:L,label:text,circle:C,panel,fit,place,depth,base,chip,sheet,gradient}=T;
 const f=i-s.start,span=s.end-s.start,marks=s.cues||[],Z=s.title||'',D=s.label||'',labels=s.lines||[];
 const S=(at,n=10)=>smooth((i-at)/n),E=(at,n=10)=>ease((i-at)/n),P=(at,n=11)=>pop((i-at)/n);
 const end=(n=12)=>smooth(1-(span-f)/n);
 const Lbl=(a,str,x,y,z=28,col=ink,font='bold',align='center',w=582)=>text(a,str,x,y,z,col,font,align,w);
 const put=(str,x,y,z=28,col=ink,font='bold',align='center',w=582,sl=0)=>text(g,str,x,y,z,col,font,align,w,sl);
 const mono=(str,x,y,z=20,col=grey,align='center',w=576)=>put(str,x,y,z,col,'mono',align,w);
 function at(x,y,k,angle,fn){if(k>.0001)local(()=>{g.translate(x,y);g.scale(k,k);g.rotate(angle);fn()})}
 function page(color='white'){
  if(color==='ink'){
   base('night');
   let bg=g.createRadialGradient(312,351,12,370,430,691);bg.addColorStop(0,'#282942');bg.addColorStop(.72,'#131420');bg.addColorStop(1,'#0a0d17');B(g,-48,-226,850,1560,bg);
  }else base();
  for(let x=25;x<710;x+=36)for(let y=22;y<946;y+=36)C(g,x,y,.91,color==='ink'?'#d7d8ff15':'#57497118')
 }
 function punch(str,x,y,z,col=ink,v=1,w=605,a=0){
   at(x,y+z*.5*(1-v),v,a,()=>text(g,str,0,.344*z,z,col,'bold','center',w,.073,.94))
 }
 function badge(a,txt,x,y,W,H=44,c=ink,bg=white,z=22,font='bold',rad=H*.46){
  B(a,x-W*.5,y-H*.5,W,H,bg,rad);
  Lbl(a,txt,x,y+z*.34,z,c,font,'center',W-14)
 }
 function linecap(k,str,dark=false,wide=false){
   const open=E(s.start-3,13),v=1-end(9);
   alpha(open*v,()=>{let n=String(k),x=wide?98:113;
     B(g,x-36,85+24*(1-open),61,42,dark?yellow:red,13);mono(n,x-5,114+24*(1-open),23,dark?ink:white);
     put(str,x+38,124+24*(1-open),46,dark?white:ink,'bold','left',471,.057)
   })
 }
 function turn(q,fn,options={}){projectCard(r,q,options.back||null,fn,{shadow:.72,shutter:scene.shutter??.48,samples:5,...options})}
 function hint(str,where=736,col=ink){if(str)put(str,360,where,27,col,'bold','center',559)}
 function arrow(a,x,y,X,Y,c=ink,w=3,b=11){
  L(a,x,y,X,Y,c,w);let h=Math.atan2(Y-y,X-x);
  for(let j of [-1,1])L(a,X,Y,X-b*cos(h+j*.57),Y-b*sin(h+j*.57),c,w)
 }
 function curve(pts,col,z,v=1){trace(g,arc(pts),col,z,clamp(v))}
 function symbolCheck(a,x,y,col,z=1){
   L(a,x-10*z,y,x-2*z,y+8*z,col,4*z);L(a,x-2*z,y+8*z,x+11*z,y-9*z,col,4*z)
 }
 function cursor(x,y,u=1,c=red){
  at(x,y,u,-.23,()=>{g.save();depth(g,7,3,1,'#1413274a');g.beginPath();[[0,0],[4,45],[14,34],[24,51],[33,45],[26,29],[43,26]].forEach(([a,b],j)=>j?g.lineTo(a,b):g.moveTo(a,b));g.closePath();g.lineWidth=4;g.fillStyle=c;g.strokeStyle=white;g.stroke();g.fill();g.restore()})
 }
 function photo(a,j,x,y,w,h,R=0,fx=.5,fy=null){const q=deck[j%deck.length];fit(a,q.im,x,y,w,h,R,'fill',fx,fy??q.fy??.48)}
 function wave(a,x,y,w,h,col,lo,hi,n=104){
   let samples=p.mouth||[];
   for(let j=0;j<n;j++){
    let a0=floor(mix(lo,hi,j/n)),b=max(a0+1,floor(mix(lo,hi,(j+1)/n))),peak=.04;
    for(let k=a0;k<b;k++)peak=max(peak,samples[k]||0);
    let height=max(2.2,peak*h);B(a,x+j*w/n,y-height/2,w/n*.66,height,col,1)
   }
 }
 function ghostGrid(x,y,w,h,col,cols,rows){
   for(let j=0;j<=cols;j++)L(g,x+j*w/cols,y,x+j*w/cols,y+h,col,1);
   for(let j=0;j<=rows;j++)L(g,x,y+j*h/rows,x+w,y+j*h/rows,col,1);
 }
 function mouth(at=i){return .61*(p.mouth?.[at]||0)+.23*(p.mouth?.[at-1]||0)+.16*(p.mouth?.[at+1]||0)}
 function speaker(opt={}){
   let arm=opt.action??s.action??'rest';
   let shot={...s,action:arm,hand:opt.hand||s.hand||'left',at:opt.hit??s.at,until:opt.until??s.until};
   if(opt.lift!=null)shot.forcedLift=opt.lift;
   const state={...r,shot};
   local(()=>{
    if(opt.y)g.translate(0,opt.y);
    if(opt.z){g.translate(360,489);g.scale(opt.z,opt.z);g.translate(-360,-489)}
    cat(state,{t:opt.clock??time,wide:opt.wide??s.wide??false,scale:opt.scale??s.zoom??1,energy:opt.energy??mouth(),
     turn:opt.turn??(.052*sin(time*1.31)),angle:opt.tilt??.043*sin(time*2.71),behind:opt.behind,xOff:opt.x||0})
   })
 }
 function still(title,w,h,img,theme=dark){
    return sheet(title,w,h,a=>{B(a,0,0,w,h,theme,12);photo(a,img,6,6,w-12,h-12,9)})
 }
 function filmstrip(a,x,y,w,h,start=0,count=6){
    B(a,x,y,w,h,ink,5);
    for(let m=0;m<count;m++)photo(a,m+start,x+4+(w-8)*m/count,y+12,(w-8)/count-2,h-24,2);
    for(let l=0;l<floor(w/16);l++)for(let sy of [y+4,y+h-8])B(a,x+8+l*16,sy,8,4,'#eeeaf4',1.4)
 }
 function tagHost(str,sub,accent=yellow){
   let b=P(s.start-3,14)*(1-end());
   at(360,151,b,-.048,()=>{g.save();depth(g,20,7,0,'#11162b55');
    text(g,str,0,5,66,white,'bold','center',564,.06);g.restore();
    if(sub)badge(g,sub,0,62,min(500,max(170,sub.length*25+58)),46,ink,accent,25)
   })
 }
 function opener(){
    // A and B share identical voice samples, rig time and play position. Only the reveal moves.
    const good=s.version==='B',elapsed=i-s.ref,q=elapsed/30,spoken=s.ref+98;
    const cue=spoken-(good?0:15),past=i>=cue;
    const comp=clamp(elapsed/126);
    const arm=pop((elapsed-12)/12);
    speaker({clock:1.97+q,energy:mouth(9+Math.max(0,elapsed)),hit:s.ref+28,until:s.ref+91,action:'point',scale:.926,turn:.057*sin(q*1.29),tilt:.045*cos(q*2.33),y:26});
    local(()=>{
     // Airy counters over the host, with exactly one of twenty audience pips filled on cue.
     const enter=ease((elapsed+12)/18);
     const sceneX=360+9*sin(q*1.73);
     let mat=sheet('audience',568,204,a=>{
      B(a,0,0,568,204,'#faf8f1',20);
      B(a,0,0,568,45,'#e9e6e4',14);B(a,0,29,568,16,'#e9e6e4');
      C(a,24,23,6,good?'#278b75':red);Lbl(a,good?'B   /   调整后':'A   /   调整前',43,31,20,ink,'bold','left',211);
      Lbl(a,'示例数字',544,30,17,'#605969','body','right',178);
      if(elapsed<27){const intro=1-smooth((elapsed-21)/6);a.save();a.globalAlpha=intro;T.label(a,'谁先说出了答案？',281,143,56,ink,'bold','center',488,.048);a.restore();return}
      Lbl(a,'8 亿',103,134,81,ink,'bold','center',168);Lbl(a,'使用人数',101,175,22,grey);
      L(a,205,70,205,179,'#d3d0cd',2);
      const show=smooth((elapsed-43)/12);
      for(let j=0;j<20;j++){
       const hot=past&&j===0,k=clamp((elapsed+6-2.24*j)/10),x=242+(j%5)*23,y=80+floor(j/5)*25;
       C(a,x,y,(hot?9.8:7.42)*k,hot?red:'#aba9ae');
      }
      a.save();a.globalAlpha=show;Lbl(a,'付费占比',449,175,22,grey);
      if(past){
       a.save();a.translate(450,105);
       const k=1+.063*sin(PI*clamp((i-cue)/6));a.scale(k,k);
       Lbl(a,'5%',0,32,86,red,'bold','center',168);a.restore()
      }else {Lbl(a,'?',449,134,75,ink,'bold','center',162);L(a,393,147,506,147,'#c8c3c4',2)}
      a.restore();
     },1.8);
     turn(mat,dt=>{let v=ease((elapsed+dt+14)/19);return {x:sceneX,y:179-23*(1-v),roll:-.033+.018*sin(q*1.6),yaw:.24*(1-v),pitch:-.28*(1-v),w:573+12*(1-v),h:206+14*(1-v),thickness:3.2}},{shadow:.66});
    });
    at(360,751,1,0,()=>{
     B(g,-246,-39,492,75,'#171829ed',12);
     mono(good?'B':'A',-216,9,26,good?sea:yellow);
     wave(g,-187,-1,402,46,'#8a92ad',s.ref,s.ref+126,84);
     let x=-187+402*comp;L(g,x,-27,x,26,yellow,3.3);C(g,x,-27,5.3,yellow);
    })
 }
 function revealError(){
   const stop=S(140,9),rew=S(244,35);
   page();let begin=E(s.start,12);
   const frameBox=sheet('early-view',541,347,a=>{
    B(a,0,0,541,347,'#202031',18);photo(a,0,8,9,525,329,11,.50,.485);
    B(a,24,23,91,37,'#201f2add',8);C(a,42,41,5.3,'#ff8976');Lbl(a,'暂停',78,49,18,white);
    B(a,358,24,159,88,white,15);Lbl(a,'5%',438,91,66,red,'bold','center',134)
   });
   let q=S(162,27);
   turn(frameBox,dt=>({x:360+21*q,y:354+144*(1-begin)+25*rew,w:552+199*(1-begin)+27*q,h:354+129*(1-begin)+18*q,roll:-.041+.075*rew,yaw:-.18*rew,pitch:.032})); 
   if(i<239){
     punch(i<168?'等一下':'答案先到了',340,119,64,ink,P(138,9),530,-.043);
     const x=532,y=229;
     let v=E(171,16);
     if(v>0)for(let j=0;j<48*v;j++){let theta=TAU*j/48;const X=m=>x+102*cos(theta+m),Y=m=>y+65*sin(theta+m)-6*cos(theta+m);L(g,X(0),Y(0),X(.137),Y(.137),red,5)}
   }else{
     punch('倒回去',327,117,65,red,P(235,10),440,-.04);
     local(()=>{g.translate(500,106);for(let j=0;j<2;j++){g.beginPath();g.moveTo(j*26,0);g.lineTo(j*26+24,-20);g.lineTo(j*26+24,20);g.closePath();g.fillStyle=red;g.fill()}})
   }
   const x0=109,W=501;
   B(g,75,585,570,182,ink,22);mono('F 092',168,631,20,'#f9a290');mono('F 107',552,631,20,sea);
   wave(g,x0,697,W,49,'#7c85ab',86,114,86);
   for(let j=0;j<=28;j++)L(g,x0+W*j/28,653,x0+W*j/28,j%5?661:668,'#9893a7',1);
   const a=x0+6*W/28,b=x0+21*W/28;
   L(g,a,639,a,731,'#ff876e',3);L(g,b,639,b,731,sea,3);
   if(i>171&&i<245){let st=E(171,11);arrow(g,a+8,672,a+8+(b-a-17)*st,672,'#ff9e76',3);badge(g,'提前',357,627,119,44,white,red,24)}
   if(rew){let X=mix(b,x0,rew);L(g,X,636,X,733,white,4);C(g,X,640,6,white)}
 }
 function change(){
  page();
  const ui=E(s.start-1,13),hit=491;
  punch('同一句话',360,134,65,ink,ui,538,-.043);
  const track=sheet('same-wave',598,389,a=>{
    panel(a,598,389,true,'A   ×   B     /     同一条声音',45);
    const X=133,Y=123,W=422;
    for(let j=0;j<2;j++){
     let y=Y+175*j;Lbl(a,j?'B':'A',56,y+9,50,j?sea:'#f7a091','mono');Lbl(a,j?'调整后':'调整前',59,y+45,20,white);
     B(a,X-7,y-43,W+19,99,'#373848',9);
     wave(a,X,y+8,W,75,'#a1a7ce',67,133,102);
     let h=j?S(451,43):0,pos=X+W*(25+h*15)/66;
     L(a,pos,y-47,pos,y+59,j?sea:'#ff9372',3);
     badge(a,'5%',pos,y-45,71,39,ink,j?sea:'#ff9372',23);
     L(a,X+W*40/66,y-23,X+W*40/66,y+58,'#f7f1d9',1.5)
    }
   });
   turn(track,dt=>({x:360,y:430+61*(1-ui),w:606,h:394,roll:-.015*sin(4*u),pitch:-.19*(1-ui),yaw:.21*(1-ui)}));
   at(360,714,P(487,12),-.024,()=>{T.label(g,'+ 0.5',-71,31,86,red,'cond','center',238,.083);Lbl(g,'秒',55,24,44,ink);Lbl(g,'15 帧',156,22,34,grey)});
 }

 function team(){
   const r0=S(581,36),sw=S(642,12),active=clamp((f+4)/105);
   speaker({wide:false,action:'both',hit:651,until:672,y:34,scale:.94,turn:.14*sin(PI*2*active),tilt:-.081+.15*sw});
   at(360,148,P(568,14),-.048,()=>{
    g.save();depth(g,22,12,3,'#090d275d');
    put('双工剪辑',0,13,84,white,'bold','center',573,.067);g.restore();
    let split=r0*122;
    if(r0>0)alpha(r0,()=>{badge(g,'编排',-92-.25*split,81,169,56,ink,white,30);badge(g,'复核',92+.25*split,81,169,56,ink,yellow,30);if(r0>.83)put('×',0,95,46,white,'latin')})
   });
 }
 function jobs(){
   page();
   const cue=[682,752,831],iJob=i<752?0:i<831?1:2;
   const vals=[['Gemini 4','反重力  /  Antigravity','看素材，出分镜'],['Cutting Room','Renoise','粗剪与排轨'],['Codex CLI','独立二审','查时间，改代码']];
   let intro=E(s.start-5,17),out=end(17);
   punch('两个助手，分开验收',352,119,53,ink,intro,590,-.018);
   const coords=[[297,275],[414,488],[294,693]];
   for(let j=1;j<3;j++){
     let [x,y]=coords[j-1],[X,Y]=coords[j],a=E(cue[j]-20,21);
     if(a)curve([[x+(j===1?161:-165),y],[j===1?670:55,y+41],[j===1?634:66,Y-71],[X+(j===1?130:-126),Y]],red,4,a)
   }
   for(let j=0;j<3;j++){
    let [x,y]=coords[j],v=E(cue[j]-7,19),live=j===iJob;
    if(v<=0)continue;
    let gl=live?yellow:'#dedce4';
    const q=sheet('team'+j,452,162,a=>{
      B(a,0,0,452,162,live?ink:white,15);
      Lbl(a,vals[j][1],28,38,18,live?gl:grey,'bold','left',278);
      Lbl(a,vals[j][0],26,94,j===1?40:48,live?white:ink,'bold','left',287);
      Lbl(a,vals[j][2],28,134,22,live?white:ink,'bold','left',280);
      let k=live?gl:red;
      B(a,324,25,104,112,live?'#30303f':'#edeaf0',12);
      if(j===0){
        a.save();a.translate(376,81);a.rotate(.18*sin(3*time));
        a.beginPath();a.moveTo(0,-36);for(let z=0;z<4;z++){let t=z*PI/2-PI/2;a.quadraticCurveTo(9*cos(t+PI/4),9*sin(t+PI/4),cos(t+PI/2)*36,sin(t+PI/2)*36)}a.fillStyle=k;a.fill();a.restore()
      }else if(j===1){
        for(let l=0;l<3;l++){B(a,339,53+l*20,75,13,'#858694',3);B(a,341+[12,0,13][l],53+l*20,[46,34,56][l],13,k,3)}
        let x=346+62*(.5+.5*sin(time*2.65));L(a,x,43,x,119,live?white:ink,2)
      }else{
       C(a,371,75,24,k,4);L(a,389,93,404,111,k,5);symbolCheck(a,371,75,k,.91)
      }
    });
    let o=(1-v),dir=j===1?1:-1;
    turn(q,dt=>{let w=1-ease((i+dt-cue[j]+7)/19);return{x:x+dir*(w*676+out*466),y:y+(j-1)*out*366+55*w,w:458+28*live,h:161+11*live,yaw:dir*(.7*w+.09),roll:dir*(-.041-.24*w)+sin(time*2+j)*.008,pitch:-.1*w,thickness:3}},{shadow:.84})
   }
 }
 function metadata(){
  page();const rows=[['01','素材','口播主轨.mp4'],['02','区间','3.0 s   →   11.4 s'],['03','位置','V1     /     00:00'],['04','效果','BGM         −20 dB']];
  const cues=[1076,1113,1140,1160];
  const q=sheet('paper-data',590,518,a=>{
   panel(a,590,518,true,'PLAN.JSON    /    时间线示意',55);
   for(let j=0;j<4;j++){
    const y=78+106*j,uid=E(cues[j]-6,14),live=i>=cues[j]&&i<(cues[j+1]??1192);
    B(a,23,y,543,88,live?'#373949':'#242532',9);
    Lbl(a,rows[j][0],48,y+54,19,live?yellow:cloud,'mono','left',45);
    Lbl(a,rows[j][1],111,y+57,27,live?white:cloud,'bold','left',86);
    if(uid>0){a.save();a.globalAlpha=uid;Lbl(a,rows[j][2],542+(1-uid)*36,y+57,26,live?yellow:white,'mono','right',313);a.restore()}
    else{for(let n=0;n<3;n++)C(a,468+n*15,y+44,4,'#9899b6')}
    if(live)B(a,24,y+18,6,52,yellow,3)
   }
  });
  const enter=E(s.start-7,18),o=end(10);
  punch('一块素材，四个决定',354,116,54,ink,enter,592,-.031);
  turn(q,dt=>{let a=1-ease((f+4+dt)/16);return{x:360+184*a,y:462+365*a-222*o,w:607+139*a,h:533+126*a,roll:-.026+.082*a,yaw:-.44*a+.08*o,pitch:.858*a-.32*o,thickness:5}});
  for(let j=0;j<4;j++)if(i>=cues[j]&&i<(cues[j+1]??s.end))cursor(553,356+j*107,P(cues[j]-3,10)*.86)
 }
 function engine(){
  page();const c=E(1363,12),ramp=S(1394,51),fill=S(1420,50);
  linecap('01','指令怎样变成视频');
  const code=sheet('mini-assembly',521,195,a=>{
    panel(a,521,195,true,'分镜指令  /  示意');
    ['track   =  画面','overlay =  字幕','audio   =  音乐'].forEach((q,j)=> {
     let z=clamp((i-1362-j*5)/10);
     Lbl(a,q.slice(0,Math.ceil(z*q.length)),39,81+41*j,25,[white,peach(),sea][j],'mono','left',466)
    })
  });
  turn(code,dt=>({x:355,y:317+131*(1-c)-85*fill,w:526-82*fill,h:196-30*fill,roll:-.022+.214*(1-c),pitch:-.37*(1-c)+.05*fill,thickness:4}));
  const pathY=482+49*(1-ramp);
  for(let j=0;j<5;j++){
    const a=E(1393+j*6,17);if(!a)continue;
    const q=still('engine'+j,176,106,j);
    const x=104+j*127;
    turn(q,dt=>{let p=ease((i+dt-1393-j*6)/17);return{x:mix(425,x,p),y:mix(293,pathY,p)-83*sin(PI*p),w:118*p,h:72*p,roll:(2-j)*.16*(1-p),yaw:(p-1)*1.54,thickness:2.5}},{shadow:.55});
  }
  if(fill>0){
   const v=sheet('movie-stripe',603,151,a=>{
     filmstrip(a,0,0,603,94,0,6);B(a,0,102,603,46,'#285b62',6);wave(a,6,125,591,36,sea,s.start,s.end,171);
     L(a,5+fill*590,0,5+fill*590,149,yellow,3)
   });
   turn(v,dt=>({x:360,y:662+303*(1-fill),w:608,h:149,pitch:-.16,roll:-.035*(1-fill)}))
  }
 }
 function peach(){return '#f8a582'}
 function trouble(){
   const q=(t*.8),jolt=.12*S(1616,9)+.126*S(1633,8)+.077*S(1650,7);
   speaker({action:'palm',hand:'right',hit:1687,until:1763,z:1+jolt*(1-S(1672,13)),turn:.06*sin(2.5*t),tilt:-.13*sin(t*3)});
   if(i<1673){tagHost(i<1620?'剪得有网感？':'又推近？',i<1620?'模糊指令':'反例  /  连续推近',yellow)}
   const captions=['爆款','绝了','必看','震撼'],xs=[126,521,156,590],ys=[188,169,292,330];
   for(let n=0;n<4;n++){
    let v=P(1667+n*7,9)*(1-S(1723+n,7));
    at(xs[n],ys[n],v,[-.2,.12,-.14,.196][n],()=>{
      g.save();depth(g,6,4,0,'#1208117d');B(g,-101,-41,202,82,['#fa517b','#3384d9','#ebbd40','#7345e6'][n],15);
      put(captions[n],0,19,54,n===2?ink:white,n===1?'song':'bold','center',174,n===3?.18:0);g.restore()
    })
   }
   if(i>=1711){
    const v=E(1712,30),w=S(1762,17);
    const q=sheet('wrong-card',416,169,a=>{
     B(a,0,0,416,169,white,12);Lbl(a,'卡片挡脸',208,107,65,red);
     for(let n of [-1,1])L(a,57,84+n*46,358,84-n*46,red,7)
    });
    turn(q,dt=>({x:360+660*(1-v)-741*w,y:439+42*v+153*w,w:441,h:176,yaw:.69*(1-v)+1.14*w,roll:-.083+.23*(1-v)-.21*w,thickness:4}));
    badge(g,'反例',360,143,136,52,white,red,27)
   }
 }
 function layers(){
  page();
  const ids=['素材','节奏','字幕','信息图','声音','视觉风格'],cues=[1858,1879,1895,1913,1931,1964];
  const cards=[];
  for(let j=0;j<6;j++){
    const highlight=i>cues[j]-1&&i<(cues[j+1]||s.end);
    let img=sheet('style-stack'+j,521,99,a=>{
      B(a,0,0,521,99,j===5?red:ink,13);
      Lbl(a,pad(j,2),31,60,21,highlight?yellow:cloud,'mono','left',58);
      Lbl(a,ids[j],93,65,34,white,'bold','left',167);
      if(!j)filmstrip(a,261,16,237,67,0,4);
      else if(j===1){for(let m=0;m<18;m++){let h=11+27*abs(sin(m*1.317));B(a,270+m*12,50-h/2,5,h,m===9?yellow:cloud,3)}let x=271+207*(.5+.5*sin(3.1*t));L(a,x,18,x,81,yellow,3)}
      else if(j===2){Lbl(a,'只 亮 一 个 词',383,60,28,white);L(a,437,71,467,71,yellow,4)}
      else if(j===3){for(let n=0;n<8;n++){let h=12+n*6;B(a,277+n*26,80-h,19,h,n===7?yellow:cloud,3)}}
      else if(j===4)wave(a,265,48,231,51,yellow,1858,2018,57);
      else {B(a,238,27,251,42,'#fff8f1',7);B(a,389,27,73,42,ink);B(a,463,27,26,42,'#df907e',5)}
    });
    cards.push(img)
  }
  let v=S(1965,23),intro=E(1781,14),exit=end(18);
  punch(i<1966?'高级网感的六层':'风格先定下来',350,115,57,ink,intro*(1-exit),591,-.025);
  for(let j=0;j<6;j++){
   let a=S(cues[j]-10,14),active=S(cues[j]-6,13)*(1-S((cues[j+1]||s.end)-4,8));
   const h=1-smoother((f-j*3+5)/29);
   const model=dt=>{
    let f0=i+dt,fall=1-smoother((f0-s.start-j*3.5+4)/28),jY=715-j*95;
    let release=smoother((f0-cues[j]+11)/14),z=1-release;
    const k=((j%2)?-1:1);
    return {x:359-79*z*k+590*k*fall+784*k*exit+31*active,
      y:mix(656-j*54,jY,release)-116*fall-24*active,
      w:452+49*release+63*active,h:89+6*active,
      roll:-.028+k*.04*z+.15*fall*k,pitch:-1.00*z-.11*release-.23*fall,yaw:k*(.104*z+.58*fall),thickness:4}
   }
   let pose=model(0);
   if(abs(pose.x-360)<625)turn(cards[j],model,{shadow:.46,samples:3,shutter:.28});
  }
 }
 function typography(){
  page();
  const first=(i<2078);
  let v=E(s.start-1,14),w=S(2074,9);
  const h=sheet('type-guide',582,368,a=>{
    B(a,0,0,582,368,white,18);
    Lbl(a,'Aa',46,146,133,ink,'bold','left',220);
    Lbl(a,'01',526,146,120,red,'mono','right',221);
    L(a,39,184,545,184,'#c9c6c2',2);
    Lbl(a,'中文正文',46,234,32,ink,'bold','left',226);Lbl(a,'代码与数字',526,234,32,ink,'bold','right',221);
    Lbl(a,'苹方',46,303,35,grey,'body','left');Lbl(a,'Menlo',526,303,31,grey,'mono','right')
  });
  const b=sheet('one-word',582,368,a=>{
    B(a,0,0,582,368,ink,18);Lbl(a,'一句话',291,112,53,white);
    Lbl(a,'只强调',164,222,66,white);Lbl(a,'一个词',396,222,67,i>=2110?yellow:white);
    L(a,293,254,293+209*E(2108,10),254,yellow,7)
  });
  const mv=dt=>({x:360,y:447+47*(1-v),w:585,h:367,yaw:PI*smoother((i+dt-2069)/17),roll:.032*sin(t*3),thickness:5});
  punch(first?'最多两种字体':'每句只强调一处',360,148,60,ink,v,593,-.037);
  turn(h,mv,{back:b,samples:6,shadow:.64});
  hint(first?'统一字体和数字样式':'其余文字留在原位',729,grey)
 }
 function music(){
   page('ink');linecap('02','声音设计',true);
   const x=105,W=509,y=458;
   const q=S(2155,19);
   put('人声',106,268,38,white,'bold','left');mono('VOICE',606,267,20,cloud,'right');
   wave(g,x,351,W,108,white,2140,2250,102);
   put('配乐',106,517,38,white,'bold','left');mono('BGM',606,517,20,yellow,'right');
   for(let l=0;l<103;l++){let a=sin(l*1.173),h=(.18+.82*abs(a*cos(l*.17)))*96*(1-.83*q);B(g,x+l*4.94,608-h*.5,3.4,h,yellow,2)}
   L(g,102,y,618,y,'#9196ba51',1.65);
   let X=108+500*u;L(g,X,288,X,681,'#ffe39ca6',2);C(g,X,284,6,yellow);
   if(q)at(360,726,q,0,()=>badge(g,'人声优先  /  音乐闪避',0,0,406,53,ink,yellow,24))
 }

 function hooks(){
   page();linecap('03','九帽的六种开场');
   const typ=['两相对撞','破除误解','以小见大','价签翻面','填空揭晓','单据放大'];
   const focus=S(2350,19),wipe=end(11);
   for(let j of [0,1,2,3,5,4]){
    const shadow=1-E(2286+j*3.6,15),left=j%2===0;
    const x=left?204:512,y=263+184*floor(j/2);
    let item=sheet('stamp'+j,272,162,a=>{
     const active=j===4&&focus>.35,bc=active?red:white,fg=active?white:ink;
     B(a,0,0,272,162,bc,18);Lbl(a,typ[j],136,139,28,fg);
     Lbl(a,'0'+(j+1),22,32,17,active?white:grey,'mono','left');
     if(j===0){
      for(let k of [-1,1]){let p=136+k*(24+20*shadow);C(a,p,61,31,k<0?red:ink)}
      L(a,135,24,121,65,white,5);L(a,121,65,142,59,white,5);L(a,142,59,127,97,white,5)
     }
     if(j===1){Lbl(a,'？',145,90,75,ink);L(a,91,94,185,30,red,8)}
     if(j===2){
      const m=E(2309,28);
      for(let k=0;k<3;k++)C(a,135,61,9+15*k*m,k===0?red:ink,k===0?0:2.4);
     }
     if(j===3){
      a.save();a.translate(136,62);a.rotate(-.177);B(a,-49,-31,99,63,ink,8);C(a,-36,0,4,white);Lbl(a,'¥',9,18,48,white);
      L(a,49,0,74,-6,red,4);a.restore()
     }
     if(j===4){
      L(a,85,90,187,90,active?white:red,5);
      Lbl(a,'?',136,78,64,active?white:ink,'mono')
     }
     if(j===5){
      B(a,100,21,64,75,'#e1dee7',3);for(let k=0;k<5;k++)L(a,109,34+k*12,157,34+k*12,ink,2);
      C(a,156,69,20,red,5);L(a,168,83,182,97,red,6)
     }
    });
    const pos=dt=>{
      const v=1-ease((i+dt-2286-j*3.6)/15),hi=smoother((i+dt-2350)/19),n=(left?-1:1);
      const h=j===4?hi:0;
      let w=279+137*h,xx=mix(x,360,h),yy=mix(y,454,h);
      return {x:xx+n*(369*v+(j===4?0:hi*631)),y:yy+76*v+289*wipe,w,h:w*.592,roll:n*(.23*v+.026)-.023*h,pitch:-.51*v-.43*wipe,yaw:n*.69*v,thickness:3}
    };
    let live=pos(0);if(live.x<-200||live.x>920)continue;
    turn(item,pos,{shadow:.57,samples:4})
   }
   if(focus>.3)alpha(focus*(1-wipe),()=>hint('让观众先猜，等到重音再揭晓',711,ink))
 }
 function twobeat(){
  page('ink');linecap('03','动作与答案分开',true);
  const v=E(s.start,10),gate=2514,spin=S(2435,15);
  // Two pre-roll frames contain only a guide. The number is gated separately.
  const row=(x,y,n,w,word,label,c,when)=>{
   const m=E(when-6,14);if(!m)return;
   local(()=>{
    g.translate(x,y+49*(1-m));g.globalAlpha=m;
    mono(label,0,-124,20,c);
    if(!word){
     B(g,-w/2,-72,w,161,'#ffffff08',15);
     let grow=S(2405+n*5,14);
     g.save();g.setLineDash(n===0?[9,8]:[]);edge(g,-w/2,-72,w,161,c,2.7+grow*2.2,15);g.restore();
     let pos=1+sin(PI*grow)*5;
     for(let d of [-1,1])for(let e of [-1,1])C(g,w*d/2,9+e*80,4+pos,c)
    }else{
     B(g,-w/2,-72,w,161,yellow,14);
     Lbl(g,'5%',0,37,77,ink,'bold','center',162)
    }
    mono(n===2?'K':n===1?'K − 1':'K − 2',0,137,24,c);
   })
  };
  row(146,388,0,158,false,'外框出发',cloud,2399);
  row(360,388,1,158,false,'答案隐藏',white,2427);
  let live=i>=gate;
  row(574,388,2,158,live,live?'同步亮出':'等待重音',yellow,2459);
  let h=clock([[2393,0],[2428,1],[2472,1],[gate,2]],i);
  const X=146+h*214;
  B(g,71,587,580,153,'#262839',17);
  wave(g,94,677,530,67,'#8b91ac',2452,2535,114);
  L(g,X,604,X,717,yellow,3);C(g,X,605,6,yellow);
  if(live){for(let n=0;n<10;n++){
   let k=S(gate,11),phi=TAU*n/10;alpha(1-k,()=>L(g,574+cos(phi)*(90+k*25),400+sin(phi)*(91+k*20),574+cos(phi)*(109+k*37),400+sin(phi)*(109+k*25),yellow,4))
  }}
  put('位移到九成，对准关键词',350,202,29,cloud,'bold','center',508);
  if(i>=2424&&i<2513)put('30 fps    ·    2 帧 ≈ 67 毫秒',350,786,20,cloud,'mono')
 }
 function dotline(){
  page();linecap('03','大师的连续讲解动画');
  let intro=E(s.start-5,21),go=S(2602,34),split=S(2645,23),squash=S(2705,38);
  const x=mix(358,125,go),y=420-71*split+75*squash;
  const right=mix(358,592,go);
  local(()=>{
   if(i<2602){g.save();g.globalAlpha=.7*(1-S(2586,20));C(g,358,420,87+23*sin(t*3),red,2.1);C(g,358,420,128+37*sin(t*3),red,1.1);g.restore()}
   L(g,x,y,right,y,ink,6);
   const words=['看片','剪辑','复核'];
   for(let j of [0,2,1]){
    let xx=mix(x,right,j/2),m=S(2646+j*6,22),v=P(2659+j*7,13);
    if((j===1&&!split)||j===2&&go===0)continue;
    let rad=(j===0?48*intro:35*go)*(1-.74*go)*(1-m)+m*54;
    if(i<2600&&j===0)rad*=1+.12*sin(time*3.63);
    C(g,xx,y,rad,j===1?ink:red);
    if(m>.57){at(xx,y,v,0,()=>mono('0'+(j+1),0,13,39,white));
      if(v)at(xx,y+125,v,-.04,()=>put(words[j],0,15,39,ink))
    }
    if(v)alpha(v,()=>{L(g,xx-40,y+170,xx+40,y+170,j===1?ink:red,4)})
   }
   if(go>.02)for(let j=0;j<2;j++){
     let m=clamp((i-2658-j*17)/17);if(m>0&&m<1){let k=mix(125+j*233,358+j*233,ease(m));C(g,k,y,9,white);C(g,k,y,6.2,red)}
   }
  });
  at(360,711,1-end(10),-.025,()=>badge(g,i<2602?'同一个点':i<2646?'变成一条线':'再拆成三个步骤',0,0,322,63,white,ink,32))
 }
 function folder(){
  page();
  linecap('04',i<2904?'新建剪辑项目':'把 Skill 放进项目');
  const u=E(2761,15),sw=S(2885,23),place=S(2951,18);
  const rows=['口播.mp4','录屏.mp4','配乐.wav'];
  const q=sheet('finder',595,492,a=>{
   panel(a,595,492,false,'PROJECT   /   双工剪辑',53);
   Lbl(a,'剪辑项目',85,102,28,ink,'bold','left',440);
   B(a,35,77,35,25,'#edb76a',4);B(a,35,72,23,15,'#edb76a',4);
   if(sw<.5)a.save();
   if(sw<.5){
    a.globalAlpha=1-2*sw;
    L(a,53,122,53,405,'#b6b4c1',2);
    for(let j=0;j<3;j++){
      const y=175+108*j,a1=E([2825,2848,2861][j],16);
      L(a,53,y,78,y,'#b6b4c1',2);B(a,85,y-42,474,85,'#eeedf3',11);
      if(a1<=0)continue;
      a.save();a.translate((1-a1)*474,0);a.globalAlpha*=a1;
      if(j<2)photo(a,j===0?0:3,100,y-33,111,65,6);else{B(a,100,y-33,111,65,'#242436',7);wave(a,106,y,98,51,sea,2030,2210,25)}
      Lbl(a,rows[j],230,y+8,26,ink,'bold','left',242);
      C(a,518,y,16,'#373942');symbolCheck(a,518,y,white,.77);a.restore();
    }
    if(i<2825)for(let [k,v] of ['口播','录屏','音乐'].entries())Lbl(a,'＋  '+v,117,184+108*k,24,grey,'bold','left');
    a.restore()
   }
   if(sw>=.5){
    a.save();a.globalAlpha=(sw-.5)*2;
    const tree=['.agents/','skills/','zhishimao-dual-cut/','SKILL.md'];
    for(let j=0;j<4;j++){
     let in0=E(2885+j*9,12),x=80+34*j,y=160+69*j;
     if(!in0)continue;
     if(j<3){L(a,x-27,y-33,x-27,y+1,grey,2);L(a,x-27,y,x-7,y,grey,2)}
     if(j===2)B(a,x-2,y-27,390,51,'#fbded6',7);
     if(j===3){L(a,x-27,y-36,x-27,y+1,grey,2);L(a,x-27,y,x-7,y,grey,2)}
     Lbl(a,tree[j],x+10+55*(1-in0),y+10,j===2?25:27,j===2?red:ink,'mono','left',385);
     if(j===3&&place){C(a,462,y,17,ink);symbolCheck(a,462,y,white,.84)}
    }
    Lbl(a,'└  scripts/dual_cut.py',178,429,22,ink,'mono','left',340);Lbl(a,'一个包，含知识猫动效',296,478,21,grey);a.restore()
   }
  });
  turn(q,dt=>{let v=1-ease((i+dt-2765)/28),o=end(11);return{x:353-42*v,y:424+378*v-442*o,w:615+90*v,h:509+55*v,roll:-.018*v-.022*sin(PI*sw),pitch:-.68*v-.25*o,yaw:.12*v+.23*sin(PI*sw),thickness:5}},{shadow:.8});
  if(i>2888)cursor(596-25*place,391+55*place,E(2889,12)*(1-end(12))*.89);
  if(i<2900)hint('口播、录屏、音乐',748,ink);else mono('.agents/skills/zhishimao-dual-cut/',360,743,24,ink,'center',592)
 }
 function keepDrop(){
    page();linecap('04','先看删留表');
    const data=[['两遍相同','挑完整的一遍','剪'],['说错后更正','核对最后原意','听'],['揭晓之前','保留卖关子的停顿','留']];
    const call=E(3080,14),dim=E(3281,14),open=E(3356,13);
    const panel0=sheet('edl-mark',593,442,a=>{
     panel(a,593,442,true,'Gemini 4   /   分镜示例',53);
     Lbl(a,'原声',34,104,22,cloud,'bold','left');Lbl(a,'处理',232,104,22,cloud,'bold','left');Lbl(a,'决定',530,104,22,cloud);
     L(a,31,125,562,125,'#61637a',1.8);
     for(let j=0;j<3;j++){
      let q=E([3143,3180,3219][j],11),y=179+j*92;
      Lbl(a,data[j][0],31,y+8,26,j===2?yellow:white,'bold','left',164);
      if(q>0){
       a.save();a.globalAlpha=q;Lbl(a,data[j][1],229+36*(1-q),y+10,24,white,'bold','left',224);
       badge(a,data[j][2],524,y,55,55,ink,[tomato,cloud,sea][j],29,'bold',11);a.restore();
      }else{for(let n=0;n<3;n++)C(a,238+n*13,y,3.41,'#888ea3')}
      L(a,29,y+42,562,y+42,'#4a4c65',1.2);
     }
    });
    const code=sheet('wordMark',593,442,a=>{
      panel(a,593,442,false,'storyboard.json    /    落点',53);
      Lbl(a,'重音词',35,131,27,grey,'bold','left');Lbl(a,'“百分之五”',551,132,34,ink,'bold','right',302);
      Lbl(a,'hit_frame',37,220,26,grey,'mono','left');Lbl(a,'395',550,224,53,red,'mono','right');
      Lbl(a,'lead_frames',37,303,26,grey,'mono','left');Lbl(a,'0',550,307,45,ink,'mono','right');
      for(let y of [158,246,333])L(a,39,y,554,y,'#e0dde1',2);
      Lbl(a,'悬念词和数字同一帧出现',296,398,24,ink)
    });
    turn(panel0,dt=>({x:360,y:403+153*(1-call),w:596,h:442,roll:-.031*(1-call)+sin(PI*dim)*.083,yaw:PI*smoother((i+dt-3274)/19),pitch:-.33*(1-call),thickness:5}),{back:code,shadow:.81});
    at(360,724,.85+.15*open,-.019,()=>badge(g,open>.35?'确认后再用积分':'先审分镜，再动手',0,0,383,67,open>.35?white:ink,open>.35?red:white,30))
 }

 function buildTask(){
   page();linecap('04','把分镜交给剪辑室');
   mono('dual_cut.py prepare',360,184,25,ink,'center',565);
   const a=S(3476,43),v=E(s.start-5,19),o=end(12),hot=E(3536,15);
   const titles=['storyboard.json','style-card.md'];
   const renderPhoto=(j,txt)=>{
     const q=sheet('dispatch'+j,269,245,b=>{
      B(b,0,0,269,245,j?white:ink,13);
      Lbl(b,txt,17,37,21,j?ink:white,'mono','left',229);L(b,17,54,244,54,j?'#b2b2bd':'#4e5067',2);
      if(!j){for(let n=0;n<3;n++){
        photo(b,n,16,68+55*n,82,45,4);Lbl(b,['开头','图层','字幕'][n],118,98+n*55,21,white,'bold','left',92);Lbl(b,'0'+(n+1),238,97+n*55,17,yellow,'mono','right')
      }}else{
       Lbl(b,'Aa',20,132,70,ink,'bold','left');Lbl(b,'01',236,131,52,red,'mono','right');
       for(let n=0;n<3;n++){let x=[21,151,216][n],w=[130,65,21][n];B(b,x,155,w,21,[fog,ink,red][n],1)}
       Lbl(b,'60    /    30    /    10',131,211,17,grey,'mono')
      }
     });
     return q
   };
   const plane=j=>dt=>{
     const s=j===0?-1:1,enter=ease((i+dt-3411-14*j)/20),f=smoother((i+dt-3478)/39);
     return{x:360+s*(148+404*(1-enter))*(1-f),y:345+215*f-112*sin(PI*f)+61*(1-enter),w:264+22*f,h:246-66*f,roll:s*.079*(1-f)+sin(PI*f)*s*.256,pitch:-.66*f,yaw:s*.54*(1-enter)+s*.95*f,thickness:3}
   };
   const px=360,py=619-251*a;
   for(let j=0;j<2;j++){
    let p=plane(j)(0);
    if(a<.85)alpha(1-S(3494,16),()=>{let u=E(3441+j*15,17);if(u)cable(g,[p.x,p.y+114],[px+(j?70:-70),py-73],j?red:'#6f68af',u,{size:1.02})})
    if(a<1)alpha(1-S(3494,20),()=>turn(renderPhoto(j,titles[j]),plane(j),{samples:4}))
   }
   const pack=sheet('compiled',558,260,b=>{
    B(b,0,0,558,260,ink,17);
    Lbl(b,'cutting-room-brief.txt',278,59,30,white,'mono','center',508);
    L(b,42,88,515,88,'#474757',1.5);
    if(a<.35){
      Lbl(b,'剪辑任务单',279,188,51,yellow);
    }else{
      const txt=['画面      口播 + 录屏','声音      保留主讲原声','交付      干净主轨 + 剪后字幕'];
      for(let j=0;j<3;j++){
       let part=ease((i-3490-8*j)/11);
       C(b,46,119+j*46,5,yellow);
       Lbl(b,txt[j].slice(0,Math.ceil(txt[j].length*part)),66,129+j*46,24,white,'bold','left',462)
      }
    }
   });
   const spanX=446+119*a;
   turn(pack,dt=>({x:360,y:py+42*(1-v)-52*o,w:spanX,h:spanX*260/558,roll:.015*(1-a)+.1*o,yaw:.09*(1-a)+.36*o,pitch:-.11*(1-a),thickness:4}));
   if(hot)alpha(1-o,()=>at(360,645,hot,-.02,()=>{
     put('Renoise',0,-24,66,ink,'bold');put('Cutting Room',0,39,48,red,'bold');
     T.label(g,'本片只生成任务单，画面在本地合成',0,96,23,ink)
   }))
 }
 function instruction(){
   page('ink');linecap('04','Renoise Cutting Room',true);
   const words=['删掉口误','保留揭晓前的停顿','讲到操作就切录屏','原声接着走','另存一版'];
   const start=[3620,3648,3696,3744,3780],colors=[tomato,yellow,sea,white,yellow];
   const begin=E(3582,13),go=S(3696,29),slant=E(3776,17);
   put('粗剪任务单示例   /   本片在本地合成',91,191,24,cloud,'bold','left',557);
   for(let j=0;j<5;j++){
    const v=E(start[j]-3,13),lit=(i>=start[j]-2&&i<=(start[j+1]||3805)),y0=267+j*54;
    if(v<=0)continue;
    alpha(v,()=>{C(g,111,y0-8,6,lit?yellow:'#9394ad');put(words[j],141+63*(1-v),y0,lit?39:33,lit?colors[j]:white,'bold','left',464,.038)});
   }
   const panel0=sheet('roll-in',602,231,a=>{
    B(a,0,0,602,231,'#292b40',16);
    Lbl(a,'回片后用  dual_cut.py receive',32,35,19,cloud,'body','left',410);
    Lbl(a,'新版本',552,35,17,slant?yellow:cloud,'body','right');
    const x=95,y=63,H=69,W=470,cut=349-135*go;
    Lbl(a,'画面',45,105,22,white);Lbl(a,'人声',45,183,22,white);
    B(a,x,y,W,H,'#434761',4);
    for(let j=0;j<7;j++)photo(a,[0,0,0,0,0,0,0][j],x+j*W/7,y,W/7-1,H,2,.51,.45);
    if(i>3626&&i<3663){
      const p=1-S(3633,17);B(a,278-41*p,y,p*82,H,red,4);if(p>.36)Lbl(a,'重说',275,y+42,20,white)
    }
    if(go>0){
     const A=409-(409-cut)*go;
     B(a,A,y,568-A,H,'#eae4d7',3);
     for(let n=0;n<3;n++)photo(a,9+n,A+n*(568-A)/3+1,y+1,(568-A)/3-2,H-2,3,.49,.51);
     if(go>.5)badge(a,'录屏',A+48,y+H/2,79,38,ink,white,20);
    }
    B(a,x,y+78,W,59,'#235858',6);
    wave(a,x+4,y+107,W-8,45,sea,3621,3798,139);
    const caret=102+454*clamp((i-3618)/175);
    L(a,caret,y-10,caret,y+152,yellow,3);C(a,caret,y-10,6,yellow)
   });
   turn(panel0,dt=>({x:360,y:647+300*(1-begin),w:605,h:232,yaw:-.2*(1-begin),pitch:-.42*(1-begin),roll:-.02*(1-go),thickness:3}),{shadow:.6})
 }
 function qa(){
  page();
  const head=E(3813,12),last=E(3991,16);
  linecap('04','本地初检');
  mono('local_qc.py',350,214,40,ink);
  const cols=['推近','字幕','数字'],desc=['跨切点？','越安全区？','有来源？'],arr=[3885,3913,3936];
  let panel0=sheet('issues',570,438,a=>{
    panel(a,570,438,false,'时间线检查  /  PROJECT');
    for(let n=0;n<3;n++){
     let yy=123+103*n,st=E(arr[n]-7,15);
     B(a,29,yy-42,512,81,st>.5?'#f4ded9':'#eeecf1',8);
     Lbl(a,pad(n+1),56,yy+8,23,grey,'mono','left',68);
     Lbl(a,cols[n],116,yy+11,32,ink,'bold','left',138);
     if(st) {Lbl(a,desc[n],481+32*(1-st),yy+9,27,red,'bold','right',239);
      C(a,511,yy,13,red);Lbl(a,'!',511,yy+7,19,white)}
     else{for(let j=0;j<3;j++)C(a,441+j*17,yy,4,'#9c94ab')}
    }
    Lbl(a,'结构检查  ·  画面仍需复看',286,410,20,grey);
  });
  const q=sheet('levels',570,438,a=>{
    panel(a,570,438,true,'FFprobe   /   EBU R128');
    Lbl(a,'交付目标',40,98,25,cloud,'bold','left');
    Lbl(a,'−14 ± 2',34,210,82,yellow,'mono','left',357);
    Lbl(a,'LUFS',511,207,38,white,'mono','right');
    for(let j=0;j<2;j++){
      let amount=.54+.15*abs(sin(time*3+j))+.08*abs(sin(time*8.1));
      for(let x=0;x<56;x++)B(a,42+x*8.66,251+29*j,6.5,20,x>56*amount?'#38394a':x<36?sea:yellow,1)
    }
    Lbl(a,'真峰值上限',42,380,24,cloud,'bold','left');Lbl(a,'−1.0 dBTP',528,381,30,white,'mono','right')
  });
  turn(panel0,dt=>{let v=smoother((i+dt-3976)/20);return{x:360,y:483+132*(1-head),w:590,h:450,roll:-.059*sin(PI*v),yaw:PI*v,pitch:.2*(1-head),thickness:6}},{back:q,shadow:.8});
  hint(i<3986?'查剪点，也查信息':'小音量听一遍句尾',763,grey)
 }
 function audit(){
  page('ink');const q=E(4072,20),go=S(4130,21);
  at(360,130,q,-.021,()=>{
   put('Gemini 4',-156,16,44,white,'bold','center',259);
   arrow(g,-26,1,46,1,yellow,3.6);
   put('Codex',174,15,48,yellow,'bold','center',228)
  });
  const names=['storyboard.json','qc_report.json','plan.json'];
  let A=sheet('audit-cli',581,334,a=>{
    panel(a,581,334,true,'Codex 复核示例   /   只取所需字段');
    Lbl(a,'dual_cut.py run … --review audit',36,106,26,sea,'mono','left',512);
    for(let j=0;j<3;j++){
     let v=E([4168,4191,4215][j]-8,14);
     Lbl(a,['分镜表','初检报告','动效参数'][j],41,168+j*61,22,white,'bold','left',138);
     if(v){Lbl(a,names[j].slice(0,Math.ceil(v*names[j].length)),205,169+j*61,23,yellow,'mono','left',335)}
     else{for(let k=0;k<3;k++)C(a,216+k*15,160+j*61,3.65,cloud)}
    }
  });
  const p0=E(4222,26);
  turn(A,dt=>({x:360,y:440-101*go+182*(1-q),w:591,h:341,roll:.126*(1-q)-.029*(1-go),pitch:.5*(1-q),yaw:-.28*(1-q),thickness:5}),{shadow:.67});
  if(go){
   const r0=smoother((i-4141)/27);
   curve([[360,508],[360,545],[353,545],[353,589]],yellow,3,r0);
   at(353,622,go,0,()=>{B(g,-260,-45,520,89,white,15);put('复核取自这三份文件',0,11,30,ink);if(p0)at(211,-2,p0,0,()=>{arrow(g,-11,0,11,0,red,3.5)})})
  }
  if(i>4196)alpha(p0,()=>put('复核意见 → 定点修正 → 重新检查',360,745,24,cloud))
 }
 function fix(){
   page();const q=E(4272,16),acc=E(4321,12),show=E(4377,15),endV=end(10);
   linecap('04','把问题定位到帧');
   const q0=sheet('fix-report',588,293,a=>{
    panel(a,588,293,true,'local_qc.py     /     片头对照测试');
    Lbl(a,'SUSPENSE_SPOILER',31,113,32,'#ff9b84','mono','left',517);
    Lbl(a,'答案在起音前已经出现',31,164,31,white,'bold','left',520);
    B(a,30,195,531,73,'#353549',9);
    Lbl(a,'lead_frames',52,241,27,cloud,'mono','left');
    if(acc) Lbl(a,'15',show>.5?388:514,244,42,'#ff9879','mono','right');
    if(show>.45){arrow(a,410,230,466,230,white,3);Lbl(a,'0',516,244,42,sea,'mono','right')}
   });
   turn(q0,dt=>({x:360,y:362-216*(1-q),w:603,h:300,roll:.03*endV,pitch:.13*(1-q),yaw:-.16*endV,thickness:3}));
   if(acc){
    at(213,628,acc,0,()=>{B(g,-130,-72,260,144,'#fae4de',16);put('反例',0,-25,23,ink);mono('1 ERROR',0,36,39,red)});
   }
   if(show){
    at(506,627,show,0,()=>{B(g,-130,-72,260,144,ink,16);put('调整后',0,-25,23,white);mono('0 ERROR',0,36,39,sea)});
   }
   hint('只核对这一个悬念词',772,grey);
 }
 function calc(){
  page();linecap('04','为什么早了半秒？');
  const q=E(s.start-2,16),result=i>=4566;
  const z=sheet('frame-ruler',586,290,a=>{
    panel(a,586,290,true,'片头   /   局部时间');
    const x=46,w=493,y=106;
    for(let n=0;n<=30;n++){
      let X=x+w*n/30;L(a,X,y,X,y+(n%5===0?24:11),n<15?tomato:cloud,2);
      if(n%5===0)Lbl(a,String(85+n),X,y-15,17,white,'mono')
    }
    wave(a,x,193,w,76,cloud,85,115,75);
    let p=mix(107,92,S(4512,32));
    for(const [v,col] of [[107,sea],[p,tomato]]){
      const X=x+w*(v-85)/30;L(a,X,101,X,247,col,3);C(a,X,145,7,col)
    }
    Lbl(a,'数字',159,272,18,tomato);Lbl(a,'起音',408,272,18,sea)
  });
  turn(z,dt=>({x:360,y:367+164*(1-q),w:611,h:302,roll:-.025,thickness:3}));
  if(i>=4483)at(357,637,.89+.11*E(4483,9),0,()=>{
   mono('30',-201,19,74,ink);
   if(i>=4518){mono('×',-110,19,60,grey);mono('0.5',-14,19,64,ink)}
   if(i>=4543){mono('=',83,23,61,grey);mono(result?'15':'?',199,23,81,red)}
   put('帧 / 秒',-201,81,23,grey);
   if(i>=4518)put('秒',-13,81,24,grey);
   if(result)put('帧',200,81,27,red)
  });
 }
 function framegate(){
  page('ink');linecap('04','逐帧验收',true);
  const now=i>=4717,idx=now?395:Math.min(394,Math.round(386+8*S(4607,34)));
  const shot=sheet('gate-replay',568,368,a=>{
    panel(a,568,368,false,'REPLAY    /    调整后');
    Lbl(a,'真正付钱的，只有',284,123,35,ink);
    Lbl(a,now?'5%':'?',282,267,135,now?red:ink);
    Lbl(a,'示例数字',282,333,23,grey);
  });
  const lift=E(4595,12);
  turn(shot,dt=>({x:360,y:389+166*(1-lift),w:578,h:375,roll:-.067*(1-lift),yaw:-.47*(1-lift),thickness:3}));
  const x=107,W=500,head=x+W*(idx-386)/11;
  for(let n=0;n<12;n++){let X=x+W*n/11;L(g,X,654,X,670+(n%3===0?13:0),idx===386+n?yellow:grey,2.4)}
  L(g,head,621,head,687,yellow,4);C(g,head,623,6,yellow);mono('F '+pad(idx,4),358,743,34,yellow);
  if(i>4634)put(now?'听见，也看见':'重音前一帧',358,789,27,white)
 }

 function threeChecks(){
  page('ink');
  const v=E(5150,21),h=E(5175,20),a=E(5213,22),b=E(5244,28);
  const order=i<5210?0:i<5243?1:2;
  linecap('05','交片前看三遍',true);
  const p0=sheet('mute',402,404,z=>{
    B(z,0,0,402,404,ink,28);
    photo(z,0,9,9,384,386,22,.50,.44);
    B(z,69,320,266,50,'#111728cf',24);Lbl(z,'字幕能读完吗？',200,353,25,white);
    C(z,348,58,30,white);
    L(z,334,54,334,66,ink,6);L(z,339,57,349,49,ink,4);L(z,349,49,349,69,ink,4);L(z,349,69,339,63,ink,4);L(z,330,43,364,74,red,5)
  });
  const p1=sheet('listen',402,404,z=>{
    B(z,0,0,402,404,'#2d2d43',28);
    Lbl(z,'只听人声',201,91,44,white);
    wave(z,32,193,338,128,yellow,5163,5284,80);
    Lbl(z,'句尾听得清吗？',201,327,27,white)
  });
  const p2=sheet('on-phone',256,466,z=>{
    B(z,0,0,256,466,'#c0bece',36);B(z,3,3,250,460,ink,33);photo(z,4,10,13,236,440,28,.51,.446);
    B(z,81,20,94,19,'#10101a',12);
    for(let l=0;l<4;l++){C(z,219,255+34*l,10,'#fcfbf4e4')}
    B(z,25,365,177,38,'#161522de',10);
    Lbl(z,'右侧留白',114,392,21,yellow);B(z,35,421,115,4,'#f3f3f3cd',2)
  });
  const main=(tx,ty,w,h,phi,j)=>({x:tx,y:ty,w,h,roll:j===0?-.06:j===2?.076:.037,yaw:phi,thickness:3});
  if(b<1)turn(p0,()=>main(355-460*b,418-6*a,397,391,-PI*a,0),{back:p1,shadow:.94});
  if(b>0)turn(p2,()=>main(827-465*b,414,236,434,.82*(1-b),2));
  const seq=['静音看','闭眼听','手机复看'];
  seq.forEach((t,j)=>{let v=E([5167,5203,5237][j],12);
   if(v)at(151+j*207,721,v,0,()=>badge(g,t,0,0,181,68,order===j?ink:white,order===j?yellow:'#27293f',31))
  })
 }
 function checkpoint(){
  speaker({action:'point',hand:'right',hit:5358,until:5390,scale:.94,y:15});
  at(360,145,P(5293,14),-.05,()=>{
    const h=S(5330,12);if(h<1)alpha(1-h,()=>{put('0 ERROR',0,17,72,yellow,'mono');put('机检通过',0,74,28,white)});
    if(h>0)alpha(h,()=>{put('最后一遍',0,0,65,white,'bold');badge(g,'你来判断',0,65,248,52,ink,yellow,27)})
  })
 }
 function oneLine(){
   page();linecap('06','一句话总指令');
   const w=[['先出删留表','Gemini 4'],['粗剪回片，再加动效','Cutting Room'],['导出后独立复核','Codex'],['交前后对照和工程','交付']];
   const cues=[5506,5532,5576,5635],activate=S(5437,16);
   const c=sheet('prompt',591,502,a=>{
     B(a,0,0,591,502,white,22);
     B(a,0,0,591,88,ink,14);B(a,0,68,591,20,ink);
     Lbl(a,'$zhishimao-dual-cut',36,59,30,white,'mono','left',442);
     C(a,534,43,20,'#363843');arrow(a,526,49,542,33,yellow,3,8);
     for(let j=0;j<4;j++){
       let y=145+93*j,v=E(cues[j]-6,14);
       C(a,49,y,18,v>.7?red:'#dedde6');
       if(v>.7)symbolCheck(a,49,y,white,.92);else Lbl(a,String(j+1),49,y+7,20,grey,'mono');
       Lbl(a,w[j][0],88,y+11,29,v>.06?ink:grey,'bold','left',291);
       Lbl(a,w[j][1],558,y+7,19,v>.66?red:grey,'mono','right',163);
       if(j<3)L(a,33,y+46,557,y+46,'#e8e8ef',1.5);
     }
   });
   const lift=E(5414,18),o=end(12);
   turn(c,dt=>({x:356,y:425+264*(1-lift)-394*o,w:596,h:506,pitch:-.46*(1-lift)+.55*o,yaw:.098*(1-lift),roll:-.017,thickness:6}));
   alpha(activate*(1-o),()=>badge(g,'先确认，再用积分',359,738,316,56,white,red,25))
 }
 function exitCat(){
   speaker({action:'wave',hit:5743,until:5780,hand:'left',y:26,scale:.943,tilt:.015*sin(t*2.4)});
   const sub=S(5744,11),sign=E(5705,14);
   at(360,132,sign,-.039,()=>{
     put('知识猫',0,24,92,white,'bold','center',444);
     mono('@GeekCatX',0,80,27,yellow);put('长文与 Skill 见配文',0,124,23,white);
   });
   if(i>5781){
    const e=E(5784,14);alpha(e,()=>at(357,816,e,0,()=>badge(g,'用代码见',0,0,228,59,ink,yellow,32)));
   }
 }


 const methods={opener,revealError,change,team,jobs,metadata,engine,trouble,layers,typography,music ,hooks,twobeat,dotline,folder,keepDrop ,buildTask,instruction,qa,audit,fix,calc,framegate,threeChecks,checkpoint,oneLine,exitCat,ring:()=>require('./duo-orbit.cjs')(r)};
 if(!methods[s.episode])throw Error("Unknown motion "+s.episode);
 return methods[s.episode]()
}
