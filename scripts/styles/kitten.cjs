'use strict';
const {engine,pose,pos,segment,I,v,mul}=require('./vox.cjs');
const {cos,sin,PI,min,max,abs}=Math,TAU=PI*2;
const clamp=a=>max(0,min(1,a)),smooth=a=>clamp(a)**2*(3-2*clamp(a)),mix=(a,b,u)=>a+(b-a)*u;
const coal='#1a1c27',knit='#262635',knitHi='#38384b',fur='#747681',snow='#faf6ec',milk='#ebe8e6',shade='#42434f',slate='#585966',pink='#ed9f9c',cyan='#6dfaff';
function head(R,H,t,energy,yaw){
 const {box:B,patch:P,bone}=R;
 // A stepped cheek silhouette, broad white blaze, tabby crown and fully skinned occiput.
 B(H,0,-.3,0,15.5,10.9,9.35,fur,1);
 B(H,0,-.16,0,16.75,9.13,9.37,fur,1);
 B(H,0,.51,.01,17.85,6.33,9.4,fur,1);
 B(H,0,4.45,-.089,15.82,1.87,9.29,milk);
 B(H,0,5.04,.05,13.86,1.59,9.26,milk);
 B(H,0,5.74,.6,11.57,.68,8.09,'#e1dedc');
 for(let a of [-1,1]){
   for(let j=0;j<5;j++){
     const flick=.29*Math.pow(.5+.5*cos(3.58*t+a*.74),15)*sin(t*23);
     let x=a*(6.03+j*(.485+flick*.41)),y=-5.47-j*(.923-.17*abs(flick)),W=4.76-j*.839;
     B(H,x,y,-1.0,W,1.11,4.1-j*.42,[fur,fur,fur,slate,shade][j],1);
     if(j<4)B(H,x-.14*a,y,.8-j*.15,W-.85,1.02,.77,'#baa0ab',1);
     if(j<3)B(H,x-.08*a,y,1.28-j*.15,W-1.63,1.03,.49,j===2?'#e8afae':'#bd8289',1);
   }
   for(let n=0;n<4;n++){
    const x=a*(2.16+n*1.88);
    if(n<3){B(H,x,-5.75,-.72,n===0?1.24:.97,.047,8.80,shade,1);P(H,x,-4.65,-4.704,1.05,2.27,shade)}
    if(n<3)for(let k=0;k<(n===0?4:n===1?3:2);k++){
     P(H,x-a*.24*k,-5.41+.68*k,4.723,n===0?1.01:.84,.704,k===3?slate:shade);
     P(H,x-a*.24*k+a*.55,-5.35+.68*k,4.73,.14,.54,'#666674')
    }
   }
   for(let n=0;n<3;n++){
    B(H,a*8.91,-1.5+n*1.43,-1.83+n*.11,.045,.635,5.23-n*.71,shade,1);
    P(H,a*(7.72-.08*n),-1.65+n*1.31,4.74,2.20+n*.23,.641,n===2?'#5c5f6c':shade)
   }
   for(let n=0;n<4;n++)P(H,a*(2.58+n*.52),-2.99-(n%2)*.18,4.74,.36,.26,'#9695a0');
   for(let j=0;j<4;j++)P(H,a*(2.3+j*1.28),-.52,-4.76,.72,2.69+(j%2)*1.45,j%2?shade:slate)
 }
 for(let j=0;j<9;j++){
  const upper=[-4.39,-2.13,-.22,.84,1.77,2.22,2.59,2.59,2.88][j],lower=[5.8,5.8,5.8,5.8,5.8,5.8,5.8,5.37,3.61][j];
  for(let sign of [-1,1])P(H,sign*(j+.49),.5*(upper+lower),4.795,1.016,lower-upper,j===8?milk:snow)
 }
 for(let a of [-1,1]){
   B(H,a*7.64,3.18,4.65,2.27,1.37,.5,milk,1);
   B(H,a*7.20,3.73,4.62,1.36,.68,.57,milk,1);
   B(H,a*2.18,2.56,4.94,3.16,1.42,.46,snow,1);
   for(let n=0;n<3;n++){let x=5.55+n*.57;P(H,a*x,2.98+(n%2)*.53,5.1,.27,.22,'#b1a5a3')}
   for(let j=0;j<2;j++){
    const y=2.48+j*1.00;
    bone(H,[a*(6.87+j*.42),y,5.07],[a*(10.22+j*.54),y-.49+j*.86,5.36],.14,.18,j?'#dbd9dc':snow,.02);
   }
 }
 // An articulated mouth anchors to the muzzle; the glasses keep their own depth.
 B(H,0,1.56,5.20,1.41,.68,.89,'#282635');B(H,0,1.97,5.22,.70,.39,.76,'#191922');
 P(H,-.255,1.37,5.7,.44,.12,'#aaaab6');
 B(H,0,2.353,5.206,.143,.51,.20,'#5f4f55',1);
 const open=.085+min(1,energy)**.83*1.30;
 B(H,0,2.65+open*.425,5.135,1.24+energy*.35,open,.39,'#502739',1);
 if(energy>.26){P(H,0,2.68+open*.69,5.40,1.10,open*.39,'#f28687');P(H,-.12,2.625,5.40,1.12,.105,'#fff5e8')}
 if(energy<.46)for(let a of [-1,1])bone(H,[a*.51,2.69,5.33],[a*.91,2.43,5.34],.156,.1,'#543942',.09);
 for(let a of [-1,1]){
   const x=a*4.09,y=-.667,R=2.87;
   bone(H,[x+a*2.9,y-.41,5.79],[a*8.91,y-.97,4.16],.30,.25,'#101018');
   bone(H,[a*8.91,y-.97,4.16],[a*8.95,y-.95,-1.69],.37,.27,'#171822');
   B(H,a*7.20,-1.16,5.79,.58,.46,.54,'#363641');
   for(let i=0;i<4;i++)P(H,x,y,5.24+i*.164,6.14,6.14,'#15151e',5);
   P(H,x,y,5.992,6.01,6.01,'#111116',5);
   P(H,x,y,6.0,R*2,R*2,'#080812',4);
   for(let j=0;j<22;j++){
     let q=j/21-1,phi=-2.27+q*.64;
     P(H,x+2.976*cos(phi),y+2.976*sin(phi),6.057,.18,.106,j<9?'#8e9baa':'#f4f6f9',3);
   }
   for(let j=0;j<14;j++){
    let a0=.35+j*.044;P(H,x+2.81*cos(a0),y+2.81*sin(a0),6.036,.137,.087,a<0?'#4ba5b1':'#ab769c',3)
   }
   B(H,x+3.04*a,-1.21,6.03,.31,.25,.10,'#bab5be')
 }
 bone(H,[-1.24,-1.01,5.91],[-.54,-1.36,5.92],.21,.22,'#15151d');
 bone(H,[-.54,-1.36,5.92],[.54,-1.36,5.92],.21,.22,'#1e1d24');
 bone(H,[.54,-1.36,5.92],[1.24,-1.01,5.91],.21,.22,'#15151d')
}
function sleeve(R,M,sign,elbow,wrist,glove){
 const {box:B,bone}=R;
 const shoulder=[sign*4.24,6.65,.25];
 bone(M,shoulder,elbow,2.72,2.61,knit,1.47);
 B(M,...elbow,2.43,2.45,2.45,knit);
 const fore=bone(M,elbow,wrist,2.65,2.65,'#292937',1.02);
 const end=.5*fore.h;
 B(fore,0,end-.36,0,2.89,1.33,2.89,'#191925');
 B(fore,0,end-.96,0,2.91,.125,2.91,'#48485a');
 for(let i=-3;i<=3;i++)B(fore,i*.382,end-.25,1.442,.146,.776,.083,'#434355');
 B(fore,sign*1.456,end-.25,0,.098,.63,.15,'#59cad8');
 // Palm floats on neither sleeve nor camera: wrist is the shared anchor.
 B(glove,0,1.12,.02,2.25,1.34,1.78,milk)
}
function keystroke(t) {
 const notes=[[-1,2],[1,3],[-1,3],[1,1],[-1,0],[1,2],[1,1],[-1,1],[1,3],[-1,2]];
 const f=t*5.36+.227,n=Math.floor(f),[hand,finger]=notes[n%notes.length];
 return {hand,finger,pressure:max(0,1-((f-n-.53)/.47)**2)**2}
}
function paw(R,M,a,state,t){
 const {box:B,bone,patch:P}=R;
 const {lift:u,curl,spread,gesture,typing,turn,lead,overshoot,prep,down}=state,up=gesture==='thumb',show=gesture==='palm'||gesture==='wave'||gesture==='both';
 const note=keystroke(t),tap=typing&&a===note.hand?note.pressure:0,wave=gesture==='wave'?sin(t*11):0;
 // Shoulder, elbow and wrist travel on different arcs. The wrist turns before the index opens.
 const r=mix(4.08+tap*.15,show?11.42:12.14,u)+1.66*sin(PI*u)+.41*wave;
 const elbow=[a*(6.16+1.82*lead+1.09*sin(PI*u)),mix(9.15,5.03,lead)+.48*prep,2.92+1.33*lead];
 const wrist=[a*r,mix(typing?10.22+.105*tap:10.82,show?1.97:1.99,u)+.56*prep-.25*overshoot+.09*sin(t*2.2)*u,6.39+1.31*sin(PI*u)+.65*u];
 const roll=a*(mix(.065,up?.23:show?.17:.063,u)+.22*sin(PI*u)+.066*overshoot+.27*wave*u);
 const G=pose(M,wrist,a*mix(-.02,-.19,turn)+a*wave*.24,mix(typing?-1.363:-1.181,-.19,turn)+.025*overshoot,roll);
 const L=pose(G,[0,-1.18,.03]);
 sleeve(R,M,a,elbow,wrist,L);
 B(L,0,-.11,0,3.84,2.47,1.76,milk);
 B(L,0,.64,.08,3.40,1.62,1.85,snow);
 B(L,0,-.16,.30,3.75,2.49,1.55,snow);
 // Four knuckles with articulated distal phalanges; the curled fingers cover the palm pad.
 const sign=-a;
 for(let j=0;j<4;j++){
  const index=j===3,coefficient=(index&&!show&&!up)?spread:show?spread*.85:.0;
  const press=j===note.finger?tap:0;
  const clenched=typing?.242+.218*press+.031*cos(t*11+j*1.49):clamp(curl-coefficient);
  const length=[1.76,2.18,2.34,2.58][j];
  let xx=sign*(j-1.5)*(typing?1.046:.939);
  const r=pose(L,[xx,-.97+(j===0?.13:0),.05+press*.22],0,-clenched*.91,-sign*(1.5-j)*.074*spread*(show?1:.26));
  B(r,0,-length*.247,.01,.865,length*.57,1.18,snow);
  const knuckle=pose(r,[0,-length*.5,0],0,-1.76*clenched+down*(typing?.032:.23));
  B(knuckle,0,-length*.176,.06,.845,length*.479,1.115,snow);
  B(knuckle,0,-length*.429,.075,.72,length*.19,.93,milk);
  if((show||index)&&coefficient>.33){
   B(knuckle,0,-length*.276,.629,.49,.58,.13,pink);
   P(knuckle,-.057,-length*.365,.71,.20,.09,'#ffd5bc');
  }
  if(clenched>.41&&!typing){B(knuckle,0,-length*.374,.592,.56,.22,.074,'#ded8d9',1)}
 }
 const thumb=pose(L,[sign*(up?1.91:1.59),up?-.22:.15,.90],sign*.19,-.36,sign*(up?.075:show?.98:1.79));
 if(typing){
   const thumbSide=pose(L,[sign*1.95,.07,.27],sign*-.42,-.42,sign*.68);B(thumbSide,0,-.71,.1,.91,1.97,1.08,milk);B(thumbSide,0,-1.81,.23,.87,.73,.89,snow)
 }else if(up){
   B(thumb,0,-1.41,.18,1.18,3.33,1.06,snow);B(thumb,0,-3.07,.23,.94,.52,.88,milk);
   B(thumb,0,-2.48,.721,.66,.71,.16,pink)
 }else if(show){
   B(thumb,0,-.67,.03,1.02,1.73,1.13,snow);B(thumb,0,-1.18,.57,.54,.57,.18,pink)
 }else{
   const q=pose(L,[sign*.42,.325,1.30],0,.02,-sign*.155);
   B(q,0,0,0,2.43,.805,.82,'#f1ece3');B(q,sign*1.08,-.13,-.28,.68,.77,1.06,milk);
   B(q,-sign*.86,-.04,.38,.44,.48,.09,'#fff8ed');
 }
 if(show||up){
   B(L,0,.01,1.113,1.79,.74,.12,pink);
   B(L,0,-.445,1.12,1.11,.43,.11,pink);
   for(let s of [-1,1])B(L,s*.63,.40,1.122,.624,.34,.098,pink)
 }
}
function stage(o,t,wide,Y,k){
 const {g,local,tools:{box:B,line,label,circle,depth}}=o;
 const y=Y+k*13.33;
 local(()=>{
  require('./skyline.cjs')(o,t,wide,y);
  // Rear mixing console, separate from the revolving task chair.
  let root=wide?756:893;
  for(let s of [-1,1]){
   if(!wide&&s===-1)continue;
   local(()=>{
    g.translate(360+s*(wide?315:417)+sin(t*.55)*6,root);g.rotate(.021*s);g.transform(1,s*.04,0,1,0,0);
    B(g,-14,-102,26,81,'#392f4e');B(g,-77,-34,154,9,'#312947');
    g.save();depth(g,15,10,5,'#291d3760');B(g,-125,-236,250,162,'#252236',9);g.restore();B(g,-118,-229,236,144,'#161729',4);
    if(s>0){
     for(let j=0;j<26;j++){let h=6+43*(.52+.33*sin(.45*j+t*3)+.14*cos(j*2+t*4));B(g,-103+j*8,-154-h/2,5,h,j<14?'#878bbb':'#df9f97',1)}
     label(g,'KNOWLEDGE CAT',0,-103,13,'#c9c5d9','mono','center',180)
    }else for(let j=0;j<20;j++)B(g,-107+j%4*55,-215+Math.floor(j/4)*24,49,20,['#736a97','#ab828f','#555781','#6e8d9c','#5e709c'][j%5],2)
   })
  }
  if(!wide&&o.shot?.room!=='bare'){
   B(g,-5,y-37,82,67,'#483e59');for(let j=0;j<5;j++){
    let x=34+33*sin(j*3.6);B(g,x,y-107+j*7,10,83,'#39515d');B(g,x-6,y-120+j*7,22,38,'#558a8b');B(g,x,y-131+j*7,12,32,'#76b4a6')
   }
  }
  const L=wide?8:-63, right=720-L, low=y+32;
  g.beginPath();g.ellipse(368,low+25,300,33,0,0,TAU);g.fillStyle='#1b153844';g.fill();
  for(let x of [82,618]){B(g,x,low-4,31,300,'#242037');B(g,x,low,5,300,'#575374')}
  let desk=g.createLinearGradient(0,y-90,0,low);desk.addColorStop(0,'#373548');desk.addColorStop(.83,'#a29aaa');desk.addColorStop(1,'#b4a3b2');
  g.beginPath();g.moveTo(L+48,y-95);g.lineTo(right-48,y-95);g.lineTo(right,low);g.lineTo(L,low);g.closePath();g.fillStyle=desk;g.fill();
  B(g,L,low,right-L,16,'#332f43');B(g,L,low-3,right-L,5,'#cab3bb');B(g,L,low+13,right-L,3,'#211b33');
  const cast=g.createRadialGradient(356,y-39,0,356,y-39,320);cast.addColorStop(0,'#0e0e22a8');cast.addColorStop(1,'#1a162500');B(g,L+53,y-91,right-L-106,99,cast);
  if(wide){
   local(()=>{g.translate(578,low-28);g.rotate(.023);
    for(let j=0;j<6;j++){let c=j%2?'#b4734b':'#d88c54';B(g,17-j%2*4,-j*6,44,6,c);B(g,31-j%2*6,-j*6,5,5,'#674638')}
    B(g,-17,-53,31,52,'#e6e1e5');B(g,-15,-49,29,7,'#7b6870');B(g,-14,-31,23,13,'#62bfc3');B(g,-12,-17,17,5,'#c2b1ca');B(g,-11,-70,5,22,'#9db5c2')
   })
  }
 })
}
function body(R,M,t){
 const {box:B,patch:P}=R;
 const wool='#1b1b27';
 B(M,0,9.25,-3.2,10.65,8.17,1.05,'#352e46');
 B(M,0,6.02,-3.75,9.64,5.17,1.18,'#413b57');
 B(M,0,5.51,-4.46,4.55,.19,.13,'#a095ad');
 for(let s of [-1,1])B(M,s*4.79,8.85,-4.1,.54,7.45,.52,'#222634');
 for(let j=0;j<11;j++){
  const x=4.2+j*.578,y=10.88-j*j*.030+sin(t*2.70+j*.32)*.62;
  B(M,x,y,-3.25+j*.047,1.46,1.43,1.55,j>=9?milk:j%3?fur:shade)
 }
 B(M,0,8.88,.1,10.31,7.58,6.16,wool);
 B(M,0,9.52,2.82,8.90,6.13,1.39,'#252431');
 for(let i=-10;i<=10;i++)P(M,i*.411,9.145,3.53,.061,5.49,'#343341');
 B(M,0,5.95,-.33,10.85,2.17,7.62,'#1d1c27');
 B(M,0,6.65,-.06,10.61,1.73,7.63,'#22232e');
 for(let j=-9;j<=9;j++)P(M,j*.54,6.69,3.797,.117,1.42,'#3b3946');
 const emblem=pose(M,[0,8.88,3.67],0,0,-.041);
 for(let i=0;i<4;i++)B(emblem,(i-1.5)*.502,-.34+(i===0||i===3?.27:0),.01,.31,.48,.085,['#59dfed','#83cdf8','#f879d7','#f7a67e'][i],3);
 B(emblem,0,.31,0,1.01,.46,.16,'#e081da',3);B(emblem,0,.09,.02,.58,.48,.13,'#c58adf',3)
}
function action(o,cfg={}){
 const {i,F,shot:s}=o,span=s.end-s.start,q=s.gesture;
 let mode=s.action||(cfg.typing?'type':cfg.raise?'point':'rest');
 let side=s.hand||(['ask','equalizer'].includes(q)?'right':'left');
 if(mode==='both')side='both';
 const f=s.at??Math.min(s.end-3,s.start+Math.round(Math.min(span*.32,F*.44))),off=s.until??(s.end-Math.round(Math.min(span*.15,F*.26)));
 let a=(i-f)*30/F,b=(i-off)*30/F;
 let w=s.ready?1:smooth((a+12.5)/11),drop=s.hold?0:smooth((b+1)/9.5);
 let up=w*(1-drop),swing=smooth((a+13)/10)*(1-smooth((b-.3)/8.1));
 let u=s.forcedLift??up;
 const override=(s.forcedLift!=null);
 if(mode==='rest'||mode==='type')u=0;
 const rise=override?u:mode==='rest'||mode==='type'?0:swing;
 return {mode,side,u,raise:rise,
  prep:!override&&!s.ready?Math.sin(PI*clamp((a+17)/6)):0,
  overshoot:override||s.ready?0:Math.sin(PI*clamp((a+4)/8)),
  turn:override?u:(s.ready?1:smooth((a+10)/9))*(s.hold?1:1-smooth((b+1)/8)),
  spread:override?u:(s.ready?1:smooth((a+6)/6))*(s.hold?1:1-smooth((b+3)/5)),
  spin:s.spin?TAU*smooth((i-s.spin[0])/(s.spin[1]-s.spin[0])):0}
}
function cat(o,cfg={}){
 const {g,local}=o;
 const {t=o.time,wide=false,energy=0,scale=1,xOff=0,lean=0,angle=0,turn=0}=cfg;
 const {mode,side,u,raise,turn:rot,prep,overshoot,spread,spin}=action(o,cfg);
 const isLeft=side==='left',both=side==='both';
 const k=(wide?17.28:22.28)*scale,Y=(wide?452:490)+(1-scale)*128,yaw=.078*sin(t*1.81)+.024*sin(t*4.62)+turn;
 const X=358+xOff+3.3*sin(t*1.38)+(both?0:(isLeft?1:-1))*k*1.44*u;
 if(!cfg.skipStage)stage(o,t,wide,Y,k);
 if(cfg.behind)cfg.behind({X,Y,k,wide,t});
 const camera=pose(I,[0,0,0],0,-.118);
 const R=engine({...o,reflex:.20*sin(t*1.62)-.85*yaw+.33*sin(7*t)*(.5+.5*cos(1.54*t))**9},X,Y,k,Math.min(2.45,Math.max(1.35,o.k*1.53)));
 const M=pose(camera,[0,0,0],spin+.046*sin(t*1.414),0,.006*sin(t*1.51));
 body(R,M,t);
 const bob=-.41+.129*sin(t*2.23)+energy*.181+.26*prep-.069*overshoot;
 const H=pose(M,[0,bob,1.44],yaw+.065*(isLeft?1:-1)*u,-.03+.06*sin(t*1.93)+.06*energy,
   lean+angle*.67+.055*sin(t*2.28)+(both?0:(isLeft?1:-1))*.066*u-.039*overshoot);
 head(R,H,t,energy,yaw);
 for(let a of [-1,1]){
  const active=(both||a===(isLeft?-1:1))&&!['type','rest'].includes(mode);
  const lift=active?u:0;
  paw(R,M,a,{lift,lead:active?raise:0,curl:.17+.83*lift,spread:active?spread:0,gesture:active?mode:'rest',typing:mode==='type',turn:active?rot:0,
   prep:active?prep:0,overshoot:active?overshoot:0,down:1-lift},t)
 }
 keyboard(R,camera,o,t,k,X,mode);R.finish()
}
module.exports={cat,action,stage};
function keyboard(R,M,o,t,k,X,mode){
 const K=pose(M,[(360-X)/k,11.83,9.45],.025,-.215,.003);
 const {box:B}=R,W=15.65,D=5.65;
 B(K,0,.0,0,W,.55,D,'#201d30');
 B(K,0,-.27,0,W-.08,.135,D-.06,'#49445e');
 for(let j=0;j<4;j++)for(let m=0;m<18;m++){
   const w=(W-.42)/18,d=(D-.61)/4;
   const chord=keystroke(t),keyX=chord.hand*(4.08-(chord.finger-1.5)*1.046);
   const active=mode==='type'&&chord.pressure>.29&&m===Math.round(8.5+keyX/w)&&j===2;
   let color=(m===0&&j===0||active)?'#62eff4':m===17&&j===2?'#ffa58a':j===3&&m>=5&&m<13?'#c8bfd1':'#a59fb2';
   if(j===3&&m>5&&m<13)continue;
   const xx=w*(m-8.5+(j===3&&m===5?3.5:0)),zz=(j-1.5)*d,yy=active?-.52+.11*chord.pressure:-.52;
   const width=j===3&&m===5?8*w-.103:w-.097;
   B(K,xx,yy,zz,width,.41,d-.16,active?'#2db4bb':'#686175',1);
   B(K,xx,yy-.172,zz,width-.053,.19,d-.21,color,1);
   if(j<3)B(K,xx-.113,yy-.281,zz-.21,.17,.039,.12,'#534f60',1)
 }
}



