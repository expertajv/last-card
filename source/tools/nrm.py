# which way is green? a real surface has almost no curl, so test both signs
import subprocess,sys
for f in ['../people/Male_Adult_03/m004_head_normal.tga','../people/Female_Adult_03/f003_body_normal.tga']:
    d=subprocess.run(['ffmpeg','-v','error','-i',f,'-vf','scale=512:512','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
    W=512;g=lambda x,y,c:d[(y*W+x)*3+c]/127.5-1
    r=[0,0]
    for y in range(1,W-1,2):
        for x in range(1,W-1,2):
            a=g(x,y+1,0)-g(x,y-1,0);b=g(x+1,y,1)-g(x-1,y,1)   # y grows downward
            r[0]+=abs(a+b);r[1]+=abs(a-b)
    print(f.split('/')[-1],'OpenGL curl',round(r[0]),'DirectX curl',round(r[1]))
