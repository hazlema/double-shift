from mesh import *

def arm(m,kind,view=False):
    b,c=m.box,m.cyl
    t=m.team
    if kind=='runner':
        b((-.34,0,0),(.8,.39,.46),JOINT,.07)
        b((-.21,0,0),(.85,.46,.54),t,.045)
        b((.32,0,0),(.64,.36,.37),STEEL)
        for x in [.18,.29,.4,.51]:
            c((x,0,0),.255,.06,DARK,'x',8)
        c((.68,0,0),.265,.3,t,'x',8)
        c((.84,0,0),.19,.07,JOINT,'x',8)
        c((.88,0,0),.115,.02,BLACK,'x',8)
        b((-.12,.245,0),(.64,.075,.19),DARK)
        b((-.25,.3,0),(.16,.055,.18),DARK)
        b((-.34,.3,0),(.02,.035,.11),m.glow)
    if kind=='sweeper':
        c((.05,0,0),.45,1.05,STEEL,'x',16)
        for x in [-.43,.42]: c((x,0,0),.51,.18,t,'x',16)
        for i in range(12):
            a=i*tau/12
            b((0,.455*cos(a),.455*sin(a)),(.63,.08,.125),WHITE if i%3==0 else JOINT,.02,(a,0,0))
        c((.59,0,0),.38,.24,DARK,'x')
        c((.74,0,0),.42,.12,m.trim,'x')
        c((.81,0,0),.32,.025,BLACK,'x')
        c((-.54,0,0),.39,.09,JOINT,'x')
        c((-.595,0,0),.24,.04,m.glow,'x')
    if kind=='breaker':
        b((-.18,0,0),(.95,.78,.8),t,.13)
        b((-.26,.38,0),(.58,.092,.48),IVORY)
        for i in [-1,1]:
            c((.36,.17*i,0),.14,.62,RIM,'x')
        b((.68,0,0),(.38,.92,.9),JOINT,.085)
        b((.85,0,0),(.21,.96,.92),m.trim,.065)
        for j in range(-2,3):
            b((.84,.484,.15*j),(.19,.014,.075),DARK,0,(0,.38,0))
        b((.98,0,0),(.1,.8,.75),STEEL)
    if view:
        # Sliding crosshead on twin steel rails and armoured supply lines.
        y={'runner':.22,'breaker':.415,'sweeper':.46}[kind]
        w={'runner':.215,'breaker':.365,'sweeper':.38}[kind]
        for i in [-1,1]:
            z=i*w
            c((-.19,y,z),.042,1.14,RIM,'x')
            c((-.43,y,z),.075,.49,JOINT,'x')
            for x in [-.62,-.52,-.24,.39]:
                c((x,y,z),.086,.047,STEEL,'x')
            for x in [-.6,.38]:
                b((x,y-.05,z),(.116,.19,.14),DARK,.016)
                c((x,y+.05,z),.038,.027,RIM,n=6)
            c((-.41,-.04,z*1.32),.055,.99,BLACK,'x')
            for j in range(9):
                c((-.8+j*.078,-.04,z*1.32),.059,.018,STEEL,'x',10)
        b((-.45,y+.023,0),(.28,.106,w*1.52),STEEL,.015)
        for i in range(5):
            b((-.56+i*.054,y+.079,0),(.03,.014,w*1.32),BLACK,0)
        b((-.64,.04,0),(.14,.39,w*2.45),DARK)
        for i in range(7):
            b((-.714,.045,(i-3)*w*.29),(.014,.209,w*.13),GOLD,0,(.29,0,0))
        m.part('carriage',(.089,0,0))
        b((.09,y,0),(.18,.118,w*2.63),t,.019)
        b((-.009,y,0),(.023,.094,w*1.14),BLACK,.008)
        for i in [-1,1]:
            c((.09,y,i*w),.084,.211,DARK,'x')
            c((.09,y+.077,i*w),.033,.029,WHITE,n=6)
            c((-.024,y,i*.057),.016,.012,LIGHT,'x',10)
        m.part('body')
        c((-.85,0,0),.22,.62,JOINT,'x')
        c((-.95,0,0),.27,.2,WHITE,'x')
        b((-1.31,-.045,0),(.7,.53,.56),t,.091)
        for i in [-1,1]:
            b((-.14,.08,.252*i),(.33,.12,.05),DARK)
            b((-.14,.08,.284*i),(.23,.045,.04),m.glow)

def bot(m,kind):
    b,c=m.box,m.cyl
    t=m.team
    runner=kind=='runner'
    breaker=kind=='breaker'
    width,hip,center,head={'runner':(.88,.94,1.56,2.14),'breaker':(1.48,1.02,1.93,2.61),'sweeper':(1.36,.58,1.23,1.88)}[kind]
    for i in [-1,1]:
        z=i*width*.37
        m.part('legL' if i<0 else 'legR',(0,hip,z))
        b((0,hip*.65,z),(.29 if runner else .44,hip*.7,width*.28),JOINT,.07)
        b((-.04,hip*.32,z),(.41 if runner else .6,hip*.48,width*.37),t,.065)
        c((.12,hip*.61,z),.092,hip*.64,RIM,'y')
        c((.12,hip*.75,z),.125,hip*.29,STEEL,'y')
        for j in range(3):
            b((.41 if runner else .56,.14,z+width*.11*(j-1)),(.12,.145,width*.075),STEEL,.01)
        b((.12,.115,z),(.72 if runner else .96,.23,width*.46),DARK,.055)
        b((.08,.199,z),(.69 if runner else .92,.074,width*.46),STEEL,.016)
        for j in [-1,1]:
            c((.11,hip*.49,z+i*width*(.17+j*.039)),.048,.48*hip,BRASS,rot=(0,0,-.34))
            c((.21,hip*.44,z+i*width*(.17+j*.039)),.063,.24*hip,BLACK,rot=(0,0,-.34))
        b((.24,.22,z),(.44 if runner else .62,.2,width*.41),STEEL,.026)
        c((0,hip*.58,z+i*width*.15),.115,.07,RIM,'z',8)
    m.part('body')
    b((0,hip,0),(.65,.35,width*.8),STEEL,.09)
    c((0,hip+.25,0),width*.32,.32,DARK)
    # Suspended engine pack, cab armour and a recessed optical block.
    top=head+.23
    h=top-center+.185
    b((-.075,top-h*.5,0),(.94*width,h,width*1.1),JOINT,.06)
    b((.015,top-.135,0),(width*1.09,.255,width*1.24),t,.042)
    b((-.105,top+.013,0),(width*.71,.06,width*.91),DARK,.015)
    for j in range(6):
        b((-.105+width*(j-2.5)*.107,top+.051,0),(.043,.033,width*.77),STEEL,.009)
    b((width*.43,top-.36,0),(.18,.4,width*1.02),STEEL,.036)
    b((width*.48+.051,top-.36,0),(.17,.32,width*.9),BLACK,.026)
    face=width*.48+.15
    c((face,top-.36,-width*.21),.116,.055,STEEL,'x',10)
    c((face+.031,top-.36,-width*.21),.086,.029,BLACK,'x',10)
    c((face+.047,top-.36,-width*.21),.039,.013,m.glow,'x',10)
    for j in range(4):
        b((face,top-.446+.058*j,width*.17),(.034,.024,width*.39),STEEL,0)
    for j in range(6):
        b((width*.405,center-.109+j*.062,0),(.345,.037,width*.87),STEEL,.009,(0,0,-.2))
    # Split armour plates and layered lift struts flank the power plant.
    for side in [-1,1]:
        b((-.07,top-.14,side*width*.799),(.76*width,.34,.236*width),t,.042,(side*.26,0,0))
        b((-.07,top-.31,side*width*.836),(.72*width,.043,.243*width),STEEL,.013,(side*.26,0,0))
        for j in range(4):
            b((.361*width,top-.225+.07*j,side*width*.76),(.036,.036,width*.224),DARK,0,(side*.26,0,0))
        for j in range(2):
            c((.239*width,center+.108,side*width*(.44+j*.101)),.041,.726,RIM,rot=(0,0,-.26))
            c((.195*width,center-.057,side*width*(.44+j*.101)),.073,.405,BLACK,rot=(0,0,-.26))
        c((-.11,hip*.684,side*width*.646),.065,hip*.674,STEEL,rot=(0,0,.24))
        c((-.08,hip*.562,side*width*.646),.093,hip*.306,DARK,rot=(0,0,.24))
    b((-.49*width-.045,center+.075,0),(.33,.69,width*.93),DARK,.043)
    for j in range(6):
        b((-.49*width-.223,center-.14+.089*j,0),(.048,.049,width*.69),STEEL,.009,(0,0,-.22))
    for i in [-1,1]:
        b((0,top-.305,width*.62*i),(.75*width,.52,.27*width),t,.053)
        b((.38*width,top-.305,width*.62*i),(.046,.22,.134*width),m.edge,.01)
        for h1 in [top-.13,top-.48]:
            c((.38*width,h1,width*.62*i),.031,.034,STEEL,'x',6)
        c((-.39*width,center+.19,width*.55*i),.09,.86,DARK)
        c((-.39*width,center+.52,width*.55*i),.106,.13,STEEL)
        b((-.44*width,center+.02,width*.51*i),(.164,.085,.093),m.glow,.016)
        c((.16,center-.14,width*.52*i),.092,.59,RIM)
        c((.16,center-.04,width*.52*i),.123,.38,DARK)
        z=i*width*.776
        c((0,center,z*.83),width*.165,width*.34,DARK,'z')
        b((0,center+.02,z),(width*.54,width*.45,width*.4),t,.042)
        c((0,center-.25,z),.15,.55,RIM)
        c((0,center+.02,z+i*width*.2),width*.13,.07,DARK,'z',10)
        c((0,center+.02,z+i*width*.24),width*.08,.07,STEEL,'z',6)
        if i>0 or breaker:
            m.part('armR' if i>0 else 'armL')
            arm(m,kind)
            m.group[3].xyz=(.44,center-.44,z)
            m.part('body')
        else:
            b((.12,center-.45,z),(.4,.47,.39),IVORY,.06)
            b((.21,center-.72,z),(.36,.28,.35),DARK)
            for j in [-1,0,1]:
                b((.4,center-.76,z+j*.127),(.096,.33,.091),STEEL,.015,(0,0,.17))
    for j in range(3):
        b((face-.028,top-.608+.038*j,0),(.047,.02,.62*width),STEEL,.005)
    b((.53*width,top-.122,0),(.061,.131,.817*width),m.edge,.01)
    for j in range(6):
        b((.566*width,top-.12,(j-2.5)*width*.115),(.021,.099,width*.055),GOLD,0,(-.455,0,0))
