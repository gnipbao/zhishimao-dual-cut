'use strict';
const delivery=require('./delivery.cjs');
const {raster,camera,samples,worldCorners}=require('./stage3d.cjs');
const {clamp,smooth,smoother,ease,interpolate,mix}=require('./projection.cjs');
const {dot,edge,trace,arc,bezier}=require('./links.cjs');
const {PI,min,max,sin,cos,abs,floor,round}=Math,TAU=2*PI;
const W=1920,H=1080;
const teal='#27e2c2',fg='#eceef0',note='#b9bbc1',dark='#131416',inner='#242528',lite='#36373b',accent='#ff9177';
const mono=n=>String(n).padStart(2,'0');
const cables=['#4efbd4','#f1d256','#fa63b2','#76b6ff','#e6a9fc','#ff856c','#8de3ff','#62f7b6'];
const tracks=[
 ['#72508c','#b17cce','◇  局部放大'],['#74479b','#b775e2','◇  关键帧'],['#26665e','#58b498','≋  叠加层'],
 ['#8d5a27','#e9a359','▤  重点'],['#934d39','#e08261','T   讲解'],['#834138','#cf6658','T   字幕'],
 ['#226560','#5ac7bd','V   补镜'],['#216766','#4ec9b7','V   主画面'],['#1c4a89','#428cbc','♪  口播'],['#1d3e6c','#3e81ce','♪  音效'],['#213e68','#3688b9','♪  音乐']
];
const bins=[
 [[.35,1.8],[3.35,1.7],[6.4,1.44],[9.41,1.33],[12.89,1.04],[14.71,1.4],[16.7,1.1]],
 [[.02,1.13],[1.53,1.14],[2.9,1.38],[4.93,1.07],[6.1,1.26],[8.0,1.84],[10.7,1.4],[13.02,1.36],[15.7,1.19]],
 [[.34,2.2],[2.77,1.44],[4.64,2.49],[7.42,2.27],[10.31,2.73],[13.6,3.42]],
 [[.69,.78],[2.34,1.09],[4.56,.97],[6.43,1.07],[8.72,.73],[9.91,1.06],[12.61,1.01],[15.21,1.4]],
 [[0,1.4],[1.45,.83],[2.33,1.94],[4.32,1.66],[6.05,.74],[6.85,1.63],[8.73,2.33],[11.16,1.81],[13.11,1.45],[14.68,2.57]],
 [[0,1.02],[1.1,1.26],[2.58,1.49],[4.16,1.27],[5.49,1.72],[7.3,2.34],[9.7,2.15],[12.66,1.46],[14.19,1.33],[15.61,1.11]],
 [[1.93,1.67],[4.15,1.46],[6.47,1.6],[9.37,1.57],[12.09,1.43],[14.22,1.87]],
 [[0,2.3],[2.3,1.9],[4.2,2],[6.2,2.76],[8.96,1.73],[10.69,3],[13.69,1.2],[14.89,2.34]],
 [[0,1.78],[1.88,1.51],[3.41,1.71],[5.47,2.22],[7.8,1.93],[9.85,1.42],[11.41,2.21],[13.83,3.52]],
 [[.77,.71],[1.6,1.16],[2.87,1.05],[5.13,.53],[6.12,.74],[7.65,.95],[8.73,.73],[11.75,1.24],[14.2,2.14]],
 [[0,3.53],[3.61,5.7],[9.34,2],[11.5,4.35],[16.01,1.3]]
];
function path(a,points,col,width=1.6,fill=false){
 a.beginPath();for(let [j,p] of points.entries())j?a.lineTo(...p):a.moveTo(...p);
 if(fill){a.closePath();a.fillStyle=col;a.fill()}else{a.lineWidth=width;a.strokeStyle=col;a.stroke()}
}
function icon(a,x,y,n,k=1,c=note){
 a.save();a.translate(x,y);a.scale(k,k);a.lineJoin='round';a.lineCap='round';
 const L=(...p)=>path(a,p,c,1.65);
 switch(n%12){
 case 0:edge(a,-9,-6,18,13,c,1.43,1);L([-5,-6],[-5,7]);L([0,-6],[0,7]);L([5,-6],[5,7]);break;
 case 1:L([-3,3],[-3,-7],[6,-9],[6,1]);dot(a,-6,5,3,c);dot(a,3,3,3,c);break;
 case 2:L([-7,-8],[7,-8]);L([0,-8],[0,8]);L([-4,8],[4,8]);break;
 case 3:edge(a,-8,-8,16,16,c,1.5,8);dot(a,-3,-2,1.2,c);dot(a,3,-2,1.2,c);L([-4,2],[0,5],[4,2]);break;
 case 4:L([0,-9],[2,-3],[9,-1],[3,2],[1,9],[-2,3],[-9,0],[-3,-2],[0,-9]);dot(a,-7,-7,1.6,c);break;
 case 5:L([-9,-7],[8,7],[8,-7],[-9,7],[-9,-7]);break;
 case 6:edge(a,-10,-7,20,14,c,1.5,3);L([-6,0],[6,0]);L([-6,3],[4,3]);break;
 case 7:for(let j=-1;j<2;j++){L([-9,j*6],[9,j*6]);dot(a,j===0?-3:3,j*6,2.7,c)}break;
 case 8:L([-4,2],[5,-8]);L([0,-8],[5,-8],[5,-3]);L([-8,-1],[-8,7],[7,7],[7,1]);break;
 case 9:L([-6,-8],[6,7]);L([-6,7],[6,-8]);edge(a,-10,-11,6,6,c,1.5,3);edge(a,-10,4,6,6,c,1.5,3);break;
 case 10:L([-5,-6],[5,0],[-5,6]);break;
 default:edge(a,-9,-7,18,14,c,1.5,2);L([-9,-1],[-3,4],[1,0],[8,5]);dot(a,3,-3,2,c)
 }
 a.restore()
}
function mediaWave(a,x,y,w,h,c,k=0){
 for(let j=1;j<w-1;j+=1.75){
  let m=abs(.48*sin(j*.076+k*4.5)+.34*sin(j*.21)+.28*cos(j*.425+k)+.32*sin(j*7.127));
  let e=h*.46*min(1.03,.14+.45*m+.22*abs(sin(j*.694))*max(0,sin(j*.045+k)));
  a.fillStyle=c;a.fillRect(x+j,y-e,1.13,e*2)
 }
}
function atlas(r,deck,s){
 const canvas=r.createCanvas(W,H),a=canvas.getContext('2d');
 const {box:B,line:L,label:T,fit,gradient}=r.tools;
 let subpanels=[],cells=[],chips=[],struct=[],fly=[],controls=[];
 const label=(str,x,y,z=13,c=note,maxWidth=200,align='left',font='body')=>T(a,str,x,y,z,c,font,align,maxWidth);
 const plate=(x,y,w,h,c=inner,rad=7)=>B(a,x,y,w,h,c,rad);
 const shot=(i,x,y,w,h,rad=0)=>fit(a,deck[i%deck.length].im,x,y,w,h,rad,'fill',.5,deck[i%deck.length].fy??.48);
 const add=(to,x,y,w,h,uid,z,depth,layer)=>{let item={x,y,w,h,id:uid,z,depth,layer};to.push(item);return item};
 const grad=a.createLinearGradient(0,0,0,H);grad.addColorStop(0,'#0d1015');grad.addColorStop(1,'#15161b');
 plate(0,0,W,H,grad,13);
 // Window chrome, media bins, viewer and inspector.
 plate(2,2,W-4,35,'#18191b',9);
 for(let j=0;j<3;j++)dot(a,21+21*j,20,6.1,['#ed5c56','#e5b247','#3ab359'][j]);
 label(s.project||'剪辑工程  /  01',951,24,14,'#e9e7ec',478,'center','bold');
 plate(1779,7,116,25,teal,5);icon(a,1807,19,8,.68,dark);label('导出',1832,25,14,dark,60,'left','bold');
 label('分享',1736,24,13,fg);
 const zones=[[8,41,650,482],[665,41,812,482],[1484,41,428,482],[8,530,1904,542]];
 zones.forEach(([x,y,w,h],id)=>{plate(x,y,w,h);add(subpanels,x,y,w,h,'zone'+id,[54,151,99,30][id],10,'panel')});
 const menu=['媒体','音频','文本','贴纸','特效','转场','字幕','调节','模板'];
 for(let j=0;j<9;j++){let X=47+65*j;icon(a,X,61,j,.93,j?fg:teal);label(menu[j],X,88,13,j?note:teal,52,'center');add(controls,X-20,48,41,44,'m'+j,285+j*3,4,'menu')}
 L(a,10,97,655,97,'#3a3b3e',1);
 for(let [j,str] of ['本地','我的素材','收藏','素材库','云空间','录屏','项目文件'].entries()){
  let y=134+j*42;plate(16,y-22,110,32,j===0?'#3e4044':'#2c2d30',4);label(str,29,y,14,j===0?teal:note,90);
  icon(a,112,y-5,10,.44)
 }
 L(a,134,101,134,518,'#15161b',2);
 plate(156,111,110,30,'#2c4945',4);label('＋  导入素材',166,132,14,teal);
 plate(274,111,211,30,'#333437',5);label('搜索素材',304,131,13,'#9799a3');icon(a,549,125,7,.9);icon(a,603,125,0,.9);
 label('项目素材',162,166,13,'#bebdc6');label('⌄',620,166,14,'#d5d4d8');
 for(let j=0;j<9;j++){
  let x=158+j%3*161,y=180+Math.floor(j/3)*111,w=148,h=82;
  let k=max(0,j-2);
  const nm=j<2?['Voice_take01.wav','音乐_主题.wav'][j]:deck[k%deck.length].label+'_'+mono(j)+'.mp4';
  if(j<2){plate(x,y,w,h,j?'#163b60':'#153855',6);mediaWave(a,x+1,y+62,w-3,38,j?'#38aaba':'#43b8dd',j)}
  else shot(k,x,y,w,h,5);
  plate(x+5,y+5,46,17,'#161a1ecc',4);label('已使用',x+9,y+17,10.4,fg,38);
  label('00:'+mono(3+j*2),x+143,y+17,11,fg,51,'right','mono');
  label(nm,x+1,y+100,12.7,'#c7c5cc',145);
  add(cells,x-1,y-1,w+2,h+23,'image'+j,262+(j%3)*2-floor(j/3)*48,6,'asset')
 }
 const vx=704,vy=82,vw=734,vh=405;
 label('播放器    /    时间线 01',691,65,14,fg,290);icon(a,1444,61,7,.8);
 plate(vx,vy,vw,vh,'#111',1);
 shot(0,vx,vy,vw,vh,2);add(struct,vx,vy,vw,vh,'viewer',273,9,'view');
 label('00:00:03:17',689,510,13,teal,207,'left','mono');label('/  00:00:17:08',786,510,13,'#a19fa5',180,'left','mono');
 path(a,[[1065,496],[1065,513],[1076,505]],fg,1,true);label('适合',1383,508,14,fg);icon(a,1443,503,6,.81);
 for(let [j,v] of ['画面','音频','变速','动画','调节'].entries())label(v,1523+j*77,75,15,j?note:teal,56,'center');
 L(a,1486,92,1910,92,dark,2);label('基础      抠像      蒙版      美颜',1513,122,15,'#dfdfe9',360);
 for(let j=0;j<6;j++){
  let y=168+j*55;label(['位置与大小','缩放','位置','旋转','不透明度','混合模式'][j],1513,y,14,fg,105);
  if(j>0){
    plate(1628,y-19,175,27,'#34363c',4);label(['','100 %','X   0      Y    0','0.0°','100 %','正常'][j],1639,y,14,fg,169,'left','mono');
    icon(a,1870,y-7,4,.74);L(a,1516,y+16,1841,y+16,'#57585b',3);dot(a,1598+j*33,y+16,4.4,fg)
  }
 }
 label('画面增强',1512,489,16,'#d1d2da');plate(1841,476,40,19,'#454753',10);dot(a,1852,485,6.3,fg);
 // Lower editing area: controls followed by 11 independently positioned tracks.
 label('主时间线',31,557,16,fg,110,'left','bold');label('时间线 02',163,556,14,note,110);label('＋',278,556,18,fg);
 for(let j=0;j<15;j++){let x=48+j*55;icon(a,x,587,[10,8,9,5,0,4,6,9,11,2,8,7,3,0,4][j],.89,j===7?teal:fg)}
 for(let j=0;j<6;j++)icon(a,1450+j*55,584,6+j,1,!j?fg:teal);
 L(a,1774,584,1878,584,'#78787b',3);dot(a,1850,584,5,fg);
 add(controls,16,565,856,45,'toolbar',138,6,'tool');
 const x0=168,unit=97.8;
 for(let j=0;j<=17;j++){const x=x0+j*unit;label('00:'+mono(j),x-11,628,11.5,'#9c9ba1',60,'left','mono');L(a,x,633,x,642,'#b4afbd',.85);for(let k=1;k<4;k++)L(a,x+k*unit/4,634,x+k*unit/4,637,'#7c8089',.7)}
 const ys=[651,681,710,740,769,800,833,885,951,992,1028],hs=[25,24,24,24,25,25,45,58,35,31,35];
 for(let j=0;j<11;j++){
  const [base,outline,cap]=tracks[j],Y=ys[j],h=hs[j];
  plate(12,Y-1,126,h+1,j===7?'#34353b':'#292a2e',2);
  label((j<8?'V':'A')+String(j<8?8-j:j-7),28,Y+h*.5+4,12,fg,45,'left','mono');
  icon(a,76,Y+h/2,6,.54);icon(a,99,Y+h/2,7,.49);icon(a,124,Y+h/2,0,.5);
  for(let [l,[begin,len]] of bins[j].entries()){
    const x=Math.round(x0+begin*unit),w=Math.min(Math.round(len*unit)-3,W-24-x);if(w<12)continue;
    const k=(j===7?([0,1,3,2,4,5,6,0][l]||0):(j+3*l))%Math.min(7,deck.length);
    let color=j>=4&&j<=5&&l%2?'#924936':base;
    plate(x,Y,w,h,color,4);
    if(j<6){
      B(a,x+3,Y+3,3,h-6,outline,1);
      const str=j===5?'T  '+(s.trackText?.[l%s.trackText.length]||deck[k].label):cap;
      label(str,x+12,Y+17,12.1,fg,w-19,'left','bold')
    }else if(j<8){
      const aH=j===7?16:15,cnt=max(1,Math.floor(w/(j===7?58:73)));
      const fname=deck[k].label+'_'+mono(l+1)+'.mp4';
      label(fname,x+7,Y+12,11.8,fg,w-12);
      for(let n=0;n<cnt;n++)shot(k,x+n*w/cnt,Y+aH,(w/cnt)-.9,h-aH-1);
      if(j===7&&l>0){plate(x-7,Y+3,16,h-7,'#ffffffe0',2);icon(a,x+1,Y+h*.57,5,.57,'#4d515a')}
    }else{
      mediaWave(a,x+1,Y+h*.67,w-2,h*.6,outline,j*l*5.443);
      label(['VO','SFX','BGM'][j-8]+'_'+mono(l)+'.wav',x+5,Y+10,10.42,'#e1e6f5',w-6,'left','mono')
    }
    const tile=add(chips,x,Y,w,h,'c'+j+'-'+l,61+14*sin(l+j*.4)+(j===7?15:0),4,'clip');
    tile.row=j;tile.col=l;tile.k=k;tile.name=deck[k].label;
  }
 }
 L(a,157,641,157,1067,'#474751',1.6);
 let full=samples(r,canvas,2);
 B(a,158,646,1747,421,'#232427');
 for(let j=0;j<11;j++)B(a,158,ys[j],1747,hs[j],j===7?'#303238':'#212226');
 const holes=samples(r,canvas,2);
 for(let piece of [...cells,...chips,...controls,...struct]){
    plate(piece.x,piece.y,piece.w,piece.h,piece.layer==='asset'?'#1a1b20':'#202125',3)
 }
 const empty=samples(r,canvas,1);
 const mats=[...subpanels,...controls,...cells,...struct,...chips];
 return {full,holes,empty,subpanels,cells,chips,controls,struct,mats,viewer:[vx,vy,vw,vh]}
}
// Monotone cubic interpolation gives a continuous camera velocity across angle keys.
function curve(keys,t){
 const n=keys.length;
 if(t<=keys[0][0])return keys[0][1];
 if(t>=keys[n-1][0])return keys[n-1][1];
 let i=0;while(i<n-2&&keys[i+1][0]<t)i++;
 const slope=k=>(keys[k+1][1]-keys[k][1])/(keys[k+1][0]-keys[k][0]);
 const tangent=k=>{if(!k)return slope(0);if(k===n-1)return slope(n-2);const a=slope(k-1),b=slope(k);return a*b<=0?0:2*a*b/(a+b)};
 const h=keys[i+1][0]-keys[i][0],u=(t-keys[i][0])/h;
 return mix(keys[i][1],keys[i+1][1],smooth(u))+u*(1-u)*h*(tangent(i)*(1-u)-tangent(i+1)*u)
}
const keys={
  tx:[[0,960],[38,891,'linear'],[43,850],[49,697,'in'],[54,474,'out'],[61,478],[71,551],[80,497],[92,548],[102,572],[110,612],[118,669],[127,546],[133,716]],
  ty:[[0,540],[44,540],[55,525],[64,553],[73,493],[82,435],[99,429],[108,368],[117,250],[129,67]],
  sx:[[0,366],[44,404],[51,364],[62,356],[74,344],[88,319],[105,317],[122,301],[131,277]],
  sy:[[0,514],[38,480],[49,464],[56,468],[63,490],[70,585],[77,723],[83,744],[99,737],[109,693],[119,646],[127,617],[132,626]],
  zoom:[[0,.304],[15,.354],[36,.414],[44,.431],[48,.505,'in'],[53,.879,'out'],[60,.915],[65,1.012],[74,.977],[81,1.085],[94,1.112],[103,1.155],[111,1.351],[120,1.72],[128,1.93],[131,1.87]],
  pitch:[[0,-.054],[25,.028],[44,.046],[53,.001],[61,.008],[65,.104],[71,.613],[77,1.015],[83,1.086],[93,1.076],[103,1.108],[112,1.226],[119,1.255],[126,1.053],[132,.749]],
  yaw:[[0,-.474],[20,-.206],[43,.148],[53,-.015],[62,-.025],[70,-.115],[80,.076],[91,.237],[103,.319],[110,.43],[118,.565],[126,.76],[131,.885]],
  roll:[[0,-.068],[28,-.084],[43,-.025],[53,.001],[62,.006],[69,-.153],[76,-.151],[86,-.099],[98,-.036],[110,.014],[118,-.081],[125,-.238],[132,-.478]],
  focal:[[0,1030],[50,1340],[65,1220],[80,1670],[94,1920],[111,2080],[126,2930],[132,3817]]
};
function director(f,adjust={}){
 let obj={};for(let [name,v] of Object.entries(keys))obj[name]=curve(v,f);
 obj.zoom*=adjust.zoom||1;obj.pitch*=adjust.angle||1;
 let lens=camera(obj);return {...lens,settings:obj}
}
function part(p,f){
 const hold=smoother((f-76-p.layerId*.32)/12.25);
 const fly=clamp((f-103)/27)**2.17,scatter=smoother((f-109)/22);
 const a=p.n*5.937,side=sin(a);
 const ls=p.layer==='asset',base=p.layer==='panel',prompt=p.layer==='clip';
 const x=p.x+(ls?10*side:0)*hold+fly*(p.x-661)*.67+scatter*(810*side);
 const y=p.y+(ls?5*cos(a):0)*hold+fly*(p.y-434)*.32+scatter*(base?614:310*cos(a));
 const sink=(base?1:prompt?.68:0)*smoother((f-106)/20);
 const z=hold*p.z+(base?7:9)+fly*(78*cos(a)+(p.layer==='view'?214:0))+scatter*((base?64:314)*sin(a*.521))-sink*879;
 const yaw=(ls?.028:0)*hold*side+fly*(base?.025:.12)*side+scatter*(base?.09:.57)*sin(a*.34);
 const pitch=hold*((ls?.012:0)*cos(a)+fly*(base?.027:.098)*sin(a))+scatter*(base?.06:prompt?.23:.99)*cos(a*.61);
 const roll=hold*((ls?.021:0)*cos(a))+scatter*(base?.22:.86)*side;
 return {...p,x,y,z,pitch,roll,yaw}
}
function materialize(a){
 let groups=[a.subpanels,a.controls,a.cells,a.struct,a.chips];
 groups.forEach((g,j)=>g.forEach((p,n)=>{p.n=n+31*j;p.layerId=j;p.source=[p.x,p.y,p.w,p.h];p.map=j===0?a.empty:a.full}));
}
function preview(r,f,data,settings){
 // The viewer has its own moving picture. It stays bound to the same media layer through the tilt.
 const {deck,tools:{sheet,fit,box:B,line:L,label:T},shot:s}=r;
 let t=f%130,z=1.046+.034*sin(t/11),idx=t<17?0:t<29?2:t<42?3:t<70?4:t<86?2:t<109?1:3;
 let seq=settings.sequence;
 let n=seq?seq[Math.min(seq.length-1,Math.floor(f*seq.length/130))]:idx;
 let m=deck[n%deck.length].im;
 const c=sheet('viewer-pic',734,405,a=>{
   a.save();a.translate(367,202.5);a.scale(z,z);a.translate(-367,-202.5);
   fit(a,m,0,0,734,405,0,'fill',.5+.08*sin(f*.056),(deck[n%deck.length].fy??.46)+.035*cos(f*.119));
   a.restore();
   let preview=smooth((f-16)/4)*(1-smooth((f-23)/5));
   if(preview>0&&!seq&&s.cameraMove?.echo){
    a.save();a.translate(360,187-36*(1-preview));a.rotate(.072*(1-preview)-.041);a.scale(preview,preview);
    a.shadowColor='#090a0b94';a.shadowBlur=22;B(a,-192,-106,384,212,'#fff',1);a.shadowColor='transparent';fit(a,deck[1%deck.length].im,-187,-101,374,202,0,'fill',.5,.49);a.restore()
   }
   // A slight reflected highlight moves in the opposite direction to the camera.
   const l=a.createLinearGradient(0,0,734,405);l.addColorStop(0,'#fffcf70a');l.addColorStop(.75,'#ffffff00');l.addColorStop(1,'#02010b13');
   B(a,0,0,734,405,l)
  },1);
 return samples(r,c,f<49?1:0)
}
function computer(r,cam,f,data){
 const {g,local,tools:{box:B,depth,gradient,base,line:L}}=r;
 const out=smooth((f-46)/9);if(out>=1)return;
 const a=cam.project(901,1067,-26),b=cam.project(1243,1067,-26),X=cam.project(960,1000,-48)[0],Y=(a[1]+b[1])/2;
 const k=cam.settings.zoom/.33;
 const screen=worldCorners(cam,{x:-15,y:-16,w:1950,h:1112,z:-7}).a;
 local(()=>{
   g.globalAlpha*=1-out;
   // Aluminium neck, brushed foot, cast and contact shadows.
   local(()=>{
    g.translate(X,Y+97*k);
    g.save();g.rotate(-.042);g.scale(1,.07);
    let shade=g.createRadialGradient(228,0,1,228,0,472);shade.addColorStop(0,'#54403f48');shade.addColorStop(1,'#33223500');
    B(g,-348,-480,1081,991,shade);g.restore();
    g.save();g.rotate(-.009);g.scale(1,.060);let foot=g.createRadialGradient(0,0,1,0,0,152*k);foot.addColorStop(0,'#241d2780');foot.addColorStop(1,'#241d2700');B(g,-212*k,-200*k,424*k,420*k,foot);g.restore();
    const q=g.createLinearGradient(-61*k,-25*k,62*k,-25*k);for(let [a,c] of [[0,'#8a8688'],[.022,'#c8c7c5'],[.045,'#f4f2f1'],[.52,'#fbfbf8'],[.96,'#efefeb'],[1,'#aeabad']])q.addColorStop(a,c);
    B(g,-58*k,-117*k,116*k,116*k,q,3);B(g,-56*k,-116*k,113*k,112*k,gradient(g,0,-96*k,58*k,79*k,'#79747644','#ffffff00'),1);
    B(g,-85*k,-5*k,179*k,8*k,gradient(g,0,-5*k,0,8*k,'#fff','#96949a'),2);B(g,-87*k,-4*k,180*k,2.2*k,'#f9f9f8')
   });
   g.save();depth(g,15,7,1,'#3c314b39');path(g,screen,'#201e25',1,true);g.restore()
 })
}
function playout(r,cam,f,data){
 if(f>=83)return;
 const {g,tools:{line,box}}=r;
 const x=min(1867,235+f*8.96);
 let z=f<76?3:9+42*smoother((f-76)/13.25);
 const a=cam.project(x,619,z),b=cam.project(x,1065,z);
 line(g,a[0],a[1],b[0],b[1],'#e0e0e299',.67+cam.settings.zoom*.61);dot(g,a[0],a[1],3.82*cam.settings.zoom,'#f2f0e9')
}
function splitPaths(r,cam,f,data){
 if(f<78||f>109)return;
 let f0=smoother((f-78)/9),f1=smoother((f-99)/10);
 const {g,local}=r;
 for(let j of [0,1,4,5,7,8]){
  const a=part(data.cells[j],f);
  let q=worldCorners(cam,a),A=q.p(.18,.28,0),B=cam.project(data.cells[j].x+.68*a.w,data.cells[j].y+.78*a.h,part(data.subpanels[0],f).z);
  const path=arc([A,[A[0]-5,A[1]+27],[B[0]+6,B[1]-36],B]);
  local(()=>{g.globalAlpha*=f0*(1-f1)*.71;trace(g,path,cables[j%8],1.22,1-f1);dot(g,A[0],A[1],2.8,cables[j%8]);dot(g,B[0],B[1],2.8,cables[j%8])})
 }
}
function heading(r,f){
 const {local,g,shot:s,alpha,tools:{box:B,label:T,depth,line:L,ink,accent,gradient}}=r;
 let exit=1-smooth((f-45)/8);if(exit<=0)return;
 const start=ease((f+1)/25),reveal=ease((f-11)/10),flash=smooth((f-30)/10);
 local(()=>{
  g.globalAlpha*=exit;
  g.translate(338+98*start,226-148*start-186*(1-exit));g.rotate(-.081);let z=.74+.235*start+.47*(1-exit);g.scale(z,z);
  local(()=>{g.translate(-155,1);g.rotate(.17);g.fillStyle=gradient(g,-24,-18,38,32,'#b889dc','#f48a75');g.beginPath();g.moveTo(0,-24);for(let j=0;j<4;j++){let q=j*PI/2-PI/2;g.quadraticCurveTo(cos(q+PI/4)*4,sin(q+PI/4)*4,cos(q+PI/2)*24,sin(q+PI/2)*24)}g.fill();dot(g,21,-21,4,'#c98ade')});
  T(g,s.title||'AI 剪辑',22,30,78,ink,'bold','center',363,.14,.81);
  if(!reveal)return;
  const next=s.strike||s.badge;
  if(next){
    alpha(reveal,()=>local(()=>{
     g.translate(-12,103+34*(1-reveal));g.scale(reveal,reveal);
     T(g,s.subtitle||'',-125,24,57,ink,'bold','center',187,.13,.83);
     g.save();depth(g,22,11,0,'#6d5b8244');B(g,-18,-38,232,80,'#fffcf8',17);g.restore();
     if(s.strike){B(g,6,-17,34,32,gradient(g,6,-23,34,33,'#dfd2f5','#9679e0'),6);B(g,6,-21,17,10,'#cfb7ed',3)}else{dot(g,24,0,18,accent);T(g,'T',24,8,19,'white','bold')}
     T(g,next,126,14,36,ink,s.strike?'mono':'bold','center',144);
     if(s.strike&&flash)L(g,-34,49,-34+260*flash,49-93*flash,accent,12)
    }))
  }
 })
}
let cache=new WeakMap();
function show(r,over={}){
 const {i,F,shot:s,scene,g,deck,tools:{base}}=r;
 const {start=s.start,end=s.end}=over,opt={...(s.cameraMove||{}),...over},f=(i-start)*130/(end-start),speed=130/(end-start);
 base();
 let data=cache.get(s);
 if(!data){cache=new WeakMap();data=atlas(r,deck,s);materialize(data);data.traffic=delivery.init(r,data);cache.set(s,data)}
 const cam=director(f,opt),picture=preview(r,f,data,opt);
 const output=raster(r);
 heading(r,f);computer(r,cam,f,data);
 const footage=data.struct[0];
 const view={...footage,map:picture,source:[0,0,734,405]};
 const samples0=f>=46&&f<=53?12:(f>=44&&f<55||f>=64&&f<=77||f>=108)?7:f>77&&f<90?5:f>90&&f<106?2:1;
 const shutter=opt.shutter??scene.shutter??.48;
 output.render(shutter>0?samples0:1,(dt,draw)=>{
  const t=f+dt*speed,lens=director(t,opt);
  if(t<86)draw(lens,{x:-11,y:-11,w:1942,h:1102,z:-2-910*smoother((t-76)/10),depth:17,color:'#101115',edge:['#78757c','#444149','#4a464a','#585662']});
  if(t<76){
   if(t<50)delivery.field(draw,lens,t,data);else draw(lens,{x:0,y:0,z:0,w:W,h:H,map:data.full});
   draw(lens,{...view,z:2})
  }else{
   for(let j=0;j<data.mats.length;j++){
    let p=data.mats[j],obj=part(p.layer==='view'?view:p,t);
    const lum=1-(p.layer==='panel'?.071:p.layer==='asset'?.016:.041)*smooth((t-75)/10);
    obj.light=lum;if(p.layer==='panel'&&t>122)continue;draw(lens,obj)
   }
  }
 },shutter);
 playout(r,cam,f,data);
 if(f<50){
  delivery.lines(r,cam,f,data,opt,false);
  delivery.lines(r,cam,f,data,opt,true);
  if(data.traffic.order.some(c=>c.hero&&c.start-.7<f&&c.end+.7>f)){
   output.render(shutter?5:1,(dt,draw)=>{let t=f+dt*speed;delivery.photoLayer(draw,director(t,opt),t,data)},shutter*.82)
  }
 }
 splitPaths(r,cam,f,data)
}
module.exports={show,atlas,director,part,materialize};

