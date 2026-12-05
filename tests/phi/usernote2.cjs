// Regression: second realistic fake Meditech note (room 822). Identifiers must be removed; listed clinical text must survive.
// Run from Rounding-App: node tests/phi/usernote2.cjs [--show]
const fs=require("fs"),vm=require("vm"),path=require("path");
const root=path.join(__dirname,"..","..");
const ctx={};ctx.globalThis=ctx;vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root,"phi-lexicon.js"),"utf8"),ctx);
vm.runInContext(fs.readFileSync(path.join(root,"phi-engine.js"),"utf8"),ctx);
const E=ctx.PhiEngine;
const note=fs.readFileSync(path.join(root,"tests/phi/corpus/user-note-fake-822.txt"),"utf8");
const planted=["San Rafael","Cayos","Biscayne Bay","6200 SW 8th St","Suite 420","33144","Yulietza","Milagros","Carrasquillo","Domínguez","Dominguez","Julieta","Yuli","09/23/1935","1935","88412095","51094827","77410293","4730 SW 112th Ct","Villa 12A","Sweetwater","33174","555-0196","555-0133","67218","yuli.carrasquillo","biscaynebaymed","172.24.19.104","9928174","663019","551029","Xicoténcatl","Zambrano","Azucena","Montalvo","555-0148","Heriberto","Panadería La Estrella","La Estrella","Charter Academy","Caridad","Quiñones","Orlando","Beltrán","Yosvany","Pupo","Carballo","Villa Esperanza","Echevarría","Ramón","01:22","00:18","09:35","08:10","11:10","14:20","10:50","09:45 AM","13:30 PM","08:00 AM","91 y/o","91-year-old"];
const keep=["Type 1 Brugada","orthostatic drop","Pre-Renal AKI","Care Coordination","pulmonary venous cephalization","IV Push","Chest X-Ray","Cardiology & Heart Failure","Day 3","Day 4","Inpatient Stay","Record Status","saddleback","insertable monitor","1.36 (H)","1.63 (H)","134 (L)","CKD 3b","Room 822","8-North","Entresto 49/51","Torsemide 20 mg","call clinic","Takotsubo cardiomyopathy (2021)","EF 30–35%"];
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
let bad=0;
for (const mode of ["strip","pseudonymize"]) {
  const r=E.scrub(note,{mode});
  const hay=r.cleaned.toLowerCase();
  const leaks=planted.filter(w=>{ const x=w.toLowerCase(); if(/^[a-z]{1,4}$/.test(x)) return new RegExp("(^|[^a-z])"+esc(x)+"($|[^a-z])").test(hay); return hay.includes(x); });
  const lost=keep.filter(k=>!r.cleaned.includes(k));
  console.log("MODE",mode,"| LEAKS",leaks.length,JSON.stringify(leaks),"| LOST CLINICAL",lost.length,JSON.stringify(lost));
  if(leaks.length) bad=1;
  if(process.argv.includes("--show") && mode==="strip") console.log(r.cleaned);
}
process.exitCode=bad;
