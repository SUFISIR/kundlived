// Cycle-1 audit regression suite (findings 1-51). Grows per fix stage.
import { createKundliEngine, validateChartInput, revjulCalc } from "../js/kundli.js";
import { classifyLocalTime } from "../js/tz.js";
import { dailyPanchanga } from "../js/daily.js";
import { computeKP } from "../js/kp.js";
import fs from "node:fs";
let fail=0; const check=(n,c,x="")=>{console.log((c?"PASS ":"FAIL ")+n+(x?" "+x:"")); if(!c)fail++;};
const base={year:1996,month:5,day:29,hour:16,minute:59,tzOffsetMinutes:330,lat:29.15,lon:75.72};
// 1 validation
for(const [n,patch] of [["lat999",{lat:999}],["lon999",{lon:999}],["latInf",{lat:Infinity}],["year99",{year:99}],["feb31",{month:2,day:31}],["hour24",{hour:24}],["tz9999",{tzOffsetMinutes:9999}]]){
  let threw=false; try{validateChartInput({...base,...patch})}catch{threw=true} check("validate "+n,threw);
}
check("validate ok",(()=>{try{validateChartInput(base);return true}catch{return false}})());
// 2 DST classification
check("NY gap nonexistent",classifyLocalTime("America/New_York",2024,3,10,2,30).kind==="nonexistent");
check("NY fallback ambiguous",classifyLocalTime("America/New_York",2024,11,3,1,30).kind==="ambiguous");
check("Apia skipped day",classifyLocalTime("Pacific/Apia",2011,12,30,12,0).kind==="nonexistent");
check("normal",classifyLocalTime("Asia/Kolkata",2024,1,1,12,0).kind==="normal");
const engine=await createKundliEngine();
// 7 revjul parity pre-1582
let parity=true; for(const y of [1200,1400,1500,1582,1700,2024,2399]){const jd=engine.swe.julday(y,6,15,12);const a=revjulCalc(jd),b=engine.swe.revjul(jd,1); if(a.year!==b.year||a.month!==b.month||a.day!==b.day)parity=false;}
check("revjulCalc parity incl pre-1582",parity);
// 3 true node speed sign (scan a year for direct true node)
let direct=null; for(let m=1;m<=12&&!direct;m++){const c=engine.computeChart({...base,year:2025,month:m,day:15,nodeType:"true"});const r=c.grahas.find(g=>g.name==="Rahu"); if(r.speed>0)direct=c;}
if(direct){const r=direct.grahas.find(g=>g.name==="Rahu"),k=direct.grahas.find(g=>g.name==="Ketu");check("true node direct not labelled retro",r.retrograde===false&&k.retrograde===false);}
else { // at minimum retro flag must equal speed sign on sampled charts
  let ok=true; for(let m=1;m<=12;m++){const c=engine.computeChart({...base,year:2025,month:m,day:15,nodeType:"true"});const r=c.grahas.find(g=>g.name==="Rahu"); if(r.retrograde!==(r.speed<0))ok=false;}
  check("true node retro=speed sign",ok);
}
// 4 polar daily
const polar=dailyPanchanga(engine,{lat:78.22,lon:15.63,tzOffsetMinutes:60},2026,12,25);
check("polar rahu kaal undefined",polar.rahuKaalValid===false&&!/00:00/.test(polar.rahuKaal),polar.rahuKaal);
const fair=dailyPanchanga(engine,{lat:64.84,lon:-147.72,tzOffsetMinutes:-540},2026,6,21);
check("fairbanks rahu kaal not reversed",fair.rahuKaalValid===false||fair.rahuKaalEnd>fair.rahuKaalStart,fair.rahuKaal);
// 5/11 KP seconds, node, polar warning
const kp1=computeKP(engine,{...base,second:0}),kp2=computeKP(engine,{...base,second:59});
check("KP includes seconds",Math.abs(kp1.cusps[0].abs-kp2.cusps[0].abs)>1e-6);
check("KP node disclosed",/Mean node/.test(kp1.nodeConvention));
check("KP polar warning",!!computeKP(engine,{...base,lat:78}).polarWarning);
// 6/8/9/10 copy
const idx=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const app=fs.readFileSync(new URL("../js/app.js",import.meta.url),"utf8");
check("range copy honest",!/births from 1200 to 2399 are computed/.test(idx+app)&&/UTC moment/.test(idx));
check("KP not classical",!/classical KP/.test(idx)&&/20th-century/.test(app));
check("astrocartography modern label",/astrocartography is a 20th-century/.test(idx));
check("harmonics not identical",/not identical with, varga/.test(idx));
check("tz rounding noted",/minute-rounded/.test(app));
console.log(fail?`\n${fail} FAILURES`:"\nALL PASS"); process.exit(fail?1:0);
