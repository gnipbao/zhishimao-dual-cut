#!/bin/sh
# SPDX-License-Identifier: MIT
# Three-column verification grid, sampled by source frame number.
set -eu
src="${1:?supply source.mp4}"
mask="${2:?supply portrait.mkv}"
dest="${3:?supply new preview.jpg}"
frames=${4:-'0+146+262+392+640'}
sel=$(printf '%s' "$frames" | awk -F+ '{for(i=1;i<=NF;i++)printf("%seq(n,%s)",i==1?"":"+", $i)}')
count=$(printf '%s' "$frames" | awk -F+ '{print NF}')
ffmpeg -hide_banner -v error -n -i "$src" -i "$mask" -filter_complex "
[0:v]select='$sel',settb=1/24,setpts=N,scale=270:480,setsar=1,split=2[base][person];
[1:v]select='$sel',settb=1/24,setpts=N,scale=270:480,format=gray,split=2[matte][alpha];
[person][alpha]alphamerge[fg];
color=c=0x73e5bd:s=270x480:r=24[bg];[bg][fg]overlay=shortest=1[composite];
[base]tile=${count}x1[raw];[matte]tile=${count}x1[bw];[composite]tile=${count}x1[test];
[raw][bw][test]vstack=inputs=3" -frames:v 1 -q:v 2 "$dest"
