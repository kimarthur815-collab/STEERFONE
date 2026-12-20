"""합치기: 장면 파일들 + 로고 + 소리 → STEERFONE 홍보영상.mp4"""
import os as _os
D=_os.path.dirname(_os.path.abspath(__file__))+'/'; ROOT=_os.path.abspath(D+'../..')+'/'; OUT=_os.environ.get('PROMO','/tmp/promo')+'/'; _os.makedirs(OUT,exist_ok=True)
import subprocess,edl,os,sys
F=OUT+'final/'
def nf(f): return int(subprocess.run(['ffprobe','-v','error','-count_packets','-select_streams','v','-show_entries','stream=nb_read_packets','-of','csv=p=0',f],capture_output=True,text=True).stdout.strip().strip(','))
for e in edl.E:
    f=F+e['id']+'.mp4'; n=nf(f); 
    if n!=e['n']: print('!! 길이 다름',e['id'],n,e['n'])
# 로고: 마지막 '쾅'에 바로, 주소는 두 박 뒤
z=F+'z1l.mp4'
subprocess.run(['ffmpeg','-y','-v','error','-i',F+'z1.mp4','-loop','1','-framerate','30','-i',OUT+'logo1.png','-loop','1','-framerate','30','-i',OUT+'logo2.png','-filter_complex',"[2:v]format=rgba,fade=in:st=0.95:d=0.2:alpha=1[u];[0:v][1:v]overlay=shortest=1[a];[a][u]overlay=shortest=1,format=yuv420p[v]",'-map','[v]','-c:v','libx264','-crf','16','-preset','veryfast','-pix_fmt','yuv420p','-r','30',F+'z1l.part.mp4'],check=True); os.replace(F+'z1l.part.mp4',z); print('z1l',nf(z))
open(OUT+'list.txt','w').write(''.join(f"file '{F}{'z1l' if e['id']=='z1' else e['id']}.mp4'\n" for e in edl.E))
T=edl.TOTAL/30; crf=sys.argv[1] if len(sys.argv)>1 else '20'; NAME=sys.argv[2] if len(sys.argv)>2 else 'STEERFONE 홍보영상.mp4'
subprocess.run(['ffmpeg','-y','-v','error','-f','concat','-safe','0','-i',OUT+'list.txt','-i',OUT+'mix.wav','-map','0:v','-map','1:a','-vf',f'fade=out:st={T-0.6:.3f}:d=0.6,format=yuv420p','-c:v','libx264','-crf',crf,'-preset','slow','-profile:v','high','-g','60','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:a','aac','-b:a','224k','-t',f'{T:.3f}','-movflags','+faststart',OUT+'out.part.mp4'],check=True)
os.replace(OUT+'out.part.mp4',OUT+NAME); print(os.path.getsize(OUT+NAME)/1e6,'MB',nf(OUT+NAME),'frames')
