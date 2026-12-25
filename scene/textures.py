"""Generates every tileable material used in the 3D scene, plus the murals rectified from the resort's own photos."""
import numpy as np, math, os, sys
from multiprocessing import Pool
from PIL import Image, ImageDraw, ImageFilter
OUT='public/tex'; os.makedirs(OUT,exist_ok=True)

def fft_noise(n,beta,seed,lo=1,hi=1e9,aniso=(1,1)):
    r=np.random.default_rng(seed); f=np.fft.fft2(r.standard_normal((n,n)))
    fx=np.fft.fftfreq(n)*n; k=np.sqrt((fx[None,:]*aniso[0])**2+(fx[:,None]*aniso[1])**2)
    a=np.where((k>=lo)&(k<=hi),1/np.maximum(k,1)**beta,0); o=np.real(np.fft.ifft2(f*a)); o-=o.mean(); return o/(o.std()+1e-9)
def blur(a,s):
    n,m=a.shape[:2]; fy=np.fft.fftfreq(n)[:,None]; fx=np.fft.fftfreq(m)[None,:]
    g=np.exp(-2*(math.pi*s)**2*(fx**2+fy**2))
    if a.ndim==2: return np.real(np.fft.ifft2(np.fft.fft2(a)*g))
    return np.stack([np.real(np.fft.ifft2(np.fft.fft2(a[...,i])*g)) for i in range(a.shape[2])],-1)
def normal(h,s):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*s; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*s
    l=np.sqrt(dx*dx+dy*dy+1); return np.stack([-dx/l,dy/l,1/l],-1)*.5+.5
def save(a,name,q=82):
    if isinstance(a,np.ndarray): a=Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8))
    a.save(f'{OUT}/{name}.webp',quality=q,method=5)
def ramp(t,stops):
    t=np.clip(t,0,1); xs=[s[0] for s in stops]
    return np.stack([np.interp(t,xs,[s[1][i] for s in stops]) for i in range(3)],-1)
def C(h): return tuple(int(h[i:i+2],16)/255 for i in(0,2,4))

def grass():
    n=1024; S=n*1; r=np.random.default_rng(3)
    img=Image.new('RGB',(n,n),(44,62,20)); hi=Image.new('L',(n,n),0); d=ImageDraw.Draw(img); dh=ImageDraw.Draw(hi)
    N=26000; pal=[(58,88,24),(74,108,30),(92,128,38),(112,146,50),(134,158,64),(150,150,78),(66,98,32)]
    for i in range(N):
        x,y=r.random(2)*n; a=r.random()*6.283; L=8+r.random()*20; z=i/N
        c=pal[int(r.choice(7,p=[.2,.22,.22,.17,.09,.03,.07]))]; k=.55+.55*z; c=tuple(int(min(255,v*k)) for v in c)
        dx,dy=math.cos(a)*L,math.sin(a)*L; bx,by=x+dx*.5+r.normal()*3,y+dy*.5+r.normal()*3
        for ox in(-n,0,n):
            for oy in(-n,0,n):
                if -30<x+ox<n+30 and -30<y+oy<n+30:
                    p=[(x+ox,y+oy),(bx+ox,by+oy),(x+dx+ox,y+dy+oy)]; d.line(p,fill=c,width=2); dh.line(p,fill=int(60+195*z),width=2)
    a=np.asarray(img)/255.; h=np.asarray(hi)/255.
    m=fft_noise(n,1.6,5,1,24); a=a*(1+.10*m[...,None]); a=a*np.array([1,1,1])+np.clip(m,0,3)[...,None]*np.array([.02,.012,0])
    save(a,'grass',74); save(normal(blur(h,.8),2.2),'grass_n',74)

def pavers():
    n=1024; r=np.random.default_rng(8); h=np.zeros((n,n)); col=np.zeros((n,n,3)); u=n//8  # basket weave of 2:1 pavers
    Y,X=np.mgrid[0:n,0:n]; base=[C('a4483a'),C('b2574a'),C('9b3f34'),C('b96455'),C('a85245')]
    for cy in range(4):
        for cx in range(4):
            hor=(cx+cy)%2==0
            for k in range(2):
                x0,y0,w,hh=(cx*2*u,cy*2*u+k*u,2*u,u) if hor else (cx*2*u+k*u,cy*2*u,u,2*u)
                xs=X[y0:y0+hh,x0:x0+w]-x0; ys=Y[y0:y0+hh,x0:x0+w]-y0
                e=np.minimum(np.minimum(xs,w-1-xs),np.minimum(ys,hh-1-ys)); b=np.clip((e-3)/9,0,1); b=b*b*(3-2*b)
                h[y0:y0+hh,x0:x0+w]=b*(.85+.15*r.random()); c=np.array(base[r.integers(5)])*(.88+.24*r.random())
                col[y0:y0+hh,x0:x0+w]=c
    f=fft_noise(n,.7,9,4,300); g=fft_noise(n,1.7,10,1,16)
    col=col*(1+.09*f[...,None]+.07*g[...,None]); j=(1-np.clip(h*1.6,0,1))[...,None]; col=col*(1-j)+j*np.array([.20,.19,.14])
    save(col,'pavers',78); save(normal(h+.05*f,3.2),'pavers_n',78)

def plaster():
    n=512; f=fft_noise(n,1.0,21,3,200); g=fft_noise(n,2,22,1,10); a=.965+.012*f+.014*g
    save(np.stack([a,a*.995,a*.98],-1),'plaster',80); save(normal(f,.16),'plaster_n',80)

def wood():
    n=1024; r=np.random.default_rng(31); h=np.ones((n,n)); col=np.zeros((n,n,3)); P=6; w=n/P; x=np.arange(n)
    for i in range(P):
        a,b=int(i*w),int((i+1)*w); g=fft_noise(n,1.15,40+i,1,400,aniso=(1,14)); ring=fft_noise(n,2,60+i,1,30,aniso=(1,6))
        v=.5+.5*np.sin(ring*5+g*.8); t=.45+.16*g+.22*(v-.5)
        c=ramp(t,[(0,C('5a3a20')),(.45,C('8c6239')),(.75,C('a97b4a')),(1,C('c39a66'))])*(.86+.26*r.random())
        col[:,a:b]=c[:,a:b]; h[:,a:b]=.9+.02*g[:,a:b]; e=np.minimum(x[a:b]-a,b-1-x[a:b]); gg=np.clip(e/4,0,1); h[:,a:b]*=gg; col[:,a:b]*=(.35+.65*gg)[None,:,None]
    save(col.transpose(1,0,2)[::-1],'wood',80); save(normal(h.T[::-1],1.6),'wood_n',80)

def bark():
    n=512; Y,X=np.mgrid[0:n,0:n]; w=fft_noise(n,1.6,51,1,20); f=fft_noise(n,.9,52,3,220,aniso=(2.5,1)); ph=(Y/n*10+w*.10)%1
    h=np.clip(ph*1.2,0,1)*np.clip((1-ph)*9,0,1)+.12*f; m=fft_noise(n,1.5,53,1,14)
    t=.45+.2*(h-.5)+.12*f+.08*m; c=ramp(t,[(0,C('3b3329')),(.4,C('786a58')),(.7,C('9d907c')),(1,C('c0b6a3'))])
    li=np.clip(m-.9,0,1)[...,None]; c=c*(1-li)+li*np.array([.52,.56,.42]); save(c,'bark',78); save(normal(h,2.2),'bark_n',78)

def gravel():
    n=1024; r=np.random.default_rng(71); N=1500; p=r.random((N,2))*n; g=16; cell=n//g; B=[[[] for _ in range(g)] for _ in range(g)]
    for i,(x,y) in enumerate(p): B[int(y//cell)%g][int(x//cell)%g].append(i)
    d1=np.full((n,n),1e9); d2=d1.copy(); idx=np.zeros((n,n),int); ang=r.random(N)*3.14; st=1+r.random(N)*.9
    for gy in range(g):
        for gx in range(g):
            yy,xx=np.mgrid[gy*cell:(gy+1)*cell,gx*cell:(gx+1)*cell]; a1=np.full(yy.shape,1e9); a2=a1.copy(); ii=np.zeros(yy.shape,int)
            for oy in(-1,0,1):
                for ox in(-1,0,1):
                    for i in B[(gy+oy)%g][(gx+ox)%g]:
                        px=p[i,0]+(n if gx+ox>=g else -n if gx+ox<0 else 0); py=p[i,1]+(n if gy+oy>=g else -n if gy+oy<0 else 0)
                        dx,dy=xx-px,yy-py; c,s=math.cos(ang[i]),math.sin(ang[i]); d=np.hypot((dx*c+dy*s),(-dx*s+dy*c)*st[i])
                        m=d<a1; a2=np.where(m,a1,np.minimum(a2,d)); ii=np.where(m,i,ii); a1=np.where(m,d,a1)
            sl=(slice(gy*cell,(gy+1)*cell),slice(gx*cell,(gx+1)*cell)); d1[sl]=a1; d2[sl]=a2; idx[sl]=ii
    e=np.clip((d2-d1)/9,0,1); tilt=(r.random((N,2))-.5)[idx]; Y,X=np.mgrid[0:n,0:n]; h=e**.6*(.55+.45*r.random(N)[idx]); f=fft_noise(n,.8,72,8,400)
    v=(.36+.30*r.random(N))[idx]*(1+.07*f)*(.28+.72*e**.5); tint=np.array([[.92,1,1.10],[1,1,1],[1.06,1,.92]])[r.integers(3,size=N)][idx]
    nn=normal(h,2.6); nn[...,:2]+=tilt*.22; save(v[...,None]*tint,'gravel',74); save(nn,'gravel_n',74)

def pool():
    n=512; r=np.random.default_rng(81); T=16; s=n//T; pal=[C('2f8f8d'),C('3aa39d'),C('5bb8ad'),C('257c80'),C('7cc9bb'),C('1f6f78')]
    col=np.zeros((n,n,3)); Y,X=np.mgrid[0:n,0:n]; e=np.minimum(np.minimum(X%s,s-1-X%s),np.minimum(Y%s,s-1-Y%s)); g=np.clip((e-1)/1.5,0,1)[...,None]
    pick=r.integers(6,size=(T,T)); col=np.array(pal)[pick[Y//s,X//s]]*(.92+.16*r.random((T,T)))[Y//s,X//s][...,None]
    save(col*g+(1-g)*np.array([.74,.84,.80]),'pooltile',84)

def water():
    n=512; Y,X=np.mgrid[0:n,0:n]/n*2*math.pi; r=np.random.default_rng(91); h=np.zeros((n,n))
    for i in range(64):
        kx,ky=r.integers(-9,10,2); k=math.hypot(kx,ky)
        if k<1.5: continue
        s=np.sin(kx*X+ky*Y+r.random()*6.28+.35*np.sin(X*r.integers(1,3)+Y)); h+=(1-np.abs(s))**1.4/k**1.05
    save(normal(h,7),'water_n',90)

def leaf_shape(d,cx,cy,L,W,a,fill,vein,hl):
    c,s=math.cos(a),math.sin(a); pts=[]; n=14
    for sd in(1,-1):
        rg=range(n+1) if sd>0 else range(n,-1,-1)
        for i in rg:
            t=i/n; w=W*math.sin(math.pi*min(1,t**.75))**.9*(1-.15*t); x=t*L; y=sd*w+math.sin(t*2.6)*L*.05; pts.append((cx+x*c-y*s,cy+x*s+y*c))
    d.polygon(pts,fill=fill); up=pts[:n+1]+[(cx+t/n*L*c-math.sin(t/n*2.6)*L*.05*s,cy+t/n*L*s+math.sin(t/n*2.6)*L*.05*c) for t in range(n,-1,-1)]
    d.polygon(up,fill=hl); d.line([(cx,cy),(cx+L*c*.96-math.sin(2.5)*L*.05*s,cy+L*s*.96+math.sin(2.5)*L*.05*c)],fill=vein,width=max(2,int(W*.09)))
def dilate(rgba,it=24):
    a=np.asarray(rgba).astype(float)/255; al=a[...,3:4]; c=a[...,:3]*al; w=al.copy(); acc=c.copy()
    for s in(2,5,12,30):
        cb=blur(c,s); wb=np.clip(blur(al,s),0,1); m=(w<.02); acc=np.where(m,cb/np.maximum(wb,1e-4),acc); w=np.where(m,wb,w)
    rgb=np.where(al>.5,a[...,:3],np.clip(acc/np.where(w<1e-3,1,1),0,1)); return Image.fromarray((np.concatenate([np.clip(rgb,0,1),al],-1)*255).astype(np.uint8))
def leaves(name='leaves',N=250,LL=.085,sp=.36,sd=101):
    n=1024; S=2; r=np.random.default_rng(sd); im=Image.new('RGBA',(n*S,n*S),(0,0,0,0)); d=ImageDraw.Draw(im)
    for i in range(N):
        z=i/N; rad=(r.random()**.6)*sp*n*S*(.82+.18*math.sin(i*1.7)); th=r.random()*6.283; cx,cy=n*S/2+math.cos(th)*rad,n*S/2+math.sin(th)*rad; a=th+r.normal()*.75
        L=(LL+LL*.7*r.random())*n*S; k=.42+.62*z; b=np.array([[52,86,26],[66,104,34],[82,122,40],[46,80,34],[104,134,46]][r.integers(5)])*k
        leaf_shape(d,cx,cy,L,L*.21,a,tuple(int(v) for v in b)+(255,),tuple(int(min(255,v*1.35)) for v in b)+(255,),tuple(int(min(255,v*1.18)) for v in b)+(255,))
    im=im.resize((n,n),Image.LANCZOS); dilate(im).save(f'{OUT}/{name}.webp',quality=80,method=5,exact=True)
def foliage(): leaves('foliage',560,.042,.40,202)
def broadleaf():
    n=512; X=np.linspace(-1,1,n)[None,:].repeat(n,0); Y=np.linspace(0,1,n)[:,None].repeat(n,1); f=fft_noise(n,1.2,111,2,120)
    ph=(Y*17+np.abs(X)**1.2*5.2); v=np.abs((ph%1)-.5)*2; mid=np.exp(-(X/.035)**2); t=.42+.2*v+.05*f+.10*(1-np.abs(X))
    c=ramp(t,[(0,C('1f4a1c')),(.5,C('3c7a2b')),(.8,C('5d9a3a')),(1,C('86b954'))]); c=c*(1-mid[...,None])+mid[...,None]*np.array(C('b5cc7e'))
    save(c,'broadleaf',82)

def persp(src,quad,size):
    im=Image.open(src).convert('RGB'); w,h=size; dst=[(0,0),(w,0),(w,h),(0,h)]; A=[];B=[]
    for (X,Y),(x,y) in zip(quad,dst): A+= [[x,y,1,0,0,0,-X*x,-X*y],[0,0,0,x,y,1,-Y*x,-Y*y]]; B+=[X,Y]
    return im.transform(size,Image.PERSPECTIVE,np.linalg.solve(np.array(A,float),np.array(B,float)),Image.BICUBIC)
def murals():
    persp('refs/1.jpg',[(388,432),(1452,366),(1486,962),(354,946)],(1024,552)).save(f'{OUT}/chef.webp',quality=84,method=5)
    t=persp('refs/1.jpg',[(487,960),(1437,972),(1445,1132),(480,1113)],(1024,172)); t.save(f'{OUT}/tiles.webp',quality=82,method=5)
    im=Image.open('refs/3.jpg').convert('RGB').crop((130,546,1600,1062)); im.resize((1280,449),Image.LANCZOS).save(f'{OUT}/flamingo.webp',quality=82,method=5)
def photos():
    P='public/photos'; J={'kitchen':('1.jpg',None),'jali':('2.jpg',(58,42,1022,758)),'mural':('3.jpg',None),'house':('4.jpg',(196,0,836,560))}
    for k,(f,c) in J.items():
        im=Image.open('refs/'+f).convert('RGB'); im=im.crop(c) if c else im
        for w in(640,1280):
            W=min(w,im.width); o=im.resize((W,round(im.height*W/im.width)),Image.LANCZOS); o.save(f'{P}/{k}-{w}.webp',quality=80,method=5)
def run(n): globals()[n](); return n
if __name__=='__main__':
    jobs=sys.argv[1:] or ['grass','gravel','leaves','foliage','wood','pavers','plaster','bark','pool','water','broadleaf','murals','photos']
    with Pool(6) as p:
        for n in p.imap_unordered(run,jobs): print('ok',n,flush=True)
