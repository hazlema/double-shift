from mesh import *

def build(m):
    b,c=m.box,m.cyl
    c((0,0,0),.34,.92,'ff5a36',n=8)
    for y in (-.52,.52):
        c((0,y,0),.47,.16,DARK,n=8)
        c((0,y*1.22,0),.2,.12,BRASS,n=8)
    for i in range(4):
        a=i*pi/2
        b((.44*cos(a),0,.44*sin(a)),(.1,1,.14),STEEL,.02,(0,-a,0))
    for i in range(3):
        c((0,-.27+i*.27,0),.375,.07,LIGHT,n=8)
