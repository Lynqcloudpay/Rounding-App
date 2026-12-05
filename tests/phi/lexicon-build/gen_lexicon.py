import json, sys, os, re
en = set(json.load(open('en_final.json')))
sets = json.load(open('sets.json'))
# Geographic units smaller than a state are HIPAA identifiers: never allow city names as "words".
cities = """lima mayo toronto liverpool tokyo beijing dubai montreal perth seoul amsterdam mumbai brisbane cardiff belfast dublin edinburgh
london paris berlin madrid rome milan moscow istanbul cairo lagos nairobi delhi karachi lahore dhaka manila jakarta bangkok hanoi
shanghai hong kong osaka kyoto sydney melbourne auckland vancouver calgary ottawa havana kingston bogota lima santiago caracas
quito medellin cali guadalajara monterrey tijuana juarez managua tegucigalpa guatemala salvador panama juan domingo haiti
miami orlando tampa jacksonville atlanta boston chicago houston dallas austin phoenix denver seattle portland vegas detroit
philadelphia baltimore pittsburgh cleveland cincinnati columbus nashville memphis louisville charlotte raleigh richmond
newark brooklyn bronx queens manhattan harlem hoboken hialeah kendall doral homestead aventura weston miramar pembroke
hollywood davie tamarac coral gables sarasota tallahassee gainesville pensacola daytona lauderdale
boca raton vero largo islamorada sweetwater westchester cutler hammocks
manchester birmingham leeds sheffield bristol oxford york""".split()
st = set(c for c in sets['US_CITIES'] if ' ' not in c)
names = set(sets['FIRST_NAMES'])|set(sets['LAST_NAMES'])
drop = set(cities)
added = set(json.load(open('en_added.json')))
en2 = sorted(w for w in en if w not in drop and w not in added)
enx = sorted(w for w in added if w not in drop)
med = set()
mf = sys.argv[1] if len(sys.argv) > 1 else ''
if mf and os.path.exists(mf):
    for line in list(open(mf))+list(open('medlex/med-extra.txt')):
        for w in line.strip().lower().split():
          if re.fullmatch(r"[a-z][a-z0-9']*", w) and w not in drop: med.add(w)
med |= set(sets['MEDICAL_SAFE_WORDS'])
med = sorted(med - set(['', 'wu', 'ro', 'sui', 'ab']))
out = "/* Auto-generated lexicon for phi-engine.js fail-closed sweep. en: frequency-ranked English (wordfreq top-60k, intersected with Webster, name/place words removed). med: clinical vocabulary. */\n"
out += "(function(g){var L={en:" + json.dumps(" ".join(en2)) + ",med:" + json.dumps(" ".join(med)) + ",enx:" + json.dumps(" ".join(enx)) + "};g.PhiLexicon=L;if(typeof module==='object'&&module.exports)module.exports=L;})(typeof globalThis!=='undefined'?globalThis:this);\n"
open(sys.argv[2] if len(sys.argv) > 2 else 'phi-lexicon.js', 'w').write(out)
print('en', len(en2), 'enx', len(enx), 'med', len(med), 'bytes', len(out), 'dropped', len(en)-len(en2))
