import json,unicodedata,re
G='/tmp/claude-0/geo/'
data=json.load(open('/tmp/claude-0/k/data.json'))
def strip(s): return ''.join(c for c in unicodedata.normalize('NFD',s) if unicodedata.category(c)!='Mn').lower()
out={}
# world
w=json.load(open(G+'world_s.json'))
for f in w['features']:
    f['properties']={'id':f['properties']['ADM0_A3'],'name':f['properties']['NAME']}
out['world']=w
# DE kreise
k=json.load(open(G+'de_k.json')); m=json.load(open(G+'de_match.json'))
MAN={'Neustadt-Bad Windsheim':['NEA'],'Landsberg':['LL'],'Neustadt':['NEW'],'Frankfurt am Oder Städte':['FF'],'Bad Doberan':['DBR'],'Uecker-Randow':['PW','UEM','SBG'],'Osterode':['OHA'],'Rotenburg':['ROW','BRV'],'Soltau-Fallingbostel':['HK'],'Neustadt Städte':['NW'],'Speyer Spires Städte':['SP'],'Bitburg-Prüm':['BIT','PRÜ'],'Saarpfalz':['HOM','IGB'],'Sankt Wendel':['WND'],'Aschersleben-Staßfurt':['ASL','SFT'],'Saalkreis':['SK'],'Bördekreis':['BÖ','OC','WZL'],'Chemnitzer Land':['GC','HOT'],'Zwickauer Land':['WDA'],'Löbau-Zittau':['LÖB','ZI'],'Niederschlesischer Oberlausitzkreis':['NOL','NY','WSW'],'Sächsische Schweiz':['PIR','SEB'],'Weißeritzkreis':['DW','FTL'],'Leipzig Städte':['L'],'Leipziger Land':['BNA','GHA'],'Muldentalkreis':['GRM','MTL','WUR'],'Lauenburg':['RZ']}
EN={'Cologne':'Köln','Munich':'München','Nuremberg':'Nürnberg','Hanover':'Hannover','Cleves':'Kleve','Hamelin-Pyrmont':'Hameln-Pyrmont','Koblenz Coblenz':'Koblenz','Heilbronn city':'Heilbronn','Speyer Spires':'Speyer','Main-Taunus-Kreis':'Main-Taunus-Kreis'}
decodes={r['code'] for r in data['sheets']['DE']['rows']}
miss=[]
for f in k['features']:
    p=f['properties'];nm=p['NAME_3']
    codes=sorted(set(m.get(nm,[])+[c for c in MAN.get(nm,[]) if c in decodes]))
    for c in MAN.get(nm,[]):
        if c not in decodes: miss.append(c)
    city=nm.endswith(' Städte'); base=nm.replace(' Städte','');base=EN.get(base,base)
    f['properties']={'id':nm,'name':('Stadt ' if city else '')+base,'state':p['NAME_1'],'codes':codes}
print('manual codes missing in data',miss)
out['de_k']=k
l=json.load(open(G+'de_l.json'))
for f in l['features']: f['properties']={'id':f['properties']['NAME_1'],'name':f['properties']['NAME_1']}
out['de_l']=l
p=json.load(open(G+'pl_w.json'))
for f in p['features']: f['properties']={'id':f['properties']['nazwa'],'name':f['properties']['nazwa']}
out['pl']=p
ro=json.load(open(G+'ro_s.json'))
rows={strip(r['naam']).replace(' ','-'):r['code'] for r in data['sheets']['RO']['rows']}
rows['bucuresti']='B'; 
for f in ro['features']:
    n=strip(f['properties']['name']).replace(' ','-')
    code=rows.get(n)
    if not code: print('RO miss',n)
    f['properties']={'id':code,'name':f['properties']['name'],'codes':[code]}
out['ro']=ro
BG={'BGS':['A'],'VAR':['B'],'VID':['BH'],'VRC':['BP'],'VTR':['BT'],'SOF':['C','CA','CB'],'SFO':['CO'],'SLS':['CC'],'SLV':['CH'],'SML':['CM'],'SZR':['CT'],'BLG':['E'],'GAB':['EB'],'PVN':['EH'],'SHU':['H'],'KRZ':['K'],'KNL':['KH'],'MON':['M'],'LOV':['OB'],'RSE':['P'],'PAZ':['PA'],'PDV':['PB'],'PER':['PK'],'RAZ':['PP'],'TGV':['T'],'DOB':['TX'],'HKV':['X'],'JAM':['Y']}
bgn={r['code']:r['naam'] for r in data['sheets']['BG']['rows']}
bg=json.load(open(G+'bg_s.json'))
for f in bg['features']:
    n=f['properties']['nuts3'];cs=BG[n]
    f['properties']={'id':n,'name':bgn[cs[0]].replace(' (stad)',' (stad)'),'codes':cs}
out['bg']=bg
json.dump(out,open('/mnt/project-files/kentekens/site/geo.json','w'),ensure_ascii=False,separators=(',',':'))
import shutil;shutil.copy('/tmp/claude-0/k/data.json','/mnt/project-files/kentekens/site/data.json')
