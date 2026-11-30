import json,re
D='/tmp/claude-0/k/'
raw=json.load(open(D+'raw.json'))
STATES=['Mecklenburg-Vorpommern','Nordrhein-Westfalen','Baden-Württemberg','Sachsen-Anhalt','Rheinland-Pfalz','Schleswig-Holstein','Niedersachsen','Brandenburg','Thüringen','Hessen','Bayern','Saarland','Berlin','Hamburg','Bremen','Sachsen','bundesweit']
def splitbl(reg,bl):
    for st in STATES:
        reg=re.sub(r'([a-zäöüß)])('+re.escape(st)+r')$',r'\1 \2',reg); bl=re.sub(r'([a-zäöüß)])('+re.escape(st)+r')',r'\1 \2',bl)
    if not re.search('|'.join(STATES),bl):
        m=re.search(r'\s('+'|'.join(STATES)+r')$',reg)
        if m: bl=m.group(1)+' '+bl; reg=reg[:m.start()]
    for st in STATES:
        m=re.search(r'(?<![\w-])'+re.escape(st)+r'(?![\w-])',bl)
        if m:
            rest=(bl[:m.start()]+bl[m.end():]).strip()
            return re.sub(r'\s+',' ',(reg+' '+rest).strip()),st
    if 'Württemberg' in bl: return reg.replace('Baden-','').strip(),'Baden-Württemberg'
    comb=(reg+' '+bl).strip()
    for st in STATES:
        if re.search(r'(?<![\w-])'+re.escape(st)+r'(?![\w-])',comb): return comb,st
    return comb,'bundesweit'
P5=['Soof','Arnoud','Sarah','Nicole']
P3=['Soof','Arnoud']
def people(r,ps): return [p for p in ps+['Teamwork'] if r['checks'].get(p)]
out={'people':P5,'sheets':{}}
def sheet(key,rows,ps,mk):
    out['sheets'][key]={'people':ps,'rows':[dict(mk(r),code=r['code'],by=people(r,ps)) for r in rows]}
sheet('landen',raw['landen'],P5,lambda r:{'naam':r['fields']['naam'],'continent':r['fields']['continent']})
def de(r):
    reg,st=splitbl(r['fields']['regio'],r['fields']['bundesland'])
    return {'oorsprong':r['fields']['oorsprong'],'regio':reg,'bundesland':st}
FIX={'BR':('Landkreis Karlsruhe','Baden-Württemberg'),'MT':('Westerwaldkreis','Rheinland-Pfalz'),'BÜS':('Gemeinde Büsingen am Hochrhein (Landkreis Konstanz)','Baden-Württemberg')}
def de2(r):
    x=de(r)
    if r['code'] in FIX: x['regio'],x['bundesland']=FIX[r['code']]
    return x
sheet('DE',raw['DE'],P5,de2)
sheet('DE_letters',raw['DE_letters'],P5,de)
sheet('PL',raw['PL'],P3,lambda r:{'naam':r['fields']['oorsprong'],'woj':r['fields']['woj_pl'],'woj_nl':r['fields']['woj_nl']})
sheet('RO',raw['RO'],P3,lambda r:{'naam':r['fields']['naam']})
sheet('BG',raw['BG'],P3,lambda r:{'naam':r['fields']['naam']})
out['alec']=[{'code':r['code'],'naam':r['fields']['naam'],'continent':r['fields']['continent'],'gezien':r['checks']['Alec']} for r in raw['alec']]
# sanity: compare sheet Totaal/Teamwork with derived
for k,src in [('landen',raw['landen']),('DE',raw['DE']),('PL',raw['PL']),('RO',raw['RO']),('BG',raw['BG']),('DE_letters',raw['DE_letters'])]:
    ps=out['sheets'][k]['people']
    bad=[r['code'] for r in src if r['checks']['Totaal']!=any(r['checks'][p] for p in ps) or r['checks']['Teamwork']!=all(r['checks'][p] for p in ps)]
    print(k,'mismatch',bad)
import html as H
def un(o):
    if isinstance(o,str): return H.unescape(o)
    if isinstance(o,list): return [un(x) for x in o]
    if isinstance(o,dict): return {k:un(v) for k,v in o.items()}
    return o
out=un(out)
for r in out['sheets']['PL']['rows']:
    r['woj_nl']=r['woj_nl'].replace(' en NOE','')
json.dump(out,open(D+'data.json','w'),ensure_ascii=False,separators=(',',':'))
import collections
print(collections.Counter(r['bundesland'] for r in out['sheets']['DE']['rows']))
for r in out['sheets']['DE']['rows']:
    if r['bundesland']=='bundesweit' or len(r['regio'])>60: print(r['code'],'|',r['regio'],'|',r['bundesland'])
