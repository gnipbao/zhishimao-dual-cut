'use strict';
// The frame gate drives the card and the protected caption. No answer in the static header.
const {cat}=require('./kitten.cjs');
const {projectCard}=require('./projection.cjs');
module.exports=r=>{
 const {p,g,i,F,shot:s,t,d,tools:T,src}=r;
 const {box,label,base,sheet,line}=T;
 if(src&&r.scene.presenter!=='cat')T.fit(g,src,r.viewport.left,r.viewport.top,r.viewport.right-r.viewport.left,r.viewport.bottom-r.viewport.top,0);
 else cat(r,{t:r.time,scale:.94,energy:p.mouth?.[i]||0,turn:.08*Math.sin(r.time*1.73)});
 const hit=s.revealAt,live=i>=hit,w=544,h=182;
 const card=sheet('reveal',w,h,a=>{
   box(a,0,0,w,h,'#fffdf6',16);
   label(a,s.question||'答案是',w/2,50,28,'#2e2937','bold','center',w-44);
   label(a,live?s.answer:'?',w/2,139,82,live?r.scene.theme.coral:'#464458','bold','center',w-72);
   if(live)line(a,171,h-21,171+197*r.ease((i-hit+1)/7),h-21,r.scene.theme.coral,4.4)
 });
 projectCard(r,card,null,dt=>{
   const u=1-r.ease((t+dt/F+.17)/.46),b=Math.sin(Math.PI*r.clamp((i+dt-hit+2)/7));
   return {x:360,y:171-83*u,w:w*(1+.019*b),h:h*(1+.019*b),yaw:-.18*u,roll:-.021+.052*u,pitch:.17*u,thickness:3};
 },{shutter:r.scene.shutter,shadow:.66})
}

