import json,re,unicodedata
d=json.load(open('/tmp/claude-0/k/data.json'))
g=json.load(open('/tmp/claude-0/geo/de_kreise.json'))
EN={'Cologne':'Köln','Munich':'München','Nuremberg':'Nürnberg','Hanover':'Hannover','Cleves':'Kleve','Hamelin-Pyrmont':'Hameln-Pyrmont','Koblenz Coblenz':'Koblenz','Heilbronn city':'Heilbronn','Brunswick':'Braunschweig'}
def n(s):
    s=s.lower().replace('ß','ss')
    return re.sub(r'[^a-zäöü]','',s)
rows=d['sheets']['DE']['rows']
res={}
for f in g['features']:
    p=f['properties'];nm=p['NAME_3'];city=nm.endswith(' Städte')
    base=nm.replace(' Städte','');base=EN.get(base,base)
    nb=n(base)
    codes=[]
    for r in rows:
        reg=r['regio']; o=n(r['oorsprong'])
        parts=[x.strip() for x in re.split(r',| und ',reg)]
        hit=False
        for part in parts:
            pn=n(part)
            if city:
                if pn in (n('Stadt '+base),n('Hansestadt '+base),n('Kreisfreie Stadt '+base)) or (n(base)==n(reg)): hit=True
            else:
                if pn in (n('Landkreis '+base),n('Kreis '+base),nb,n('Landkreis '+base+'kreis'),n(base+'kreis'),n('Region '+base),n('Städteregion '+base)): hit=True
        if not city and o==nb: hit=True
        if city and o==nb and r['bundesland']!='bundesweit': hit=True
        if hit: codes.append(r['code'])
    res[nm]=codes
miss=[k for k,v in res.items() if not v]
print(len(miss),'unmatched of',len(res))
print(miss)
json.dump(res,open('/tmp/claude-0/geo/de_match.json','w'),ensure_ascii=False)
