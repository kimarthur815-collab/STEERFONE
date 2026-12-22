"""이어 붙이기: final/*.mp4 + 글자(t/*.png) + mix.wav → 완성 mp4 (다시 인코딩은 여기서 딱 한 번)"""
import subprocess,sys,os,json
import edl
O='/tmp/promo_v/'; F={e['id']:(e['f0'],e['f0']+e['n']) for e in edl.E}; out=sys.argv[1]
bar=lambda b,q=0: edl.fr(edl.bar(b,q))
CAP=[('v1',0,F['v1'][1]),('v2',F['v2'][0]+15,F['v2'][1]),*[(k,*F[k]) for k in ('v3a','v3b','v3c','v3d')],('v4',F['v4'][0],bar(3)),('v4b',bar(3),F['v4'][1]),*[(k,*F[k]) for k in ('v5','v6','v7')],('v8',F['v8'][0],bar(8)),('v10',F['v10'][0]+10,F['v10'][1]),('v12',F['v12'][0],F['v12'][0]+15),('v12b',F['v12'][0]+15,edl.TOTAL)]
print(CAP)
for e in edl.E:
    n=int(subprocess.run(['ffprobe','-v','error','-count_packets','-select_streams','v','-show_entries','stream=nb_read_packets','-of','csv=p=0',f"{O}final/{e['id']}.mp4"],capture_output=True,text=True).stdout.strip().strip(',')); assert n==e['n'],(e['id'],n,e['n'])
N=len(edl.E); fc=[''.join(f'[{i}:v]settb=1/30,setpts=N[v{i}];' for i in range(N))+''.join(f'[v{i}]' for i in range(N))+f'concat=n={N}:v=1,scale=in_color_matrix=bt601:out_color_matrix=bt709:out_range=tv,format=yuv420p[b0]']  # (concat 목록으로 이으면 파일마다 조금 다른 표시 때문에 거르개가 다시 시작돼 장 번호가 꼬임)
for i,(k,a,b) in enumerate(CAP): fc.append(f'[{i+N+1}:v]scale=out_color_matrix=bt709:out_range=tv,format=yuva420p[t{i}]'); fc.append(f"[b{i}][t{i}]overlay=0:0:format=yuv420:enable='between(n,{a},{b-1})'[b{i+1}]")
cmd=['ffmpeg','-y','-v','error',*sum((['-i',f"{O}final/{e['id']}.mp4"] for e in edl.E),[]),'-i',O+'mix.wav',*sum((['-i',f'{O}t/{k}.png'] for k,_,_ in CAP),[]),'-filter_complex',';'.join(fc),'-map',f'[b{len(CAP)}]','-map',f'{N}:a','-frames:v',str(edl.TOTAL),'-c:v','libx264','-crf','19','-preset','slow','-maxrate','16M','-bufsize','24M','-profile:v','high','-pix_fmt','yuv420p','-r','30','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:a','aac','-b:a','256k','-ar','48000','-movflags','+faststart',O+'out.part.mp4']
assert subprocess.run(cmd).returncode==0; os.replace(O+'out.part.mp4',out); print(out,os.path.getsize(out)/1e6,'MB')
