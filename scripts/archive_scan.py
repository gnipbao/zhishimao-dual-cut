#!/usr/bin/env python3
"""Offline contact sheets plus regional change measurements. The human decides which shots are evidence."""
import argparse,csv,json,math,subprocess as sp,sys,statistics
from pathlib import Path as P
from fractions import Fraction
from archive_cut import require,dump
import cv2 as cv
import numpy as np

def scan(camera,out,step=2.):
    require(not out.exists(),'Choose a new scan folder')
    require(.15<=step<=30,'Use a sampling interval of 0.15 to 30 seconds')
    camera=camera.resolve(strict=True)
    data=json.loads(sp.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=avg_frame_rate,width,height,duration:format=duration','-of','json',str(camera)]))
    stream=data['streams'][0];length=float(stream.get('duration') or data['format']['duration'])
    w,h=162,288
    out.mkdir(parents=True)
    cols,rows=6,4
    tile=np.zeros((rows*(h+22),cols*(w+2),3),np.uint8)
    sample_fps=max(4,math.ceil(1/step));next_sample=0;count=0;pending=0;prev=None;ts=[];samples=[];t=0
    def page(index):
        name='grid-%03d.jpg'%(index//(cols*rows)+1)
        require(cv.imwrite(str(out/name),tile,[cv.IMWRITE_JPEG_QUALITY,92]),'Cannot write grid')
    cmd=['ffmpeg','-loglevel','error','-nostdin','-threads','3','-i',str(camera),'-an','-sn','-vf',f'fps={sample_fps}:round=up,scale={w}:{h}:force_original_aspect_ratio=decrease:flags=area,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1','-pix_fmt','bgr24','-f','rawvideo','-']
    with sp.Popen(cmd,stdout=sp.PIPE) as proc:
        while True:
            b=proc.stdout.read(w*h*3)
            if not b:break
            require(len(b)==w*h*3,'Partial source frame')
            im=np.frombuffer(b,np.uint8).reshape(h,w,3)
            low=cv.resize(im,(54,96),interpolation=cv.INTER_AREA)
            if prev is not None:
                diff=cv.absdiff(prev,low)
                regions=[float(np.mean(diff[start:end])) for start,end in ((0,29),(30,49),(57,69),(78,94))]
                # Regional, not just full screen. A presenter can stay while their background changes.
                ts.append([round(t,3),*[round(v,2) for v in regions],round(float(np.mean(diff)),2)])
            prev=low
            if t+.5/sample_fps>=next_sample and t<length:
                id=next_sample;row=pending//cols;col=pending%cols
                y=row*(h+22);x=col*(w+2);tile[y+22:y+22+h,x:x+w]=im
                cv.putText(tile,'%03d   %.2fs'%(len(samples)+1,t),(x+4,y+15),cv.FONT_HERSHEY_SIMPLEX,.43,(135,220,242),1,cv.LINE_AA)
                samples.append([len(samples)+1,round(t,3),'','','','',''])
                next_sample+=step;pending+=1
                if pending==cols*rows:
                    page(len(samples)-1);tile[:]=0;pending=0
            count+=1;t=count/sample_fps
        require(proc.wait()==0,'Cannot decode reference')
    require(count,'No decodable samples')
    if pending:page(len(samples)-1)
    with (out/'regions.tsv').open('w',encoding='utf-8',newline='') as f:
        wri=csv.writer(f,delimiter='\t');wri.writerow(['seconds','top','faceBand','lowerMiddle','bottom','all']);wri.writerows(ts)
    with (out/'review.tsv').open('w',encoding='utf-8',newline='') as f:
        wri=csv.writer(f,delimiter='\t');wri.writerow(['index','seconds','layout','role','motion','subtitleOrMark','decision']);wri.writerows(samples)
    events=[]
    for j,row in enumerate(ts):
        strength=max(row[1],row[4])
        if strength<28 and row[-1]<19:continue
        peaks=ts[max(0,j-1):j+2]
        if strength<max(max(v[1],v[4]) for v in peaks):continue
        events.append(dict(second=row[0],area='upper' if row[1]>row[4] else 'lower',score=strength))
    metrics=dict(duration=length,sourceSize=[stream['width'],stream['height']],sourceFps=stream['avg_frame_rate'],
        proxyFps=sample_fps,step=step,samples=len(samples),regionalPeaks=events,
        caution='Sampled differences include camera motion and speech. Inspect the grids, add labels, then verify crop bounds on the full-size original.')
    dump(out/'scan.json',metrics)
    print(len(samples),'local review frames,',len(events),'candidate changes,',out)
    return 0
def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('media',type=P);p.add_argument('--out',type=P,required=True);p.add_argument('--step',type=float,default=2.)
    a=p.parse_args(argv);return scan(a.media,a.out,a.step)
if __name__=='__main__':sys.exit(main())
