"""Voegt de Tsjechische regio's (kraje) toe aan geo.json.
Bron: github.com/siwekm/czech-geojson (kraje.json), vereenvoudigd met mapshaper -simplify 0.6%."""
import json, sys
CODE = {'Hlavní město Praha': 'A', 'Jihomoravský kraj': 'B', 'Jihočeský kraj': 'C', 'Pardubický kraj': 'E',
        'Královéhradecký kraj': 'H', 'Kraj Vysočina': 'J', 'Karlovarský kraj': 'K', 'Liberecký kraj': 'L',
        'Olomoucký kraj': 'M', 'Plzeňský kraj': 'P', 'Středočeský kraj': 'S', 'Moravskoslezský kraj': 'T',
        'Ústecký kraj': 'U', 'Zlínský kraj': 'Z'}
src, geo = sys.argv[1], sys.argv[2]
cz = json.load(open(src)); g = json.load(open(geo))
for f in cz['features']:
    n = f['properties']['name']
    f['properties'] = {'id': CODE[n], 'name': 'Praha' if n.startswith('Hlavní') else n, 'codes': [CODE[n]]}
g['cz'] = cz
json.dump(g, open(geo, 'w'), ensure_ascii=False, separators=(',', ':'))
print('cz', len(cz['features']))
