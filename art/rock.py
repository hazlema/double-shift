from mesh import *
from random import Random

def build(m):
    rng=Random(5235)
    m.rings((0,0,0),[[(cos(i*tau/7)*r*rng.uniform(.7,1.2),h+rng.random()*.18,sin(i*tau/7)*r*rng.uniform(.8,1.2)) for i in range(7)] for h,r in [(-.81,.41),(-.32,1),(.39,.91),(.9,.37)]],'6c6381',(0,0,0))
