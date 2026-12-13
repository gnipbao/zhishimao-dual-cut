const {createCanvas,loadImage,GlobalFonts}=require('@napi-rs/canvas'),fs=require('fs'),cp=require('child_process');
const p=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),scene=process.argv[3]?require(process.argv[3]):{};
const {width:W,height:H,fps:F,frames:N}=p,clamp=x=>Math.min(1,Math.max(0,x)),ease=x=>1-(1-clamp(x))**3,S=t=>clamp(t)**2*(3-2*clamp(t)),lerp=(a,b,t)=>a+(b-a)*t;
function register(name,q){
 try{
 let [path,i]=cp.execFileSync('fc-match',['-f','%{file}|%{index}',q],{stdio:['ignore','pipe','ignore']}).toString().split('|');
 const buf=fs.readFileSync(path);if(buf.toString('utf8',0,4)==='ttcf')buf.writeUInt32BE(buf.readUInt32BE(12+4*Number(i)),12);
 return !!GlobalFonts.register(buf,name)
 }catch{return false}
}
const mac=process.platform==='darwin';
const fonts={bold:mac?'PingFang SC:style=Semibold':'Noto Sans CJK SC:style=Bold',body:mac?'PingFang SC:style=Regular':'Noto Sans CJK SC',song:mac?'Songti SC:style=Bold':'Noto Serif CJK SC',latin:mac?'Avenir Next:style=Heavy':'DejaVu Sans:style=Bold',cond:mac?'DIN Condensed:style=Bold':'DejaVu Sans Condensed:style=Bold',mono:mac?'Menlo':'DejaVu Sans Mono',brush:mac?'STKaiti':'Noto Serif CJK SC'};
for(const [name,q] of Object.entries(fonts))if(!register(name,p.fonts?.[name]||q))console.error('font fallback:',name);
const getfont=f=>'"'+({cond:'mono',latin:'bold',song:'bold',brush:'bold'}[f]||f)+'","body","PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
const c=createCanvas(W,H),g=c.getContext('2d'),mat=createCanvas(W,H),mg=mat.getContext('2d'),fg=createCanvas(W,H),front=fg.getContext('2d'),gold=p.accent||'#ffbf53',white=p.white||'#fff9ed',bg=p.bg||'#101717';
const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
const line=(x,y,r,b,color=white,w=2)=>{g.beginPath();g.moveTo(x,y);g.lineTo(r,b);g.strokeStyle=color;g.lineWidth=w;g.stroke()};
function circle(x,y,r,col,w=0){if(r<=0)return;g.beginPath();g.arc(x,y,r,0,Math.PI*2);if(w){g.lineWidth=w;g.strokeStyle=col;g.stroke()}else{g.fillStyle=col;g.fill()}}
function gradient(x,y,a,b,stops,box=[0,0,W,H]){
 const f=g.createLinearGradient(x,y,a,b);for(const [at,col]of stops)f.addColorStop(at,col);rect(...box,f)
}
function text(s,x,y,size,f='bold',color=white,align='center',max=W*.9,track=0){
 g.save();g.font=size+'px '+getfont(f);g.textAlign=align;g.fillStyle=color;g.textBaseline='alphabetic';if(track)g.letterSpacing=track+'px';
 const before=g.measureText(s).width;if(before>max)g.font=(size*max/before)+'px '+getfont(f);
 const w=g.measureText(s).width;g.fillText(s,x,y);g.restore();return w
}
function shadow(fn,blur=13,color='#02070cda',y=4){g.save();g.shadowColor=color;g.shadowBlur=blur;g.shadowOffsetY=y;fn();g.restore()}
function local(fn){g.save();fn();g.restore()}
function alpha(a,fn){if(a>0)local(()=>{g.globalAlpha*=clamp(a);fn()})}
function zoom(x,y,sc,fn){local(()=>{g.translate(x,y);g.scale(sc,sc);g.translate(-x,-y);fn()})}
function photo(im,x=0,y=0,w=W,h=H,fx=.5,fy=.5){
 const k=Math.max(w/im.width,h/im.height);local(()=>{g.beginPath();g.rect(x,y,w,h);g.clip();g.drawImage(im,x+(w-im.width*k)*fx,y+(h-im.height*k)*fy,im.width*k,im.height*k)})}
async function asset(key,idx){let [d,n]=p.cache[key];if(idx<0||idx>=n)throw Error(key+' frame '+idx+' outside '+n);return loadImage(d+'/'+String(Math.floor(idx)).padStart(6,'0')+'.jpg')}
function matte(img,mask){
 mg.drawImage(mask,0,0,W,H);let q=mg.getImageData(0,0,W,H);
 for(let j=0;j<q.data.length;j+=4)q.data[j+3]=q.data[j];
 mg.putImageData(q,0,0);front.clearRect(0,0,W,H);front.drawImage(img,0,0,W,H);front.globalCompositeOperation='destination-in';front.drawImage(mat,0,0);front.globalCompositeOperation='source-over';g.drawImage(fg,0,0)
}
function split(s,x,y,size,f,color,t,delay=2){
 let chars=Array.from(s),ox=x-(chars.length-1)*size*.5;
 chars.forEach((ch,k)=>{let v=ease((t-k*delay+1)/6);alpha(v,()=>text(ch,ox+size*k,y+size*.31*(1-v),size,f,color))})
}
function builtin(e,i){
 const t=i-e.start,d=e.end-e.start,prog=clamp((t+1)/(d)),a=ease((t+1)/Math.max(1,(e.hit??(e.start+5))-e.start+1)),end=ease((e.end-i)/5),x=(e.x??.5)*W,y=(e.y??.65)*H,z=(e.size||.085)*Math.min(W,H),col=e.color||gold,f=e.font||'bold';
 alpha(end,()=>{
 switch(e.kind){
 case 'type':case 'behind':split(e.text,x,y,Math.min(z,W*.90/Array.from(e.text).length),f,col,t,e.delay??2);break;
 case 'metric':
 const v=(e.from??0)+(e.value-(e.from??0))*a;
 text(v.toLocaleString('en-US',{minimumFractionDigits:e.places||0,maximumFractionDigits:e.places||0})+(e.unit||''),x,y,z,e.font||'latin',col);break;
 case 'target':
 const R=(e.radius||.1)*Math.min(W,H);
 g.beginPath();g.arc(x,y,R,-Math.PI/2,-Math.PI/2+Math.PI*2*a);g.strokeStyle=col;g.lineWidth=4;g.stroke();circle(x,y,R+18*(1-a),col,1.4);if(e.text)text(e.text,x,y-R-16,z,f,col);break;
 case 'underline':
 text(e.text,x,y,z,f,white);let w=Math.min(.86*W,z*Array.from(e.text).length);
 line(x-w*.5,y+15,x+w*(a-.5),y+15,col,8);break;
 case 'list':e.items.forEach((item,j)=>{let u=ease((t-j*(e.step||10)+1)/6);alpha(u,()=>{const b=y+j*z*1.45;text(item,x+z*(1-u)*.25,b,z,f,white,'left',W-x-60);circle(x-z*.48,b-z*.36,z*.1,col)})});break;
 case 'pulse':circle(x,y,z*prog,col,4);circle(x,y,z*.055,col);break;
 case 'wipe':rect(-W+2*W*S(prog),0,W,H,col);break;
 }
 })
}
function captions(i){
 let active=p.captions?.find(([a,b])=>a<=i&&i<b);if(!active)return;
 const [a,b,phrase]=active,z=(p.subtitleSize||.057)*Math.min(W,H),y=H*(p.subtitleY||.80);
 const lines=phrase.split('\n');shadow(()=>lines.forEach((s,k)=>text(s,W/2,y-(lines.length-k-1)*1.22*z,z,'bold',white,'center',W*.83)))
}
const common={p,c,g,W,H,F,N,gold,white,bg,clamp,ease,S,lerp,rect,line,circle,text,split,gradient,photo,local,zoom,shadow,alpha,asset,matte,captions,createCanvas,loadImage,getfont};
async function draw(i){
 g.resetTransform();g.globalAlpha=1;g.globalCompositeOperation='source-over';rect(0,0,W,H,bg);
 let visible=(p.events||[]).filter(e=>e.start<=i&&i<e.end),behind=visible.filter(e=>e.kind==='behind'),src=p.cache.source?await asset('source',i):null;
 const m=behind.length?await asset('mask',i):null;
 const world=()=>{if(src)g.drawImage(src,0,0,W,H);for(const e of behind)builtin(e,i);if(m)matte(src,m)};
 const push=visible.find(e=>e.kind==='push');if(push)zoom(W*(push.x??.5),H*(push.y??.5),lerp(1,push.scale||1.09,S((i-push.start+1)/(push.end-push.start))),world);else world();
 if(scene.paint)await scene.paint({...common,i,src});
 for(const e of visible)if(e.kind!=='behind'&&e.kind!=='push')builtin(e,i);
 if(!p.customCaptions&&!p.style)captions(i)
}
(async()=>{if(scene.init)await scene.init(common);
 if(process.argv[4]==='--stills'){
  const folder=process.argv[5], frames=JSON.parse(process.argv[6]);
  for (let f of frames){await draw(f);fs.writeFileSync(folder+'/'+String(f).padStart(6,'0')+'.jpg',c.toBuffer('image/jpeg',94))}
  return;
 }
 const [first,last]=process.argv[4]==='--span'?[Number(process.argv[5]),Number(process.argv[6])]:[0,N];
 for(let i=first;i<last;i++){
  await draw(i);
  if(!process.stdout.write(c.data()))await new Promise(r=>process.stdout.once('drain',r))
 }
})().catch(err=>{console.error(err);process.exitCode=1});

