from mesh import *

def build(m):
    # One frame of the gutted hull. It rises from below the deck and curls inward.
    b=m.box
    R=34
    n=15
    for i in range(n):
        a=-.62+i*.106
        y,z=R*sin(a)+6,R*cos(a)-R
        thick=2.6-i*.085
        b((0,y,z),(1.5,R*.106+.5,thick),'4a3f3a' if i%4==2 else JOINT,.12,(-a,0,0))
        b((0,y,z-thick*.42),(2.3,R*.106+.45,.34),'5c4b40',.05,(-a,0,0))
        if i%3==1 and i<n-1:
            for s in (-1,1):
                b((s*2.6,y,z),(4.2,.5,.5),DARK,.06,(-a,0,.13*s*(i%2*2-1)))
    a=-.62+(n-.4)*.106
    y,z=R*sin(a)+6,R*cos(a)-R
    for i,(dy,dz,l) in enumerate([(.3,.3,2.6),(.9,-.4,3.4),(.1,-.9,1.9)]):
        b((i*.5-.5,y+dy,z+dz),(.34,l,.34),'6b4a36',.03,(-a-.2*i,0,.2*(i-1)))
