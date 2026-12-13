'use strict';
const {PI,sin,cos}=Math;
const sheets=new Map();
function tool(o){
 const {g,createCanvas,getfont,p}=o;
 const theme=p.studio.theme,ink=theme.ink,accent=theme.coral,mint=theme.mint;
 const box=(a,x,y,w,h,c,r=0)=>{a.fillStyle=c;if(!r){a.fillRect(x,y,w,h);return}a.beginPath();a.roundRect(x,y,w,h,Math.min(r,w/2,h/2));a.fill()};
 const circle=(a,x,y,r,c)=>{if(r<=0)return;a.beginPath();a.arc(x,y,r,0,2*PI);a.fillStyle=c;a.fill()};
 function line(a,x,y,x2,y2,c,w=1.5){a.beginPath();a.moveTo(x,y);a.lineTo(x2,y2);a.strokeStyle=c;a.lineWidth=w;a.lineCap='round';a.stroke()}
 function label(a,txt,x,y,z,c=ink,font='bold',al='center',max=580,slant=0,stretch=1){
  a.save();a.translate(x,y);a.transform(stretch,0,-slant,1,0,0);a.font=z+'px '+getfont(font);
  a.fillStyle=c;a.textAlign=al;a.fillText(String(txt||''),0,0,max/stretch);a.restore()
 }
 function fit(a,img,x,y,w,h,r=0,mode='fill',fx=.5,fy=.5){
  if(!img)return;
  const sw=img.width,sh=img.height,sc=mode==='fill'?Math.max(w/sw,h/sh):Math.min(w/sw,h/sh);
  a.save();a.beginPath();if(r)a.roundRect(x,y,w,h,r);else a.rect(x,y,w,h);a.clip();
  a.drawImage(img,x+(w-sw*sc)*fx,y+(h-sh*sc)*fy,sw*sc,sh*sc);a.restore()
 }
 function sheet(name,w,h,fn,ratio=1.55){
  const id=name+'-'+w+'-'+h+'-'+ratio;
  if(!sheets.has(id))sheets.set(id,createCanvas(Math.round(w*ratio),Math.round(h*ratio)));
  let c=sheets.get(id),a=c.getContext('2d');a.save();a.resetTransform();a.clearRect(0,0,c.width,c.height);a.scale(c.width/w,c.height/h);a.imageSmoothingQuality='high';
  fn(a);a.restore();return c
 }
 function depth(a,blur=20,y=16,x=0,color='#3722483c'){a.shadowColor=color;a.shadowOffsetX=x;a.shadowOffsetY=y;a.shadowBlur=blur}
 function place(im,x,y,w,h,rz=0,rx=0,ry=0,shade=1,distance=1020){
   if(w<1||h<1||!im)return;
   g.save();g.translate(x,y);g.rotate(rz);const a=cos(rx),b=sin(rx),c=cos(ry),s=sin(ry);
   // Project parallel strips onto the virtual focal plane. The dominant tilt selects the sampling axis.
   let X=Math.abs(ry)>Math.abs(rx),ang=X?ry:rx;
   const point=(xx,yy)=>{let k=distance/Math.max(110,distance-yy*b-xx*s);return[xx*c*k,yy*a*k]};
   const poly=[point(-w/2,-h/2),point(w/2,-h/2),point(w/2,h/2),point(-w/2,h/2)];
   if(shade){
    g.save();depth(g,Math.min(48,Math.max(h,w)*.048)*shade,Math.min(40,h*.081)*shade,0,'#311d474f');
    if(Math.abs(ang)>.03){g.beginPath();poly.forEach((xy,j)=>j?g.lineTo(...xy):g.moveTo(...xy));g.closePath();g.fillStyle='#25223177';g.fill()}
    else box(g,-w*.485,-h*.475,.97*w,.95*h,'#382d4977',Math.min(21,h*.09));g.restore()
   }
   if(Math.abs(ang)<.024)g.drawImage(im,-w*.5,-h*.5,w,h);
   else {
     const n=Math.min(216,Math.max(32,Math.ceil((X?w:h)/4))),D=X?w:h,L=X?h:w,r=sin(ang),m=cos(ang);
     for(let j=0;j<n;j++){
       const u=j/n,v=(j+1)/n,q=(u-.5)*D,qq=(v-.5)*D,k=distance/Math.max(120,distance-r*q),l=distance/Math.max(120,distance-r*qq),z=(k+l)/2;
       const start=q*k*m,len=qq*l*m-start,pad=Math.min(.8,Math.abs(len)*.55);
       if(!X)g.drawImage(im,0,u*im.height,im.width,im.height/n,-L*z/2,start,L*z,len+pad);
       else g.drawImage(im,u*im.width,0,im.width/n,im.height,start,-L*z/2,len+pad,L*z)
     }
   }
   g.restore()
 }
 function gradient(a,x,y,w,h,c1,c2){let r=a.createLinearGradient(x,y,x+w*.32,y+h);r.addColorStop(0,c1);r.addColorStop(1,c2);return r}
 function chip(txt,x,y,u=1,icon='',col=accent,size=30){
  if(u<=.005||!txt)return;
  g.save();g.font=size+'px '+getfont('bold');const width=Math.min(605,g.measureText(txt).width+(icon?104:60));g.translate(x,y);g.scale(u,u);
  g.save();depth(g,21,10,0,'#3924563c');box(g,-width/2,-34,width,68,'#ffffff',31);g.restore();
  if(icon){circle(g,36-width/2,0,20,col);let ox=36-width/2;if(icon==='✓'){line(g,ox-10,0,ox-3,8,'white',4);line(g,ox-3,8,ox+10,-8,'white',4)}else{g.beginPath();g.moveTo(ox,-14);for(let m=0;m<4;m++){let a=(m+1)*PI/2-PI/2;g.quadraticCurveTo(ox+cos(a-PI/4)*4,sin(a-PI/4)*4,ox+cos(a)*14,sin(a)*14)}g.fillStyle='white';g.fill()}}
  label(g,txt,icon?20:0,11,size,ink,'bold','center',width-(icon?78:42),.06,.94);g.restore()
 }
 function base(type='paper'){
  const {top:up,bottom:bt,left,right}=o.viewport,W=right-left,H=bt-up,bg=theme.paper;
  if(type==='night'){box(g,left,up,W,H,'#080811');return}
  if(type==='studio'){
   box(g,left,up,W,H,gradient(g,left,up,W,H,theme.studio[0],theme.studio[1]));
   let l=g.createRadialGradient(266,250,0,280,300,778);l.addColorStop(0,'#b3c2ff48');l.addColorStop(.8,'#7f4fa41a');l.addColorStop(1,'#38266051');box(g,left,up,W,H,l);
   for(let j=-15;j<=15;j++){line(g,360+69*j,up,360+69*j,bt,'#c1ddfc13',.8);line(g,left,480+j*69,right,480+j*69,'#c1ddfc13',.8)}
   let a=g.createRadialGradient(48,468,0,48,468,456);a.addColorStop(0,'#0eefff25');a.addColorStop(1,'#0eefff00');box(g,left,up,W,H,a);
   let b=g.createRadialGradient(716,532,0,716,532,461);b.addColorStop(0,'#ff58bf2e');b.addColorStop(1,'#ff58bf00');box(g,left,up,W,H,b);
  }else{
   box(g,left,up,W,H,bg[1]);for(let [x,y,col,R] of [[left,up,bg[0],W*.84],[right,bt,bg[2],W*.81]]){let l=g.createRadialGradient(x,y,0,x,y,R);l.addColorStop(0,col);l.addColorStop(.3,col+'d2');l.addColorStop(1,col+'00');box(g,left,up,W,H,l)}
  }
 }
 function panel(a,W,H,dark=true,title='',head=44){
  a.save();a.beginPath();a.roundRect(0,0,W,H,18);a.clip();
  box(a,0,0,W,H,gradient(a,0,0,W,H,dark?'#25232c':'#fefeff',dark?'#171720':'#fafaff'));
  box(a,0,0,W,head,dark?'#121219':'#eeedf3');
  for(let k=0;k<3;k++)circle(a,18+17*k,head/2,5.6,['#ff7260','#ffc956','#53d283'][k]);
  if(title)label(a,title,81,head*.65,16.5,dark?'#efedf9':'#3d3647','mono','left',W-117);a.restore()
 }
 function caption(idx){
  if(idx<0||!p.studio.subtitles)return;
  const [s,e,body]=p.captions[idx],key=p.studio.focus[String(idx+1)]||'';
  const wordAt=p.studio.focusAt?.[String(idx+1)]??s;
  const hot=o.i>=wordAt,ready=hot||!(p.studio.hideUntilFocus||[]).includes(idx+1);
  const fade=p.studio.captionFade??0;
  let u=fade?Math.min(1,p.studio.focusAt?.[String(idx+1)]===s?1:(o.i-s+1)/fade,(e-o.i)/fade):1;
  if(!body||u<=0)return;
  const bottom=(o.viewport.bottom-o.viewport.top)*p.studio.captionY+o.viewport.top;
  let rows=body.split('\n');
  if(rows.length===1&&body.replace(/[a-zA-Z0-9]/g,'_').length>17){
    const choices=[];for(let j=4;j<body.length-3;j++)if(!(/[A-Za-z0-9]/.test(body[j-1])&&/[a-zA-Z0-9]/.test(body[j]))&&(!key||j<=body.indexOf(key)||j>=body.indexOf(key)+key.length))choices.push(j);
    if(choices.length){let j=choices.sort((a,b)=>Math.abs(a-body.length*.5)-Math.abs(b-body.length*.5))[0];rows=[body.slice(0,j),body.slice(j)]}
  }
  let z=(p.studio.fontSize||56)*(rows.length>1?.87:1);
  rows.forEach((s,j)=>{
   g.save();g.translate(346,bottom+z*.33-((rows.length-j-1)*z*1.18)+6*(1-u));g.globalAlpha=u;
   g.font=z+'px '+getfont('bold');let k=s.indexOf(key),a=key&&k>=0?[s.slice(0,k),key,s.slice(k+key.length)]:[s];
   const widths=a.map(t=>g.measureText(t).width),w=widths.reduce((a,b)=>a+b,0),scale=Math.min(.854,529/w);
   g.transform(scale,0,-.085,1,0,0);g.lineWidth=9.8;g.lineJoin='round';g.lineCap='round';g.textAlign='left';
   let x=-w/2;
   g.strokeStyle='#201b2c';depth(g,11,6,0,'#10091fcc');
   for(let l=0;l<a.length;l++){if(l!==1||ready)g.strokeText(a[l],x,0);x+=widths[l]}
   g.shadowColor='transparent';x=-w/2;
   for(let l=0;l<a.length;l++){g.fillStyle=l===1&&hot?theme.accent:theme.white;if(l!==1||ready)g.fillText(a[l],x,0);x+=widths[l]}
   g.restore()
  })
 }
 return {box,circle,line,label,fit,place,chip,sheet,gradient,base,panel,depth,caption,ink,accent,mint}
}
module.exports=tool;

