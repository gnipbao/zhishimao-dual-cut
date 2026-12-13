"""Portrait archive compositor. Frames are addressed on the editor's integer clock.
Only the chosen camera, mattes, B-roll and graphics are read. B-roll audio is never decoded.
"""
from __future__ import annotations
import bisect, functools, math, os, subprocess as sp, shutil
from pathlib import Path
from collections import OrderedDict
import cv2 as cv
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

cv.setNumThreads(2)
FONTS={
    'sans':('PingFang SC:style=Semibold','Noto Sans CJK SC:style=Bold'),
    'serif':('Songti SC:style=Black','Noto Serif CJK SC:style=Bold'),
    'title':('Songti SC:style=Bold','Noto Serif CJK SC:style=Bold'),
    'brush':('Kaiti SC:style=Bold','Noto Serif CJK SC:style=Bold'),
    'italic':('Baskerville:style=Italic','Liberation Serif:style=Italic'),
    'roman':('Baskerville:style=Bold','Liberation Serif:style=Bold'),
    'latin':('Avenir Next:style=Demi Bold','Liberation Sans:style=Bold')
}
def limit(x,lo=0.,hi=1.):return min(hi,max(lo,x))
def smooth(t):
    t=limit(t)
    return t*t*(3.-2.*t)
def ease(t):return 1.-(1.-limit(t))**3
def color(c):
    if isinstance(c,(list,tuple)):return tuple(c)
    return tuple(bytes.fromhex(c.lstrip('#'))[::-1])
def blend(a,b,amount):
    if np.isscalar(amount):
        if amount<=0:return a
        if amount>=1:return b
        return cv.addWeighted(a,1.-amount,b,amount,0)
    w=np.ascontiguousarray(amount,dtype=np.float32)
    if w.shape[1]==1:w=cv.repeat(w,1,a.shape[1])
    return cv.blendLinear(a,b,1.-w,w)
@functools.lru_cache(100)
def ramp(height,a,b):
    y=np.clip((np.arange(height,dtype=np.float32)-a)/(b-a),0,1)
    return (y*y*(3.-2.*y))[:,None]
@functools.lru_cache(32)
def grade_lut(lift,contrast,red,green,blue):
    v=(np.arange(256,dtype=np.float32)-118.)*contrast+118.+lift
    return np.clip(v[:,None]+[blue,green,red],0,255).round().astype(np.uint8)[None,...]
def grade(im,style):
    if style in ('neutral',None):return im
    if style=='mono':return cv.cvtColor(cv.cvtColor(im,cv.COLOR_BGR2GRAY),cv.COLOR_GRAY2BGR)
    if style=='memory':
        gray=cv.cvtColor(cv.cvtColor(im,cv.COLOR_BGR2GRAY),cv.COLOR_GRAY2BGR)
        im=blend(im,gray,.54)
    preset={'host':(1.,1.045,2,0,-1),'light':(6.,1.035,1,1,0),
            'warm':(1,1.02,4,1,-4),'memory':(1,.99,8,2,-6),
            'night':(12,.975,1,0,1),'cold':(0,1.01,-3,1,5),'deep':(-5,1.055,3,0,0)}
    return cv.LUT(im,grade_lut(*preset[style]))
def fill(im,w,h,z=1,anchor=(.5,.5),dy=0,dx=0):
    """Same affine crop for RGB and matte. Anchor chooses the proportion of discarded pixels on top and left."""
    ih,iw=im.shape[:2];scale=max(w/iw,h/ih)*z
    tx=(w-iw*scale)*anchor[0]+dx;ty=(h-ih*scale)*anchor[1]+dy
    if abs(scale-1)<1e-5 and abs(tx)+abs(ty)<1e-5 and (w,h)==(iw,ih):return im.copy()
    m=np.array([[scale,0,tx],[0,scale,ty]],np.float32)
    return cv.warpAffine(im,m,(w,h),flags=cv.INTER_LINEAR,borderMode=cv.BORDER_REFLECT_101)
def soft(im,w,h,dark=.64):
    sw=max(22,w//18);sh=max(30,h//18)
    q=cv.GaussianBlur(fill(im,sw,sh,1.12),(0,0),max(1.,sw*.075))
    return cv.resize(cv.convertScaleAbs(q,alpha=dark,beta=2),(w,h),interpolation=cv.INTER_LINEAR)
def paste(im,art,x,y,opacity=1.):
    if opacity<=0:return
    x,y=round(x),round(y);h,w=art.shape[:2];l=max(0,x);t=max(0,y);r=min(im.shape[1],x+w);b=min(im.shape[0],y+h)
    if r<=l or b<=t:return
    tile=art[t-y:b-y,l-x:r-x]
    dst=im[t:b,l:r]
    if tile.shape[2]==4:dst[:]=blend(dst,tile[:,:,:3],tile[:,:,3].astype(np.float32)*(opacity/255.))
    else:dst[:]=blend(dst,tile,opacity)

@functools.lru_cache(24)
def font_path(name):
    written=os.environ.get('DUAL_CUT_FONT_'+name.upper())
    if written:return written,0
    if shutil.which('fc-match'):
        for spec in FONTS[name]:
            z=sp.check_output(['fc-match','-f','%{file}|%{index}|%{family}',spec],text=True).split('|')
            if len(z)==3 and Path(z[0]).is_file() and (spec.split(':')[0].lower() in z[2].lower() or spec==FONTS[name][-1]):
                return z[0],int(z[1] or 0)
    raise RuntimeError('Set DUAL_CUT_FONT_'+name.upper()+' to a TrueType font or install Fontconfig')
@functools.lru_cache(180)
def font(name,size):
    path,index=font_path(name)
    return ImageFont.truetype(path,size,index=index)
@functools.lru_cache(175)
def glyphs(text,name,size,maximum,ink,focus,accent,stroke,shadow,tracking):
    """Cache character masks at delivery size. Keep the optical centre fixed during emphasis."""
    # Upright CJK and italic Latin are chosen per complete title.
    size=int(size)
    while True:
        ft=font(name,max(1,size));step=tracking*size
        length=ft.getlength(text)+max(0,len(text)-1)*step
        if length<=maximum or size<=10:break
        size=max(10,min(size-1,int(size*maximum/length)))
    pad=max(7,round(size*.37));w=math.ceil(length)+pad*2
    box=ft.getbbox(text);h=box[3]-box[1]+pad*2
    canvas=Image.new('RGBA',(w,h),(0,0,0,0));draw=ImageDraw.Draw(canvas)
    pos=(pad,pad-box[1]);ix=text.find(focus) if focus else -1
    if tracking or ix>=0:
        x=pad
        for i,ch in enumerate(text):
            shade=accent if ix>=0 and ix<=i<ix+len(focus) else ink
            draw.text((x,pos[1]),ch,font=ft,fill=shade,stroke_width=stroke,stroke_fill='#1C1415')
            x+=ft.getlength(ch)+step
    else:
        draw.text(pos,text,font=ft,fill=ink,stroke_width=stroke,stroke_fill='#211719')
    img=cv.cvtColor(np.asarray(canvas),cv.COLOR_RGBA2BGRA)
    if not shadow:return img
    a=img[:,:,3].astype(np.float32)/255
    haze=cv.GaussianBlur(a,(0,0),max(1,size*.073))
    haze=np.roll(haze,round(size*.064),axis=0)*.92
    shadow2=cv.GaussianBlur(a,(0,0),max(1,size*.027))
    haze=np.maximum(haze,np.roll(shadow2,round(size*.035),axis=0)*.88)
    total=a+(1.-a)*haze
    img[:,:,:3]=np.round(img[:,:,:3]*(a/np.maximum(.0001,total))[:,:,None]).astype(np.uint8)
    img[:,:,3]=(total*255).round().astype(np.uint8)
    return img
def label(im,text,x,y,size=70,name='sans',maximum=936,ink='#FFFEFA',focus='',accent='#FFE4A9',
          border=1.35,opacity=1.,scale=1.,tracking=0.,shadow=True):
    if not text or opacity<=.001:return
    m=im.shape[1]/1080.
    g=glyphs(text,name,round(size*m),round(maximum*m),ink,focus,accent,round(border*m),shadow,tracking)
    if abs(scale-1.)>.002:
        g=cv.resize(g,None,fx=scale,fy=scale,interpolation=cv.INTER_LINEAR)
    paste(im,g,x*m-g.shape[1]*.5,y*m-g.shape[0]*.5,opacity)
@functools.lru_cache(8)
def oval(d):
    y,x=np.ogrid[:d,:d]
    return np.clip((d-1)/2-np.hypot(x-(d-1)/2,y-(d-1)/2)+.45,0,1).astype(np.float32)
@functools.lru_cache(12)
def platter(d,tone):
    """A grooved vinyl record under fixed highlights. Its printed centre rotates separately."""
    y,x=np.ogrid[:d,:d];x=(x-(d-1)/2);y=(y-(d-1)/2)
    r=np.hypot(x,y);theta=np.arctan2(y,x)
    r0=r*2/d
    spec=38*np.power(np.cos(theta+.92),16)+19*np.power(np.cos(theta-.36),26)
    g=13+spec+4.*np.sin(r*1.85)+1.3*np.sin(r*.62)
    for z in (.405,.47,.57,.70,.823,.936,.965,.991):g+=np.exp(-np.square((r0-z)*d*.24))*14
    g[r0>.992]=68
    q=np.clip(np.dstack((g+4,g+1,g+1,oval(d)*255)),0,255).astype(np.uint8)
    cv.circle(q,(d//2,d//2),round(d*.201),(*color(tone),255),-1,cv.LINE_AA)
    return q

class Footage:
    def __init__(self,root,plan):
        self.root=root;self.plan=plan;self.open=OrderedDict();self.pics=OrderedDict()
        self.scale=1.
    def close(self):
        for cap,_,_ in self.open.values():cap.release()
        self.open.clear()
    def get(self,path,i,gray=False):
        if path not in self.open:
            if len(self.open)>=5:self.open.popitem(last=False)[1][0].release()
            cap=cv.VideoCapture(str(self.root/path),cv.CAP_FFMPEG,[cv.CAP_PROP_N_THREADS,2]) if hasattr(cv,'CAP_PROP_N_THREADS') else cv.VideoCapture(str(self.root/path))
            if not cap.isOpened():raise RuntimeError('Video could not be decoded: '+path)
            self.open[path]=[cap,-1,None]
        self.open.move_to_end(path)
        cap,n,frame=self.open[path]
        if n==i:return frame
        if i<n or i>n+10:
            if not cap.set(cv.CAP_PROP_POS_FRAMES,int(i)):raise RuntimeError('Frame seek error '+path)
        else:
            for _ in range(n+1,i):
                if not cap.grab():raise RuntimeError('Premature end '+path)
        success,frame=cap.read()
        if not success:raise RuntimeError(f'No frame {i} in {path}')
        if gray:frame=cv.extractChannel(frame,0)
        self.open[path]=[cap,i,frame]
        return frame
    def asset(self,k,i=0):
        rec=self.plan['assets'][k];path=rec['file']
        if rec['kind']=='video':return self.get(path,i)
        cache_key=(path,rec.get('rotate',0))
        if cache_key not in self.pics:
            if len(self.pics)>=18:self.pics.popitem(last=False)
            # Auto-respect EXIF orientation and optional explicit clockwise rotate (90/180/270/-90)
            pil=ImageOps.exif_transpose(Image.open(str(self.root/path))).convert('RGB')
            rot=int(rec.get('rotate',0))%360
            if rot==90:pil=pil.transpose(Image.Transpose.ROTATE_270)
            elif rot==180:pil=pil.transpose(Image.Transpose.ROTATE_180)
            elif rot==270:pil=pil.transpose(Image.Transpose.ROTATE_90)
            img=cv.cvtColor(np.asarray(pil),cv.COLOR_RGB2BGR)
            if img is None:raise RuntimeError('Unreadable photograph: '+path)
            self.pics[cache_key]=img
        self.pics.move_to_end(cache_key)
        return self.pics[cache_key]
    def movie(self,s,f):
        return self.asset(s['media'],s.get('in',0)+round((f-s['start'])*s.get('speed',1.)))

class Director:
    def __init__(self,plan,root,width=1080):
        self.plan=plan;self.root=Path(root);self.w=width;self.h=round(width*16/9);self.m=width/1080.
        self.src=Footage(self.root,plan)
        self.keys={a:[s['start'] for s in plan[a]] for a in ['cuts','scenes','captions']}
        self.lastDissolve=None;self.bgCache={}
    def close(self):self.src.close()
    def current(self,k,f):
        i=bisect.bisect_right(self.keys[k],f)-1
        if i<0:return None
        x=self.plan[k][i]
        return x if x['end']>f else None
    def camera(self,c,f,s,mask=False):
        rawFrame=c.get('offset',0)+f-c['start']
        track=c['matte' if mask else 'src'];im=self.src.get(track,rawFrame,mask)
        z=s.get('zoom',c.get('zoom',1.))
        # Support subtle organic breathing zoom on cam shots (move: [z0, z1]) to prevent frozen 8-10s talking head
        if s['mode']=='cam' and 'move' in s:
            j=f-s['start'];n=max(1,s['end']-s['start']-1)
            z0,z1=s['move'];z=z0+(z1-z0)*smooth(j/n)
        anchor=s.get('cameraAnchor',[.515,.385])
        if s['mode']=='split' and 'cameraAnchor' not in s:anchor=(.505,.50)
        dy=s.get('shift',0.)*self.m
        
        q=fill(im,self.w,self.h,z,anchor,dy)
        if mask:return q
        return grade(q,s.get('cameraGrade','host'))
    def get_bokeh(self,key,im,dark):
        kn=(key,dark)
        if kn not in self.bgCache:
            if len(self.bgCache)>3:self.bgCache.clear()
            self.bgCache[kn]=soft(im,self.w,self.h,dark)
        return self.bgCache[kn].copy()
    def draw_record(self,bg,s,im,j,p):
        m=self.m;d=2*round(212*m);cx=int(253*m);cy=int(367*m)
        tone=s.get('accent','#AD4934')
        rec=platter(d,tone).copy()
        lab=round(d*.365);pic=fill(im,lab,lab,1.04,anchor=(.5,.22))
        rot=cv.getRotationMatrix2D((lab/2,lab/2),-j*1.46-7,1.)
        pic=cv.warpAffine(pic,rot,(lab,lab),borderMode=cv.BORDER_REPLICATE)
        label_disc=np.dstack((pic,(oval(lab)*255).astype(np.uint8)))
        paste(rec[:,:,:3],label_disc,(d-lab)/2,(d-lab)/2)
        cv.circle(rec,(d//2,d//2),max(2,round(d*.016)),(224,231,244,255),-1,cv.LINE_AA)
        cv.circle(rec,(d//2,d//2),max(1,round(d*.009)),(27,24,24,255),-1,cv.LINE_AA)
        paste(bg,rec,cx-d//2-round(150*m*(1.-p)),cy-d//2,p)
        tx=762;lines=s['song'].split('|')
        has_lyrics=bool(s.get('lyrics'))
        if has_lyrics:
            label(bg,s.get('artist',''),tx,136,27,'latin',500,ink='#FFF3DA',opacity=p,tracking=.11,border=.3)
            song_sz=70 if len(lines)==1 else 58
            song_y0=202 if len(lines)==1 else 184
            song_step=58
            for ix,line in enumerate(lines):
                label(bg,line,tx,song_y0+ix*song_step+(1-p)*28,song_sz,'italic',515,opacity=p,border=.5)
            # Softly glowing lyrics pinned cleanly in upper-right headroom (y=136..342: safe below notch, above hair!)
            lyrics=s['lyrics'][:2]
            n_dur=max(1,s['end']-s['start']);prog=limit(j/n_dur)
            ly_start=276 if len(lines)==1 else 296
            for li,ltxt in enumerate(lyrics):
                lp=ease((j-6-li*14)/10)
                active=(li==min(len(lyrics)-1,int(prog*len(lyrics))))
                l_ink='#FFF8E4' if active else '#DFD7DC'
                l_op=lp*(.96 if active else .58)
                label(bg,ltxt,tx,ly_start+li*38+(1-lp)*12,26 if len(ltxt)>22 else 29,'sans',505,ink=l_ink,opacity=l_op,border=.75,tracking=.02)
        else:
            label(bg,s.get('artist',''),tx,157,31,'latin',505,ink='#FFF3DA',opacity=p,tracking=.11,border=.3)
            for ix,line in enumerate(lines):
                label(bg,line,tx,248+ix*78-(len(lines)-1)*10+(1-p)*36,80,'italic',535,opacity=p,border=.5)
        # grooves, dots and stylus remain behind the camera subject.
        if p>.9:
            cv.line(bg,(int(m*83),int(m*137)),(int(m*116),int(m*274)),(32,30,35),max(2,round(m*14)),cv.LINE_AA)
            cv.line(bg,(int(m*81),int(m*135)),(int(m*114),int(m*271)),(186,195,211),max(1,round(m*6)),cv.LINE_AA)
            cv.circle(bg,(int(m*81),int(m*135)),round(m*18),(150,151,164),-1,cv.LINE_AA)
    def backdrop(self,cam,c,s,f,im,z,anchor):
        w,h,m=self.w,self.h,self.m;j=f-s['start']
        mask=self.camera(c,f,s,True);mode=s['mode']
        k=s['media'];b=round(s.get('bottom',1150)*m);top=round(s.get('solid',665)*m)
        if mode=='record':
            bg=self.get_bokeh(k,im,.60)[:b]
            wash=np.full_like(bg,color(s.get('palette','#9B362A')))
            bg=blend(bg,wash,.69)
            self.draw_record(bg,s,im,j,ease((j+s.get('lead',2))/11))
        else:
            plate=fill(im,w,b,z,anchor)
            if s.get('dim'):plate=cv.convertScaleAbs(plate,alpha=1.-s['dim'])
            bg=plate
        if 'mark' in s:
            a=s['mark'];delta=j-a.get('on',0)
            if delta>=0:
                pop=ease((delta+1)/6)
                label(bg,a['text'],a.get('x',540),a.get('y',234)+22*(1-pop),a.get('size',111),a.get('font','serif'),a.get('max',865),ink=a.get('ink','#FFFEFA'),border=1.4,opacity=pop,tracking=a.get('track',.025))
        matte=mask[:b].astype(np.float32)/255
        matte=np.minimum(matte*1.11,1)
        # Restrict the fade to the replacement layer. No permanent veil on the presenter.
        opacity=(1-ramp(b,top,b-1))*(1.-matte)
        if s.get('enter'):opacity*=smooth((j+1)/s['enter'])
        if s.get('exit'):opacity*=smooth((s['end']-f)/s['exit'])
        cam[:b]=blend(cam[:b],bg,opacity)
        return cam
    def pair(self,c,s,f,p):
        w,h,m=self.w,self.h,self.m;j=f-s['start'];change=s['change']
        left=self.src.asset(s['media']);right=self.src.asset(s['other'])
        k=ease((j-change+1)/9);sep=round((1.-.5*k)*w);y=round(1090*m)
        im=self.get_bokeh(s['media'],left,.40)
        im[:y,:sep]=fill(left,sep,y,1.04+.055*p,(.52,.16))
        if k>0:
            im[:y,sep:]=fill(right,w//2,y,1+.05*p,s.get('anchorRight',[.55,.12]))[:,0:w-sep]
            cv.line(im,(sep,0),(sep,y),(207,216,224),max(1,round(2*m)))
        panel=im[:y]
        panel[:]=blend(panel,cv.convertScaleAbs(panel,alpha=.31),ramp(y,int(635*m),int(1055*m)))
        word1,word2=s['words']
        if j>=s['lead1']:label(im,word1,270,868,87,'serif',453,opacity=ease((j-s['lead1']+1)/6))
        if j>=s['lead2']:label(im,word2,810,868,87,'serif',453,opacity=ease((j-s['lead2']+1)/6))
        d=round(423*m);dx=(w-d)//2;dy=round(958*m)
        face=self.camera(c,f,s)
        cut=fill(face[round(268*m):round(1180*m),round(122*m):round(1034*m)],d,d,1.04,(.52,.48))
        cv.circle(im,(dx+d//2,dy+d//2),d//2+round(5*m),(223,235,244),-1,cv.LINE_AA)
        im[dy:dy+d,dx:dx+d]=blend(im[dy:dy+d,dx:dx+d],cut,oval(d))
        return im
    def grid(self,c,s,f,p):
        """Multi-portrait growth-evolution collage with smooth Ken Burns zoom-in (e.g. 成长史)."""
        w,h,m=self.w,self.h,self.m
        items=s['items'];cols=int(s.get('cols',4 if len(items)>=8 else 2))
        rows=math.ceil(len(items)/cols)
        # Soft live-room or first-photo bokeh border (zero ugly dead black bars!)
        bg=self.camera(c,f,s) if (s.get('roomMargin') and c and c.get('src')) else self.get_bokeh(items[0],self.src.asset(items[0]),.32)
        if s.get('roomMargin'):
            bg=cv.convertScaleAbs(bg,alpha=.78)
        z0,z1=s.get('move',[.94,1.10]);z=z0+(z1-z0)*smooth(p)
        gw=round(w*.96*z);gh=round(min(h*.64,w*.96*rows/cols*1.12)*z)
        board=np.full((gh,gw,3),18,dtype=np.uint8)
        pad=max(2,round(5*m))
        cw=gw//cols;ch=gh//rows
        for idx,k in enumerate(items):
            im=self.src.asset(k)
            if s.get('grade'):im=grade(im,s['grade'])
            r0,c0=divmod(idx,cols)
            x0=c0*cw+pad//2;y0=r0*ch+pad//2
            tw=max(2,cw-pad);th=max(2,ch-pad)
            tile=fill(im,tw,th,1.04,(.5,.24))
            board[y0:y0+th,x0:x0+tw]=tile
        # Subtle editorial vignette on collage center so hero title pops effortlessly
        cy=round(h*s.get('gridY',.45))
        paste(bg,board,(w-gw)//2,cy-gh//2,1.)
        return bg
    def scene(self,c,s,f):
        w,h,m=self.w,self.h,self.m;mode=s['mode']
        j=f-s['start'];n=s['end']-s['start'];p=j/max(1,n-1)
        if mode=='cam':return self.camera(c,f,s)
        if mode=='pair':return self.pair(c,s,f,p)
        if mode=='grid':return self.grid(c,s,f,p)
        im=self.src.movie(s,f)
        if s.get('grade'):im=grade(im,s['grade'])
        a=s.get('anchor',[.5,.5]);dest=s.get('toAnchor',a);p=.65*p+.35*smooth(p)
        anchor=[x+(y-x)*p for x,y in zip(a,dest)]
        if s.get('pan'):
            px,py=zip(*s['pan']);anchor[0]=float(np.interp(p,px,py))
        z0,z1=s.get('move',[1.,1.045]);z=z0+(z1-z0)*p
        if mode=='full':
            return fill(im,w,h,z,anchor)
        if mode in ('frame','film'):
            # Same picture extends into the out-of-aspect area. No dead black pillars or generic UI furniture.
            bg=self.get_bokeh(s['media'],im,s.get('dark',.28 if mode=='film' else .48))
            dh=int(s.get('height',1280)*m);t=int(s.get('top',300)*m)
            plate=fill(im,w,dh,z,anchor)
            if mode=='film':
                t+=round(s.get('travel',0)*m*(.5-p))
                paste(bg,plate,0,t)
                pad=max(1,round(8*m))
                for sy in (t-pad,t+dh+pad):
                    if 0<=sy<h:cv.line(bg,(0,sy),(w,sy),(182,190,202),max(1,int(m*1.8)),cv.LINE_AA)
            else:
                wy=round(m*s.get('feather',36))
                if wy:
                    q=ramp(dh,0,wy)*(1.-ramp(dh,dh-wy,dh))
                    bg[t:t+dh]=blend(bg[t:t+dh],plate,q)
                else:bg[t:t+dh]=plate
            return bg
        if mode=='split':
            cam=self.camera(c,f,s)
            t=int(m*s.get('top',1014));bh=h-t;fade=int(m*s.get('feather',176))
            plate=fill(im,w,bh,z,anchor)
            power=smooth((j+1)/s['enter']) if s.get('enter') else 1.
            if s.get('exit'):power*=smooth((n-j)/s['exit'])
            cam[t:]=blend(cam[t:],plate,ramp(bh,0,max(1,fade))*power)
            return cam
        if mode in ('behind','record'):
            cam=self.camera(c,f,s)
            return self.backdrop(cam,c,s,f,im,z,anchor)
        raise ValueError('Unknown mode: '+str(mode))
    def caption(self,im,q,s,f):
        if q is None:return
        j=f-q['start'];style=q.get('style','normal');text=q.get('display',q['text'])
        if q.get('fragments') and j<q['reveal']:text=q['fragments'][0]
        if style=='track':
            # The record graphic itself carries this same line. Used only on title-only captions.
            return
        if style=='end':
            label(im,q['first'],540,226,87,'brush',931,tracking=.033,border=1.8)
            label(im,text,540,349+20*(1.-ease((j+1)/7)),108,'brush',935,tracking=.055,border=1.8,opacity=ease((j+1)/5))
            return
        if style=='promise':
            label(im,q['first'],540,q.get('y',1330),q.get('firstSize',88),'title',895,border=2)
            label(im,text,540,q.get('y',1330)+114+20*(1.-ease((j+1)/7)),q.get('size',102),'serif',915,ink=q.get('ink','#FFF5DF'),border=1.5,opacity=ease((j+1)/4))
            return
        if style=='formula':
            p=ease((j+1)/6)
            label(im,text,540,q.get('y',1360)+14*(1-p),q.get('size',88),'serif',950,ink=q.get('ink','#FFF6E0'),focus=q.get('tint',''),accent='#FFE194',border=1.7,opacity=p,tracking=.025)
            return
        y=q.get('y',s.get('captionY',{'split':1083,'pair':1510}.get(s['mode'],1416)))
        if style=='name':
            label(im,text,540,y,65,'sans',947,border=1.6)
            return
        if style in ['impact','verse','closing','word']:
            p=ease((j+1)/5);a=1-.049*(1-p)
            if style=='word':a+=.032*math.sin(math.pi*limit(j/9))
            face={'impact':'serif','verse':'brush','word':'serif','closing':'brush'}[style]
            size=q.get('size',{'impact':92,'verse':83,'word':116,'closing':87}[style])
            label(im,text,540,y+12*(1-p),size,face,924,ink=q.get('ink','#FFFEF7'),border=1.6,scale=a,tracking=.018)
            return
        label(im,text,540,y,q.get('size',65),'sans',q.get('max',935),focus=q.get('tint',''),border=1.65,tracking=.006)
    def render(self,f,subtitles=True):
        c=self.current('cuts',f);s=self.current('scenes',f);j=f-s['start']
        im=self.scene(c,s,f)
        # Brief match dissolves across adjoining plates, respecting the original mouth track.
        if j<s.get('dissolve',0) and s['start']:
            prev=self.current('scenes',s['start']-1)
            prevCut=self.current('cuts',s['start']-1)
            if not self.lastDissolve or self.lastDissolve[0]!=s['start']:
                self.lastDissolve=(s['start'],self.scene(prevCut,prev,s['start']-1))
            ref=self.lastDissolve[1]
            im=blend(ref,im,smooth((j+1)/(s['dissolve']+1)))
        if j<s.get('flash',0):
            p=1.-j/s['flash']
            im=cv.addWeighted(im,1.-.34*p*p,np.full_like(im,(200,228,255)),.43*p*p,0.)
        if j<s.get('flare',0):
            # Subtle peripheral warm light-leak transition (protects central face exposure from blowout)
            p=(1.-j/s['flare'])**1.8
            h0,w0=im.shape[:2]
            yy,xx=np.ogrid[:h0,:w0]
            # Upper-edge / corner warm anamorphic leak instead of center-face hotspot
            cx,cy=w0*.18,h0*s.get('flareY',.16)
            edge=np.exp(-((xx-cx)/(w0*.48))**2 - ((yy-cy)/(h0*.26))**2).astype(np.float32)
            right_kiss=np.exp(-((xx-w0*.88)/(w0*.34))**2 - ((yy-h0*.18)/(h0*.24))**2).astype(np.float32)
            bloom=np.clip((edge*.36+right_kiss*.24)*p,0,0.42)[:,:,None]
            ivory=np.array([[[215,238,255]]],dtype=np.float32)
            im=np.clip(im.astype(np.float32)*(1.-bloom*.12)+ivory*bloom*.65,0,255).astype(np.uint8)
        if s.get('title') and j>=s.get('titleOn',0):
            title=s['title'];p=ease((j-s.get('titleOn',0)+1)/8)
            loc=s.get('titleY',1230)
            if 'kicker' in s:label(im,s['kicker'],540,loc-129,60,'italic',892,border=.5,opacity=p,tracking=.04)
            label(im,title,540,loc+26*(1.-p),s.get('titleSize',134),'serif',943,border=1.3,opacity=p,tracking=.055)
        if subtitles:self.caption(im,self.current('captions',f),s,f)
        fade=self.plan.get('fadeFrames',0);remaining=self.plan['frames']-1-f
        if remaining<fade:im=cv.convertScaleAbs(im,alpha=smooth(remaining/fade))
        return im
