'use strict';
// Textured, double-sided cards. A camera transform is evaluated for every subframe.
// No history buffer: a random access render and a sequential render share the same exposure.
const {sin,cos,abs,min,max,PI,round,sqrt,ceil,floor}=Math;
const clamp=x=>min(1,max(0,x));
const ease=x=>1-(1-clamp(x))**3;
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const smoother=x=>clamp(x)**3*(10-15*clamp(x)+6*clamp(x)**2);
const mix=(a,b,t)=>a+(b-a)*t;
function interpolate(points,f){
 if(f<=points[0][0])return points[0][1];
 for(let i=1;i<points.length;i++){
   let [end,b,how='smooth']=points[i],[start,a]=points[i-1];
   if(f<=end){let t=(f-start)/(end-start);return mix(a,b,how==='linear'?t:how==='out'?ease(t):how==='in'?t**3:how==='hold'?0:how==='smoother'?smoother(t):smooth(t))}
 }
 return points[points.length-1][1]
}
function frame(c){
 const {x=360,y=440,w=646,h=392,yaw=0,pitch=0,roll=0,focal=1300,thickness=6}=c;
 const C=cos(yaw),S=sin(yaw),r=cos(roll),s=sin(roll),P=cos(pitch),Q=sin(pitch);
 const ax=C*r,ay=C*s,az=-S,bx=Q*S*r-P*s,by=Q*S*s+P*r,bz=C*Q,dx=S*P*r+s*Q,dy=S*P*s-Q*r,dz=P*C;
 const back=dz<0,side=back?-1:1;
 const project=(a,b,z=thickness*.5*side)=>{
   const scale=focal/Math.max(focal*.078,focal-a*az-b*bz-z*dz);
   return [x+(ax*a+bx*b+dx*z)*scale,y+(ay*a+by*b+dy*z)*scale];
 };
 const corners=[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]];
 const points=corners.map(([a,b])=>project(a,b)),end=corners.map(([a,b])=>project(a,b,-thickness*.5*side));
 return {x,y,w,h,ax,ay,az,bx,by,bz,dx,dy,dz,thickness,focal,points,end,project,back,side};
}
function poly(g,p,fill,stroke){
 g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=fill;g.fill();
 if(stroke){g.strokeStyle=stroke;g.lineWidth=.6;g.stroke()}
}
let buf=null;
function scratch(o){
 let s=min(2,max(1,o.k)),W=round(s*720),H=round(s*1120);
 if(!buf||buf.W!==W||buf.H!==H){
  let canvas=o.createCanvas(W,H),ctx=canvas.getContext('2d'),image=ctx.createImageData(W,H);
  buf={canvas,ctx,image,W,H,s,acc:new Uint32Array(W*H*4),pix:new Uint32Array(image.data.buffer,image.data.byteOffset,W*H)};
 }
 return buf
}
function texture(im){
 let w=im.width,h=im.height;
 return {w,h,data:im.getContext('2d').getImageData(0,0,w,h).data}
}
function projectCard(o,front,rear,sample,opt={}){
 const {g}=o,c=sample(0),f=frame(c),z=opt.shadow??1;
 if(f.w<.5||f.h<.5)return;
 const {points,end}=f;
 let nx=clamp(abs(f.dz)*9);
 if(z&&nx>.01){g.save();g.globalAlpha*=nx;g.shadowColor=opt.shadowColor||'#22173056';g.shadowBlur=(opt.shadowBlur??23)*z*o.k;g.shadowOffsetY=(opt.shadowY??17)*o.k*z;g.shadowOffsetX=-f.dx*6;
  poly(g,points.map(([x,y])=>[f.x+(x-f.x)*.974,f.y+(y-f.y)*.956]),'#1d153792');g.restore()}
 const p=frame(sample(-.5)),n=frame(sample(.5));
 const travel=max(...p.points.map(([x,y],i)=>Math.hypot(x-n.points[i][0],y-n.points[i][1])));
 const shutter=opt.shutter??.46;
 let N=shutter<=0?1:Math.min(opt.samples??6,Math.max(1,Math.ceil(travel*shutter/4.15)));
 if(N===1&&abs(f.dz)>.9998){
   g.save();g.translate(f.x,f.y);g.rotate(c.roll||0);
   const im=f.back&&rear?rear:front;
   g.drawImage(im,-f.w/2,-f.h/2,f.w,f.h);g.restore();return
 }
 // Render the rim at the true depth. Edge-on frames show just the metal, never a mirrored label.
 for(let j=0;j<4;j++){
   const k=(j+1)%4,poly0=[points[j],end[j],end[k],points[k]];
   const c=opt.rim||(j===0?'#747386':j===1?'#39394d':'#232231');
   if(f.thickness)poly(g,poly0,c,c)
 }
 if(abs(f.dz)<.006&&N===1)return;
 const {canvas,ctx,image,W,H,s,acc,pix}=scratch(o);
 const shift=80,frames=Array.from({length:N},(_,i)=>N===1?f:frame(sample(shutter*((i+.5)/N-.5))));
 let left=W,right=0,top=H,bottom=0;
 for(let v of frames)for(let [x,y] of v.points){
   left=min(left,floor(x*s)-1);right=max(right,ceil(x*s)+1);top=min(top,floor((y+shift)*s)-1);bottom=max(bottom,ceil((y+shift)*s)+1)
 }
 left=max(0,left);right=min(W-1,right);top=max(0,top);bottom=min(H-1,bottom);
 if(left>=right||top>=bottom)return;
 let start=top*W+left,stop=bottom*W+right+1;
 if(N>1)acc.fill(0,start*4,stop*4);else pix.fill(0,start,stop);
 let fr,ba;
 for(const m of frames){
  const {x,y,w,h,ax,ay,az,bx,by,bz,dx,dy,dz,focal,side,thickness}=m;
  if(abs(dz)<.00021)continue;
  const im=m.back&&rear?(ba||=texture(rear)):(fr||=texture(front));
  const tx=im.data,iw=im.w,ih=im.h,d=side*thickness*.5;
  const inv=1/focal,q=1-dz*d*inv,k=1/s;
  const faceLight=1-.125*(1-abs(dz)),xstep=iw*side/w,ystep=ih/h;
  // Solve the 2x2 perspective system for every output pixel. Bilinear filter, true back UV.
  let origin=(left+.5)*k-x;
  const da=az*k*inv,db=bz*k*inv,dd=q*k;
  for(let j=top;j<=bottom;j++){
    const my=(j+.5)*k-shift-y;
    const C=ay+az*my*inv,D=by+bz*my*inv,V=my*q-d*dy;
    let A=ax+az*origin*inv,B=bx+bz*origin*inv,U=origin*q-d*dx;
    const d1=da*D-db*C, d2=dd*D-db*V, d3=da*V-dd*C;
    let det=A*D-B*C,ua=U*D-B*V,va=A*V-U*C;
    for(let i=left,idx=(j*W+left)*4;i<=right;i++,idx+=4,det+=d1,ua+=d2,va+=d3){
     if(det*side<=.000001)continue;
     let u=ua/det*xstep+.5*(iw-1),v=va/det*ystep+.5*(ih-1);
     if(u<0||u>iw-1.0001||v<0||v>ih-1.0001)continue;
     let a=u|0,b=v|0,id=(a+iw*b)*4,id2=id+4*iw;
     let r=u-a,l=v-b,w0=(1-r)*(1-l),w1=r*(1-l),w2=(1-r)*l,w3=r*l;
     let R=tx[id]*w0+tx[id+4]*w1+tx[id2]*w2+tx[id2+4]*w3;
     let G=tx[id+1]*w0+tx[id+5]*w1+tx[id2+1]*w2+tx[id2+5]*w3;
     let B0=tx[id+2]*w0+tx[id+6]*w1+tx[id2+2]*w2+tx[id2+6]*w3;
     let alpha=tx[id+3]*w0+tx[id+7]*w1+tx[id2+3]*w2+tx[id2+7]*w3;
     if(alpha<1)continue;
     if(N===1){pix[idx>>2]=(alpha+.5<<24)|(B0*faceLight+.5<<16)|(G*faceLight+.5<<8)|(R*faceLight+.5|0)}
     else{acc[idx]+=R*alpha*faceLight;acc[idx+1]+=G*alpha*faceLight;acc[idx+2]+=B0*alpha*faceLight;acc[idx+3]+=alpha}
    }
  }
 }
 if(N>1)for(let idx=start*4;idx<stop*4;idx+=4){
   let a=acc[idx+3];pix[idx>>2]=a?((a/N+.5)<<24)|((acc[idx+2]/a+.5)<<16)|((acc[idx+1]/a+.5)<<8)|(acc[idx]/a+.5|0):0
 }
 // Dirty rect overload is not reliable on older canvas builds. All pixels sampled here were cleared.
 ctx.putImageData(image,0,0);
 const a=right-left+1,b=bottom-top+1;
 g.drawImage(canvas,left,top,a,b,left/s,top/s-shift,a/s,b/s)
}
function flip(o,front,back,phase,options={}){
 const hit=options.hit??0,rate=o.F/30;
 const {x=360,y=429,w=650,h=389,drift=38,tilt=-.042}=options;
 projectCard(o,front,back,dt=>{
  const v=phase(o.i+dt),k=sin(v*PI);
  return {x:x+drift*k*k*(v-.5)*2,y:y+k*4,w:w*(1-.042*k),h:h*(1-.033*k),roll:tilt*k,pitch:-.031*k,yaw:v*PI,focal:options.focal||1200,thickness:options.thickness??6,...(options.position?.(o.i+dt,v)||{})}
 },options)
}
module.exports={frame,projectCard,flip,interpolate,clamp,ease,smooth,smoother,mix}

