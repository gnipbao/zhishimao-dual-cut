'use strict';
/* Scene-space delivery. The same uid binds the library thumbnail, travelling card,
   evolving connector and the actual clip that is unmasked on the destination track. */
const {camera,worldCorners,samples}=require('./stage3d.cjs');
const {clamp,ease,smooth,smoother,mix}=require('./projection.cjs');
const {arc,trace,dot,edge}=require('./links.cjs');
const {abs,PI,sin,cos,min,max,floor,round}=Math;
const pal=['#4ff5de','#ffe96e','#ff66c0','#77ceff','#cd9aff','#ff8d6e','#79f4b7'];
const fine=['#ca81f4','#c08bfe','#53ecd2','#ffd960','#ff996e','#ffa789','#6cffdc','#64e5ce','#80c6fe','#88bfff','#6e94ea'];
function init(r,d){
 const sc=r.shot.cameraMove||{},big=sc.featureCells||[0,1,2,3];
 const order=[];
 const previews={};
 const owner=(b)=>b.row>7?b.row===8?0:1:2+(b.k%7);
 for(let [j,b] of d.chips.entries()){
   const rank=big.indexOf(b.col);
   let hero=b.row===7&&rank!==-1;
   const midX=(b.x+b.w*.5-168)/1722;
   let end=-2.4+52.8*midX+4.3*sin(j*2.72)+1.8*cos(j*4.113);
   if(j%5===0&&midX<.28)end=-1;
   end=Math.min(48.64,end);
   let len=13.4+5*cos(j*1.51);
   if(hero){end=(sc.landings||[14,24,34,45])[rank];len=[16,16,17,18][rank]}
   const start=end-len,A=d.cells[owner(b)],color=fine[b.row];
   if(hero||b.row===6){
     if(!previews[b.k]){
       const art=r.createCanvas(546,314),a=art.getContext('2d'),pic=r.deck[b.k].im;
       r.tools.box(a,0,0,546,314,'#fcfbf5',6);
       r.tools.fit(a,pic,7,7,532,300,3,'fill',.5,r.deck[b.k].fy??.46);
       r.tools.box(a,7,300,532,7,color,1);
       previews[b.k]=samples(r,art,2)
     }
   }
   const xx=A.x+A.w*.5,yy=A.y+41;
   const X=b.x+b.w*.5,Y=b.y+b.h*.5;
   const path=arc([[xx,yy],[mix(xx,X,.26),yy+196],[X,Y-195],[X,Y]]);
   order.push({ingress:sc.entry==="edge",hero,rank,id:b.id,b,A,start,end,len,xx,yy,X,Y,path,j,color,k:b.k});
 }
 return {previews,order}
}
function active(c,t,feature){
 const u=clamp((t-c.start)/c.len),lift=sin(PI*u),b=c.b;
 if(feature){
  const cx=[812,1051,927,1100][c.rank],cy=[368,281,345,280][c.rank];
  const hold=c.ingress&&c.rank===2;
  const a=smoother(u/(hold?.31:.41)),v=smooth((u-(hold?.649:.495))/(hold?.351:.505)),air=a*(1-v);
  let x=mix(mix(c.xx,cx,a),c.X,v)+42*lift*cos(PI*u);
  let y=mix(mix(c.yy,cy,a),c.Y,v)-lift*43;
  let z=1+400*air+54*lift;
  let w=mix(mix(c.A.w,398+49*c.rank,a),b.w,v),h=mix(mix(83,231+27*c.rank,a),b.h,v)*(1+.08*sin(PI*a));
  const lateral=c.rank%2?1:-1,ingress=c.ingress?1-ease(u/(hold?.31:.48)):0;
  if(c.ingress){x+=lateral*ingress*2031;y-=687*ingress;z+=318*ingress;w+=502*ingress+98*air;h+=291*ingress+55*air}
  return {x:x-w/2,y:y-h/2,z,w,h,roll:.26*ingress*lateral+(.08+.031*c.rank)*sin(PI*(u*.76+.08))*(c.rank%2?1:-1)*lift-.43*sin(PI*v)*.38,
     yaw:-.55*lateral*ingress+(c.rank%2?1:-1)*(-.51*sin(PI*a)+.42*sin(PI*v)),pitch:(-.31*sin(PI*a)+.74*sin(PI*v)),depth:4+.77*lift}
 }
 const eased=smooth(u),[x,y]=c.path.at(eased);
 const z=8+142*lift,w=mix(min(66,b.w),b.w,u),h=mix(31,b.h,u);
 return {x:x-w/2,y:y-h/2,z,w,h,roll:sin(c.j)*.117*lift,yaw:.14*lift,pitch:.06*lift,depth:1.8}
}
function field(draw,lens,t,d,pass){
 draw(lens,{x:0,y:0,w:1920,h:1080,z:0,map:d.holes});
 const state=d.traffic;
 for(const c of state.order){
  const b=c.b;
  if(t>=c.end){
   const y=Math.max(0,t-c.end);
   const land=sin(PI*clamp(y/3.5));
   draw(lens,{x:b.x,y:b.y-2.7*land,w:b.w,h:b.h,z:1+6*land,source:b.source,map:d.full,light:1+.23*land});
  }else if(!c.hero&&c.b.row===6&&t>=c.start){
    const m=active(c,t,false),num=c.b.k;
    draw(lens,{...m,map:state.previews[num],source:[0,0,546,314]})
  }
 }
}
function photoLayer(draw,cam,t,d){
  for(const c of d.traffic.order){
   if(!c.hero||t<c.start||t>=c.end)continue;
   const m=active(c,t,true),pic=d.traffic.previews[c.k];
   draw(cam,{...m,map:pic,source:[0,0,546,314],edge:['#ffffff','#c4ced6','#889195','#dedce4']})
  }
}
function lines(r,cam,t,d,cfg,front=false){
 const {g}=r,s=cam.settings.zoom,gate=1-smooth((t-43)/7),n=cfg.connections??29;
 if(gate<=0)return;
 const heroes=[],other=[];
 for(let c of d.traffic.order){
   if(c.end<0||t<c.start||t>c.end+7)continue;
   if(c.hero)heroes.push(c);else other.push(c)
 }
 g.save();
 for(let c of (front?heroes:other.slice(0,n))){
   const {b,A,X,Y,k}=c,z=clamp((t-c.start)/c.len),lift=sin(z*PI),fade=1-smooth((t-c.end)/6.2);
   const q=active(c,t,c.hero),p=cam.project(c.xx,c.yy,3),end=cam.project(X,Y,3);
   const head=cam.project(q.x+q.w*.5,q.y+q.h*.5,q.z);
   const col=c.hero?pal[[0,1,3,2][c.rank]]:pal[(c.j*4+c.b.col)%7];
   const size=c.hero?2.22:1;
   g.save();g.globalAlpha*=gate*fade*min(1,z*16);
   let bend=c.hero?1:0;
   // Split the line on the travelling card. Neither endpoint floats as the screen turns.
   let a=arc([p,[mix(p[0],head[0],.4),mix(p[1],head[1],.31)-bend*20],[mix(p[0],head[0],.76),mix(p[1],head[1],.80)+bend*18],head],28);
   let b2=arc([head,[head[0]+(end[0]-head[0])*.23,head[1]+(end[1]-head[1])*.39],[end[0],end[1]-abs(end[1]-head[1])*.24],end],28);
   let from=.90*smooth((z-.87)/.22);
   const strong=s*(c.hero?5.32:2.74)+.67;
   trace(g,a,'#050913b5',strong+1.1,1,from);trace(g,a,col,strong,1,from);
   let next=1;
   g.globalAlpha*=c.hero?.87:.72;
   trace(g,b2,col,strong*.83,next);g.globalAlpha/=c.hero?.87:.72;
   if(c.hero){
    let e=worldCorners(cam,{...A,z:4,depth:0}).a;
    g.beginPath();e.forEach(([x,y],v)=>v?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.strokeStyle=col;g.lineWidth=1.69;g.stroke();
   }
   const rad=(.52+2.15*s)*size;
   for(let pt of [p,end]){dot(g,pt[0],pt[1],rad+1.2,'#151526aa');dot(g,pt[0],pt[1],rad,col)}
   if(t<c.end&&c.b.row!==6&&!c.hero){
    let w=mix(13,30,lift)*(1+s*.5),h=5.4;
    g.save();g.translate(head[0],head[1]);g.rotate(cam.roll+q.roll);
    g.shadowColor='#0b081aac';g.shadowBlur=3;
    g.fillStyle=col;g.fillRect(-w/2,-h/2,w,h);g.shadowBlur=0;
    g.fillStyle='#10152086';g.fillRect(2-w/2,-1,w*.47,1.1);g.fillStyle='#ffffffc6';g.fillRect(2-w/2,1,w*.74,.66);g.restore()
   }
   if(t>=c.end-3.1){
    const v=clamp((t-c.end+3.1)/9.3);
    const p=worldCorners(cam,{...b,z:2,depth:0}).a;
    g.beginPath();p.forEach(([x,y],j)=>j?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.strokeStyle=col;
    g.lineWidth=(c.hero?2.7:1.13)*(1-v*.65);g.stroke();
    if(c.hero){g.strokeStyle='#fff';g.globalAlpha*=1-v;g.beginPath();g.arc(end[0],end[1],5+20*v,0,2*PI);g.lineWidth=1.9;g.stroke()}
   }
   g.restore()
 }
 g.restore()
}
module.exports={init,active,field,lines,photoLayer};

