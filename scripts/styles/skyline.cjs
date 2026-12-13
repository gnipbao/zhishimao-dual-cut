'use strict';
// Original night studio, all dimensions belong to the 720 x 960 composition.
const {sin,cos,floor,abs,PI}=Math;
const noise=n=>{const f=sin(13.17*n+6.13)*18729.17;return f-floor(f)};
function sky(o,t,wide,desk){
 const {g,local,tools:{box:B,line:L,label:T,circle:C}}=o;
 const c=g.createLinearGradient(40,-20,325,969);
 for(const [p,k] of [[0,'#252a50'],[.39,'#52567c'],[.69,'#a27292'],[.82,'#745774'],[1,'#332e4a']])c.addColorStop(p,k);
 B(g,-680,-600,2100,2200,c);
 const fog=(x,y,r,col)=>{
   let h=g.createRadialGradient(x,y,0,x,y,r);h.addColorStop(0,col+'72');h.addColorStop(1,col+'00');B(g,x-r,y-r,2*r,2*r,h)
 };
 fog(-46,320,692,'#4f9ccc');fog(791,575,490,'#f869c1');
 // Star field is fixed; only its two brightest glints move in the painted sky.
 for(let j=0;j<64;j++){
   let x=764*noise(j*3.1)-23,y=430*noise(j*.5+6)+12,h=j%7?1.32:3.28;
   B(g,x,y,h,h,j%8?'#e5eaf351':'#e9fff486');
   if(j%21===0){let b=3+1.8*sin(3*t+j);L(g,x-b,y+h*.5,x+b+h,y+h*.5,'#ffffff91',1.6);L(g,x+h*.5,y-b,x+h*.5,y+b+h,'#f8efff90',1.6)}
 }
 const h=desk-107;
 for(let q=0;q<3;q++){
  const shift=(q+1)*sin(.32*t)*4;
  for(let j=-1;j<=21;j++){
    const seed=100*q+27*j,xx=j*41+shift+q*19,wt=24+floor(43*noise(seed));
    let yy=h-(wide?143:170)*(1-q*.22)*noise(seed+1)+29*q;
    const col=['#666388','#494d72','#363959'][q];B(g,xx,yy,wt,h-yy+101,col);
    B(g,xx+wt*.76,yy,wt*.24,h-yy+102,'#211e3526');
    B(g,xx+5,yy-8,wt*.5,8,col);
    if(noise(j+8*q)>.74){
     B(g,xx+9,yy-33,2,33,col);C(g,xx+10,yy-33,1.83,'#ff9880')
    }
    for(let a=0;a<5;a++)for(let b=0;b<3;b++){
     if(noise(seed*43+a*4+b)>.54)B(g,xx+5+b*7,yy+10+a*11,4,5,noise(seed+a*.8)>.58?'#edb891a3':'#a2dbf5ad')
    }
  }
 }
 // Two edges of the workstation window and their reflected strips.
 for(let x of [61,648]){
   B(g,x,-198,5,desk+192,'#20344b4a');
   B(g,x+6,-198,2,desk+193,'#cae0f629')
 }
 L(g,-54,desk-96,772,desk-96,'#d5e6ff45',4);
 const fill=g.createLinearGradient(0,desk-80,0,1120);
 fill.addColorStop(0,'#4c4667');fill.addColorStop(.35,'#3b3454');fill.addColorStop(1,'#211e37');
 B(g,-340,desk-94,1510,desk+360,fill);
 if(!wide){L(g,57,247,665,247,'#ffffff0f',1)}
 // Light travelling past in the far background. No overlays cross the face.
 const v=(t*54+203)%1180-245,y=h-203;
 B(g,v-14,y,17,1.7,'#fff3df70');B(g,v,y-1,3.2,3.2,'#ffd8cb');
}
module.exports=sky;

