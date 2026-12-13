'use strict';
const {frame,projectCard,flip,interpolate,clamp,ease,smooth,smoother,mix}=require('./projection.cjs');
const {cat}=require('./kitten.cjs');
const {PI,sin,cos,abs,min,max,floor}=Math;
const black='#191925',navy='#242433',lilac='#a994ff',cream='#f9f7ec',chalk='#edeff9',turq='#61efdc',gold='#ffdb74',peach='#ff9074',quiet='#938fa4';
const pop=a=>a<0?0:a>1?1:1+2.29*(a-1)**3+1.29*(a-1)**2;
const two=v=>String(v).padStart(2,'0');
module.exports=function lesson(r){
 const {g,i,p,k,F,deck,shot:s,local,alpha,time,t,d,u,tools:T,scene}=r;
 const {box:B,circle:C,line:L,fit,gradient,panel,label:txt,depth,ink,accent,mint,sheet,base,chip}=T;
 const marks=s.cues,lines=s.lines||[],Z=s.title||'',D=s.label||'',fps=F/30;
 const S=(k,len=10,before=0)=>smooth((i-marks[k]+before*fps)/(fps*len));
 const E=(k,len=10,before=0)=>ease((i-marks[k]+before*fps)/(fps*len));
 const P=(k,len=11,before=0)=>pop((i-marks[k]+before*fps)/(fps*len));
 const step=(k)=>i>=marks[k]?1:0;
 const out=(n=10)=>1-smooth((s.end-i)/(n*fps)),A=(v,fn)=>alpha(clamp(v),fn);
 function scale(x,y,k,fn,ang=0){if(k<.001)return;local(()=>{g.translate(x,y);g.rotate(ang);g.scale(k,k);fn()})}
 function backdrop(){
  base();for(let xx=36;xx<710;xx+=36)for(let yy=62;yy<938;yy+=36)C(g,xx,yy,.68,'#5749711f')
 }
 function drawLine(a,x,y,X,Y,col,w=3,dash=false){
  a.save();if(dash)a.setLineDash([7,7]);L(a,x,y,X,Y,col,w);a.restore()
 }
 function arrow(a,x,y,X,Y,col,w=3,r=10){
  const v=Math.atan2(Y-y,X-x);L(a,x,y,X,Y,col,w);
  for(let d of [-1,1])L(a,X,Y,X-r*cos(v+d*.54),Y-r*sin(v+d*.54),col,w)
 }
 function pointer(a,x,y,z=1,col='#ff765c'){
  a.save();a.translate(x,y);a.scale(z,z);a.rotate(-.24);a.beginPath();a.moveTo(0,0);
  for(const [X,Y] of [[4,42],[14,33],[22,48],[32,43],[24,29],[38,27]])a.lineTo(X,Y);
  a.closePath();a.fillStyle=col;a.lineWidth=4;a.lineJoin='round';a.strokeStyle='#fff';a.stroke();a.fill();a.restore()
 }
 function tag(a,x,y,str,color=turq,bg=black,w=98,h=36,z=20){
   B(a,x-w*.5,y-h*.5,w,h,bg,h*.47);txt(a,str,x,y+z*.34,z,color,'bold','center',w-12)
 }
 function title(str,x,y,size,col=ink,z=1,width=623,angle=0){
  scale(x,y,z,()=>txt(g,str,0,size*.345,size,col,'bold','center',width,.085,.94),angle)
 }
 function readout(a,x,y,v,col=fg(),size=21,align='center'){txt(a,v,x,y,size,col,'mono',align,410)}
 function fg(){return chalk}
 function tickMarks(a,x,y,w,to,c='#9c9eb7',z=18){
  for(let j=0;j<=to;j++){const X=x+j*w/to;L(a,X,y-8,X,y+6,c,2);readout(a,X,y-19,j+'s',c,z);
   if(j<to)for(let m=1;m<5;m++)L(a,X+m*w/to/5,y-3,X+m*w/to/5,y+3,c+'9e',1)}
 }
 function tile(a,k,x,y,w,h,radius=0,focus=.525){let im=deck[(deck.length*100+floor(k))%deck.length].im;fit(a,im,x,y,w,h,radius,'fill',.5,focus)}
 function strip(a,x,y,W,h,count=6,offset=0,focus=.508){
  for(let n=0;n<count;n++)tile(a,n+offset,x+W*n/count+.55,y,W/count-1.1,h,2,focus)
 }
 // Bars sample the actual pre-mix envelope, unless an illustrative in/out source is supplied.
 function wave(a,x,y,W,H,col=turq,from=s.start,to=s.end,step=4){
  const marks=p.mouth||[],N=Math.floor(W/step);
  for(let j=0;j<N;j++){
   let lo=Math.floor(from+(to-from)*j/N),hi=Math.max(lo+1,Math.floor(from+(to-from)*(j+1)/N)),v=.046;
   for(let k=lo;k<hi;k++)v=Math.max(v,marks[k]||0);
   const amp=marks.length?v:Math.abs(.51*sin(.227*j)+.38*cos(.667*j));let h=max(2.2,H*amp);
   B(a,x+j*W/N,y-h/2,step*.66,h,col,1)
  }
 }
 function folded(a,W,H,name,light=false){
  panel(a,W,H,!light,name,43);
  for(let i=0;i<2;i++)B(a,W-45+i*11,18,7,8,light?'#9c97a9':'#666378',2)
 }
 function bracket(a,x,y,w,h,c=gold){
  a.save();a.strokeStyle=c;a.lineWidth=3.75;a.beginPath();a.roundRect(x,y,w,h,6);a.stroke();
  for(let sign of [-1,1]){let X=x+(sign<0?0:w);B(a,X-6,y+h*.5-17,12,34,c,4);B(a,X-1.2,y+h*.5-10,2.4,20,black,1)}a.restore()
 }
 function rail(a,x,y,h,c=peach){
   L(a,x,y,x,y+h,c,2.45);
   a.beginPath();a.moveTo(x-9,y-2);a.lineTo(x+9,y-2);a.lineTo(x+9,y+9);a.lineTo(x,y+16);a.lineTo(x-9,y+9);a.closePath();a.fillStyle=c;a.fill()
 }
 const card=(q,b,fn,ops={})=>projectCard(r,q,b,fn,{shutter:scene.shutter,samples:5,...ops});
 function question(){
   backdrop();
   const [a,b,w]=s.range||[3,6,5],M=600/b,x=32;
   const pop0=E(0,12,8),slice=S(1,6,3),spot=P(2,10,2),ask=P(3,13,0),exit=out(12);
   const q=sheet('ask-display',664,514,o=>{
     folded(o,664,514,'原片    /    '+two(b)+' s');
     tile(o,Math.min(9,Math.max(0,Math.floor((i-s.start)/fps/6))),16,56,632,222,10,.465);
     B(o,23,63,617,207,'#24274613',9);
     tag(o,98,88,'播放预览',cream,'#181724be',121,34,18);
     tickMarks(o,x,344,600,b,'#c4c3d4',18);strip(o,x,355,600,63,b,0);
     B(o,x,425,600,52,'#3d4270',4);wave(o,x+4,451,592,44,'#92b5ff',s.start,s.end);
     if(pop0){
      B(o,x,355,M*a,122,'rgba(168,44,40,'+(.29*pop0+.27*slice)+')',4);
      bracket(o,x,354,max(4,M*a*pop0),124,peach);
      if(slice){L(o,x+10,472,x+10+(M*a-20)*slice,472-112*slice,peach,5);
        tag(o,x+M*a/2,415,'− '+a+' 秒',black,peach,116,49,29)}
     }
     if(spot){
       const X=x+M*w;rail(o,X,340,144,gold);o.save();o.translate(X,260);o.scale(spot,spot);
       tag(o,0,0,'第 '+w+' 秒',black,gold,149,61,32);L(o,0,34,0,56,gold,2.3);C(o,0,56,4,gold);o.restore()
     }
   });
   
   card(q,null,dt=>{
     const enter=1-ease((t+dt/F)/.65),z=smoother(1-(s.end-i-dt)/(12*fps));
     const W=609-73*enter+2400*z,y=475+117*enter+546*z;
     return {x:363+17*enter+40*z,y,w:W,h:W*514/664,roll:-.056+.024*pop0+.031*z,yaw:.22*enter+.048*(1-z),pitch:.14*(1-z),focal:1800+4300*z}
   });
   A(1-exit,()=>{
    if(!ask){const v=.92+.08*E(0,10,8);title('剪掉',270,128,72,ink,v,201,-.04);title(a+' 秒',455,116,81,accent,.88+.12*P(0,13,1),182,-.04)}
    else title(Z||'字幕去哪儿？',360,126,74,ink,ask,620,-.031)
    const q=S(4,8,4);if(q&&exit<.05)pointer(g,516-59*q,615-31*q,1.3,peach)
   })
 }
 function tracks(){
   if(s.pairAt!=null&&i>=s.pairAt)return require('./links.cjs').show(r,{start:s.pairAt,end:s.end});
   backdrop();const go=s.pairAt==null?S(7,27,6):smoother((i-s.pairAt+17*fps)/(17*fps)),punch=E(8,15),toEnd=out(12);
   const w=606,h=405,prog=.025+.943*S(3,(marks[6]-marks[3])/fps+2);
   const x=108,dw=461;
   let f=marks[9];
   const trk=sheet('track-detail',w,h,a=>{
    folded(a,w,h,'编辑器    /    A');
    tickMarks(a,x,99,dw,6,'#b9b8c8');
    const ay=[213,311,123],cols=[turq,'#9ac0ff',peach];
    for(let j=0;j<3;j++){
     let v=E(j,9,[17,14,20][j]);if(v<=0)continue;
     const y=ay[j];a.save();a.globalAlpha=v;a.translate(0,(1-v)*(j===0?30:j===1?-39:-55));txt(a,lines[j]||['画面','声音','字幕'][j],58,y+38,23,cols[j]);
     if(!j)strip(a,x,y-4,dw,71,6,1);
     else if(j===1){B(a,x,y,dw,65,'#39477c',5);wave(a,x+7,y+32,dw-13,48,'#98cdff',marks[3],marks[6])}
     else{for(let m=0;m<3;m++){
      let U=x+dw*m/3,W=dw/3-5;B(a,U,y,W,55,'#a75147',7);
      txt(a,['画面','声音','字幕'][m],U+W/2,y+36,22,cream)
     }}
     a.restore()
    }
    const X=x+dw*prog;if(S(3,4,4))rail(a,X,91,292,gold)
   });
   const preview=sheet('preview',485,218,a=>{
    tile(a,1+Math.floor(prog*7.2),0,0,485,218,12,.471);
    tag(a,66,30,two(Math.floor(prog*6))+' s',cream,'#1c1e32cf',78,35,20);
    if(i>=marks[4])for(let j=0;j<6;j++){
      let h=5+Math.abs(sin(j*1.22+time*12))*(p.mouth?.[i]||.04)*42;
      B(a,406+9*j,195-h,5,h,(j<4?turq:gold),2)
    }
   });
   if(go<1)A((1-go)*E(0,12,3),()=>card(preview,null,dt=>{
    let k=E(0,14,2),n=smooth((i+dt-marks[7]+6*fps)/(27*fps));return {x:360+284*n,y:242+131*(1-k)-328*n,w:462+22*k,h:208+10*k,roll:.029*(1-k)+n*.19,pitch:.21*(1-k)-n*.62}
   }));
   const code=sheet('raw-edit',606,405,a=>{
    folded(a,w,h,s.subtitle||'PLAN    /    JSON');
    const rows=s.code||['{','  "src": "A",','  "in":   3,','  "out":  6,','  "at":   0','}'];
    const yy=304/rows.length;
    rows.forEach((l,j)=>{
      let v=clamp(((i-f)/fps-3-j*2.06)/6.5);if(!v)return;
      readout(a,51,89+yy*j,two(j+1),quiet,17,'right');
      const str=l.slice(0,Math.ceil(v*l.length));
      readout(a,81,89+yy*j,str,[cream,peach,turq,turq,gold,cream][j%6],min(31,yy*.68),'left')
    });
    if(i>marks[10])B(a,97,77+yy*(rows.length-1)-9,11,24,Math.floor(time*3)%2?turq:quiet,1)
   });
   const set=1-E(0,31,14);
   card(trk,code,dt=>{
    let a=1-ease(((i+dt-marks[0])/fps+14)/31),pile=S(2,14),p=smoother(.5+(i+dt-f)/fps/14.7),grab=.038*sin(PI*go);
    const w=627+68*a+38*go-149*toEnd;
    return {x:360+18*a,y:573-138*go+100*a-208*toEnd,w,h:w*405/606,yaw:-.21*a+PI*p,pitch:-.41*a-.079*(1-go)+grab,roll:-.058*a+.045*sin(PI*go)-.033*toEnd,focal:1300}
   },{shutter:i===f?.054:scene.shutter});
   if(i<marks[0]){let v=1-E(0,7,7),H=192+180*(1-v);A(v,()=>{L(g,120,H,605,H,peach,4);for(let k=0;k<7;k++){C(g,120+80*k,H,6,accent);readout(g,120+80*k,H-18,k+'s',ink,18)}})}
   if(i>=marks[6]-3){
     const v=P(6,12,3),v2=S(9,8,4);
     A((1-toEnd)*v,()=>chip(v2>.5?(D||'指令'):Z||'时间线',360,120,1-.58*sin(PI*v2),'✦',mint,36));
   }
   if(i>marks[8]&&i<f-5)A(1-S(9,5,11),()=>pointer(g,443-83*punch,667-115*punch,1.25));
 }

 function mapping(){
  backdrop();
  const [start,stop,word]=s.range||[3,6,5],dest=word-start;
  const left=109,W=503,X=t=>left+t*W/stop,yA=344,yB=604;
  let pick=S(1,9,4),choose=S(2,9,5),slide=S(3,(marks[4]-marks[3])/fps),answer=step(8),wrong=S(9,11,0),late=E(10,10);
  const xWord=X(word),xDst=X(dest),yHighlight=yA-1;
  const osc=1-ease(t/.44),end=out(13);
  const home=sheet('map',650,566,a=>{
    folded(a,650,566,'A     /    00:00:'+two(stop));
    for(let j=0;j<2;j++){
     let y=143+260*j;
     txt(a,lines[j]||(j?'成片':'原片'),56,y+57,24,j?turq:chalk);
     tickMarks(a,left,y-8,W,stop,'#b6b4c8',19);
     if(!j){strip(a,left,y,W,65,stop,0);B(a,left,y+73,W,40,'#374d76',5);wave(a,left+4,y+93,W-8,32,'#9bbcff',0,6*F);
       if(pick){B(a,left,y,X(start)-left,114,'rgba(26,24,39,'+(.68*pick)+')',4);rail(a,X(start),y-32,151,turq)}
       if(choose){bracket(a,X(start),y-4,W*choose*(stop-start)/stop,121,turq)}
       if(slide){B(a,X(start),y,W*(stop-start)/stop,113,'rgba(21,23,36,'+(.54*slide)+')')}
       rail(a,xWord,y-1,114,gold)
     }else{
      B(a,left,y,W,117,'#373743',7);
      for(let q=0;q<stop;q++)L(a,X(q),y+4,X(q),y+113,'#ffffff18',1.4);
      if(answer){
       B(a,xDst-2,y-18,4,145,turq);C(a,xDst,y+135,5,turq)
      }
     }
    }
    if(choose){
      let w=W*(stop-start)/stop;
      let mx=mix(X(start),left,slide)+34*sin(PI*slide),my=143+260*slide;
      a.save();a.translate(mx+w*.5,my+56);a.rotate(-.094*sin(PI*slide));a.scale(1+.13*sin(PI*slide),1+.13*sin(PI*slide));a.translate(-w/2,-56);
      depth(a,20,14,0,'#090413aa');B(a,-2,-2,w+4,117,'#231e2b',5);a.shadowColor='transparent';strip(a,0,0,w,65,stop-start,start);
      B(a,0,73,w,40,'#245f64',4);wave(a,4,93,w-8,33,'#83e7dc',start*F,stop*F);bracket(a,0,0,w,113,turq);a.restore()
    }
    if(answer){
      const dy=1-E(8,9),xx=mix(xDst,xWord,wrong),YY=365-63*dy;
      rail(a,xDst,397,122,turq);tag(a,xx,YY,'字幕',black,wrong>.51?peach:gold,106,43,24);
      L(a,xx,YY+23,xx,398,wrong>.51?peach:gold,2.4);
      if(late){
       let X=mix(xDst,xWord,late);
       drawLine(a,xDst,306,X,306,peach,3,true);
       for(let x of [xDst,X])L(a,x,298,x,315,peach,3);
       if(late>.73)tag(a,(xDst+xWord)/2,303,'+ '+start+' 秒',black,peach,105,43,24)
      }
    }else if(slide>.9){
      const jump=1+sin(PI*S(5,19))*.22;
      tag(a,xWord,302,'字幕 ？',black,gold,121*jump,45*jump,23*jump)
    }
  });
  card(home,null,dt=>{
     let a=1-ease((t+dt/F)/.38),v=smoother((i+dt-marks[5])/fps/16)*(1-smoother((i+dt-marks[7])/fps/13));
     let w=650+48*v;return {x:360-7*v,y:470-66*a+end*500,w,h:w*566/650,roll:(-.035*a+.029*v-.072*end),yaw:.16*a,pitch:-.32*a+end*.86,thickness:6}
  });
  if(i<marks[5]){
    const a=P(1,11,4);
    let msg=slide>.56?'接到开头':choose>.7?start+' 秒  →  '+stop+' 秒':'从 '+start+' 秒开始';
    A(1-end,()=>title(msg,360,112,54,ink,max(.01,a),563,-.026))
  }else{
    A(1-end,()=>{
     if(i<marks[6])title('？',360,99,97,accent,P(5,10,4));
     else if(late>.15)title((lines[2]||'迟到')+' '+start+' 秒',360,116,69,accent,P(10,9,2),497);
     else{
       const x=187,y=123;
       title(word,x,y,77,ink,P(6,10,0));title('−',x+76,y-6,64,ink,P(6,9,-3));
       title(start,x+153,y,77,ink,P(7,9,0));title('=',x+230,y-6,61,ink,P(7,9,-4));
       if(answer){scale(x+332,y-2,.854+.146*P(8,8,1),()=>{B(g,-62,-49,124,98,ink,19);txt(g,dest+'s',0,27,66,turq,'mono')})}
       else title('?',x+330,y-3,70,accent,1)
     }
    })
  }
  if(pick&&slide<.97)A(1-slide,()=>pointer(g,mix(X(start),X(stop),choose)+34,428+31*sin(PI*choose),1.12))
 }
 function snap(){
   backdrop();const x=118,W=476;
   const q=sheet('snap',642,390,a=>{
     folded(a,642,390,'SYNC    /    01');
     const labels=lines.length?lines:['人声','字幕','动作'];
     for(let j=0;j<3;j++){
      let y=102+j*101,p=j===0?E(0,9,4):j===1?E(3,10,1):E(4,10,4);
      txt(a,labels[j],55,y+13,24,j===0?turq:j===1?peach:gold);
      B(a,x,y-27,W,63,'#ffffff0a',6);
      if(p<.01)continue;
      a.save();a.globalAlpha=p;a.translate(111*(1-p),0);
      if(!j){
       const cut=S(1,12,5);let w=152-87*cut;
       B(a,x,y-29,211,67,'#206d64',6);
       wave(a,x+3,y+4,200,55,turq,s.start,marks[1]);
       B(a,x+221+86*(1-cut),y-29,242,67,'#206d64',6);
       wave(a,x+224+86*(1-cut),y+4,231,55,turq,marks[1],marks[3]);
       if(cut<.99)B(a,x+214,y-29,88*(1-cut),67,'#c96958',5);
      }else if(j===1){
        for(let m=0;m<3;m++){
         const x0=x+[0,220,345][m];B(a,x0,y-26,[210,113,118][m],55,'#974d42',6);
         txt(a,['口播','字幕','动作'][m],x0+[105,56,58][m],y+10,25,'#fff')
        }
      }else for(let m=0;m<3;m++){
        let X=x+[12,230,355][m];a.save();a.translate(X,y+4);a.rotate(PI/4);B(a,-10,-10,20,20,gold,3);a.restore();
        if(m<2)L(a,X+17,y+4,X+[198,104][m],y+4,quiet,2)
      }
      a.restore()
     }
     let link=E(2,15,3);
     if(link)for(let X of [x+12,x+230,x+355])drawLine(a,X,79,X,79+253*link,'#c4fff1bc',2,true)
   });
   card(q,null,dt=>{let v=1-ease((t+dt/F)/.4),a=out(12);return{x:360,y:422+243*v-31*a,w:652+149*v,h:396+89*v,roll:-.114*v+.08*a,pitch:-.56*v,yaw:.56*a}});
   title(Z,360,130,69,ink,P(0,12,6),568);
   const v=P(2,13,5);if(v)chip(D,360,697,v,'✓',mint,35)
 }
 function retake(){
  backdrop();let q=S(3,9,2),end=out(12);
  const x=116;
  const layer=sheet('retakes',596,461,a=>{
    folded(a,596,461,'AUDIO    /    A · B');
    for(let j=0;j<2;j++){
     const z=j?E(2,10,3):E(0,11,4),y=146+j*181;
     a.save();a.translate(0,(1-z)*32);a.globalAlpha=z;
     tag(a,59,y-1,j?'B':'A',black,j?turq:peach,55,55,27);
     wave(a,x,y-26,412,51,j?turq:peach,j?marks[2]:s.start,j?marks[4]:marks[2],5);
     const text=lines[j],p=j?text.indexOf(D):-1;
     const chars=Array.from(text),size=min(43,400/chars.length);
     chars.forEach((l,k)=>{
       const hit=p>=0&&k>=p&&k<p+D.length,X=x+(k+.52)*size;
       if(hit&&q>0)B(a,X-size*.5,y+14,size,57,peach,6);
       txt(a,l,X,y+59-size*(hit?sin(PI*q)*.27:0),size*.92,hit&&q>.3?black:cream)
     });
     if(j===0&&q)L(a,x,y+45,x+q*size*chars.length,y+35,peach,4);
     a.restore()
    }
    L(a,39,237,552,237,'#ffffff1f',2)
  });
  title(Z,360,128,69,ink,P(0,11,7),445,-.034);
  card(layer,null,dt=>{const v=1-ease((t+dt/F)/.42);return{x:360+522*v-247*end,y:437-132*v+42*end,w:603,h:466,pitch:-.18*v,roll:.079*v-.041*q-.18*end,yaw:.49*v+end*.82}});
  if(i>=marks[3])chip(s.badge||'核对改口',360,735,P(3,10),'✓',mint,32)
 }

 function seam(){
  // Demonstrate a deliberately broken joint, rewind, then use a B insert before the gap.
  // All time controls drive actual poses and the two track boundaries, including playback.
  const replay=i>=marks[7],broken=i>=marks[4]&&!replay,freeze=broken&&i<marks[6],jump=broken?1:0;
  const rewind=S(6,(marks[7]-marks[6])/fps);
  const split=S(8,(marks[9]-marks[8])/fps,6),cutX=443-172*split;
  const advance=replay?S(7,(marks[11]-marks[7])/fps):0;
  let headX=replay?interpolate([[marks[7],116],[marks[8],218],[marks[9],352],[marks[11],392],[s.end-7*fps,438],[s.end,493]],i):mix(115+328*S(2,(marks[4]-marks[2])/fps)+66*S(4,7),116,rewind);
  const isB=replay&&headX>=cutX;
  const phase=(i-marks[4])/fps;
  const sample=(Math.min(marks[4]+6,Math.max(marks[2],i))-marks[4])/F;
  const clock0=replay?marks[4]/F-.68+advance*1.4:marks[4]/F+(broken?.17:sample);
  const c={...r,shot:{...s,hand:'left',action:isB?'type':'point',forcedLift:isB?0:jump}};
  const energy=freeze?.14:p.mouth?.[i]||.04;
  local(()=>{
   if(isB){
    const a=2.05+.121*advance;
    base('studio');
    local(()=>{
     g.beginPath();g.roundRect(14,171,692,418,17);g.clip();
     g.translate(360,399);g.rotate(-.048);g.scale(a,a);g.translate(-356,-749);
     cat(c,{t:time,wide:false,typing:true,energy,turn:0});
    });
   }else{
    g.translate(0,-96);cat(c,{t:clock0,wide:false,energy,angle:.015,turn:.02});
   }
  });
  if(isB){
   const l=g.createLinearGradient(0,0,0,677);l.addColorStop(0,'#1c17308c');l.addColorStop(.44,'#1c173000');l.addColorStop(1,'#241b382e');B(g,0,-170,720,832,l)
  }
  const titleText=replay?(split>.3?(s.subtitle||'画面提前切入'):'回放'):broken?(D||'跳变'):Z;
  const lab=replay&&split>.63?s.badge||'L 剪':'';
  chip(titleText,360,99,1,'',accent,36);
  if(lab)tag(g,579,100,lab,black,turq,102,57,25);
  tag(g,77,isB?220:178,isB?'B':'A',black,isB?turq:gold,57,54,30);
  if(broken){
   const v=1-rewind,x=118,y=395;
   A(v,()=>{
    const v1=S(4,6),v2=S(5,8,4);
    for(let m of [-1,1])for(let n of [-1,1]){
      L(g,x+m*62,y+n*72,x+m*(62-27*v1),y+n*72,'#ffd158',5);
      L(g,x+m*62,y+n*72,x+m*62,y+n*(72-28*v1),'#ffd158',5)
    }
    if(v2){let ax=245,ay=620;
      for(let j=0;j<=11*v2;j++){const u=j/11;C(g,mix(ax,113,u)-43*sin(PI*u),mix(ay,483,u),3.6,'#ffd980')}
      C(g,ax,ay,20,'#ffd980',3);tag(g,138,292,'切后',black,gold,90,39,23);tag(g,243,570,'切前',chalk,'#212439ee',89,38,21)
    }
   })
  }
  const q=sheet('desk-map',648,165,a=>{
    B(a,0,0,648,165,'#171724f9',17);
    for(let j=0;j<2;j++){
     let x=77,y=22+j*66,W=535,cut=j?443:cutX;
     txt(a,lines[j]||(j?'声音':'画面'),38,y+34,20,cream);
     const trim=S(1,(marks[2]-marks[1])/fps);
     const extra=replay?0:108*(1-trim);
     const edge=cut-2;
     B(a,x,y,edge-x,53,'#514f7d',5);
     B(a,cut+extra+2,y,W+x-cut-extra-2,53,replay?'#216e66':'#645575',5);
     if(extra>1){B(a,edge+2,y,extra,53,'#bb584f',4);if(extra>39)txt(a,'删',edge+extra/2,y+35,24,cream)}
     if(j){
      wave(a,x+5,y+27,edge-x-12,42,'#d1d2ff',marks[8],marks[11]);
      wave(a,cut+extra+7,y+27,W+x-cut-extra-15,43,turq,marks[11],s.end)
     }else{
      strip(a,x+4,y+3,edge-x-9,47,Math.max(2,Math.round((edge-x)/77)),0,.554);
      const X=cut+extra+5,ww=W+x-cut-extra-10;
      if(replay)for(let n=0;n<4;n++)tile(a,19,X+ww*n/4,y+4,ww/4-2,44,1,.78);
      else if(ww>20)tile(a,3,X,y+3,ww-2,47,1,.5);
      tag(a,x+22,y+18,'A',black,gold,29,29,18);
      if(ww>52)tag(a,X+18,y+18,replay?'B':'A',black,replay?turq:gold,29,29,18)
     }
    }
    if(split){
     L(a,cutX,17,cutX,81,turq,4);L(a,cutX,81,443,81,turq,5);L(a,443,81,443,143,turq,4)
    }
    rail(a,headX,6,147,gold)
   });
  let drop=1-E(0,17,9);
  card(q,null,dt=>({x:360,y:725+238*drop,w:651,h:165,yaw:-.18*drop,pitch:.49*drop,thickness:2}),{shadow:.65});
  if(rewind>0&&rewind<1){A(sin(PI*rewind),()=>{
    for(let j=0;j<2;j++){const X=313+j*56;g.beginPath();g.moveTo(X+52,320);g.lineTo(X-2,353);g.lineTo(X+52,386);g.fillStyle='#fff8ef';g.fill()}
    for(let m=0;m<17;m++)B(g,0,(m*67+(773*rewind)%67)-120,720,2,'#ece5ff44')
  })}
  if(split>.08&&split<1)pointer(g,36+cutX,696,1.04,peach);
  if(i>marks[11]&&headX<443)tag(g,352,601,'画面 B    +    声音 A',black,turq,326,51,25)
 }
 function rotation(){
  backdrop();const impact=marks[8],from=marks[7],len=s.turnFrames||12,pre=s.pre||7;
  const rewind=S(10,(marks[11]-marks[10])/fps);
  const high=i>=impact&&rewind<.06;
  const micro=i>=marks[6];let v=E(0,19,7);
  const stage=sheet('flip-note-a',544,326,a=>{
    folded(a,544,326,'MOTION    /    01');
    for(let j=0;j<6;j++){
     let x=272+Math.cos(j*PI/3+time*1.4)*79,y=181+Math.sin(j*PI/3+time*1.4)*79;
     C(a,x,y,13,[turq,gold,peach,lilac,cream,quiet][j]);
     L(a,x,y,272,181,'#ffffff50',2)
    }
    C(a,272,181,38,cream);a.beginPath();a.moveTo(263,163);a.lineTo(287,181);a.lineTo(263,198);a.fillStyle=black;a.fill();
   });
  const back=sheet('flip-note-b',544,326,a=>{
    folded(a,544,326,'MOTION    /    02');
    const show=!micro||high;
    if(show){
      const str=micro?(D||'重点'):(i>=marks[5]?(lines[3]||'停稳'):(lines[2]||'翻面'));
      txt(a,str,271,230,132,micro?gold:turq,'bold','center',450,.067,.91);
      if(micro){let p=E(8,7);L(a,163,251,163+215*p,251,peach,6)}
    }else{
      for(let k=0;k<5;k++)B(a,160,126+k*27,k===0?169:k%2===1?221:188,10,k===0?lilac:'#55546a',4)
    }
   });
  const angle=f=>{
    if(f<marks[6]){
     const Y=interpolate([[marks[1],0],[marks[2],.049],[marks[3],PI/2],[marks[3]+4*fps,PI/2,'hold'],[marks[4]+6*fps,PI+.091],[marks[5],PI],[marks[6]-10*fps,PI],[marks[6],0,'smoother']],f);
     return Y
    }
    const tt=f<marks[10]?f:mix(impact+len-pre,from,rewind);
    return PI*ease((tt-from)/len)
   };
  const move=dt=>{
    const f=i+dt,a=angle(f);
    const down=interpolate([[marks[1],0],[marks[1]+11*fps,1],[marks[2],.54],[marks[3],0]],f);
    const lift=E(0,21,4),rev=E(6,12,3);
    return {x:360+25*sin(a*2),y:412+149*(1-lift)+63*down-36*rev-27*sin(a),w:548+16*lift-31*down+193*(1-lift),h:303-27*down+81*(1-lift),
    yaw:a,pitch:(1-lift)*-.267-.114*down,roll:.092*(1-lift)-.052*down,thickness:9,focal:1184}
  };
  const st=move(0);
  local(()=>{g.translate(360,641-46*S(6,14));g.scale(1,.136);
    let h=.084+min(1,max(0,(st.y-325)/170))*.2;
    const l=g.createRadialGradient(0,0,0,0,0,299);l.addColorStop(0,'rgba(48,24,71,'+h+')');l.addColorStop(1,'#37284600');g.scale(.63+.38*abs(cos(st.yaw)),1);B(g,-300,-300,600,600,l);
  });
  card(stage,back,move,{shutter:abs(cos(st.yaw))<.009?.068:scene.shutter,shadow:.72,samples:7});
  if(!micro){
   title(Z,360,113,62,ink,P(0,13,6),481,-.038);
   for(let j=0;j<4;j++){
     const x=127+156*j,k=j===0?1:j===1?2:j===2?4:5;
     let state=i>=marks[k]?1:0;
     tag(g,x,724,lines[j]||['压低','侧转','翻面','停稳'][j],state?cream:'#797583',state?ink:'#ffffff99',128,61,29);
     if(state)C(g,x,673,6.5,accent)
   }
  }else{
    const frac=i<marks[10]?clamp((i-from)/len):1-rewind;
    const frameIndex=i<marks[10]?Math.round(frac*len):Math.round((1-rewind)*len);
    let start=60-pre,W=532;
    let name=i<marks[10]?'原速回放':(s.subtitle||'提前起动');
    title(name,360,110,58,ink,P(6,11,6),531,-.032);
    const view=sheet('ctr',616,185,a=>{
      B(a,0,0,616,185,black,16);
      let X=41,M=X+W*pre/len;
      for(let n=0;n<=len;n++){
       let xx=X+W*n/len,c=n===pre?gold:n===0?turq:'#76758c';
       L(a,xx,54,xx,n%2===0?83:73,c,n===pre?3:2);
       if(n===pre||!n||n===len)readout(a,xx+(n===0?14:n===len?-14:0),37,'F'+(n+start),c,22);
      }
      wave(a,X,126,W,53,'#9d9bb6',from,from+len,5);
      rail(a,X+W*frac,47,112,rewind>.9?turq:peach);
      if(high||rewind>0){L(a,M,50,M,155,gold,3);C(a,M,49,5,gold)}
      if(rewind>0){
        drawLine(a,X,91,M,91,turq,3,true);tag(a,(X+M)/2,92,'提前 '+pre+' 帧',black,turq,147,43,24)
      }
    });
    A(E(6,11),()=>card(view,null,dt=>({x:360,y:676+45*(1-E(6,11)),w:616,h:185,roll:(1-E(6,16))*.055,thickness:3}),{shadow:.53}))
   }
 }

 function output(){
  backdrop();
  const start=E(0,17,11),form=S(1,(marks[2]-marks[1])/fps),sound=S(3,15,4),full=S(4,12,7);
  const motion=(dt,n)=>{
    const f=i+dt;
    const z=smoother((f-s.start+8*fps-n*5.6*fps)/((marks[2]-s.start)*.47));
    let m=1-smoother((f-marks[3]+5*fps)/((marks[4]-marks[3])));
    const q=n/6;
    return {x:360+(q-.5)*(408+148*z)*m-421*(1-z),y:415+124*(q-.5)*m-77*sin(PI*z)+53*full,w:321+204*(1-m),h:279+130*(1-m),yaw:(.77+.58*(1-z))*m,roll:(-.12+.32*(q-.5)+.74*(1-z))*m,pitch:-.36*m,focal:1100,thickness:6}
  };
  title(full>.65?D:Z,360,125,64,ink,.78+.22*start,565,-.042);
  if(i<marks[1]+9*fps){
   const m=1-E(1,10,2);
   const original=sheet("prev-key",544,326,a=>{
    folded(a,544,326,'MOTION    /    01');for(let j=0;j<6;j++){
     let x=272+cos(j*PI/3+time*1.4)*79,y=181+sin(j*PI/3+time*1.4)*79;
     C(a,x,y,13,[turq,gold,peach,lilac,cream,quiet][j]);L(a,x,y,272,181,'#ffffff50',2)
    }C(a,272,181,38,cream);a.beginPath();a.moveTo(263,163);a.lineTo(287,181);a.lineTo(263,198);a.fillStyle=black;a.fill()
   });
   A(m,()=>card(original,null,dt=>{let q=smooth((i+dt-s.start)/fps/31);return {x:360+509*q,y:375+38*q,w:564-191*q,h:303-88*q,yaw:-1.22*q,roll:.122*q,pitch:-.1*q,thickness:6}}))
  }
  for(let j=0;j<7;j++){
    const num=6-j;
    const plate=sheet('frame-'+num,327,281,a=>{
      B(a,0,0,327,281,black,11);tile(a,num+1,7,7,313,234,6,.502);
      readout(a,17,267,'F'+String(num+1).padStart(3,'0'),turq,18,'left');
      for(let k=0;k<12;k++)B(a,90+19*k,254,11,12,'#c5c6d4',2)
    });
    if(motion(0,num).x>-270&&full<1)A(1-smooth(full*1.6),()=>card(plate,null,dt=>motion(dt,num),{shadow:.64,samples:3}));
  }
  if(i>=marks[3]-7*fps){
    const a=E(3,13,6),y=mix(691,620,full);
    A(a*(1-full),()=>{
     B(g,91,y-43,538,86,black,14);
     wave(g,117,y,485,62,turq,s.start,s.end);
     rail(g,104+510*sound,y-34,72,gold);
    })
  }
  if(full)scale(360,475,full,()=>{
   g.save();g.shadowColor='#19182544';g.shadowBlur=43;
   B(g,-264,-196,528,392,black,17);g.restore();
   tile(g,Math.min(17,10+Math.floor((i-marks[4]+9*fps)/fps/3)), -259,-190,518,318,13);
   B(g,-258,125,516,61,black,10);readout(g,-231,168,'MP4',turq,32,'left');
   const x=-114;L(g,x,157,219,157,quiet,4);L(g,x,157,x+333*full,157,cream,4);C(g,x+333*full,157,7,peach);
   C(g,0,-15,52,'#1b1a2bc9');g.beginPath();g.moveTo(-11,-37);g.lineTo(-11,8);g.lineTo(23,-14);g.closePath();g.fillStyle=cream;g.fill()
  })
 }
 function checklist(){
   const a=p.mouth?.[i]||0;
   local(()=>{g.translate(0,42);cat(r,{t:time,wide:false,scale:.821,energy:a,angle:-.038,turn:.097*sin(time*2.37)})});
   const v=1-E(0,14,10);
   let center=[165,365,557];
   for(let j=0;j<3;j++){
    let txt0=lines[j]||['删哪句','留哪句','哪个词'][j],x=center[j],y=156+10*cos(PI*j),v=P(j,j===2?9:11,j===2?6:4),now=i>=marks[j]&&(i<marks[j+1]||j===2);
    if(v<=0)continue;
    scale(x,y,v,()=>{
     g.save();depth(g,16,10,0,'#19112968');
     B(g,-89,-55,178,110,now?cream:black,15);g.restore();
     txt(g,txt0,0,15,34,now?ink:cream,'bold','center',149,.04);
     tag(g,0,-58,two(j+1),black,[peach,turq,gold][j],67,41,23);
     if(!j)L(g,-52,18,52*E(j,7,-4),-19,accent,5);
     if(j===1)L(g,-52,26,-52+107*E(j,7,-3),26,mint,5);
    },(j-1)*.051*(1-S(3,17)))
   }
   const end=P(3,11,2);
   if(end)scale(362,274,end,()=>{
    tag(g,0,0,lines[3]||'画面怎么变',black,gold,313,72,41)
   });
   if(i>marks[4])A(S(4,7),()=>tag(g,360,865,scene.brand||"完成",cream,black,164,60,34))
 }

 const scenes={question,tracks,mapping,snap,retake,seam,rotation,output,checklist};
 if(!scenes[s.topic])throw Error('Unknown lesson '+s.topic);
 return scenes[s.topic]()
}


