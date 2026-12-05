// usage: node tests/phi/score.js tests/phi/corpus/<file>.json [--verbose]   (run from the Rounding-App folder)
const fs=require("fs");const vm=require("vm");
const path=require("path");const root=path.join(__dirname,"..","..");const eng=path.join(root,"phi-engine.js"),lexf=path.join(root,"phi-lexicon.js");const corpusf=process.argv[2];const verbose=process.argv.includes('--verbose');
const ctx={};ctx.globalThis=ctx;vm.createContext(ctx);
if(lexf!=='none') vm.runInContext(fs.readFileSync(lexf,"utf8"),ctx);
vm.runInContext(fs.readFileSync(eng,"utf8"),ctx);
const E=ctx.PhiEngine;const cases=JSON.parse(fs.readFileSync(corpusf,'utf8'));
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const survives=(needle,hay)=>new RegExp('(^|[^A-Za-z0-9\\u00C0-\\u024F])'+esc(needle)+'(?=$|[^A-Za-z0-9\\u00C0-\\u024F])','i').test(hay);
let phiN=0,leak=0,keepN=0,lost=0,rtFail=0,ms=0;const leaks=[],losts=[];
for(const c of cases){
  const t0=Date.now();
  const r=E.scrub(c.text,{mode:'strip'});
  const v=E.createVault();const p=v.process(c.text,{mode:'pseudonymize'});
  ms+=Date.now()-t0;
  if(v.restoreText(p.cleaned)!==(E.normalize?E.normalize(c.text):c.text)){rtFail++; if(verbose) console.log('ROUNDTRIP FAIL',c.id);}
  for(const s of c.phi||[]){phiN++; if(survives(s,r.cleaned.replace(/90\+/g,''))||survives(s,p.cleaned)){leak++;leaks.push([c.id,s,r.cleaned]);}}
  for(const s of c.keep||[]){keepN++; if(!r.cleaned.includes(s)){lost++;losts.push([c.id,s,r.cleaned]);}}
}
console.log(`cases ${cases.length} | PHI caught ${phiN-leak}/${phiN} (${(100*(phiN-leak)/phiN).toFixed(2)}%) | leaks ${leak} | clinical kept ${keepN-lost}/${keepN} (${(100*(keepN-lost)/keepN).toFixed(2)}%) | roundtrip fails ${rtFail} | ${ms}ms`);
if(verbose){console.log('--- LEAKS');leaks.forEach(l=>console.log(l[0],JSON.stringify(l[1]),'\n     ',l[2].slice(0,300)));console.log('--- OVER-REDACTED');losts.forEach(l=>console.log(l[0],JSON.stringify(l[1]),'\n     ',l[2].slice(0,300)));}
