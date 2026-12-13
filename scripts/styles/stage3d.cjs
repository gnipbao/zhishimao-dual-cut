'use strict';
// A small perspective framebuffer for decomposing a UI into separate extruded, textured pieces.
// Positions are expressed ONCE in screen-asset pixels. Layers, plugs, thumbnails and cables
// share the projection. Interpolate reciprocal depth to avoid diagonal seams on tilted cards.
const {PI,abs,sin,cos,round,min,max,ceil,floor,hypot}=Math;
function samples(o,canvas,levels=2){
 let out=[],c=canvas;
 for(let j=0;j<=levels;j++){
  if(j){
    const a=o.createCanvas(max(2,round(c.width/2)),max(2,round(c.height/2)));
    const b=a.getContext('2d');b.imageSmoothingQuality='high';b.drawImage(c,0,0,a.width,a.height);c=a
  }
  const d=c.getContext('2d').getImageData(0,0,c.width,c.height);
  out.push({p:d.data,w:c.width,h:c.height,scale:c.width/canvas.width});
 }
 return out
}
function rgb(c){
 let v=typeof c==='string'?parseInt(c.slice(1),16):c;return (0xff000000|(v>>16&255)|(v&0xff00)|((v&255)<<16))>>>0
}
function camera(opt){
 let {sx=360,sy=480,tx=960,ty=540,tz=0,zoom=1,focal=1400,pitch=0,yaw=0,roll=0}=opt;
 const C=cos(yaw),S=sin(yaw),r=cos(roll),s=sin(roll),P=cos(pitch),Q=sin(pitch);
 function project(x,y,z){
  x-=tx;y-=ty;z-=tz;
  let a=x*C+S*(y*Q+z*P),b=y*P-z*Q,c=-x*S+C*(y*Q+z*P);
  const dist=Math.max(.072,1-(c*zoom)/focal),k=zoom/dist;
  return [sx+k*(r*a-s*b),sy+k*(a*s+b*r),1/dist]
 }
 return {project,pitch,yaw,roll}
}
function worldCorners(cam,o){
 const {x,y,z=0,w,h,yaw=0,pitch=0,roll=0,depth=0}=o;
 const C=cos(yaw),S=sin(yaw),r=cos(roll),s=sin(roll),P=cos(pitch),Q=sin(pitch);
 function p(a,b,c){
  const l=a*w,m=b*h,f=C*l+S*(Q*m+P*c),g=P*m-Q*c,j=-S*l+C*(m*Q+c*P);
  return cam.project(x+w*.5+r*f-s*g,y+h*.5+s*f+r*g,z+j)
 }
 return {a:[p(-.5,-.5,0),p(.5,-.5,0),p(.5,.5,0),p(-.5,.5,0)],b:depth?[p(-.5,-.5,-depth),p(.5,-.5,-depth),p(.5,.5,-depth),p(-.5,.5,-depth)]:null,p}
}
let cached;
function raster(o,K){
 const scale=K||max(1,min(1.7,o.k)),view=o.viewport;
 const W=Math.round(720*scale),H=round((view.bottom-view.top)*scale),offset=-view.top;
 if(!cached||cached.W!==W||cached.H!==H){
  const surface=o.createCanvas(W,H),ctx=surface.getContext('2d'),blank=ctx.createImageData(W,H);
  cached={W,H,surface,ctx,blank,acc:new Uint32Array(W*H*4),pix:new Uint32Array(blank.data.buffer,blank.data.byteOffset,W*H),zbuf:new Float32Array(W*H)}
 }
 const {surface,ctx,blank,acc,pix,zbuf}=cached;
 function tri(A,B,C,uv,tex,col,luma){
   const ax=A[0]*scale,ay=(A[1]+offset)*scale,bx=B[0]*scale,by=(B[1]+offset)*scale,cx=C[0]*scale,cy=(C[1]+offset)*scale;
   const x0=max(0,ceil(min(ax,bx,cx)-.5)),x1=min(W-1,floor(max(ax,bx,cx)-.5)),y0=max(0,ceil(min(ay,by,cy)-.5)),y1=min(H-1,floor(max(ay,by,cy)-.5));
   if(x1<x0||y1<y0)return;
   const D=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(abs(D)<.04)return;
   const ia=(by-cy)/D,ja=(cx-bx)/D,ib=(cy-ay)/D,jb=(ax-cx)/D;
   const z0=A[2],z1=B[2],z2=C[2],dw=ia*(z0-z2)+ib*(z1-z2);
   let u0=uv[0]*z0,u1=uv[2]*z1,u2=uv[4]*z2;
   let v0=uv[1]*z0,v1=uv[3]*z1,v2=uv[5]*z2;
   const du=ia*(u0-u2)+ib*(u1-u2),dv=ia*(v0-v2)+ib*(v1-v2);
   const buf=tex?.p,iw=tex?.w||1,ih=tex?.h||1;
   for(let j=y0;j<=y1;j++){
     let a=ia*(x0+.5-cx)+ja*(j+.5-cy),b=ib*(x0+.5-cx)+jb*(j+.5-cy);
     let z=a*(z0-z2)+b*(z1-z2)+z2,U=a*(u0-u2)+b*(u1-u2)+u2,V=a*(v0-v2)+b*(v1-v2)+v2;
     let ran=false;
     for(let i=x0,jj=j*W+x0;i<=x1;i++,jj++,a+=ia,b+=ib,z+=dw,U+=du,V+=dv){
       if(a<-.000003||b<-.000003||a+b>1.000003){if(ran)break;continue}
       ran=true;if(z<zbuf[jj]-.0000001)continue;
       if(!tex){pix[jj]=col;zbuf[jj]=z;continue}
       let u=min(iw-1.00001,max(0,U/z-.5)),v=min(ih-1.00001,max(0,V/z-.5));
       const x=u|0,y=v|0,idx=(x+iw*y)*4,nx=idx+4*iw;
       if(buf[idx+3]<73)continue;
       const f=u-x,g=v-y,a0=(1-f)*(1-g),a1=f*(1-g),a2=(1-f)*g,a3=f*g;
       const r=buf[idx]*a0+buf[idx+4]*a1+buf[nx]*a2+buf[nx+4]*a3;
       const l=buf[idx+1]*a0+buf[idx+5]*a1+buf[nx+1]*a2+buf[nx+5]*a3;
       const t=buf[idx+2]*a0+buf[idx+6]*a1+buf[nx+2]*a2+buf[nx+6]*a3;
       pix[jj]=0xff000000|(min(255,t*luma+.5)<<16)|(min(255,l*luma+.5)<<8)|(min(255,r*luma+.5)|0);zbuf[jj]=z
     }
   }
 }
 function quad(pts,tex,uv,color,lum=1){
  const [a,b,c,d]=pts,xy=uv||[0,0,0,0];
  if(max(a[0],b[0],c[0],d[0])<0||min(a[0],b[0],c[0],d[0])>720||max(a[1],b[1],c[1],d[1])<view.top||min(a[1],b[1],c[1],d[1])>view.bottom)return;
  const col=rgb(color||'#201d28');
  let l=xy[0],t=xy[1],r=xy[2],p=xy[3];
  tri(a,b,c,[l,t,r,t,r,p],tex,col,lum);
  tri(c,d,a,[r,p,l,p,l,t],tex,col,lum)
 }
 function draw(cam,item){
  const {a,b}=worldCorners(cam,item),xy=item.source||[item.x,item.y,item.w,item.h];
  if(b){
   const edge=item.edge||['#636471','#403f4c','#272634','#484853'];
   quad(b,null,null,item.back||'#17161e');
   for(let j=0;j<4;j++){
     const m=(j+1)%4;quad([a[j],a[m],b[m],b[j]],null,null,edge[j])
   }
  }
  if(!item.map)return quad(a,null,null,item.color);
  const e=hypot(a[1][0]-a[0][0],a[1][1]-a[0][1])*scale;
  const q=hypot(a[3][0]-a[0][0],a[3][1]-a[0][1])*scale;
  const shrink=Math.sqrt(Math.max(.01,xy[2]*xy[3]/Math.max(.001,e*q)));
  const level=item.map[min(item.map.length-1,max(0,floor(Math.log2(shrink)+.14)))];
  let k=level.scale;
  const uv=[xy[0]*k,xy[1]*k,(xy[0]+xy[2])*k,(xy[1]+xy[3])*k];
  quad(a,level,uv,null,item.light||1)
 }
 function render(n,drawSample,shutter=.54){
  if(n>1)acc.fill(0);
  for(let j=0;j<n;j++){
   pix.fill(0);zbuf.fill(0);
   drawSample(shutter*((j+.5)/n-.5),draw,j);
   if(n>1)for(let m=0,ii=0;m<pix.length;m++,ii+=4){
    const v=pix[m];if(v===0)continue;
    acc[ii]+=v&255;acc[ii+1]+=v>>8&255;acc[ii+2]+=v>>16&255;acc[ii+3]++
   }
  }
  if(n>1)for(let m=0,ii=0;m<pix.length;m++,ii+=4){
   let z=acc[ii+3];pix[m]=!z?0:((255*z/n+.5)<<24)|((acc[ii+2]/z+.5)<<16)|((acc[ii+1]/z+.5)<<8)|(acc[ii]/z+.5|0)
  }
  ctx.putImageData(blank,0,0);o.g.drawImage(surface,0,-offset,720,H/scale)
 }
 return {render}
}
module.exports={camera,samples,worldCorners,raster};

