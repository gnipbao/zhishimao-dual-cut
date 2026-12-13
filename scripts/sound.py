#!/usr/bin/env python3
"""Render a deterministic stereo Foley / UI stem. Python 3 + NumPy.

python3 sound.py PLAN.json OUTPUT.wav
{"duration": 4, "effects": [{"at": 1.25, "type": "drop", "db": -18, "pan": 0.2}]}
Each event's loudest sample (across both channels) is placed at 'at', in seconds.
Use decimals with a leading zero in JSON. Very close to the clip edges, the
target is nudged inward by at most 3 ms to guarantee a clean fade. Overlaps
sum naturally. A peak-safe attenuation is reported if the sum exceeds -1 dBFS.
"""
import argparse
import functools
import json
import math
import wave
import numpy as np

SR = 48000
TAU = 2 * np.pi
NAMES = ('sweep', 'impact', 'tick', 'drop', 'connect', 'send', 'return', 'paper', 'chime', 'dial', 'shutter')
LENGTHS = (1.05, 1.53, .31, .82, .97, 1.2, 1.3, .83, 2.25, .69, .65)

def dbamp(db):
    return 10 ** (float(db) / 20)

def timeline(seconds):
    return np.arange(round(SR * seconds), dtype=float) / SR

def ease(x):
    return np.sin(.5 * np.pi * np.clip(x, 0., 1.)) ** 2

def unit(x):
    return x / max(np.max(np.abs(x)), 1.e-12)

def rms1(x):
    return x / max(np.mean(x*x) ** .5, 1.e-12)

def bell(t, center, left, right):
    return np.exp(-.5 * ((t-center) / np.where(t < center, left, right)) ** 2)

def struck(t, start, decay, attack=.0013):
    s = t - start
    return ease(s/attack) * np.exp(-np.maximum(s, 0) / decay)

def smooth_noise(rng, t, center, width=.7, cutoff=13000):
    """Gaussian log-frequency profile, exact zero DC, width in octaves."""
    n = len(t)
    f = np.fft.rfftfreq(n, 1/SR)
    w = np.exp(-.5 * (np.log2((f+.01)/center) / width)**2) / np.sqrt(f+1)
    w *= ease((f - 18)/22) * ease((cutoff - f)/1600)
    return rms1(np.fft.irfft(np.fft.rfft(rng.standard_normal(n)) * w, n=n))

def chirp(t, low, delta, tau, phase=0):
    """Continuous phase. Instantaneous pitch moves from low+delta to low."""
    return np.sin(TAU * (low*t - delta*tau*np.expm1(-np.maximum(t,0)/tau)) + phase)

def ring(t, start, f, decay, attack=.002, c=0, p=0):
    return struck(t, start, decay, attack) * chirp(t-start,f,c,min(.022,decay*.42),p)

def delay(x, sec):
    n = round(sec*SR)
    if n==0: return x
    out = np.zeros_like(x)
    if n < len(x):
        out[n:] = x[:-n]
    return out

def taper(x, left=.002, right=.022):
    out = x.copy()
    for arr, seconds in ((out,left),(out[::-1],right)):
        n = min(round(SR*seconds), len(out)//2)
        if n:
            arr[:n] *= ease(np.linspace(0,1,n)).reshape((n,)+(1,)*(out.ndim-1))
    return out

def convolution(x, kernel):
    n = 1 << (len(x)+len(kernel)-2).bit_length()
    return np.fft.irfft(np.fft.rfft(x,n)*np.fft.rfft(kernel,n),n)[:len(x)]

def room(x, rng, tail=.37, predelay=.012, brightness=1240):
    """Stereo band-limited diffuse tail with asymmetric early reflections."""
    stereo = []
    for c in (0,1):
        times = (.0091,.0192,.0322,.0415) if c==0 else (.0113,.0171,.0273,.045)
        wet = sum(a*delay(x,d+predelay) for a,d in zip((.48,-.27,.2,.13),times))
        t = timeline(tail+predelay)
        k = smooth_noise(rng,t,brightness,1.5)
        k *= ease((t-predelay)/.014)*np.exp(-6.7*np.maximum(t-predelay,0)/tail)
        diffuse = convolution(x,k)
        diffuse *= .65*np.linalg.norm(x) / (np.linalg.norm(diffuse)+1.e-10)
        stereo.append(wet+diffuse)
    return np.column_stack(stereo)

def create(name, seed):
    t = timeline(LENGTHS[NAMES.index(name)])
    rng = np.random.default_rng(seed)
    noise = lambda center, width=.72: smooth_noise(rng,t,center,width)
    tail, wet = .38, .16
    # 'side' carries only the unpitched air. The core sound remains mono-compatible.
    side = np.zeros_like(t)
    if name=='sweep':
        x = .62*noise(205,.61)*bell(t,.273,.094,.122)
        x += .31*noise(720,.77)*bell(t,.245,.072,.062)
        x += .079*noise(2520,.55)*bell(t,.237,.047,.040)
        x += .51*ring(t,.263,84,.082,.005,45)
        side = (.23*noise(420,1.)+.053*noise(1550,.62))*bell(t,.242,.081,.124)
        wet=.22
    elif name=='impact':
        x = .37*noise(165)*bell(t,.149,.048,.026)
        x += 1.4*ring(t,.16,57,.212,.002,116)
        x += .48*ring(t,.16,114.55,.103,.001,118)
        x += .26*noise(560,1.1)*struck(t,.16,.035,.001)
        x += .14*noise(1890)*struck(t,.16,.009,.0007)
        side=.12*noise(163,.52)*struck(t,.202,.21,.014)
        tail,wet=.85,.28
    elif name=='tick':
        # Dry ceramic detent with an inharmonic, felt-muted secondary strike.
        x = .64*ring(t,.017,732,.011,.00055,114)
        x += .33*ring(t,.017,1461,.0065,.00042,-132,.4)
        x += .48*ring(t,.018,313,.019,.0013,87)
        x += .29*noise(2250,.74)*struck(t,.0166,.0033,.00043)
        x += .2*ring(t,.041,482,.011,.001)
        wet=.084
    elif name=='drop':
        # An air bubble resonates upward after the short low surface impact.
        x=.8*ring(t,.053,328,.03,.0015,-164)
        x+=.74*ring(t,.064,1355,.038,.004,-735)
        x+=.26*ring(t,.068,2590,.018,.003,-1255)
        x+=.20*noise(2770,.7)*struck(t,.051,.013,.001)
        x+=.09*noise(1160,.8)*struck(t,.071,.066,.008)
        x+=.13*ring(t,.137,2002,.023,.002,-850)
        x+=.11*ring(t,.217,986,.039,.002,-358)
        side=.03*noise(2140)*struck(t,.112,.053)
        tail,wet=.56,.31
    elif name=='connect':
        for j,(freq,at) in enumerate(((493.88,.025),(739.99,.113))):
            gain=(1.,.76)[j]
            part=ring(t,at,freq,.091,.005,-20)
            part+=.18*ring(t,at,freq*2.01,.057,.002,-40)
            part+=.24*ring(t,at,freq/2,.112,.005,-4)
            x=part if j==0 else x+gain*part
        x+=.082*noise(1140,.67)*struck(t,.025,.008)
        tail,wet=.57,.18
    elif name in ('send','return'):
        reverse=name=='return'
        f0=739.99 if reverse else 369.99
        f1=369.99 if reverse else 739.99
        air=noise(1470,1.)
        x=.08*air*bell(t,.097,.028,.038)
        x+=ring(t,.090,f1,.099,.003,f0-f1)
        x+=.32*ring(t,.092,f1*.5,.128,.006,(f0-f1)/2)
        x+=.16*ring(t,.090,1.997*f1,.05,.003,2*(f0-f1))
        x+=.33*ring(t,.089,97,.095,.003,39)
        x+=.10*noise(2980)*struck(t,.091,.005,.001)
        x+=.21*delay(x,.187) + .068*delay(x,.374)
        side=.15*delay(x,.093)-.068*delay(x,.315)
        tail,wet=.81,.30
    elif name=='paper':
        # A tear consists of short clustered fibre releases rather than a noise gate.
        x = .19*noise(680,.98)*bell(t,.205,.071,.126)
        x += .10*noise(2800,.86)*bell(t,.209,.065,.078)
        x += .25*ring(t,.054,242,.046,.002,184)
        x += .63*ring(t,.282,267,.037,.001,130)
        grains=noise(3060,.81)+.63*noise(912,1.)
        for start in np.sort(rng.uniform(.058,.30,72)):
            pos=round(start*SR)
            n=round(rng.uniform(.003,.014)*SR)
            x[pos:pos+n] += rng.uniform(.09,.34)*np.hanning(n)*grains[pos:pos+n]
        x+=.55*noise(1560,.83)*struck(t,.284,.016,.001)
        side=.084*noise(2185,.96)*bell(t,.198,.07,.11)
        wet=.11
    elif name=='chime':
        f=659.255
        x=ring(t,.028,f,.37,.003,2.75)+.49*ring(t,.029,1.5014*f,.222,.003,4.6)
        x+=.24*ring(t,.03,2.007*f,.185,.002,3.1)+.18*ring(t,.031,2.697*f,.11,.002,2.7)
        x+=.043*noise(3210,.85)*struck(t,.027,.014)
        side=.087*ring(t,.04,1.505*f,.372,.013)
        tail,wet=1.2,.26
    elif name=='dial':
        x=ring(t,.053,440,.205,.006)+.76*ring(t,.053,480,.205,.005)
        x*=ease((.235-t)/.045)
        x+=.22*ring(t,.29,440,.068,.005)
        x+=.18*ring(t,.29,480,.068,.005)
        x+=.044*noise(990,.8)*bell(t,.135,.052,.045)
        wet=.09
    else: # shutter
        x=np.zeros_like(t)
        for st,hz,gain,d in [(.026,745,.46,.018),(.056,300,1.,.026),(.097,1030,.2,.012),(.17,451,.58,.023),(.204,275,.23,.021)]:
            x+=gain*(.6*ring(t,st,hz,d,.0007,hz*.45)+.42*noise(hz*2.7,.92)*struck(t,st,d*.62,.00042))
        x+=.084*noise(1380,.74)*bell(t,.114,.032,.047)
        wet=.136
    stereo=np.column_stack([x+side,x-side])+wet*room(x,rng,tail)
    return taper(stereo, .004, min(.068,len(t)/SR*.2))

def write_wav(filename, data):
    if data.ndim!=2 or data.shape[1]!=2 or not np.all(np.isfinite(data)):
        raise ValueError('Expected finite stereo samples')
    pcm=np.rint(np.clip(data,-1.,1.)*32767).astype('<i2')
    with wave.open(str(filename),'wb') as w:
        w.setparams((2,2,SR,len(pcm),'NONE','not compressed'))
        w.writeframes(pcm.tobytes())

def number(v,label,lo,hi):
    if isinstance(v,bool) or not isinstance(v,(float,int)) or not math.isfinite(v) or not lo<=v<=hi:
        raise ValueError(f'{label} must be in [{lo}, {hi}]')
    return float(v)

def render(plan):
    duration=number(plan.get('duration'),'duration',.01,3600.)
    effects=plan.get('effects',[])
    if not isinstance(effects,list):
        raise ValueError('effects must be a list')
    n=round(duration*SR)
    result=np.zeros((n,2),dtype=np.float32)
    report=[]
    @functools.lru_cache(maxsize=16)
    def get_effect(kind,seed):
        return create(kind,seed)
    for row in effects:
        kind=row.get('type')
        if kind not in NAMES: raise ValueError(f'Unknown effect {kind!r}. Choose from {NAMES}')
        at=number(row.get('at'),'at',0,duration)
        if at>=duration: raise ValueError('at must be earlier than duration')
        db=number(row.get('db',-18),'db',-120,0)
        pan=number(row.get('pan',0),'pan',-1,1)
        seed=row.get('seed',7789+NAMES.index(kind))
        if type(seed)!=int or seed<0:raise ValueError('seed must be a nonnegative integer')
        angle=(pan+1)*math.pi/4
        stereo=get_effect(kind,seed)*np.array([math.cos(angle),math.sin(angle)])
        anchor=int(np.argmax(np.max(np.abs(stereo),axis=1)))
        target=min(max(round(at*SR),144),n-145)
        start=target-anchor
        a=max(0,start);b=min(n,start+len(stereo))
        active=stereo[a-start:b-start]
        active=taper(active,min(.004,(target-a)/SR),min(.017,(b-target-1)/SR))
        result[a:b]+=unit(active)*dbamp(db)
        report.append({'type':kind,'peakSample':target,'db':db,'pan':pan})
    peak=float(np.max(np.abs(result)))
    gain=min(1.,dbamp(-1)/max(peak,1.e-12))
    result*=gain
    return result,dict(duration=n/SR,events=report,attenuationDb=round(20*math.log10(gain),3))

if __name__=='__main__':
    p=argparse.ArgumentParser(description='Kinetic speech Foley renderer, 48 kHz stereo')
    p.add_argument('plan')
    p.add_argument('output')
    args=p.parse_args()
    with open(args.plan,'r',encoding='utf-8') as f:
        audio,receipt=render(json.load(f))
    write_wav(args.output,audio)
    print(json.dumps(receipt,ensure_ascii=False))

