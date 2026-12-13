'use strict';
/**
 * commercial-head.cjs — High-taste commercial live-action talking-head renderer.
 * Built empirically from 5 human-edited commercial talking-head benchmarks.
 * Supports 11 native framing/editorial states, Apple Vision foreground matting,
 * solid/dashed white cutout presenter stages, same-source blurred backdrops,
 * dynamic split-screen caption positioning, anti-duplication kinetic typography,
 * subtle mood grades & light-leak transitions, and zero muddy chest scrims.
 */
const {sin,cos,PI,min,max,floor,ceil,round,abs}=Math,TAU=2*PI;

let grainPattern=null;
let deck=[];
const offscreen=new Map();

function getCanvas(o,key,w,h){
 const id=key+'_'+w+'_'+h;
 if(!offscreen.has(id))offscreen.set(id,o.createCanvas(w,h));
 const c=offscreen.get(id);
 const ctx=c.getContext('2d');
 ctx.save();ctx.resetTransform();ctx.clearRect(0,0,w,h);ctx.restore();
 return [c,ctx];
}

function cfont(size,face='bold'){
 const f=({
  bold:'bold',
  body:'body',
  song:'song',
  serif:'song',
  brush:'brush',
  latin:'latin',
  cond:'cond',
  mono:'mono'
 })[face]||'bold';
 return `${round(size)}px "${f}","bold","body","PingFang SC","Hiragino Sans GB","Noto Sans CJK SC",sans-serif`;
}

function easeOut3(x){const t=min(1,max(0,x));return 1-(1-t)**3}
function easeOut4(x){const t=min(1,max(0,x));return 1-(1-t)**4}
function smooth(x){const t=min(1,max(0,x));return t*t*(3-2*t)}
function popSpring(x){
 if(x<=0)return 0;
 if(x>=1)return 1;
 return 1+2.1*(x-1)**3+1.1*(x-1)**2;
}

function cleanCommercialCaption(text,strip){
 if(!strip)return text;
 // Strip trailing Chinese commas/periods/enumeration marks; preserve ?!《》“”
 let out=String(text||'').split('\n').map(line=>{
  let s=line.trim();
  s=s.replace(/[，。、；,.]+$/g,'');
  s=s.replace(/([，。、；])/g,' ');
  s=s.replace(/\s{2,}/g,' ');
  // Fix awkward spaces between digits and Chinese units ("15 岁" -> "15岁", "2018 年" -> "2018年")
  s=s.replace(/(\d)\s+([\u4e00-\u9fff])/g,'$1$2');
  s=s.replace(/([\u4e00-\u9fff])\s+(\d)/g,'$1$2');
  return s.trim();
 }).filter(Boolean).join('\n');
 return out||text;
}

exports.init=async o=>{
 const {p,N,F,asset,createCanvas}=o;
 // Deterministic subtle organic film grain tile (zero per-frame RNG overhead)
 const gc=createCanvas(256,256),gx=gc.getContext('2d');
 const imgd=gx.createImageData(256,256);
 let seed=20261213;
 for(let i=0;i<imgd.data.length;i+=4){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const v=seed>>>24;
  imgd.data[i]=imgd.data[i+1]=imgd.data[i+2]=v;
  imgd.data[i+3]=18;
 }
 gx.putImageData(imgd,0,0);
 grainPattern=o.g.createPattern(gc,'repeat');

 deck=[];
 let cards=p.studio?.cards||[];
 if(!cards.length)cards=Object.keys(p.media||{}).slice(0,12).map(k=>({clip:k}));
 for(const [j,r] of cards.entries()){
  const m=p.cache[r.clip];
  if(!m)continue;
  const q=min(m[1]-1,max(0,round((r.at||0)*F)));
  const im=await asset(r.clip,m[1]===1?0:q);
  deck.push({...r,label:r.label||('素材 '+String(j+1).padStart(2,'0')),im});
 }
};

exports.paint=async o=>{
 const {p,g,W,H,F,i,src,asset,clamp,lerp,local,alpha,matte}=o;
 const cfg=p.studio||{};
 const theme=cfg.theme||{};
 const uS=min(W/1080,H/1920);
 const shot=cfg.shots.find(s=>s.start<=i&&i<s.end)||cfg.shots[0];
 const t=(i-shot.start)/F,d=max(1/F,(shot.end-shot.start)/F),u=clamp(t/d);

 const PAL={
  gold:theme.accent||'#ffd43b',
  crimson:theme.coral||'#ef3b2d',
  crimsonBright:'#ff5548',
  white:theme.white||'#ffffff',
  cyan:theme.mint||'#38bdf8',
  green:'#4ade80',
  ink:theme.ink||'#18181f',
  paper:(theme.paper&&theme.paper[1])||'#eeeff3'
 };
 const accentColor=(name,darkBg=true)=>{
  if(name==='crimson'&&darkBg)return PAL.crimsonBright;
  return PAL[name]||name||PAL.gold;
 };

 // Helpers
 function drawCover(ctx,im,x,y,w,h,fx=.5,fy=.5,scale=1,r=0){
  if(!im)return;
  const baseSc=max(w/im.width,h/im.height)*scale;
  const dw=im.width*baseSc,dh=im.height*baseSc;
  ctx.save();
  ctx.beginPath();
  if(r>0)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
  ctx.clip();
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(im,x+(w-dw)*fx,y+(h-dh)*fy,dw,dh);
  ctx.restore();
 }

 function drawBlurBackdrop(im,dimAlpha=.55,mode='source_blur_dark'){
  if(mode==='pure_black'){
   g.fillStyle='#090a0f';g.fillRect(0,0,W,H);
   // Subtle editorial radial lift so it never feels like dead unlit black
   const rg=g.createRadialGradient(W*.5,H*.38,W*.05,W*.5,H*.45,W*.9);
   rg.addColorStop(0,'rgba(44,50,72,0.22)');rg.addColorStop(1,'rgba(6,7,11,0)');
   g.fillStyle=rg;g.fillRect(0,0,W,H);
   return;
  }
  if(mode==='cool_paper_grey'){
   const lg=g.createLinearGradient(0,0,W*.3,H);
   lg.addColorStop(0,'#e7e9ef');lg.addColorStop(.5,'#f1f2f6');lg.addColorStop(1,'#dfe2ea');
   g.fillStyle=lg;g.fillRect(0,0,W,H);
   if(grainPattern){local(()=>{g.globalAlpha=.45;g.fillStyle=grainPattern;g.fillRect(0,0,W,H)})}
   return;
  }
  if(!im){g.fillStyle='#10121a';g.fillRect(0,0,W,H);return}
  // Ultra-fast 2-stage low-res smooth downsample bokeh (<0.5ms/frame)
  const bw=42,bh=max(42,round(42*H/W));
  const [c1,x1]=getCanvas(o,'blur1',bw,bh);
  drawCover(x1,im,0,0,bw,bh,.5,.5,1.08);
  const [c2,x2]=getCanvas(o,'blur2',bw>>1,bh>>1);
  x2.imageSmoothingQuality='high';
  x2.drawImage(c1,0,0,bw>>1,bh>>1);
  g.save();g.imageSmoothingQuality='high';
  g.drawImage(c2,0,0,W,H);
  g.fillStyle=`rgba(10,12,19,${clamp(dimAlpha)})`;
  g.fillRect(0,0,W,H);
  // Subtle vignette for depth
  const vg=g.createRadialGradient(W*.5,H*.45,W*.25,W*.5,H*.5,H*.75);
  vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(0,0,0,0.42)');
  g.fillStyle=vg;g.fillRect(0,0,W,H);
  g.restore();
 }

 function applyMoodGrade(grade){
  if(!grade||grade==='natural')return;
  local(()=>{
   if(grade==='warm_bright'){
    g.globalCompositeOperation='screen';
    const rg=g.createRadialGradient(W*.5,H*.24,W*.05,W*.5,H*.45,H*.85);
    rg.addColorStop(0,'rgba(255,232,196,0.13)');rg.addColorStop(1,'rgba(255,196,142,0.03)');
    g.fillStyle=rg;g.fillRect(0,0,W,H);
   }else if(grade==='cool_moody'){
    g.fillStyle='rgba(16,32,58,0.22)';g.fillRect(0,0,W,H);
    const vg=g.createRadialGradient(W*.5,H*.42,W*.28,W*.5,H*.48,H*.72);
    vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(6,10,20,0.38)');
    g.fillStyle=vg;g.fillRect(0,0,W,H);
   }else if(grade==='bw_vintage'){
    // Desaturate via canvas luminance pass
    const id=g.getImageData(0,0,W,H),d0=id.data;
    for(let k=0;k<d0.length;k+=4){
     const l=d0[k]*.299+d0[k+1]*.587+d0[k+2]*.114;
     d0[k]=min(255,l*1.04+6);d0[k+1]=min(255,l*1.00+2);d0[k+2]=min(255,l*0.92);
    }
    g.putImageData(id,0,0);
   }else if(grade==='film_green'){
    g.fillStyle='rgba(14,48,40,0.24)';g.fillRect(0,0,W,H);
    const vg=g.createRadialGradient(W*.5,H*.45,W*.25,W*.5,H*.5,H*.72);
    vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(4,16,14,0.42)');
    g.fillStyle=vg;g.fillRect(0,0,W,H);
   }
  });
 }

 function applyLightLeak(){
  if(!shot.lightLeak||t>=.30)return;
  const k=1-smooth(t/.30);
  local(()=>{
   g.globalCompositeOperation='screen';
   const rg=g.createRadialGradient(W*.5,H*.58,W*.04,W*.5,H*.52,W*.85);
   rg.addColorStop(0,`rgba(255,248,232,${.78*k})`);
   rg.addColorStop(.45,`rgba(255,214,158,${.36*k})`);
   rg.addColorStop(1,'rgba(255,200,140,0)');
   g.fillStyle=rg;g.fillRect(0,0,W,H);
  });
 }

 function drawText(s,x,y,size,opts={}){
  const {face='bold',color='#ffffff',align='center',maxW=W*.86,stroke=null,strokeW=0,shadow=true,letterSpacing=0}=opts;
  g.save();
  g.font=cfont(size,face);
  if(letterSpacing)g.letterSpacing=letterSpacing+'px';
  g.textAlign=align;g.textBaseline='alphabetic';
  const rawW=g.measureText(s).width;
  if(rawW>maxW&&rawW>0)g.font=cfont(size*maxW/rawW,face);
  if(shadow){g.shadowColor='rgba(6,8,14,0.72)';g.shadowBlur=14*uS;g.shadowOffsetY=4*uS}
  if(stroke&&strokeW>0){
   g.lineJoin='round';g.lineCap='round';g.lineWidth=strokeW;g.strokeStyle=stroke;
   g.strokeText(s,x,y);
   g.shadowColor='transparent';
  }
  g.fillStyle=color;
  g.fillText(s,x,y);
  g.restore();
 }

 async function getClipFrame(clipKey,offset=0,hold=false){
  if(!clipKey||clipKey==='source')return src;
  const info=p.cache[clipKey];
  if(!info)return null;
  if(info[1]===1)return asset(clipKey,0);
  const idx=offset+i-shot.start;
  return asset(clipKey,hold?min(info[1]-1,max(0,idx)):((idx%info[1])+info[1])%info[1]);
 }

 async function getMaskFrame(){
  if(!p.cache?.mask)return null;
  return asset('mask',min(p.cache.mask[1]-1,i));
 }

 // Keyed foreground presenter into target box with crisp solid or dashed white outline!
 function drawCutoutPresenter(im,mask,dx,dy,dw,dh,outline='solid'){
  if(!im||!mask)return false;
  const cw=max(2,round(dw)),ch=max(2,round(dh));
  const [fgC,fgX]=getCanvas(o,'cutout_fg',cw,ch);
  const [mC,mX]=getCanvas(o,'cutout_m',cw,ch);
  // Draw cover-fitted speaker and identical transform mask
  const fx=shot.fx??.5,fy=shot.fy??.28;
  drawCover(fgX,im,0,0,cw,ch,fx,fy,1.04);
  drawCover(mX,mask,0,0,cw,ch,fx,fy,1.04);
  const md=mX.getImageData(0,0,cw,ch);
  const d0=md.data;
  // Convert grayscale mask into clean alpha + crisp white silhouette
  const [silC,silX]=getCanvas(o,'cutout_sil',cw,ch);
  const sd=silX.createImageData(cw,ch),s0=sd.data;
  for(let k=0;k<d0.length;k+=4){
   const a=d0[k];
   d0[k+3]=a;
   const sa=a>96?min(255,(a-96)*2):0;
   s0[k]=255;s0[k+1]=255;s0[k+2]=255;s0[k+3]=sa;
  }
  mX.putImageData(md,0,0);
  silX.putImageData(sd,0,0);
  fgX.globalCompositeOperation='destination-in';
  fgX.drawImage(mC,0,0);
  fgX.globalCompositeOperation='source-over';

  // Draw sticker outline around silhouette
  if(outline&&outline!=='none'){
   const rad=round((outline==='dashed'?6.5:5.2)*uS);
   if(outline==='dashed'){
    // Paper-cut dashed white contour via checkerboard-striped silhouette halo
    const [dashC,dashX]=getCanvas(o,'cutout_dash',cw+rad*4,ch+rad*4);
    for(let a=0;a<16;a++){
     const ang=a*TAU/16;
     dashX.drawImage(silC,rad*2+cos(ang)*rad,rad*2+sin(ang)*rad);
    }
    // Carve inner body leaving only border ring
    dashX.globalCompositeOperation='destination-out';
    dashX.drawImage(silC,rad*2,rad*2);
    // Apply diagonal dash rhythm mask to the border ring
    dashX.globalCompositeOperation='destination-in';
    dashX.strokeStyle='#ffffff';
    dashX.lineWidth=11*uS;
    for(let p0=-ch;p0<cw+ch;p0+=24*uS){
     dashX.beginPath();dashX.moveTo(p0,0);dashX.lineTo(p0+ch,ch+rad*4);dashX.stroke();
    }
    dashX.globalCompositeOperation='source-over';
    g.save();g.shadowColor='rgba(0,0,0,0.45)';g.shadowBlur=12*uS;
    g.drawImage(dashC,dx-rad*2,dy-rad*2);
    g.restore();
   }else{
    g.save();g.shadowColor='rgba(0,0,0,0.42)';g.shadowBlur=14*uS;g.shadowOffsetY=4*uS;
    for(let a=0;a<16;a++){
     const ang=a*TAU/16;
     g.drawImage(silC,dx+cos(ang)*rad,dy+sin(ang)*rad);
    }
    g.restore();
   }
  }
  g.drawImage(fgC,dx,dy);
  return true;
 }

 function drawPipWindow(im,cx,cy,size,shape='circle_glow',ringColors=null,fx=.5,fy=.30){
  if(!im)return;
  const r=size/2;
  local(()=>{
   if(shape==='square_white'){
    const rad=22*uS;
    g.save();g.shadowColor='rgba(0,0,0,0.52)';g.shadowBlur=24*uS;g.shadowOffsetY=10*uS;
    g.fillStyle='#ffffff';g.beginPath();g.roundRect(cx-r-5*uS,cy-r-5*uS,size+10*uS,size+10*uS,rad+4*uS);g.fill();
    g.restore();
    drawCover(g,im,cx-r,cy-r,size,size,fx,fy,1.12,rad);
   }else{
    // Circular PIP with glow, dashed, or multi-color flag ring
    g.save();
    if(shape==='circle_glow'){
     g.shadowColor='rgba(255,255,255,0.55)';g.shadowBlur=26*uS;
    }else{
     g.shadowColor='rgba(0,0,0,0.45)';g.shadowBlur=18*uS;g.shadowOffsetY=8*uS;
    }
    g.beginPath();g.arc(cx,cy,r,0,TAU);g.fillStyle='#101218';g.fill();
    g.restore();
    g.save();g.beginPath();g.arc(cx,cy,r,0,TAU);g.clip();
    drawCover(g,im,cx-r,cy-r,size,size,fx,fy,1.18);
    g.restore();
    if(shape==='circle_ring'&&Array.isArray(ringColors)&&ringColors.length){
     const lw=10*uS,nSeg=ringColors.length;
     for(let s0=0;s0<nSeg;s0++){
      g.beginPath();
      g.arc(cx,cy,r+lw*.5,-PI/2+s0*TAU/nSeg,-PI/2+(s0+1)*TAU/nSeg);
      g.strokeStyle=ringColors[s0];g.lineWidth=lw;g.stroke();
     }
    }else if(shape==='circle_dashed'){
     g.save();g.setLineDash([12*uS,10*uS]);g.lineWidth=4.5*uS;g.strokeStyle='#ffffff';
     g.beginPath();g.arc(cx,cy,r+7*uS,0,TAU);g.stroke();g.restore();
    }else{
     g.lineWidth=5*uS;g.strokeStyle='#ffffff';
     g.beginPath();g.arc(cx,cy,r+2.5*uS,0,TAU);g.stroke();
    }
   }
  });
 }

 // Draw speaker with optional crisp hard-cut punch-in scale (anchored on eyes fx, fy)
 function drawScaledCamera(im,scale=1,fx=.5,fy=.30){
  if(!im){g.fillStyle='#101218';g.fillRect(0,0,W,H);return}
  let sc=scale;
  if(shot.pan==='in')sc*=1+.07*smooth(u);
  else if(shot.pan==='out')sc*=1+.07*(1-smooth(u));
  drawCover(g,im,0,0,W,H,fx,fy,sc);
 }

 // Apply foreground matte over scaled camera (exact matching scale/fx/fy!)
 function drawScaledMatte(im,mask,scale=1,fx=.5,fy=.30){
  if(!im||!mask)return;
  let sc=scale;
  if(shot.pan==='in')sc*=1+.07*smooth(u);
  else if(shot.pan==='out')sc*=1+.07*(1-smooth(u));
  const [fC,fX]=getCanvas(o,'s_fg',W,H);
  const [mC,mX]=getCanvas(o,'s_m',W,H);
  drawCover(fX,im,0,0,W,H,fx,fy,sc);
  drawCover(mX,mask,0,0,W,H,fx,fy,sc);
  const q=mX.getImageData(0,0,W,H),qd=q.data;
  for(let k=0;k<qd.length;k+=4)qd[k+3]=qd[k];
  mX.putImageData(q,0,0);
  fX.globalCompositeOperation='destination-in';
  fX.drawImage(mC,0,0);
  fX.globalCompositeOperation='source-over';
  g.drawImage(fC,0,0);
 }

 // Render shot by kind
 const kind=shot.kind||'cam';
 const scale=shot.scale||1.0;
 const fx=shot.fx??.5,fy=shot.fy??.30;
 const mask=await getMaskFrame();
 const clipIm=shot.clip?await getClipFrame(shot.clip,shot.offset||0,!!shot.hold):null;

 if(kind==='cam'||kind==='source'||kind==='host'){
  drawScaledCamera(clipIm||src,scale,fx,fy);
  applyMoodGrade(shot.grade);
  // Optional lightweight shoulder badge (strictly outside center face/mic!)
  if(shot.badge){
   const pop=popSpring(t/.24)*clamp((d-t)/.14);
   if(pop>0){
    const bx=shot.side==='left'?W*.21:W*.79,by=H*.25;
    local(()=>{
     g.translate(bx,by+18*(1-pop));g.scale(pop,pop);
     const col=accentColor(shot.accent||'crimson');
     g.font=cfont(34*uS,'bold');
     const tw=min(W*.36,g.measureText(shot.badge).width)+44*uS;
     g.save();g.shadowColor='rgba(0,0,0,0.42)';g.shadowBlur=16*uS;g.shadowOffsetY=5*uS;
     g.fillStyle=col;g.beginPath();g.roundRect(-tw/2,-28*uS,tw,56*uS,14*uS);g.fill();g.restore();
     drawText(shot.badge,0,12*uS,34*uS,{face:'bold',color:col===PAL.gold?PAL.ink:'#ffffff',maxW:tw-24*uS,shadow:false});
    });
   }
  }
  if(shot.tag){
   const a=easeOut3(t/.22);
   alpha(a,()=>drawText(shot.tag,shot.side==='right'?W*.80:W*.20,H*.20,38*uS,{face:'bold',color:'#ffffff',stroke:'#101218d0',strokeW:5*uS}));
  }

 }else if(kind==='behind_hero'){
  drawScaledCamera(src,scale,fx,fy);
  applyMoodGrade(shot.grade);
  // Subtle top atmospheric vignette ONLY behind headroom text (never touching chest!)
  const topV=g.createLinearGradient(0,0,0,H*.36);
  topV.addColorStop(0,'rgba(8,10,16,0.34)');topV.addColorStop(1,'rgba(8,10,16,0)');
  g.fillStyle=topV;g.fillRect(0,0,W,H*.36);

  const hero=shot.title||shot.text||'';
  const entry=popSpring(t/.28)*clamp((d-t)/.16);
  const col=accentColor(shot.accent||'crimson');
  const yHero=H*(shot.yRatio??.175);
  if(hero&&entry>0){
   const lines=hero.split('\n');
   const baseSz=(shot.heroSize||(lines.length>1?168:hero.length<=2?250:hero.length<=4?210:155))*uS;
   local(()=>{
    g.translate(W*.5,yHero+32*(1-entry));
    g.scale(.92+.08*entry,.92+.08*entry);
    lines.forEach((ln,idx)=>{
     const ly=(idx-(lines.length-1)*.5)*baseSz*1.04;
     drawText(ln,0,ly,baseSz,{
      face:shot.face||'song',
      color:col,
      maxW:W*.94,
      stroke:col===PAL.crimson?'rgba(255,255,255,0.16)':'rgba(12,10,18,0.55)',
      strokeW:6*uS,
      letterSpacing:4*uS
     });
    });
   });
  }
  // Foreground person matte right in front of the giant hero text!
  if(mask)drawScaledMatte(src,mask,scale,fx,fy);
  if(shot.sub&&entry>0){
   alpha(easeOut3((t-.08)/.22),()=>drawText(shot.sub,W*.5,H*.62,58*uS,{face:'bold',color:'#ffffff',stroke:'#0e1018e0',strokeW:7*uS}));
  }

 }else if(kind==='person_front'){
  // Seamless background replacement behind live keyed speaker (celebrity/product photo or music player UI!)
  const entry=easeOut3(t/.26);
  if(shot.player){
   // Grounded half-wall music player backdrop: keeps lower real room/sofa intact with smooth alpha feather!
   drawScaledCamera(src,scale,fx,fy);
   const bgH=round(H*.58);
   const [pC,pX]=getCanvas(o,'pf_player',W,bgH);
   const tone=shot.player.tone||'purple';
   const bgGrad=pX.createLinearGradient(0,0,0,bgH);
   if(tone==='crimson'||tone==='warm'){
    bgGrad.addColorStop(0,'#7b1724');bgGrad.addColorStop(.65,'#490d16');bgGrad.addColorStop(1,'#24080d');
   }else if(tone==='blue'||tone==='tech'){
    bgGrad.addColorStop(0,'#123154');bgGrad.addColorStop(.65,'#0b1c34');bgGrad.addColorStop(1,'#07101f');
   }else{
    bgGrad.addColorStop(0,'#45385c');bgGrad.addColorStop(.65,'#241d35');bgGrad.addColorStop(1,'#141020');
   }
   pX.fillStyle=bgGrad;pX.fillRect(0,0,W,bgH);
   if(clipIm){
    pX.save();pX.globalAlpha=.24;drawCover(pX,clipIm,0,0,W,bgH,.5,.30,1.06+.04*u);pX.restore();
   }
   // Feather bottom 22% of upper player backdrop cleanly back into real sofa/room!
   pX.globalCompositeOperation='destination-in';
   const ag=pX.createLinearGradient(0,0,0,bgH);
   ag.addColorStop(0,'rgba(255,255,255,1)');ag.addColorStop(.76,'rgba(255,255,255,1)');ag.addColorStop(1,'rgba(255,255,255,0)');
   pX.fillStyle=ag;pX.fillRect(0,0,W,bgH);
   pX.globalCompositeOperation='source-over';
   g.drawImage(pC,0,0);
   // Top album/song header + lyric cleanly positioned in headroom above speaker hair!
   drawText(shot.player.artist||'NOW PLAYING',W*.5,H*.075,26*uS,{face:'mono',color:'rgba(255,255,255,0.78)',letterSpacing:3*uS,shadow:false});
   drawText(shot.player.song||shot.title||'',W*.5,H*.132,60*uS,{face:'latin',color:'#ffffff',maxW:W*.88});
   if(shot.player.lyric){
    drawText(shot.player.lyric,W*.5,H*.182,34*uS,{face:'song',color:PAL.gold,maxW:W*.86});
   }
  }else if(clipIm){
   // Keep lower real camera bright & natural; feather upper replacement backdrop smoothly into alpha!
   drawScaledCamera(src,scale,fx,fy);
   const bgH=shot.fullBg?H:round(H*.58);
   const kb=1+.06*u;
   const [uC,uX]=getCanvas(o,'pf_upper',W,bgH);
   drawCover(uX,clipIm,0,0,W,bgH,.5,shot.clipFy??.24,kb);
   if(shot.dim){uX.fillStyle=`rgba(8,10,16,${clamp(shot.dim)})`;uX.fillRect(0,0,W,bgH)}
   if(!shot.fullBg){
    // Soft vertical alpha feather on bottom 22% of upper backdrop (zero dark band on speaker's sofa/arms!)
    uX.globalCompositeOperation='destination-in';
    const ag=uX.createLinearGradient(0,0,0,bgH);
    ag.addColorStop(0,'rgba(255,255,255,1)');
    ag.addColorStop(.76,'rgba(255,255,255,1)');
    ag.addColorStop(1,'rgba(255,255,255,0)');
    uX.fillStyle=ag;uX.fillRect(0,0,W,bgH);
    uX.globalCompositeOperation='source-over';
   }
   alpha(entry,()=>g.drawImage(uC,0,0));
  }else{
   drawScaledCamera(src,scale,fx,fy);
  }
  if(shot.tag){
   const tx=shot.tagSide==='right'?W*.78:W*.22,ty=H*(shot.tagY??.16);
   alpha(easeOut3((t-.05)/.20),()=>drawText(shot.tag,tx,ty,44*uS,{face:'bold',color:'#ffffff',stroke:'#0a0c12cc',strokeW:6*uS}));
  }
  if(shot.title&&!shot.player){
   alpha(easeOut3(t/.24),()=>drawText(shot.title,W*.5,H*.12,62*uS,{face:'song',color:'#ffffff',stroke:'#0a0c12cc',strokeW:6*uS}));
  }
  // Keyed live speaker standing cleanly in front!
  if(mask){
   drawScaledMatte(src,mask,scale,fx,fy);
  }else{
   // Graceful fallback if mask missing: framed speaker in lower half
   drawPipWindow(src,W*.5,H*.68,W*.52,'circle_glow',null,fx,fy);
  }

 }else if(kind==='cutout_stage'){
  // #1 Commercial Talking-Head Workhorse: cohesive backdrop + upper visual slot + bottom cutout presenter with white outline!
  const bmode=shot.backdrop||'source_blur_dark';
  drawBlurBackdrop(bmode==='broll_blur_echo'&&clipIm?clipIm:src,shot.dim??.40,bmode);
  const darkBg=bmode!=='cool_paper_grey';
  const primaryTxt=darkBg?'#ffffff':PAL.ink;
  const subTxt=darkBg?'rgba(255,255,255,0.82)':'#4a4d5a';
  const slot=shot.slot||(clipIm?'broll':(shot.lines?.length?'bullets':'board'));
  const entry=easeOut3(t/.28);

  // Upper showcase zone: spacious 94%-wide B-roll (eliminating cramped dark-box stamp feel!)
  if(slot==='broll'&&clipIm){
   const bw=W*.94,bh=bw*9/16,bx=(W-bw)/2,by=H*.14;
   local(()=>{
    g.translate(W/2,by+bh/2+24*(1-entry));g.scale(.95+.05*entry,.95+.05*entry);
    g.save();g.shadowColor='rgba(0,0,0,0.44)';g.shadowBlur=32*uS;g.shadowOffsetY=12*uS;
    g.fillStyle='#101218';g.beginPath();g.roundRect(-bw/2,-bh/2,bw,bh,18*uS);g.fill();g.restore();
    drawCover(g,clipIm,-bw/2,-bh/2,bw,bh,.5,.35,1+.06*u,16*uS);
   });
   if(shot.title){
    alpha(entry,()=>drawText(shot.title,W*.5,by-30*uS,52*uS,{face:'bold',color:darkBg?PAL.gold:PAL.crimson,maxW:W*.88,shadow:darkBg}));
   }
  }else if(slot==='bullets'){
   if(shot.title){
    alpha(entry,()=>drawText(shot.title,W*.5,H*.15,58*uS,{face:'song',color:darkBg?PAL.gold:PAL.ink,maxW:W*.86,shadow:darkBg}));
   }
   const rows=(shot.lines||[]).slice(0,4);
   const startY=H*(shot.title?.23:.18),gap=H*.088;
   rows.forEach((ln,idx)=>{
    const cueF=shot.cues?.[idx]??(shot.start+round(idx*.45*F));
    const p0=popSpring((i-cueF)/(F*.24));
    if(p0<=0)return;
    const x0=W*.12,y0=startY+idx*gap;
    alpha(min(1,p0),()=>{
     local(()=>{
      g.translate(x0+42*(1-min(1,p0)),y0);
      const cw=W*.76,ch=H*.068;
      g.fillStyle=darkBg?'rgba(255,255,255,0.11)':'rgba(255,255,255,0.92)';
      g.save();g.shadowColor='rgba(0,0,0,0.22)';g.shadowBlur=16*uS;g.shadowOffsetY=6*uS;
      g.beginPath();g.roundRect(0,-ch*.62,cw,ch,16*uS);g.fill();g.restore();
      // Accent bullet dot / index badge
      const bcol=idx===rows.length-1?accentColor(shot.accent||'gold'):PAL.cyan;
      g.fillStyle=bcol;g.beginPath();g.arc(36*uS,-ch*.12,11*uS,0,TAU);g.fill();
      drawText(ln,68*uS,2*uS,40*uS,{face:'bold',color:primaryTxt,align:'left',maxW:cw-90*uS,shadow:false});
     });
    });
   });
  }else if(slot==='icons'){
   if(shot.title)alpha(entry,()=>drawText(shot.title,W*.5,H*.14,54*uS,{face:'bold',color:primaryTxt,shadow:darkBg}));
   const rows=(shot.lines||[]).slice(0,3);
   const n=max(1,rows.length),cw=min(W*.27,(W*.86-(n-1)*24*uS)/n),ch=cw*1.12;
   const totalW=n*cw+(n-1)*24*uS,sx=(W-totalW)/2;
   rows.forEach((ln,idx)=>{
    const cueF=shot.cues?.[idx]??(shot.start+round(idx*.4*F));
    const p0=popSpring((i-cueF)/(F*.24));
    if(p0<=0)return;
    const cx=sx+idx*(cw+24*uS)+cw/2,cy=H*.32;
    local(()=>{
     g.translate(cx,cy+30*(1-min(1,p0)));g.scale(p0,p0);
     g.save();g.shadowColor='rgba(0,0,0,0.35)';g.shadowBlur=22*uS;g.shadowOffsetY=10*uS;
     g.fillStyle=darkBg?'rgba(24,28,42,0.88)':'#ffffff';
     g.beginPath();g.roundRect(-cw/2,-ch/2,cw,ch,22*uS);g.fill();g.restore();
     g.strokeStyle=idx===n-1?PAL.gold:'rgba(255,255,255,0.22)';g.lineWidth=3*uS;
     g.beginPath();g.roundRect(-cw/2,-ch/2,cw,ch,22*uS);g.stroke();
     drawText(String(idx+1).padStart(2,'0'),0,-ch*.14,52*uS,{face:'cond',color:idx===n-1?PAL.gold:PAL.cyan,shadow:false});
     drawText(ln,0,ch*.26,34*uS,{face:'bold',color:primaryTxt,maxW:cw-24*uS,shadow:false});
    });
   });
  }else if(slot==='tilt3d'){
   const rows=(shot.lines||[shot.title||'']).slice(0,3);
   rows.forEach((ln,idx)=>{
    const cueF=shot.cues?.[idx]??(shot.start+round(idx*.35*F));
    const p0=easeOut3((i-cueF)/(F*.26));
    if(p0<=0)return;
    local(()=>{
     const cy=H*(.20+idx*.115);
     g.translate(W*.52,cy+28*(1-p0));
     g.transform(1,-.08*(idx%2?1:-1),-.12,1,0,0);
     const isHot=idx===rows.length-1;
     drawText(ln,0,0,(isHot?78:62)*uS,{face:'song',color:isHot?accentColor(shot.accent||'gold'):primaryTxt,maxW:W*.82,shadow:darkBg});
    });
   });
  }else{
   // Editorial split board (like human_03 cool_paper_grey typography board!)
   const rows=(shot.lines||[shot.title||'']).slice(0,3);
   rows.forEach((ln,idx)=>{
    const cueF=shot.cues?.[idx]??(shot.start+round(idx*.38*F));
    const p0=popSpring((i-cueF)/(F*.25));
    if(p0<=0)return;
    const isMid=rows.length===3?idx===1:idx===rows.length-1;
    const col=isMid?accentColor(shot.accent||'crimson'):(idx===0?primaryTxt:subTxt);
    const cy=H*(.21+idx*.115);
    alpha(min(1,p0),()=>drawText(ln,W*.5,cy+20*(1-min(1,p0)),(isMid?86:64)*uS,{face:'song',color:col,maxW:W*.86,shadow:darkBg}));
   });
  }

  // Bottom cutout live presenter (flush bottom-left or bottom-center, 42% height, crisp white sticker outline!)
  const pH=H*(shot.cutoutScale??.42),pW=pH*(W/H)*.96;
  const px=shot.anchor==='center'?(W-pW)/2:0;
  const py=H-pH+H*.015;
  const outline=shot.outline||'solid';
  if(!drawCutoutPresenter(src,mask,px,py,pW,pH,outline)){
   drawPipWindow(src,shot.anchor==='center'?W*.5:W*.23,H*.78,W*.34,'circle_glow',null,fx,fy);
  }

 }else if(kind==='split'){
  // 50/50 Top Speaker / Bottom Moving Media or Ken Burns Photo (caption auto-shifts to Y=50.5%!)
  const mid=round(H*.50);
  drawCover(g,src,0,0,W,mid,fx,shot.fy??.26,shot.scale??1.04);
  const botIm=clipIm||(deck[0]?.im);
  if(botIm){
   const kb=shot.kenBurns===false?1:(1+.08*u);
   drawCover(g,botIm,0,mid,W,H-mid,.5,shot.clipFy??.35,kb);
  }else{
   drawBlurBackdrop(src,.5,'source_blur_dark');
  }
  applyMoodGrade(shot.grade);
  // Crisp hair-thin luminous seam divider
  g.fillStyle='rgba(255,255,255,0.70)';g.fillRect(0,mid-2*uS,W,4*uS);
  if(shot.tag){
   // Position tag cleanly in lower-left corner of bottom panel, zero collision with mid-seam caption!
   alpha(easeOut3(t/.2),()=>drawText(shot.tag,W*.05,H*.94,32*uS,{face:'bold',color:PAL.gold,align:'left',stroke:'#0a0c12dc',strokeW:5*uS}));
  }

 }else if(kind==='pip_focus'){
  // Cohesive backdrop + centered glowing/dashed/flag-ring/square live speaker PIP + crisp title below
  const bmode=shot.backdrop||'source_blur_dark';
  drawBlurBackdrop(src,shot.dim??.62,bmode);
  const darkBg=bmode!=='cool_paper_grey';
  const entry=popSpring(t/.28);
  const pipSize=W*(shot.pipSize??.36);
  const pipY=H*(shot.pipY??.35);
  local(()=>{
   g.translate(W*.5,pipY);g.scale(.86+.14*entry,.86+.14*entry);g.translate(-W*.5,-pipY);
   drawPipWindow(src,W*.5,pipY,pipSize,shot.pipShape||'circle_glow',shot.ringColors,fx,fy);
  });
  if(shot.badge){
   alpha(easeOut3(t/.2),()=>drawText(shot.badge,W*.5,pipY-pipSize*.5-36*uS,34*uS,{face:'mono',color:PAL.gold,letterSpacing:3*uS,shadow:darkBg}));
  }
  if(shot.title){
   const lines=shot.title.split('\n');
   lines.forEach((ln,idx)=>{
    alpha(easeOut3((t-.05*idx)/.24),()=>drawText(ln,W*.5,H*.56+idx*90*uS,72*uS,{
     face:shot.face||'song',
     color:idx===lines.length-1&&lines.length>1?accentColor(shot.accent||'gold',darkBg):(darkBg?'#ffffff':PAL.ink),
     maxW:W*.86,
     stroke:darkBg?'rgba(8,10,16,0.75)':null,
     strokeW:darkBg?5*uS:0,
     shadow:darkBg
    }));
   });
  }
  if(shot.subtitle){
   alpha(easeOut3((t-.12)/.24),()=>drawText(shot.subtitle,W*.5,H*.64,38*uS,{face:'body',color:darkBg?'rgba(255,255,255,0.78)':'#4a4d5a',maxW:W*.84,shadow:false}));
  }

 }else if(kind==='pip_stack'){
  // 2-3 vertically stacked items on left + staggered labels + optional vertical summary gold word on right!
  // Semantic safety: only show live host PIP when shot.showHost is true (e.g. host enumerating own points);
  // for third-party quotes/critics, render distinct itemClips or crisp numbered badges (NEVER clone host face as critics!)
  const bmode=shot.backdrop||'source_blur_dark';
  drawBlurBackdrop(src,shot.dim??.64,bmode);
  const rows=(shot.lines||['要点一','要点二','要点三']).slice(0,3);
  const n=rows.length,pipSz=W*(n===3?.22:.25);
  const startY=H*(n===3?.24:.30),gap=H*(n===3?.175:.21);
  const hasSum=!!shot.summary;
  const pipX=W*(hasSum?.22:.28);
  const itemClips=Array.isArray(shot.itemClips)?shot.itemClips:[];
  for(let idx=0;idx<rows.length;idx++){
   const ln=rows[idx];
   const cueF=shot.cues?.[idx]??(shot.start+round(idx*.55*F));
   const p0=popSpring((i-cueF)/(F*.24));
   if(p0<=0)continue;
   const cy=startY+idx*gap;
   const itemIm=itemClips[idx]?(await getClipFrame(itemClips[idx],0,true)):null;
   local(()=>{
    g.translate(pipX,cy);g.scale(p0,p0);g.translate(-pipX,-cy);
    if(itemIm||shot.showHost===true){
     drawPipWindow(itemIm||src,pipX,cy,pipSz,shot.pipShape||'circle_glow',null,fx,fy);
    }else{
     // Clean numbered editorial badge circle (zero cloned-host semantic blunder!)
     const r=pipSz*.38;
     g.save();g.shadowColor='rgba(0,0,0,0.45)';g.shadowBlur=18*uS;
     g.fillStyle='rgba(255,255,255,0.12)';g.beginPath();g.arc(pipX,cy,r,0,TAU);g.fill();
     g.strokeStyle=idx===n-1?PAL.gold:'rgba(255,255,255,0.75)';g.lineWidth=4*uS;g.stroke();g.restore();
     drawText(String(idx+1).padStart(2,'0'),pipX,cy+22*uS,58*uS,{face:'cond',color:idx===n-1?PAL.gold:'#ffffff',shadow:false});
    }
   });
   alpha(min(1,p0),()=>drawText(ln,pipX+pipSz*.58+24*uS,cy+18*uS,54*uS,{
    face:'bold',
    color:idx===n-1&&!hasSum?PAL.gold:'#ffffff',
    align:'left',
    maxW:W*(hasSum?.38:.54),
    stroke:'#0b0d14cc',
    strokeW:5*uS
   }));
  }
  if(hasSum){
   const sumCue=shot.cues?.[n]??(shot.start+round(n*.55*F));
   const sp=popSpring((i-sumCue)/(F*.26));
   if(sp>0){
    const chars=Array.from(shot.summary);
    const sz=min(86*uS,(H*.52)/max(1,chars.length));
    const sy=H*.23;
    local(()=>{
     g.translate(W*.86,sy+H*.22);g.scale(sp,sp);g.translate(-W*.86,-(sy+H*.22));
     chars.forEach((ch,ci)=>{
      drawText(ch,W*.86,sy+ci*sz*1.08,sz,{face:'song',color:accentColor(shot.accent||'gold'),stroke:'#120c05d8',strokeW:7*uS});
     });
    });
   }
  }

 }else if(kind==='broll_blur'){
  // 16:9 cinematic B-roll centered with same-source heavily blurred vertical echo above/below (ZERO black bars!)
  const im=clipIm||(deck[0]?.im)||src;
  drawBlurBackdrop(im,shot.dim??.44,'broll_blur_echo');
  const bw=W,bh=round(W*9/16),by=round(H*.46-bh/2);
  const kb=shot.kenBurns===false?1:(1+.07*u);
  g.save();g.shadowColor='rgba(0,0,0,0.45)';g.shadowBlur=32*uS;
  drawCover(g,im,0,by,bw,bh,.5,.45,kb);
  g.restore();
  applyMoodGrade(shot.grade);
  if(shot.title){
   alpha(easeOut3(t/.24),()=>drawText(shot.title,W*.5,by-38*uS,52*uS,{face:'song',color:PAL.gold,maxW:W*.88}));
  }

 }else if(kind==='dual_stat'){
  // Pure black editorial frame + scaled inner vertical speaker + bold top & bottom gold headline stats!
  drawBlurBackdrop(null,1,'pure_black');
  const innerW=round(W*.66),innerH=round(H*.56),ix=round((W-innerW)/2),iy=round((H-innerH)/2);
  const entry=easeOut3(t/.24);
  local(()=>{
   g.translate(W/2,H/2);g.scale(.92+.08*entry,.92+.08*entry);g.translate(-W/2,-H/2);
   drawCover(g,src,ix,iy,innerW,innerH,fx,fy,shot.scale??1.05,18*uS);
   g.strokeStyle='rgba(255,255,255,0.28)';g.lineWidth=3*uS;
   g.beginPath();g.roundRect(ix,iy,innerW,innerH,18*uS);g.stroke();
  });
  const col=accentColor(shot.accent||'gold');
  if(shot.topStat){
   alpha(entry,()=>drawText(shot.topStat,W*.5,iy-44*uS,74*uS,{face:'bold',color:col,maxW:W*.90}));
  }
  if(shot.bottomStat){
   alpha(easeOut3((t-.14)/.24),()=>drawText(shot.bottomStat,W*.5,iy+innerH+92*uS,74*uS,{face:'bold',color:col,maxW:W*.90}));
  }

 }else if(kind==='staircase'){
  // Clean camera (or crisp punch-in) + diagonal/staggered 2-3 accumulating phrases cleanly in lower-third below face!
  drawScaledCamera(src,scale,fx,fy);
  applyMoodGrade(shot.grade);
  if(shot.ghost){
   alpha(.22*easeOut3(t/.25),()=>drawText(shot.ghost,W*.5,H*.68,148*uS,{face:'song',color:'#ffffff',maxW:W*.94,shadow:false}));
  }
  const rows=(shot.lines||[shot.title||'']).slice(0,4);
  const n=rows.length,baseY=H*.63-(n-1)*44*uS;
  rows.forEach((ln,idx)=>{
   const cueF=shot.cues?.[idx]??(shot.start+round(idx*.42*F));
   const p0=popSpring((i-cueF)/(F*.20));
   if(p0<=0)return;
   const xOff=(idx-(n-1)*.5)*105*uS;
   const y0=baseY+idx*106*uS;
   const isLast=idx===n-1&&n>1;
   local(()=>{
    g.translate(W*.5+xOff,y0+24*(1-min(1,p0)));g.scale(p0,p0);
    drawText(ln,0,0,(isLast?92:78)*uS,{
     face:shot.face||'bold',
     color:isLast?accentColor(shot.accent||'gold',true):'#ffffff',
     maxW:W*.78,
     stroke:'#0b0d14f4',
     strokeW:10*uS
    });
   });
  });

 }else if(kind==='collage'||kind==='signoff'){
  // Full-width / room-bleed dynamic Ken Burns photo OR multi-tile collage + optional hero quote (no static PPT!)
  const cards=Array.isArray(shot.cards)&&shot.cards.length?shot.cards:null;
  if(cards){
   // Growth-history / multi-photo dynamic Ken Burns collage over blurred source margin!
   drawBlurBackdrop(src,.35,'source_blur_dark');
   const cols=cards.length>=6?3:2,rows=ceil(cards.length/cols);
   const zoomProg=1+.10*smooth(u);
   const gridW=W*.92,gridH=min(H*.62,gridW*rows/cols*.95);
   local(()=>{
    g.translate(W/2,H*.44);g.scale(zoomProg,zoomProg);g.translate(-gridW/2,-gridH/2);
    const cw=gridW/cols,ch=gridH/rows,pad=6*uS;
    for(let idx=0;idx<cards.length;idx++){
     const key=cards[idx],dItem=deck.find(x=>x.clip===key);
     if(!dItem?.im)continue;
     const gx0=(idx%cols)*cw+pad/2,gy0=floor(idx/cols)*ch+pad/2;
     drawCover(g,dItem.im,gx0,gy0,cw-pad,ch-pad,.5,.26,1,8*uS);
    }
   });
  }else if(clipIm){
   // Full-bleed or 84% hero frame with mandatory Ken Burns movement!
   const kb=shot.kenBurns===false?1:(1+.09*smooth(u));
   if(shot.roomMargin){
    drawBlurBackdrop(src,.35,'source_blur_dark');
    const fw=W*.92,fh=H*.72;
    drawCover(g,clipIm,(W-fw)/2,H*.12,fw,fh,.5,shot.clipFy??.30,kb,14*uS);
   }else{
    drawCover(g,clipIm,0,0,W,H,.5,shot.clipFy??.30,kb);
   }
  }else{
   drawScaledCamera(src,scale,fx,fy);
  }
  applyMoodGrade(shot.grade);
  if(grainPattern){local(()=>{g.globalAlpha=.30;g.fillStyle=grainPattern;g.fillRect(0,0,W,H)})}
  if(shot.title){
   const lines=shot.title.split('\n');
   const yBase=H*(shot.titleY??(cards?.46:.70));
   const entry=easeOut4(t/.28);
   lines.forEach((ln,idx)=>{
    alpha(entry,()=>drawText(ln,W*.5,yBase+idx*108*uS+(1-entry)*24*uS,(lines.length>1?88:106)*uS,{
     face:shot.face||'song',
     color:idx===lines.length-1&&lines.length>1?accentColor(shot.accent||'gold'):'#ffffff',
     maxW:W*.88,
     stroke:'#0b0c12ea',
     strokeW:8*uS
    }));
   });
  }
  if(shot.subtitle){
   alpha(easeOut3((t-.14)/.26),()=>drawText(shot.subtitle,W*.5,H*((shot.titleY??.70)+.12),42*uS,{face:'bold',color:PAL.gold,stroke:'#0b0c12d8',strokeW:6*uS}));
  }

 }else if(kind==='compare'){
  // Same-timecode top/bottom split comparison
  drawBlurBackdrop(src,.62,'pure_black');
  const keys=(shot.cards||[]).slice(0,2);
  for(let j=0;j<2;j++){
   const im=keys[j]?(await getClipFrame(keys[j],shot.offset||0,true)):src;
   const bw=W*.88,bh=H*.34,bx=(W-bw)/2,by=H*(j===0?.13:.51);
   drawCover(g,im,bx,by,bw,bh,.5,.30,1,18*uS);
   const lbl=(shot.lines&&shot.lines[j])||(j===0?'粗剪原轨':'精修成片');
   drawText(lbl,bx+24*uS,by+52*uS,34*uS,{face:'bold',color:j===1?PAL.gold:'#ffffff',align:'left',stroke:'#0a0c12e0',strokeW:5*uS});
  }

 }else if(kind==='orbit'){
  // Native 3D rotating media ring with real Apple Vision foreground matte occlusion!
  drawScaledCamera(src,1,fx,fy);
  const count=min(shot.count||6,max(2,deck.length||6));
  const q=easeOut3((t+.03)/.45)*easeOut3((d-t)/.26);
  const angles=Array.from({length:count},(_,j)=>{const a=j*TAU/count+(i/F)*1.05;return{a,z:cos(a),j}}).sort((a,b)=>a.z-b.z);
  const drawLayer=front=>{
   for(const {a,z,j} of angles){
    if((z>=0)!==front)continue;
    const item=deck[j%max(1,deck.length)];
    if(!item?.im)continue;
    const cx=W*.5+sin(a)*W*.42*q;
    const cy=H*.52+z*H*.10-H*.03*sin(a);
    const cw=(W*.22+z*W*.09)*q,ch=cw/1.55;
    local(()=>{
     g.translate(cx,cy);g.rotate(.04*sin(a));
     g.save();g.shadowColor='rgba(0,0,0,0.45)';g.shadowBlur=22*uS;g.shadowOffsetY=10*uS;
     g.fillStyle='#ffffff';g.beginPath();g.roundRect(-cw/2-4*uS,-ch/2-4*uS,cw+8*uS,ch+8*uS,12*uS);g.fill();g.restore();
     drawCover(g,item.im,-cw/2,-ch/2,cw,ch,.5,.30,1,9*uS);
    });
   }
  };
  drawLayer(false);
  if(mask&&shot.occlusion!==false)drawScaledMatte(src,mask,1,fx,fy);
  drawLayer(true);

 }else if(kind==='reveal'){
  // Zero-spoiler suspense answer card over clean live camera
  drawScaledCamera(src,scale,fx,fy);
  applyMoodGrade(shot.grade);
  const hit=shot.revealAt??shot.start,live=i>=hit;
  const entry=popSpring(t/.24);
  const cw=W*.76,ch=H*.14,cy=H*.24;
  local(()=>{
   g.translate(W*.5,cy);g.scale(entry,entry);
   g.save();g.shadowColor='rgba(0,0,0,0.45)';g.shadowBlur=28*uS;g.shadowOffsetY=10*uS;
   g.fillStyle='rgba(16,18,26,0.88)';g.beginPath();g.roundRect(-cw/2,-ch/2,cw,ch,22*uS);g.fill();g.restore();
   g.strokeStyle=live?PAL.gold:'rgba(255,255,255,0.24)';g.lineWidth=3*uS;
   g.beginPath();g.roundRect(-cw/2,-ch/2,cw,ch,22*uS);g.stroke();
   drawText(shot.question||'答案是',0,-ch*.12,32*uS,{face:'body',color:'rgba(255,255,255,0.78)',shadow:false});
   drawText(live?shot.answer:'?',0,ch*.30,78*uS,{face:'cond',color:live?PAL.gold:'#ffffff',shadow:false});
  });
 }

 applyLightLeak();

 // Optional minimal top-left brand pill (only if brand non-empty)
 if(cfg.brand&&shot.brand!==false&&kind!=='signoff'){
  drawText(cfg.brand,W*.07,H*.065,28*uS,{face:'bold',color:'rgba(255,255,255,0.82)',align:'left',stroke:'#0a0c1299',strokeW:4*uS,shadow:false});
 }

 // Commercial high-taste subtitles (auto-suppressed on hero-caption replacement shots; auto Y-shift on split!)
 const replacesCap=shot.replacesCaption??(kind==='staircase'||(kind==='collage'&&!!shot.title));
 if(cfg.subtitles!==false&&shot.captions!==false&&!replacesCap){
  const capIdx=(p.captions||[]).findIndex(([a,b])=>i>=a&&i<b);
  if(capIdx>=0){
   const [cs,ce,rawBody]=p.captions[capIdx];
   const key=cfg.focus?.[String(capIdx+1)]||'';
   const wordAt=cfg.focusAt?.[String(capIdx+1)]??cs;
   const hot=i>=wordAt;
   const hidden=(cfg.hideUntilFocus||[]).includes(capIdx+1)&&!hot;
   const body=cleanCommercialCaption(rawBody,cfg.stripPunctuation!==false);
   const yRatio=kind==='split'?(cfg.splitCaptionY??.505):(kind==='cutout_stage'?.565:(cfg.captionY??.735));
   const baseY=H*yRatio;
   const baseSz=(cfg.fontSize||56)*uS;
   const pop=easeOut3((i-cs+1)/4);
   let lines=body.split('\n');
   // Smart Chinese wrap ONLY when > 13 display units; never split inside quotes, English tokens, or focus keyword
   const unitLen=s=>Array.from(s).reduce((a,ch)=>a+(ch.charCodeAt(0)>127?1:.55),0);
   if(lines.length===1&&unitLen(body)>13){
    const ki=key?body.indexOf(key):-1;
    const cands=[];
    for(let j=4;j<=body.length-4;j++){
     const prev=body[j-1],nxt=body[j];
     if(/[A-Za-z0-9]/.test(prev)&&/[A-Za-z0-9]/.test(nxt))continue;
     if(/[「《“‘(（]/.test(prev)||/[」》”’)）]/.test(nxt))continue;
     if(ki>=0&&j>ki&&j<ki+key.length)continue;
     // Prefer natural space / particle boundary (的/了/是/在/把/和/与/给/让)
     const bonus=(prev===' '||nxt===' '||/[的了是在把和与给让]/.test(prev))?-2.5:0;
     cands.push([abs(j-body.length*.5)+bonus,j]);
    }
    if(cands.length){
     cands.sort((a,b)=>a[0]-b[0]);
     const best=cands[0][1];
     lines=[body.slice(0,best).trim(),body.slice(best).trim()];
    }
   }
   const sz=lines.length>1?baseSz*.90:baseSz;
   lines.forEach((ln,li)=>{
    const ly=baseY-(lines.length-li-1)*sz*1.28+6*(1-pop)*uS;
    g.save();
    g.font=cfont(sz,'bold');
    g.textAlign='left';g.textBaseline='alphabetic';
    const ki=key?ln.indexOf(key):-1;
    const segs=key&&ki>=0?[ln.slice(0,ki),key,ln.slice(ki+key.length)]:[ln];
    const ws=segs.map(s=>g.measureText(s).width);
    const tot=ws.reduce((a,b)=>a+b,0);
    const maxW=W*.84;
    const scX=tot>maxW?maxW/tot:1;
    g.translate(W*.5,ly);
    g.scale(scX,scX);
    g.lineJoin='round';g.lineCap='round';g.lineWidth=7.5*uS;
    let x=-tot/2;
    for(let si=0;si<segs.length;si++){
     const part=segs[si];
     if(part&&!(si===1&&hidden)){
      const isHot=si===1&&hot;
      g.save();
      if(isHot){
       const kp=1+.06*sin(PI*clamp((i-wordAt)/7));
       g.translate(x+ws[si]/2,0);g.scale(kp,kp);g.translate(-(x+ws[si]/2),0);
      }
      g.shadowColor='rgba(4,6,12,0.82)';g.shadowBlur=12*uS;g.shadowOffsetY=4*uS;
      g.strokeStyle='rgba(12,14,22,0.94)';
      g.strokeText(part,x,0);
      g.shadowColor='transparent';
      g.fillStyle=isHot?PAL.gold:'#ffffff';
      g.fillText(part,x,0);
      g.restore();
     }
     x+=ws[si];
    }
    g.restore();
   });
  }
 }
};
