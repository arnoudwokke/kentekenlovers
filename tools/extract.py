import re,json,sys
from PIL import Image
D='/tmp/claude-0/k/'
html=open(D+'all.html').read()
pages=re.split(r'<page ',html)[1:]
S=200/72
PEOPLE=['Teamwork','Soof','Arnoud','Sarah','Nicole','Totaal','Alec']
CODEH={'Letter','Land'}
def words(pi):
    return [(float(a),float(b),float(c),float(d),w) for a,b,c,d,w in re.findall(r'xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<',pages[pi-1])]
def geometry(ws):
    hy=None;cols={}
    for x,y,_,_,w in ws:
        if w in PEOPLE or w.endswith('Teamwork'):
            hy=y if hy is None else min(hy,y)
    if hy is None: return None
    hdr=[(x,w) for x,y,x2,_,w in ws if abs(y-hy)<1]
    hdr.sort()
    return hy,hdr
def extract(pages_, kind, fields, geo=None):
    rows=[]
    for pi in pages_:
        ws=words(pi)
        g=geometry(ws)
        if g: geo=g
        hy,hdr=geo
        if not g: hy=0
        # fix merged NaamTeamwork
        hdr2=[]
        for x,w in hdr:
            if w.endswith('Teamwork') and w!='Teamwork':
                # place Teamwork one column-width before Soof
                pass
            hdr2.append((x,w))
        names=[w for x,w in hdr2]
        px={}
        for x,w in hdr2:
            if w in PEOPLE: px[w]=x
        if 'Teamwork' not in px and 'Soof' in px and 'Arnoud' in px:
            px['Teamwork']=px['Soof']-(px['Arnoud']-px['Soof'])
        order=sorted(px.items(),key=lambda t:t[1])
        width=order[1][1]-order[0][1] if len(order)>1 else order[0][1]-max(x for x,w in hdr2 if x<order[0][1])
        cbx={w:x-3+width/2 for w,x in order}
        # text columns: header positions of field headers
        codex=[x for x,w in hdr2 if w in CODEH][0] if any(w in CODEH for x,w in hdr2) else 50
        fx=[x for x,w in hdr2 if w not in PEOPLE and w not in CODEH and not w.endswith('Teamwork') and x>codex+5 and w not in ('op','kenteken','naam','Naam')]
        # cluster field header starts (skip 'Naam' following 'Oorsprong' etc. closer than 40)
        fstarts=[]
        for x in sorted(fx):
            if not fstarts or x-fstarts[-1]>40: fstarts.append(x)
        firstp=min(px.values())
        bounds=[codex-3]+[x-3 for x in fstarts]+[firstp-3]
        im=Image.open(D+'r-%02d.png'%pi).convert('RGB')
        # anchors
        anchors=[]
        for x,y,x2,y2,w in ws:
            if y>hy+5 and bounds[0]<=x<bounds[1] and re.fullmatch(r"[A-ZÄÖÜ0-9/]{1,4}",w):
                anchors.append(((y+y2)/2,w,x))
        anchors.sort()
        page_rows=[]
        for cy,code,x in anchors:
            r={'code':code,'f':[[] for _ in fstarts],'cy':cy,'page':pi}
            vals={}
            for p,cx in cbx.items():
                X,Y=cx*S,cy*S
                v=[min(im.getpixel((int(X+dx),int(Y+dy)))) for dx in range(-5,6) for dy in range(-5,6)]
                m=sum(v)/len(v)
                vals[p]=m<200
            r['checks']=vals
            page_rows.append(r)
        for x,y,x2,y2,w in ws:
            if y<=hy+5 or not page_rows: continue
            cy=(y+y2)/2
            best=min(page_rows,key=lambda r:abs(r['cy']-cy))
            if abs(best['cy']-cy)>6: continue
            for i in range(len(fstarts)):
                if bounds[i+1]<=x<bounds[i+2]:
                    best['f'][i].append((x,cy,w))
        for r in page_rows:
            fl=[' '.join(w for _,_,w in sorted(f,key=lambda t:(round(t[1]),t[0]))) for f in r['f']]
            rows.append({'code':r['code'],'fields':dict(zip(fields,fl)),'checks':r['checks'],'page':r['page']})
    return rows,geo
out={}
out['landen'],_=extract([1],'landen',['naam','continent'])
alec,_=extract([36,37],'alec',['naam','continent'])
out['alec']=alec
out['DE'],_=extract(range(2,22),'DE',['oorsprong','regio','bundesland'])
out['PL'],_=extract(range(22,32),'PL',['oorsprong','woj_nl','woj_pl'])
out['RO'],_=extract([32,33],'RO',['naam'])
out['BG'],_=extract([34],'BG',['naam'])
out['DE_letters'],_=extract([38],'DEL',['oorsprong','regio','bundesland'])
json.dump(out,open(D+'raw.json','w'),ensure_ascii=False,indent=0)
for k,v in out.items():
    tot={}
    for r in v:
        for p,c in r['checks'].items(): tot[p]=tot.get(p,0)+c
    print(k,len(v),tot)
