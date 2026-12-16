from mesh import *
from random import Random

def build(m):
    rand=Random(777)
    for i in range(26):
        r=rand.random()*2
        m.box((r*cos(i),.89-r*.35,r*sin(i)),(rand.uniform(.52,1.44),.63,.89),[BRASS,RIM,GOLD,STEEL,JOINT][i%5],.04,(i,.5,i*.8))
    m.cyl((0,1.51,0),.51,.32,GOLD,'x',8)
    m.cyl((.18,1.51,0),.29,.06,LIGHT,'x',8)
