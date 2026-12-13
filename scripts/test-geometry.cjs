'use strict';
// Verify geometry using the actual renderers. These assertions do not infer editorial quality.
const assert=require('node:assert/strict'),{createCanvas}=require('@napi-rs/canvas'),{frame}=require('./styles/projection.cjs');
const toolkit=require('./styles/paper.cjs'),links=require('./styles/links.cjs'),delivery=require('./styles/delivery.cjs'),nle=require('./styles/nle.cjs');
const theme=require('../assets/pixel-studio.json').theme;
function setup(){
 const c=createCanvas(720,960),g=c.getContext('2d'),r={c,g,k:1,viewport:{left:0,top:0,right:720,bottom:960},
     p:{studio:{theme}},N:483,F:30,i:0,getfont:()=>'sans-serif',createCanvas,
     shot:{kind:'link',start:0,end:237,subject:'Title',wires:{names:['Title','v1','v2','v3','mix']}},
     scene:{shutter:0},local(fn){g.save();fn();g.restore()},alpha(x,fn){if(x<=0)return;g.save();g.globalAlpha=Math.min(1,x);fn();g.restore()},
     deck:Array.from({length:7},(_,i)=>({im:createCanvas(172,98),label:'take'+i}))};
 r.tools=toolkit(r);return r
}
const r=setup(),abs=Math.abs;
let all=[];
for(let [lengths,change] of [[[2.3,1.9,2.0],3.5],[[3.3,1.4,1.9],1.5]]){
 r.shot.wires.lengths=lengths;r.shot.wires.changeTo=change;
 const show=i=>{r.i=i;return links.show(r)};
 let before=show(151),after=show(189);
 let displacement=after.clips[1].x-before.clips[1].x;
 assert(abs(displacement-58.1*(change-lengths[0]))<1e-5);
 assert(abs(after.clips[0].w-58.1*change+3)<1e-5);
 for(const i of [147,155,159,163,167,171,176,190]){
    const v=show(i);assert(v.links.length===5);
    for(let [j,c] of v.links.entries()){
      const dest=v.fields[c.id];assert(dest && c.progress>=1);
      if(j>0&&j<4){
       let x=v.clips[j-1],expected=356+(x.x+x.w/2-300)*(1+.016*(i<=155?0:i>=180?1:((i-155)/25)**2*(3-2*(i-155)/25)));
       assert(abs(expected-c.start[0])<.001)
      }
      const field=v.fields[c.id];
      assert(field.x>0&&field.x+field.w<536);
      assert(Math.abs(field.mid-(field.x+field.w*.5))<1);
      const path=links.arc([c.start,c.start,c.end,c.end]);
      assert(Math.hypot(...path.at(1).slice(0,2).map((value,d)=>value-c.end[d]))<1e-6)
    }
 }
 all.push({from:lengths[0],to:change,followingClipDx:+displacement.toFixed(2)})
}
const edge=frame({w:660,h:400,yaw:Math.PI/2});assert(abs(edge.dz)<1e-6 && edge.back===false);
assert(frame({w:660,h:400,yaw:3.13}).back);
r.shot={kind:'monitor',cameraMove:{entry:'edge'}};
const board=nle.atlas(r,r.deck,r.shot);nle.materialize(board);
const heroes=delivery.init(r,board).order.filter(c=>c.hero);assert(heroes.length===4);
for(const q of heroes){
 assert.equal(q.A.id,'image'+(2+q.b.k));const p=delivery.active(q,q.end,true);
 for(const k of ['x','y','w','h'])assert(abs(p[k]-q.b[k])<1e-6,k+' lost its landing point');
 assert(abs(p.z-1)<1e-6);assert(delivery.active(q,q.start+q.len*.5,true).z>360);
}
const A=nle.director(0),C=nle.director(94);assert(C.pitch>1&&abs(A.pitch)<.1);
const one=nle.part(board.cells[2],94),two=nle.part(board.cells[5],94),three=nle.part(board.cells[8],94);
assert(one.z>two.z&&two.z>three.z);
console.log(JSON.stringify({durationTests:all,heroLandings:heroes.map(q=>q.end),zLayers:[one.z,two.z,three.z],startPitch:A.pitch,tiltedPitch:C.pitch}));
