from mesh import *

def build(m):
    b,c=m.box,m.cyl
    for i,(x,y,z,r) in enumerate([(0,-.12,0,.5),(.06,.1,-.05,.46),(-.05,.31,.04,.42)]):
        c((x,y,z),r,.17,GOLD if i%2 else BRASS,n=8)
        c((x,y+.09,z),r*.68,.03,LIGHT if i%2 else GOLD,n=8)
        b((x,y+.11,z),(r*.72,.03,.1),JOINT,0,(0,i*.7,0))
