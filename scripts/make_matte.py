#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""Generate a white-on-black 8-bit FFV1 portrait mask using Apple's Vision offline."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess as sp
import sys
import tempfile

def probe(path,count=False):
    cmd=['ffprobe','-v','error','-select_streams','v:0','-show_entries',
        'stream=width,height,pix_fmt,avg_frame_rate,r_frame_rate,nb_frames,nb_read_frames:stream_side_data=rotation','-of','json']
    if count: cmd += ['-count_frames']
    return json.loads(sp.check_output(cmd+[str(path)]))['streams'][0]

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('source',type=Path)
    ap.add_argument('out',type=Path,help='new output .mkv')
    args=ap.parse_args()
    if sys.platform!='darwin':ap.error('Apple Vision requires macOS 12 or later.')
    for exe in ('clang','ffmpeg','ffprobe'):
        if not shutil.which(exe):ap.error('missing '+exe)
    src=args.source.resolve(strict=True)
    out=args.out.resolve()
    if out.exists() or out.suffix.lower()!='.mkv':ap.error('Choose a new .mkv path.')
    info=probe(src)
    w,h=int(info['width']),int(info['height'])
    angle=next((int(s['rotation']) for s in info.get('side_data_list',[]) if 'rotation' in s),0)
    if angle%180==90:w,h=h,w
    elif angle%90:ap.error('Normalize non-right-angle rotation first.')
    fps=info['avg_frame_rate']
    if fps in ('N/A','0/0'):fps=info['r_frame_rate']
    out.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='vision-',dir=out.parent) as tmp:
        tmp=Path(tmp);binpath=tmp/'vision';part=tmp/'partial.mkv'
        code=Path(__file__).resolve().with_name('person_matte.m')
        sp.run(['clang','-O3','-fobjc-arc','-mmacosx-version-min=12','-fmodules',
            '-fmodules-cache-path='+str(tmp/'cache'),str(code),'-framework','Vision','-framework','CoreVideo',
            '-framework','Foundation','-framework','Accelerate','-o',str(binpath)],check=True)
        with sp.Popen(['ffmpeg','-v','error','-xerror','-i',str(src),'-map','0:v:0','-an','-sn','-fps_mode','passthrough','-pix_fmt','bgra','-f','rawvideo','-'],stdout=sp.PIPE) as decoder:
            with sp.Popen([str(binpath),str(w),str(h)],stdin=decoder.stdout,stdout=sp.PIPE) as segmenter:
                decoder.stdout.close()
                encode=sp.run(['ffmpeg','-v','error','-f','rawvideo','-framerate',fps,'-video_size',f'{w}x{h}','-pixel_format','gray','-i','pipe:0',
                     '-map','0:v:0','-an','-threads','4','-c:v','ffv1','-level','3','-slicecrc','1','-pix_fmt','gray','-color_range','pc',str(part)],stdin=segmenter.stdout)
                segmenter.stdout.close()
                if segmenter.wait()!=0 or decoder.wait()!=0 or encode.returncode!=0:sys.exit('Mask pipeline failed; partial result discarded.')
        ver=probe(part,True)
        expected=int(info.get('nb_frames') or probe(src,True)['nb_read_frames'])
        if (int(ver['nb_read_frames']),ver['width'],ver['height'],ver['pix_fmt'])!=(expected,w,h,'gray'):
            sys.exit(f'Mask verification failed ({expected} frames expected): {ver}')
        if out.exists():sys.exit('Output already exists.')
        part.rename(out)
        print(f'{out}: {w}x{h} gray, {expected} frames, source rate {fps}. Pair by frame index.')
if __name__=='__main__':main()
