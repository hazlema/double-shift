from mesh import *

def lattice(b,p0,p1,w,h,steps,col,brace):
    """Box truss running along Z."""
    z0,z1=p0,p1
    for x in (-w/2,w/2):
        for y in (0,h):
            b((x,y,(z0+z1)/2),(.34,.34,abs(z1-z0)),col,.04)
    for i in range(steps):
        z=z0+(z1-z0)*(i+.5)/steps
        l=abs(z1-z0)/steps
        a=atan(h/l)*(1 if i%2 else -1)
        for x in (-w/2,w/2):
            b((x,h/2,z),(.17,.17,sqrt(l*l+h*h)),brace,0,(a,0,0))
        b((0,0,z-l/2),(w,.17,.17),brace,0)
        b((0,h,z-l/2),(w,.17,.17),brace,0)

from math import atan
def build(m):
    b,c=m.box,m.cyl
    # Mast
    for x in (-1.5,1.5):
        for z in (-1.5,1.5):
            b((x,10.5,z),(.42,21,.42),STEEL,.05)
    for i in range(8):
        y=1.3+i*2.6
        for s in (-1,1):
            b((1.5*s,y,0),(.2,.2,3.9),BRASS,0,(.71*(-1)**i,0,0))
            b((0,y,1.5*s),(3.9,.2,.2),BRASS,0,(0,0,.71*(-1)**i))
        b((0,y+1.3,0),(3.3,.24,3.3),JOINT,.04)
    c((0,21.4,0),2.5,1.1,DARK,n=16)
    b((0,23,3.2),(3.4,2.6,2.8),'b4571f',.2)
    b((0,23.4,1.7),(2.8,1.2,.2),'9fd6e2',.03)
    m.part('jib',(0,22,0))
    # The long arm reaches toward the lane, which is -Z from here.
    for x in (-1.4,1.4):
        for y in (22.2,25.2):
            b((x,y,-24),(.36,.36,78),'b4571f',.04)
    for i in range(24):
        z=14-i*3.25-1.6
        for x in (-1.4,1.4):
            b((x,23.7,z),(.18,.18,4.4),STEEL,0,(.75*(-1)**i,0,0))
        b((0,22.2,z),(2.8,.17,.17),JOINT,0)
        b((0,25.2,z),(2.8,.17,.17),JOINT,0)
    for i in range(3):
        b((0,22.2-i*.1,11-i*1.7),(3.8,2.9,1.5),DARK,.12)
    b((0,30,0),(.5,9.5,.5),STEEL,.05)
    for z,l,a in ((-19,42.6,-.2),(6.6,16,.72)):
        for x in (-.7,.7):
            b((x*.6,29.4 if z>0 else 30.1,z),(.12,.12,l),RIM,0,(a if z<0 else a,0,0))
    for i in range(5):
        c((0,26,-8-i*13),.2,.3,'ff6a3a',n=6)
    m.part('load',(0,21,-46))
    b((0,21.6,-46),(3.2,.7,2.6),DARK,.1)
    for x in (-.8,.8):
        for z in (-.9,.9):
            c((x,15.4,-46+z),.055,12.4,DARK,n=5)
    b((0,9.1,-46),(3.3,.5,2.5),GOLD,.08)
    b((0,7.3,-46),(6,2.7,2.6),'3f6a76',.08)
    for i in range(11):
        for s in (-1,1):
            b((-2.6+i*.52,7.3,-46+s*1.31),(.2,2.4,.08),'345863',0)
    for x in (-2.95,2.95):
        b((x,7.3,-46),(.2,2.8,2.7),DARK,.03)
