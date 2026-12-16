from mesh import *

def build(m):
    m.cyl((0,.04,0),2.21,.08,DARK,n=28)
    m.cyl((0,.09,0),1.93,.04,STEEL,n=28)
    for i in range(16):
        a=i*pi/8
        m.box((2*cos(a),.108,2*sin(a)),(.19,.02,.55),m.trim,0,(0,-a,0))
