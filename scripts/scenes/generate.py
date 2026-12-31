import random, math, os
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out','')
os.makedirs(OUT,exist_ok=True)
W,H=400,300
def grad(i,a,b,c=None):
    m=f'<stop offset=".55" stop-color="{b}"/>' if c else ''
    return f'<linearGradient id="{i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{a}"/>{m}<stop offset="1" stop-color="{c or b}"/></linearGradient>'
def smooth(pts,close=True):
    d=f'M{pts[0][0]:.0f} {pts[0][1]:.0f}'
    for i in range(len(pts)-1):
        p0=pts[max(i-1,0)];p1=pts[i];p2=pts[i+1];p3=pts[min(i+2,len(pts)-1)]
        d+=f'C{p1[0]+(p2[0]-p0[0])/6:.0f} {p1[1]+(p2[1]-p0[1])/6:.0f} {p2[0]-(p3[0]-p1[0])/6:.0f} {p2[1]-(p3[1]-p1[1])/6:.0f} {p2[0]:.0f} {p2[1]:.0f}'
    return d+(f'L{W} {H}L0 {H}Z' if close else '')
def hills(ys,fill): 
    n=len(ys)-1
    return f'<path fill="{fill}" d="{smooth([(i*W/n,y) for i,y in enumerate(ys)])}"/>'
def poly(p,fill,o=1): return f'<path fill="{fill}" opacity="{o}" d="M'+'L'.join(f'{x:.0f} {y:.0f}' for x,y in p)+'Z"/>'
def circ(x,y,r,f,o=1): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{f}" opacity="{o}"/>'
def stars(n,seed,ym,c='#fff'):
    r=random.Random(seed); return ''.join(circ(r.randint(4,396),r.randint(4,ym),r.choice([.8,1,1.6]),c,r.choice([.4,.7,.95])) for _ in range(n))
def save(n,defs,body):
    open(OUT+n+'.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W*2}" height="{H*2}" preserveAspectRatio="xMidYMid slice"><defs>{defs}</defs>{body}</svg>')
def peak(x,y,w,h,f,shade,snow=None):
    s=poly([(x-w,y+h),(x,y),(x+w,y+h)],f)+poly([(x,y),(x+w,y+h),(x+w*.15,y+h),(x-w*.08,y+h*.45)],shade)
    if snow: s+=poly([(x,y),(x+w*.27,y+h*.27),(x+w*.1,y+h*.22),(x,y+h*.33),(x-w*.12,y+h*.22),(x-w*.27,y+h*.27)],snow)
    return s
# WATER: big curling wave under a pale moon
def crest(dx,dy,s,f,foam):
    t=f'translate({dx} {dy}) scale({s})'
    return f'<g transform="{t}"><path fill="{f}" d="M-60 230C20 210 60 130 120 90C170 58 236 62 262 104C274 126 262 150 240 152C250 132 236 114 212 118C176 124 172 176 214 206C260 236 380 226 470 230V420H-60Z"/><path fill="{foam}" d="M120 90C170 58 236 62 262 104C274 126 262 150 240 152C252 128 232 104 206 106C176 84 148 86 120 90Z"/></g>'
save('water',grad('s','#0E3FA8','#2E8FEA','#9BE0F5')+grad('w','#1C74D8','#0A3C8F')+grad('v','#2FA5EE','#0E54B4'),
 '<rect width="400" height="300" fill="url(#s)"/>'+circ(300,74,38,'#FFF6D6')+circ(300,74,56,'#fff',.14)+circ(300,74,82,'#fff',.08)+
 hills([168,160,172,158,170,162],'#5FB9EE')+crest(-96,34,.92,'url(#v)','#E9FAFF')+
 hills([236,222,240,226,214,232,224],'url(#w)')+hills([262,272,256,270,262,274,260],'#0A2F76')+
 ''.join(circ(x,y,r,'#fff',.85) for x,y,r in [(160,92,3),(176,108,2),(150,74,2),(172,84,1.6),(186,130,2.4)]))
# DARKNESS: night city, large moon, crows
def crow(x,y,s,c='#0A0B1E'):
    return f'<path fill="{c}" transform="translate({x} {y}) scale({s})" d="M0 4C-6 -6 -18 -10 -30 -6C-24 -4 -20 0 -18 4C-12 2 -8 4 -5 8C-3 12 3 12 5 8C8 4 12 2 18 4C20 0 24 -4 30 -6C18 -10 6 -6 0 4Z"/>'
def city(seed,base,mx,f,win):
    r=random.Random(seed);x=-5;s=''
    while x<400:
        w=r.randint(22,46);h=r.randint(int(mx*.35),mx);s+=f'<rect x="{x}" y="{base-h}" width="{w}" height="{h+60}" fill="{f}"/>'
        if r.random()<.4: s+=poly([(x,base-h),(x+w/2,base-h-16),(x+w,base-h)],f)
        if win:
            for yy in range(base-h+8,base,14):
                for xx in range(x+6,x+w-6,9):
                    if r.random()<.3: s+=f'<rect x="{xx}" y="{yy}" width="4" height="6" fill="{win}"/>'
        x+=w+r.randint(0,4)
    return s
save('dark',grad('s','#0D0B2B','#3A2670','#B4527E'),'<rect width="400" height="300" fill="url(#s)"/>'+stars(46,3,150)+circ(262,112,92,'#fff',.07)+circ(262,112,68,'#FFE9C2')+circ(284,94,10,'#EBCB9C',.7)+circ(240,132,15,'#EBCB9C',.6)+circ(276,140,7,'#EBCB9C',.6)+
 city(8,262,96,'#4A2C6E','')+city(5,290,84,'#1D1540','#FFC94A')+crow(216,96,1.5)+crow(150,70,.8)+crow(300,60,.62)+crow(112,112,.55)+crow(338,120,.8))
# GRASS: forest with light shafts
def fir(x,b,h,f,sh):
    s='';w=h*.3
    for k in range(4):
        y=b-h+k*h*.2;ww=w*(.42+k*.2);s+=poly([(x,y),(x+ww,y+h*.34),(x-ww,y+h*.34)],f)+poly([(x,y),(x+ww,y+h*.34),(x+ww*.1,y+h*.34)],sh)
    return f'<rect x="{x-h*.025:.0f}" y="{b-h*.1:.0f}" width="{h*.05:.0f}" height="{h*.14:.0f}" fill="{sh}"/>'+s
r=random.Random(4)
save('grass',grad('s','#1F8F6A','#7ED08A','#FBF3B0'),'<rect width="400" height="300" fill="url(#s)"/>'+circ(292,72,40,'#FFFBDD',.95)+circ(292,72,74,'#FFFBDD',.2)+
 ''.join(poly(p,'#FFFBDD',.16) for p in [[(270,80),(310,80),(210,300),(110,300)],[(300,80),(325,80),(330,300),(262,300)]])+
 hills([190,170,186,172,180,164],'#57B87A')+''.join(fir(x,206+r.randint(-6,6),r.randint(60,92),'#37996A','#2B8259') for x in range(8,400,34))+
 hills([228,216,226,212,222,230],'#1F7A53')+''.join(fir(x,250+r.randint(-4,8),h,'#17684A','#0F4F39') for x,h in [(24,150),(74,118),(330,130),(378,176)])+hills([262,254,268,272,258,250],'#0C3F2F')+
 ''.join(f'<path fill="#E8F59A" opacity=".9" transform="translate({x} {y}) rotate({a}) scale({q})" d="M0 0C4 -8 14 -10 20 -8C18 0 10 6 0 0Z"/>' for x,y,a,q in [(140,120,20,.9),(190,170,-40,.7),(236,140,70,.8),(120,190,10,.6),(250,220,-20,.8)]))
# FIRE: volcano
save('fire',grad('s','#5A0F2E','#E2432F','#FFC15A')+grad('l','#FFF0A0','#FF8A2B'),'<rect width="400" height="300" fill="url(#s)"/>'+
 ''.join(circ(x,y,r_,c,o) for x,y,r_,c,o in [(196,54,46,'#7E1B34',.9),(244,34,40,'#7E1B34',.9),(286,18,50,'#7E1B34',.9),(232,62,26,'#A62E38',.9),(180,74,20,'#A62E38',.9)])+
 peak(70,150,130,130,'#A52E36','#8A2233')+peak(350,140,120,140,'#A52E36','#8A2233')+
 '<path fill="#57142C" d="M60 290C130 240 160 160 176 112H234C250 160 290 240 350 290Z"/><path fill="#3E0C24" d="M206 112H234C250 160 290 240 350 290H236C246 220 226 170 206 112Z"/>'
 '<path fill="url(#l)" d="M178 110C188 104 222 104 232 110C230 126 222 126 220 146C218 170 232 184 226 214C220 236 236 250 230 290H196C204 256 188 240 194 214C200 190 206 170 200 146C196 130 190 134 188 122C186 128 180 120 178 110Z"/>'+
 '<path fill="#FFE27A" d="M190 108C186 84 200 78 198 58C212 70 210 82 216 86C220 78 218 72 222 66C232 84 226 98 222 108Z"/>'+hills([272,262,276,268,258,270],'#2A0819')+
 ''.join(circ(x,y,q,'#FFD76A',.95) for x,y,q in [(160,84,3),(248,92,2.4),(262,130,2),(140,120,2),(170,40,2),(280,96,3),(120,60,1.6),(306,150,2)]))
# PSYCHIC: floating crystals
def crys(x,y,s,a='#F3B6FF',b='#B35BF0',c='#7430C9'):
    p=lambda *q:[(x+i*s,y+j*s) for i,j in q]
    return poly(p((0,-40),(16,-14),(0,-8),(-16,-14)),a)+poly(p((-16,-14),(0,-8),(0,44)),b)+poly(p((16,-14),(0,-8),(0,44)),c)
save('psychic',grad('s','#2A0F63','#7B35D0','#F58AC0'),'<rect width="400" height="300" fill="url(#s)"/>'+stars(40,9,170)+circ(214,130,104,'#fff',.07)+circ(214,130,74,'#fff',.09)+
 '<g fill="none" stroke="#FFD3F2" stroke-width="2.5" opacity=".8"><ellipse cx="214" cy="138" rx="124" ry="26" transform="rotate(-14 214 138)"/><ellipse cx="214" cy="138" rx="86" ry="16" transform="rotate(12 214 138)" opacity=".6"/></g>'+
 crys(214,132,1.75)+crys(118,110,.75)+crys(312,96,.85)+crys(286,196,.5)+crys(150,206,.55)+hills([256,236,250,240,254,232],'#5B22A8')+hills([276,268,258,274,264,270],'#34106E'))
# LIGHTNING: storm over plains
bolt='<path fill="{f}" transform="translate({x} {y}) scale({s})" d="M22 0L-8 58H12L-6 118L42 44H20L38 0Z"/>'
save('lightning',grad('s','#1B2A6B','#6A62C8','#FFD35C'),'<rect width="400" height="300" fill="url(#s)"/>'+circ(214,150,120,'#FFF3B0',.13)+
 bolt.format(f='#FFF3B0',x=196,y=74,s=1.25)+bolt.format(f='#FFE05A',x=92,y=84,s=.6)+bolt.format(f='#FFE05A',x=330,y=80,s=.7)+
 ''.join(circ(x,y,q,'#2B3480') for x,y,q in [(60,54,44),(120,40,54),(186,44,50),(250,36,58),(320,48,50),(376,40,46)])+''.join(circ(x,y,q,'#18204F') for x,y,q in [(20,20,50),(96,10,52),(170,14,48),(240,2,54),(310,12,50),(384,6,54)])+
 hills([226,214,228,218,232,220],'#A98A3A')+hills([252,240,256,246,250,238],'#5C4A33')+hills([276,280,268,278,270,276],'#262044'))
# METAL
save('metal',grad('s','#33475F','#8FA9BF','#F1F4F2'),'<rect width="400" height="300" fill="url(#s)"/>'+circ(120,86,34,'#fff',.9)+circ(120,86,60,'#fff',.15)+
 peak(320,70,150,200,'#9DB2C4','#7F96AB','#F7FBFF')+peak(70,120,130,150,'#8EA5B9','#728AA0','#F7FBFF')+peak(206,52,150,220,'#6F889F','#4F687F','#fff')+hills([238,226,240,230,222,236],'#3C5268')+hills([266,258,272,262,270,256],'#223346'))
# FIGHTING: canyon
def mesa(x,y,w,h,f,s): return poly([(x,y),(x+w,y),(x+w*1.12,y+h),(x-w*.12,y+h)],f)+poly([(x+w*.55,y),(x+w,y),(x+w*1.12,y+h),(x+w*.6,y+h)],s)+f'<rect x="{x-w*.03:.0f}" y="{y+h*.25:.0f}" width="{w*1.07:.0f}" height="5" fill="{s}" opacity=".7"/>'
save('fighting',grad('s','#B8432B','#F29A4B','#FFE3A3'),'<rect width="400" height="300" fill="url(#s)"/>'+circ(206,118,44,'#FFF3CF')+circ(206,118,70,'#fff',.14)+
 mesa(40,130,70,130,'#D07A48','#B86038')+mesa(300,112,90,150,'#D07A48','#B86038')+mesa(-20,92,80,190,'#9C4429','#7F3322')+mesa(236,160,60,110,'#9C4429','#7F3322')+hills([246,238,252,240,250,236],'#74301F')+hills([274,266,278,270,262,274],'#4A1D18'))
# DRAGON: sky islands
def cloud(x,y,s,f,o=1): return f'<path fill="{f}" opacity="{o}" transform="translate({x} {y}) scale({s})" d="M0 30C-16 30 -18 8 0 8C2 -10 30 -14 38 2C50 -8 70 0 68 14C84 14 84 30 70 30Z"/>'
def isle(x,y,s): return f'<g transform="translate({x} {y}) scale({s})"><path fill="#7A5A3A" d="M-60 0H60C48 26 30 30 20 52C12 70 2 78 -6 60C-14 40 -44 30 -60 0Z"/><path fill="#5A3F2B" d="M10 0H60C48 26 30 30 20 52C16 62 10 70 4 70C16 44 18 20 10 0Z"/><path fill="#5DB56B" d="M-66 0C-60 -14 -30 -12 -14 -18C10 -26 50 -18 66 0C40 10 -40 10 -66 0Z"/></g>'
save('dragon',grad('s','#12657F','#4FC0B8','#FFE9A8'),'<rect width="400" height="300" fill="url(#s)"/>'+circ(90,78,34,'#FFF8DC')+circ(90,78,58,'#fff',.15)+cloud(260,40,1,'#fff',.6)+cloud(20,130,1.2,'#fff',.6)+isle(214,130,1.25)+isle(334,92,.55)+isle(92,196,.6)+
 ''.join(cloud(x,y,s,c) for x,y,s,c in [(-20,214,2,'#E6FAF0'),(120,226,2,'#E6FAF0'),(260,210,2.2,'#E6FAF0'),(-60,250,2.4,'#fff'),(80,256,2.4,'#fff'),(240,250,2.6,'#fff')]))
# FAIRY: flower meadow at dawn under a crescent moon
def flower(x,y,s,f): return f'<g transform="translate({x} {y}) scale({s})"><rect x="-1" y="0" width="2" height="26" fill="#7A2B6B"/>'+''.join(f'<ellipse cx="0" cy="-7" rx="4.5" ry="7.5" fill="{f}" transform="rotate({a})"/>' for a in range(0,360,72))+'<circle r="3.6" fill="#FFE27A"/></g>'
r=random.Random(12)
save('fairy',grad('s','#7A2F8F','#E86FA6','#FFD9C9'),'<rect width="400" height="300" fill="url(#s)"/>'+stars(34,21,140)+circ(214,104,70,'#fff',.1)+
 '<path fill="#FFF3D6" d="M232 58A48 48 0 1 0 252 132A40 40 0 1 1 232 58Z"/>'+cloud(24,96,1,'#FFE6F0',.55)+cloud(300,70,1,'#FFE6F0',.55)+
 hills([196,178,192,174,190,176],'#D45C9B')+hills([232,218,230,214,228,216],'#A83C86')+hills([262,250,264,252,246,258],'#6E2268')+
 ''.join(flower(x,r.randint(246,270),r.uniform(.8,1.5),r.choice(['#FFD3E6','#FFFFFF','#FF9CC8'])) for x in range(14,396,27)))
# COLORLESS: open plain, big soft clouds
save('colorless',grad('s','#5E83B5','#A9C4DD','#F7EEDD'),'<rect width="400" height="300" fill="url(#s)"/>'+circ(286,82,36,'#FFFBEA')+circ(286,82,62,'#fff',.18)+
 cloud(40,60,1.7,'#fff',.85)+cloud(190,120,1.2,'#fff',.7)+cloud(310,128,1.3,'#fff',.8)+cloud(-30,140,1.4,'#fff',.7)+
 hills([206,190,202,184,198,188],'#C9B98F')+hills([236,224,240,220,232,226],'#9E8C63')+hills([268,256,272,262,254,266],'#5F533B'))
