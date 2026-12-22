from mesh import *

def build(m):
    # Pneumatic launch pad. Units stand on the plate, the pistons sit around it.
    b,c=m.box,m.cyl
    c((0,.05,0),1.95,.1,DARK,n=20,r2=1.85)
    c((0,.11,0),1.55,.05,STEEL,n=20)
    for i in range(8):
        a=i*pi/4+pi/8
        b((1.68*cos(a),.16,1.68*sin(a)),(.36,.24,.62),JOINT,.05,(0,-a,0))
        b((1.68*cos(a),.29,1.68*sin(a)),(.2,.03,.42),GOLD,0,(0,-a,0))
    for r in (1.2,.72):
        for i in range(12):
            a=i*pi/6
            b((r*cos(a),.142,r*sin(a)),(.09,.02,r*.36),LIGHT,0,(0,-a,0))
