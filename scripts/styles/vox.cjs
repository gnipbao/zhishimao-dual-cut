'use strict';
// A tiny orthographic mesh renderer for the host. Geometry (including hands, lens glass,
// back of the chair and keys) shares a depth buffer. Each sample is a pure function of time.
const {cos,sin,min,max,sqrt,abs,round,floor,ceil}=Math;
const v=(a,b,s=1)=>[a[0]+s*b[0],a[1]+s*b[1],a[2]+s*b[2]];
const mul=(a,s)=>[s*a[0],s*a[1],s*a[2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const length=a=>sqrt(dot(a,a)),unit=a=>mul(a,1/(length(a)||1));
const I={o:[0,0,0],x:[1,0,0],y:[0,1,0],z:[0,0,1]};
const tr=(m,[x,y,z])=>[0,1,2].map(i=>x*m.x[i]+y*m.y[i]+z*m.z[i]);
const pos=(m,a)=>v(m.o,tr(m,a));
function pose(m,o,yaw=0,pitch=0,roll=0){
 const C=cos(yaw),S=sin(yaw),B=cos(pitch),A=sin(pitch),r=cos(roll),s=sin(roll);
 // yaw, pitch, roll in local space. Camera looks down at the keyboard.
 const x=[r*C-s*A*S,s*C+r*A*S,-S*B],y=[-s*B,r*B,A],z=[r*S+s*A*C,s*S-r*A*C,C*B];
 return {o:pos(m,o),x:tr(m,x),y:tr(m,y),z:tr(m,z)}
}
function segment(m,a,b,hint=[0,0,1]){
 let y=unit(v(b,a,-1)),x=unit(cross(y,Math.abs(dot(y,hint))>.97?[1,0,0]:hint)),z=cross(x,y);
 return {o:pos(m,mul(v(a,b),.5)),x:tr(m,x),y:tr(m,y),z:tr(m,z),h:length(v(b,a,-1))}
}
const palettes=new Map();
function rgb(col){
 if(typeof col!=='string')return col;
 let arr=palettes.get(col);if(arr)return arr;
 const n=parseInt(col.slice(1),16);arr=[n>>16,n>>8&255,n&255];palettes.set(col,arr);return arr;
}
function paint(r,g,b){return 0xff000000|(min(255,max(0,b+.5))<<16)|(min(255,max(0,g+.5))<<8)|(min(255,max(0,r+.5))|0)}
let buffers;
function engine(o,X,Y,k,aa=1.95){
 const W=round(720*aa),H=round(960*aa);
 if(!buffers || buffers.W!==W||buffers.H!==H){
  const surf=o.createCanvas(W,H),ctx=surf.getContext('2d'),image=ctx.createImageData(W,H);
  buffers={surf,ctx,image,W,H,buf:new Uint32Array(image.data.buffer,image.data.byteOffset,W*H),z:new Float32Array(W*H)};
 }
 const {surf,ctx,image,buf,z}=buffers;
 buf.fill(0);z.fill(-100);
 const s=k*aa,ox=X*aa,oy=Y*aa;
 let l=W,r=0,t=H,b=0;
 function face(origin,xaxis,yaxis,col,style=0){
  const u=xaxis[0]*s,V=xaxis[1]*s,w=yaxis[0]*s,J=yaxis[1]*s;
  const det=u*J-w*V;
  if(abs(det)<.08)return;
  const depth=origin[2],cx=origin[0]*s+ox,cy=origin[1]*s+oy;
  const rx=(abs(u)+abs(w))*.5,ry=(abs(V)+abs(J))*.5;
  const x0=max(0,ceil(cx-rx)),x1=min(W-1,floor(cx+rx)),y0=max(0,ceil(cy-ry)),y1=min(H-1,floor(cy+ry));
  if(x1<x0||y1<y0)return;
  const ux=J/det,uy=-w/det,vx=-V/det,vy=u/det;
  const n=unit(cross(xaxis,yaxis));if(n[2]<0)for(let i=0;i<3;i++)n[i]*=-1;
  const [red,green,blue]=rgb(col), diffuse=max(0,-.42*n[0]-.71*n[1]+.565*n[2]);
  const rim=1-Math.min(1,Math.abs(n[2])*1.8),side=1-Math.min(1,Math.abs(n[2]));
  const power=.76+.41*diffuse;
  const cr=style===3?red:red*power+rim*(n[0]>0?23:4),cg=style===3?green:green*power+side*(n[0]<0?16:7),cb=style===3?blue:blue*(power+.026)+rim*23;
  let dx=abs(det)/sqrt(w*w+J*J),dy=abs(det)/sqrt(u*u+V*V);
  const edge=min(2.15*aa,s*.076,dx*.13,dy*.13);
  const xz=xaxis[2],yz=yaxis[2],normalColor=paint(cr,cg,cb),top=paint(cr*1.033+7,cg*1.033+7,cb*1.033+8),bottom=paint(cr*.886,cg*.90,cb*.911);
  l=min(l,x0);r=max(r,x1);t=min(t,y0);b=max(b,y1);
  for(let j=y0;j<=y1;j++){
   let a=(x0-cx)*ux+(j-cy)*uy,f=(x0-cx)*vx+(j-cy)*vy,idx=j*W+x0;
   for(let i=x0;i<=x1;i++,a+=ux,f+=vx,idx++){
    if(abs(a)>.50005||abs(f)>.50005)continue;
    const val=depth+a*xz+f*yz;
    if(val<z[idx])continue;
    if(style>=4){
     let x=2*a,y=2*f,d=x*x+y*y;if(d>1)continue;
     if(style===4){
       const glint=(1-d)*(.5+Math.max(0,-y-.26)*1.85),spec=x+.43*y+.31-o.reflex;
       let band=spec>-.19&&spec<-.02?.76:spec>.037&&spec<.072?.42:0;
       let shine=1.7*Math.pow(max(0,-y*.65-.60*x),10)+Math.pow(max(0,y*.75+.48*x),5)*.38;
       buf[idx]=paint(4+9*glint+22*shine+21*band,6+10*glint+37*shine+26*band,13+15*glint+55*shine+32*band)
     }else if(style===5){
       let shine=Math.pow(max(0,-y*.71-x*.71),7),edge=abs(d-.83)<.06?.9:0;
       buf[idx]=paint(cr+shine*142+edge*33,cg+shine*157+edge*34,cb+shine*171+edge*42);
     }else buf[idx]=normalColor;
    }else if(style===0){
      let p=(.5-abs(a))*dx,q=(.5-abs(f))*dy;
      buf[idx]=Math.min(p,q)>edge?normalColor:(p<q?a<0:f<0)?top:bottom
    }else buf[idx]=normalColor;
    z[idx]=val;
   }
  }
 }
 function box(m,x,y,z0,w,h,d,col,style=0){
  let c=pos(m,[x,y,z0]),a=mul(m.x,w),b=mul(m.y,h),f=mul(m.z,d);
  if(abs(f[2])>.000005)face(v(c,f,f[2]>=0?.5:-.5),a,b,col,style);
  if(abs(a[2])>.000005)face(v(c,a,a[2]>=0?.5:-.5),f,b,col,style);
  if(abs(b[2])>.000005)face(v(c,b,b[2]>=0?.5:-.5),a,f,col,style)
 }
 function patch(m,x,y,z0,w,h,col,style=1){face(pos(m,[x,y,z0]),mul(m.x,w),mul(m.y,h),col,style)}
 function bone(m,a,b,width,d,col,extend=.1,hint){
   const q=segment(m,a,b,hint);box(q,0,0,0,width,q.h+extend,d,col);return q;
 }
 function finish(onto=o.g){
   // Screen-space contact darkening, derived only from geometry (no previous frames).
   let rad=Math.max(2,Math.floor(s*.173)),r2=rad*2,rw=rad*W,r3=r2*W;
   for(let j=max(0,t);j<=min(b,H-1);j++){
    let n=j*W+l;
    for(let i=l;i<=r;i++,n++){
     if(!buf[n])continue;
     let h=z[n]+.14,xa=0,xb=0;
     if(i>r2&&i<W-r2){
      xa=(z[n-rad]>h)+(z[n+rad]>h)+(z[n-rw]>h)+(z[n+rw]>h);
      xb=(z[n-r2-rw]>h)+(z[n+r2-rw]>h)+(z[n-r3]>h)+(z[n+rw-r2]>h)+(z[n+rw+r2]>h)
     }
     let c=buf[n],shadow=1-.071*xa-.029*xb;
     let light=(i>2&&!buf[n-2]?1:0)+(z[n-W*2]<-85?1:0),stroke=10*light;
     if(xa||xb||light)buf[n]=paint((c&255)*shadow+stroke,(c>>8&255)*shadow+stroke,(c>>16&255)*shadow+stroke*1.45)
    }
   }
   ctx.putImageData(image,0,0);onto.drawImage(surf,0,0,720,960);
 }
 return {box,face,patch,bone,finish}
}
module.exports={engine,pose,pos,segment,I,v,dot,mul,cross,unit}

