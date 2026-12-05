import json, re
from wordfreq import top_n_list, zipf_frequency
b = json.load(open('en_build.json')); sets = json.load(open('sets.json'))
names = set(sets['FIRST_NAMES'])|set(sets['LAST_NAMES'])|set(sets['AMBIGUOUS_FIRST_NAMES'])|set(b['web2cap'])|set(b['propernames'])
cities = set(w for c in sets['US_CITIES'] for w in c.split())
en = set(b['en'])
top = [w for w in top_n_list('en', 60000) if re.fullmatch(r'[a-z]+', w)]
added = [w for w in top if w not in en and zipf_frequency(w,'en') >= 3.3 and w not in names and w not in cities]
print(len(added)); print(added[:400])
en |= set(added)
json.dump(sorted(en), open('en_final.json','w')); json.dump(sorted(added), open('en_added.json','w'))
print('final', len(en), 'bytes', sum(len(w)+1 for w in en))
ov = sorted(en & names); print('overlap name∩en', len(ov))
