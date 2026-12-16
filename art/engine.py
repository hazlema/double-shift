from mesh import *

def build(m):
    b,c=m.box,m.cyl
    for i in range(16):
        a=i*tau/16
        for z,r,width,length,col in [(-.65,2.64,.51,2.95,STEEL),(-1.69,2.96,.4,.5,JOINT),(.88,2.91,.42,.85,BRASS),(1.37,2.87,.17,.14,GOLD)]:
            if z>0 and i in [2,3]: continue
            b((sin(a)*r,3.02+r*cos(a),z),(r*.41,width,length),col,.06,(0,0,-a))
        b((1.66*sin(a),3.02+1.66*cos(a),.03),(.5,1.37,.32),RIM,.085,(.47,0,-a))
    c((0,3.02,-.39),2.44,.56,DARK,'z',16)
    c((0,3.02,.17),1.11,1,BRASS,'z')
    c((0,3.02,.72),.84,.21,JOINT,'z')
    c((0,3.02,.86),.61,.22,'ffdf79','z')
