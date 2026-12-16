"""Tiny flat-shaded model kit. Coordinates are forward, up, right in game units."""
import bpy
from math import sin, cos, pi, tau, sqrt
from mathutils import Euler, Vector
from functools import lru_cache

DARK='1c252b'
JOINT='30373a'
STEEL='515e63'
RIM='a2aaac'
WHITE='cccac0'
IVORY='8e9696'
BRASS='ac6c3a'
GOLD='e69c23'
LIGHT='ffdf91'
BLACK='101516'

@lru_cache(None)
def color(hexcode):
    return tuple((int(hexcode[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)

def xyz(v):
    return v[0],-v[2],v[1]

class Model:
    def __init__(self, size=1, team='ff711b'):
        self.size=size
        self.team="9353c5" if team=="9555ed" else "e96b18"
        self.night=team=='9555ed'
        self.edge='482f61' if self.night else '8a3810'
        self.glow='fac4ff' if self.night else LIGHT
        self.trim='be86fc' if self.night else GOLD
        self.groups={}
        self.part('body')

    def part(self,name,pivot=(0,0,0)):
        if name not in self.groups:
            self.groups[name]=([],[],[],Vector(pivot))
        self.group=self.groups[name]

    def shape(self,p,points,faces,c,rot=(0,0,0)):
        verts,polys,colors,pivot=self.group
        n=len(verts)
        mat=Euler(rot).to_matrix()
        offset=Vector(p)-pivot
        verts.extend(xyz((offset+mat@Vector(v))*self.size) for v in points)
        polys.extend([i+n for i in poly] for poly in faces)
        colors.extend([color(c)]*len(points))

    def rings(self,p,rings,c,rot):
        n=len(rings[0])
        end=(len(rings)-1)*n
        faces=[list(range(n)),list(reversed(range(end,end+n)))]
        for k in range(0,end,n):
            for i in range(n):
                a=k+i
                b=k+(i+1)%n
                faces.append([a,a+n,b+n,b])
        self.shape(p,[v for row in rings for v in row],faces,c,rot)

    def box(self,p,d,c,b=.035,rot=(0,0,0)):
        x,y,z=(l/2 for l in d)
        b=min(b,min(x,y,z)*.78)
        layers=[]
        for h,w in ([(-y,b),(-y+b,0),(y-b,0),(y,b)] if b else [(-y,0),(y,0)]):
            a=x-w
            f=z-w
            s=min((b-w*.8)*1.25,a*.7,f*.7)
            corners=[(a,-f),(a,f),(-a,f),(-a,-f)] if not b else [(a,-f+s),(a,f-s),(a-s,f),(-a+s,f),(-a,f-s),(-a,-f+s),(-a+s,-f),(a-s,-f)]
            layers.append([(i,h,j) for i,j in corners])
        self.rings(p,layers,c,rot)

    def cyl(self,p,r,h,c,axis='y',n=12,r2=None,rot=None):
        rot=rot or dict(y=(0,0,0),x=(0,0,-pi/2),z=(pi/2,0,0))[axis]
        self.rings(p,[[(cos(tau*i/n)*rad,y,sin(tau*i/n)*rad) for i in range(n)] for y,rad in [(-h/2,r),(h/2,r if r2==None else r2)]],c,rot)

    def badge(self,x,y,z,r):
        # Raised sunburst or crescent silhouette on a forward-facing plate.
        if self.night:
            for i in range(16):
                def point(j,inner):
                    a=(.26+j*1.48/16)*pi
                    return (0,r*sin(a),-r*(cos(a)+(.42*sin(j*pi/16) if inner else 0)))
                self.shape((x,y,z),[point(i,0),point(i+1,0),point(i+1,1),point(i,1)],[(0,1,2,3),(3,2,1,0)],self.glow)
        else:
            self.cyl((x,y,z),r*.53,.025,self.glow,'x',16)
            for i in range(8):
                self.shape((x,y,z),[(0,r,0),(0,r*.64,-r*.17),(0,r*.64,r*.17)],[(0,1,2),(2,1,0)],self.glow,(i*pi/4,0,0))

    def export(self,path):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for name,(verts,polys,colors,pivot) in self.groups.items():
            if not verts: continue
            data=bpy.data.meshes.new(name)
            data.from_pydata(verts,[],polys)
            layer=data.color_attributes.new(name='Col',type='FLOAT_COLOR',domain='POINT')
            layer.data.foreach_set('color',[v for col in colors for v in col])
            obj=bpy.data.objects.new(name,data)
            obj.location=xyz(pivot*self.size)
            bpy.context.collection.objects.link(obj)
        bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_materials='NONE',export_vertex_color='ACTIVE',export_animations=False)
