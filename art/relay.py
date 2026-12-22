from mesh import *

def build(m):
    # Signal mast at the middle of a capture ring. The head and rings are tinted in game.
    b,c=m.box,m.cyl
    c((0,.1,0),1.5,.2,DARK,n=16,r2=1.3)
    c((0,.3,0),.95,.3,STEEL,n=12,r2=.72)
    for i in range(4):
        a=i*pi/2+pi/4
        b((.72*cos(a),.62,.72*sin(a)),(.5,.95,.17),JOINT,.04,(0,-a,-.5))
    c((0,1.6,0),.34,2.5,JOINT,n=8,r2=.27)
    for y in (.95,1.55,2.15):
        c((0,y,0),.44,.13,BRASS,n=8)
    for i in range(4):
        a=i*pi/2
        b((.36*cos(a),1.7,.36*sin(a)),(.1,1.9,.1),STEEL,.015,(0,-a,0))
    m.part('head',(0,3.3,0))
    c((0,2.95,0),.62,.2,STEEL,n=8)
    c((0,3.42,0),.36,.75,WHITE,n=8)
    c((0,3.9,0),.62,.2,STEEL,n=8)
    c((0,4.12,0),.3,.26,JOINT,n=8,r2=.1)
    for i in range(4):
        a=i*pi/2+pi/4
        b((.54*cos(a),3.42,.54*sin(a)),(.13,.98,.13),DARK,.02,(0,-a,0))
