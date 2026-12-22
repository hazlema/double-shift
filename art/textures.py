"""Turn the generated pictures in art/openart into game textures.

    python3 art/textures.py

Needs numpy and Pillow. Surfaces are made to tile, evened out so repeats don't
show, and given a normal map. The sky is wrapped into a full 2:1 panorama."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT=Path(__file__).resolve().parent
SOURCE=ROOT/'openart'
OUT=ROOT.parent/'public'/'textures'
OUT.mkdir(parents=True,exist_ok=True)

def load(name,size=None):
    image=Image.open(SOURCE/name).convert('RGB')
    if size: image=image.resize(size,Image.LANCZOS)
    return np.asarray(image).astype(np.float32)/255

def save(name,data,quality=84):
    path=OUT/name
    Image.fromarray((np.clip(data,0,1)*255+.5).astype(np.uint8)).save(path,quality=quality,method=6)
    print(path.name,path.stat().st_size//1024,'KB')

def blur(data,radius):
    # Pad by wrapping so the result still tiles.
    n=int(radius*3)
    wide=np.pad(data,((n,n),(n,n),(0,0)),'wrap')
    image=Image.fromarray((np.clip(wide,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius))
    return (np.asarray(image).astype(np.float32)/255)[n:-n,n:-n]

def wrap(data,band=.05):
    """Bend both borders toward their shared average so opposite edges meet."""
    for axis in (0,1):
        d=np.moveaxis(data,axis,0).copy()
        n=int(len(d)*band)
        gap=(d[0]-d[-1])/2
        fade=np.cos(np.linspace(0,np.pi/2,n))[:,None,None]**2
        d[:n]-=gap*fade
        d[-n:]+=gap*fade[::-1]
        data=np.moveaxis(d,0,axis)
    return data

def flatten(data,amount=.75):
    """Remove broad light and dark patches that would repeat across a floor."""
    low=blur(data,len(data)/7)
    return data-(low-low.mean((0,1)))*amount

def normals(data,strength):
    grey=blur(data,.8)@np.array([.3,.59,.11],np.float32)
    dx=(np.roll(grey,-1,1)-np.roll(grey,1,1))*strength
    dy=(np.roll(grey,-1,0)-np.roll(grey,1,0))*strength
    n=np.stack([-dx,dy,np.ones_like(dx)],-1)
    return n/np.linalg.norm(n,axis=-1,keepdims=True)*.5+.5

for name,mean,strength in [('deck',.46,3.2),('tread',.42,3.4),('wall',.46,3),('crate',.72,3),('hull',.36,3),('pit',.44,3)]:
    raw=load(name+'.png')
    if name=='crate': raw=raw[60:-60]      # drop the frame above and below the ribs
    raw=np.asarray(Image.fromarray((raw*255).astype(np.uint8)).resize((1024,1024),Image.LANCZOS)).astype(np.float32)/255
    tex=flatten(wrap(raw))
    tex*=mean/tex.mean()
    save(name+'.webp',tex)
    save(name+'_n.webp',normals(tex,strength),88)

# Sky. The picture spans the full turn; fade its ends together, then extend the
# top and bottom with their own blurred edge to reach a 2:1 frame.
W,H=4096,2048
image=load('sky-a.png')
over=int(image.shape[1]*.07)
ramp=np.linspace(0,1,over)[None,:,None]
ramp=ramp*ramp*(3-2*ramp)
body=image[:,over//1:].copy()
body[:,-over:]=body[:,-over:]*(1-ramp)+image[:,:over]*ramp
tall=round(W*body.shape[0]/body.shape[1])
body=np.asarray(Image.fromarray((body*255).astype(np.uint8)).resize((W,tall),Image.LANCZOS)).astype(np.float32)/255
limb=.462*tall                      # where the planet's edge sits in the picture
top=round(H*.525-limb)              # just below eye level
smooth=[blur(np.repeat(np.median(rows,0,keepdims=True),200,0),60)[100] for rows in (body[:40],body[-40:])]
sky=np.zeros((H,W,3),np.float32)
for y in range(H):
    s=y-top
    row=body[min(max(s,0),tall-1)]
    far=max(-s,s-tall+1,0)
    if far:
        # Smear stars and clouds away at once, then settle on a flat tone.
        soft=smooth[0 if s<0 else 1]
        k,q=min(1,far/110),min(1,far/5)
        row=(row*(1-q)+soft*q)*(1-k)+row.mean(0)*k*(.72 if s<0 else .8)
    sky[y]=row
save('sky.webp',sky,86)

for name in ['poster-day','poster-night','poster-break','poster-relay','poster-lift','poster-wreck']:
    path=SOURCE/(name+'.png')
    if not path.exists(): continue
    image=Image.open(path).convert('RGB')
    image.thumbnail((512,640),Image.LANCZOS)
    image.save(OUT/(name+'.webp'),quality=84,method=6)
    print(name,image.size)

# Menu backdrop. The calm left side sits behind the menu text.
title=Image.open(SOURCE/'title-b.png').convert('RGB').resize((2560,1440),Image.LANCZOS)
title.save(OUT.parent/'title.webp',quality=82,method=6)
