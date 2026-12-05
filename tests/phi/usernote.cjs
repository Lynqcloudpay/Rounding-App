// Regression: a realistic fake Meditech note (tests/phi/corpus/user-note-fake-718.txt). Every planted identifier must be removed.
// Run from Rounding-App: node tests/phi/usernote.cjs
const fs=require("fs"),vm=require("vm"),path=require("path");
const root=path.join(__dirname,"..","..");
const ctx={};ctx.globalThis=ctx;vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root,"phi-lexicon.js"),"utf8"),ctx);
vm.runInContext(fs.readFileSync(path.join(root,"phi-engine.js"),"utf8"),ctx);
const E=ctx.PhiEngine;
const note=fs.readFileSync(path.join(root,"tests/phi/corpus/user-note-fake-718.txt"),"utf8");
const planted=["Centro Médico San Lázaro","San Lázaro","Palmetto Bay","9720 SW 184th St","Suite 210","33157","Xiomara","Marisol","Salgado-Pichardo","Salgado","Pichardo","Mara","05/14/1936","77104928-SL","77104928","61904822","99201488","15380 Old Cutler Rd","Old Cutler","Villa 8B","(305) 555-0174","555-0174","555-0191","31904","mara.salgado.pichardo@example.com","patient.sanlazaro-med.example.org","172.16.82.44","ABT-9910482","9910482","HM3-552019","552019","Iztli","Huerta-Salazar","Huerta","Belén","Pichardo-Zambrano","Zambrano","(786) 555-0162","555-0162","Xicoténcatl","Zambrano-Salgado","Panadería El Sol","El Sol","Cutler Ridge Academy","Cutler Ridge","Zulema","Beltrán","Orlando","Beltrán-Mora","Mora","Jardines de Luz","12/01/2026","08/27/2026","06/14/2025","12/02/2026","12/03/2026","12/04/2026","12/11/2026","12/16/2026","12/01","12/02","12/03","12/04","03:45","02:30","10:15","14:50","11:45","08:40","09:00 AM","14:15 PM","1936"];
for (const mode of ["strip","pseudonymize"]) {
  const r=E.scrub(note,{mode});
  const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const hay=r.cleaned.toLowerCase();
  const leaks=planted.filter(w=>{ const x=w.toLowerCase(); if(/^[a-z]{1,4}$/.test(x)) return new RegExp("(^|[^a-z])"+esc(x)+"($|[^a-z])").test(hay); return hay.includes(x); });
  console.log("MODE",mode,"| spans",r.spans.length,"| LEAKS",leaks.length,JSON.stringify(leaks)); if(leaks.length) process.exitCode=1;
}
if (process.exitCode) console.log("FAILED"); else console.log("usernote: all planted identifiers removed in both modes");
