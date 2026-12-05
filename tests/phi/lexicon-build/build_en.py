import json, re, sys
from wordfreq import top_n_list, zipf_frequency
web = open('/usr/share/dict/words').read().split('\n')
low = set(w for w in web if re.fullmatch(r'[a-z]+', w))
cap = set(w.lower() for w in web if re.fullmatch(r'[A-Z][a-z]+', w))
prop = set(w.strip().lower() for w in open('/usr/share/dict/propernames') if w.strip())
def stem_ok(w):
    if w in low: return True
    cands = []
    for suf, rep in (('ies','y'),('es',''),('s',''),('ied','y'),('ed',''),('ed','e'),('ing',''),('ing','e'),('ly',''),('ily','y'),('er',''),('er','e'),('est',''),('est','e'),('ness',''),('ment',''),('able',''),('ful',''),('less','')):
        if w.endswith(suf) and len(w)-len(suf) >= 3:
            cands.append(w[:-len(suf)]+rep)
    # doubled consonant: stopped -> stop
    for suf in ('ed','ing','er','est'):
        if w.endswith(suf) and len(w)-len(suf) >= 4 and w[-len(suf)-1]==w[-len(suf)-2]:
            cands.append(w[:-len(suf)-1])
    return any(c in low for c in cands)
N = int(sys.argv[1])
top = [w for w in top_n_list('en', N) if re.fullmatch(r'[a-z]+', w)]
keep = [w for w in top if stem_ok(w)]
drop = [w for w in top if not stem_ok(w)]
print('top', len(top), 'keep', len(keep), 'drop', len(drop))
print('dropped sample:', drop[:150])
json.dump({'en': sorted(set(keep)), 'web2cap': sorted(cap - low), 'propernames': sorted(prop)}, open('en_build.json','w'))
print('web2cap-only', len(cap-low), 'bytes keep', sum(len(w)+1 for w in keep))
