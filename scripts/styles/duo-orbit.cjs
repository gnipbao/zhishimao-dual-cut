'use strict';
// The same Three.js scene clock drives occluded film planes and the free-standing guide.
const THREE=require('../../vendor/three.cjs');
const {samples,raster}=require('./stage3d.cjs');
const {cat}=require('./kitten.cjs');
const {clamp,ease,smooth,smoother,mix,interpolate}=require('./projection.cjs');
const {sin,cos,PI,max,min,abs}=Math,TAU=PI*2;
const dark='#131625',paper='#fffaf0',teal='#69efe0',sun='#ffdc70';
const colors=['#f2b992','#80dace','#eb926c','#e1c7f4','#83acce','#69dfd9','#f9b86e','#f3acbb'];
let last=null;
function build(r){
 const {getfont,createCanvas,tools:{box:B,line:L,label:T,fit}}=r;
 const cam=new THREE.PerspectiveCamera(2*Math.atan(480/1115)*180/PI,720/960,10,5000);
 cam.position.set(0,0,1115);cam.lookAt(0,0,0);cam.updateMatrixWorld(true);
 const v=new THREE.Vector3();
 const facing={project:(x,y,z)=>{v.set(x-360,480-y,z).project(cam);return [360*(v.x+1),480*(1-v.y),1115/(1115-z)]}};
 const cards=Array.from({length:8},(_,j)=>{
  const im=createCanvas(408,260),a=im.getContext('2d'),q=r.deck[j%r.deck.length];
  B(a,0,0,408,260,'#e5e4ec',11);B(a,4,4,400,252,'#161826',9);
  for(let l=0;l<20;l++)for(let y of [11,240])B(a,12+19.37*l,y,10,8,'#c8ccdc',1.35);
  fit(a,q.im,8,23,392,211,5,'fill',.5,q.fy??.49);
  B(a,7,206,394,28,'#11141baf');
  B(a,10,206,6,28,colors[j]);
  T(a,'0'+(j+1),29,227,19,colors[j],'mono','left',43);
  T(a,q.label,83,227,19,paper,'bold','left',175);
  for(let l=0;l<4;l++)B(a,313+19*l,215,12,10,l===j%4?colors[j]:'#f1f2ff77',1);
  return samples(r,im,1);
 });
 return {cards,facing,owner:r.shot}
}
function orbit(r){
 if(!last||last.owner!==r.shot)last=build(r);
 const {cards,facing}=last;
 const {g,i,t,F,p,shot:s,scene,local,tools:{line:L,box:B,label:T,circle:C,chip}}=r;
 const D=s.end-s.start,from=i-s.start;
 const rng=(s.cues||[]).map(n=>n-s.start);
 const a0=rng[0]??(.08*D),b0=rng[1]??(.29*D),c0=rng[2]??(.68*D),d0=rng[3]??(D-4);
 const enter=smooth((from+8)/19),exit=smooth((from-D+24)/21);
 const R=new THREE.Vector3(),M=new THREE.Matrix4(),rot=new THREE.Quaternion(),zaxis=new THREE.Vector3(0,0,1);
 const baseA=t*1.36+1.580972+1.05*(1-ease(t/1.12));
 const angle=f=>{
   const phase=s.episode==='ring'?f:f*403/D;
   const hide=smoother((phase-170)/44)*(1-smoother((phase-236)/39));
   return {tilt:mix(.659+.021*sin(f*.041),.226,hide),height:mix(390,527,hide),roll:.063*sin(f*.029)-.054}
 };
 const geo=(j,dt=0,wire=false)=>{
   const f=from+dt,frac=f/D,sp=1-ease((f+4-j*1.8)/27),off=smooth((f-D+21+j*.69)/26);
   const rotation=baseA+dt/F*1.36+j*TAU/8;
   let rad=346+.36*sin(f*.049)+sin((f-a0)/30)*6+sp*157+off*222;
   const {tilt:high,height,roll}=angle(f);
   R.setFromCylindricalCoords(rad,rotation,0);
   R.applyMatrix4(M.makeRotationX(high));
   R.applyQuaternion(rot.setFromAxisAngle(zaxis,roll));
   let x=360+R.x,y=height-R.y+6*sin(1.65*t+j)+.5*sp*36*cos(j),z=R.z;
   // Keep a clear cone in front of the cat's face when a card passes on the near arc.
   if(z>0)y+=18*smooth(z/127)*(1-smooth((abs(x-360)-133)/213));
   const w=174+17*cos(j*3.74),h=w*260/408;
   return {x:x-w/2,y:y-h/2,z,w,h,roll:-.105+.11*sin(rotation*2)+.20*sp*sin(j*.7)-.12*off,
   pitch:.08+.14*sin(rotation)+.44*sp, yaw:-.57*sin(rotation)+.54*sp+.28*off,depth:5.8,
   edge:['#fff6df','#8396af','#33475b','#b9b9c4'],source:[0,0,408,260],map:cards[j],light:.945+.065*cos(rotation)}
 };
 const overlay=(front)=>{
  const pass=raster(r);
  const frameAt=(j,dt)=>geo(j,dt);
  local(()=>{
   if(front){
    // Elliptical moving contact shadows on the desktop; do not darken the face.
    for(let j=0;j<8;j++){const h=geo(j);if(h.z<65)continue;
     local(()=>{g.translate(h.x+h.w*.5,725);g.scale(1,.13);
       const v=g.createRadialGradient(0,0,0,0,0,126);v.addColorStop(0,'#1114216e');v.addColorStop(1,'#14132000');B(g,-128,-128,256,256,v)})
    }
   }
   let on=smooth((from+6)/22)*(1-exit);
   if(on>0){
    g.save();g.globalAlpha*=on*.52;
    for(let j=0;j<120;j++){
      let x=j*TAU/120;
      const {tilt,height,roll}=angle(from);
      R.setFromCylindricalCoords(348,x,0);R.applyMatrix4(M.makeRotationX(tilt));R.applyQuaternion(rot.setFromAxisAngle(zaxis,roll));
      if((R.z>0)!==front)continue;
      const p=facing.project(360+R.x,height+12-R.y,R.z);
      C(g,p[0],p[1],j%5?1.05:2.14,j%3?teal:'#f4d391')
    }g.restore()
   }
   g.save();g.globalAlpha*=smooth((from+6)/26)*(1-smooth((from-D+24)/23));
   g.beginPath();g.rect(-20,-40,760,819);g.clip();
   pass.render(enter<1||exit>0?4:2,(dt,draw)=>{
     for(let j=0;j<8;j++){
      let part=frameAt(j,dt);if((part.z>0)!==front)continue;
      const z=facing.project(part.x+part.w*.5,part.y+part.h*.5,part.z);
      // Only a card entering or exiting can cross this edge. Clear the subtitle rail.
      if(z[1]>838)continue;
      draw(facing,part);
     }
   },scene.shutter??.45);
   g.restore();
  })
 };
 const e=(p.mouth?.[i]||0)*.75+.25*(p.mouth?.[i-1]||0);
 cat(r,{t:r.time,wide:true,scale:1.01,turn:.165*sin(baseA),energy:e,angle:.045*sin(t*4),behind:()=>overlay(false)});
 overlay(true);
 const hTitle=from<c0?s.title:s.label;
 if(hTitle){
  const v=(1-exit)*enter;
  if(v>.02)local(()=>{g.translate(360,93-68*(1-v));g.scale(v,v);T(g,hTitle,0,12,41,paper,'bold','center',614,.075);});
 }
 if(s.episode==='ring'&&from>147&&from<320){
   const v=smooth((from-147)/15)*(1-smooth((from-303)/17));g.save();g.globalAlpha*=v;
   const txt=from<209?'看这张红卡':from<257?'从身后经过':'从桌前回来';
   T(g,txt,360,168,28,sun,'bold','center',488);g.restore()
 }
 if(s.subtitle)T(g,s.subtitle,360,145,19,'#ffe3a9','mono','center',528);
}
module.exports=orbit;


