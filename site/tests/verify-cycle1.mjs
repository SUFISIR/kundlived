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

// Stage2 UX
{
 const idx2=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
 const app2=fs.readFileSync(new URL("../js/app.js",import.meta.url),"utf8");
 const deep=fs.readFileSync(new URL("../js/deep-panels.js",import.meta.url),"utf8");
 const guide=fs.readFileSync(new URL("../guides/accuracy.html",import.meta.url),"utf8");
 const tmpl=fs.readFileSync(new URL("../../tools/gen-pages/template.mjs",import.meta.url),"utf8");
 check("guide dark accent",guide.includes("--accent:#E45A64")); // 2035 Dark Cosmic crimson (Phase C)
 check("guide skip+main",guide.includes("skip-link")&&guide.includes('<main id="main">'));
 check("template skip+main",tmpl.includes("skip-link")&&tmpl.includes('<main id="main">'));
 check("combobox keyboard",app2.includes("aria-activedescendant")&&app2.includes("ArrowDown"));
 check("tabs roving",app2.includes("b.tabIndex")&&app2.includes('role","tabpanel"'));
 check("focus trap",app2.includes('e.key === "Tab"'));
 check("labels nameSearch/wCode",idx2.includes('for="nameSearch"')&&fs.readFileSync(new URL("../widget/index.html",import.meta.url),"utf8").includes('for="wCode"'));
 check("deep collapsible+index+scope",deep.includes("<details")&&deep.includes("deep-index")&&deep.includes('scope="col"'));
 check("deep transit missing visible",deep.includes("never silently omitted"));
 check("vastu lang",deep.includes("VASTU_L")&&!deep.includes("Pehle kamron"));
 check("deep disclosure hi",deep.includes("विस्तृत विवरण अभी अंग्रेज़ी"));
}

// Stage3 SEO/perf (generator/template/index sources; generated output checked post-regen in verify-seo)
{
 const gen=fs.readFileSync(new URL("../../tools/gen-pages/generate.mjs",import.meta.url),"utf8");
 const idx3=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
 const hdr=fs.readFileSync(new URL("../_headers",import.meta.url),"utf8");
 const sw=fs.readFileSync(new URL("../sw.js",import.meta.url),"utf8");
 check("no wasm prefetch",!idx3.includes('rel="prefetch"'));
 // EN+HI spec (2026-12-28): Marathi/Tamil removed, Hindi kept.
 check("hreflang cluster home en/hi only",idx3.includes('hreflang="en"')&&idx3.includes('hreflang="hi"')&&!idx3.includes('hreflang="mr"')&&!idx3.includes('hreflang="ta"'));
 check("no mr/ta routes generated",!gen.includes('path: "/mr/"')&&!gen.includes('path: "/ta/"')&&!gen.includes('hreflang:"ta"'));
 check("lang CTA hi only",gen.includes("/?lang=hi")&&!gen.includes("/?lang=mr")&&!gen.includes("/?lang=ta"));
 check("daily archive links+image",gen.includes("Daily archive (past 29 days)")&&gen.includes("no image card is kept"));
 check("tithi title paksha",gen.includes("${info.paksha} ${info.name} Tithi"));
 check("hindi meta desc",gen.includes("किसी भी स्थान व तिथि का पंचांग"));
 check("sitemap lastmod families",gen.includes("DATED_FAMS"));
 check("cache swr + theme rule",hdr.includes("stale-while-revalidate")&&hdr.includes("/kundlived-theme.css"));
 check("sw precache deep",sw.includes("deep-panels.js")&&sw.includes("phase2b.js"));
 check("phase2b lazy",!fs.readFileSync(new URL("../js/app.js",import.meta.url),"utf8").includes('from "./phase2b.js"'));
}

// Stage4 privacy/security
{
 const gen=fs.readFileSync(new URL("../../tools/gen-pages/generate.mjs",import.meta.url),"utf8");
 const consent=fs.readFileSync(new URL("../js/analytics-consent.js",import.meta.url),"utf8");
 const hdr=fs.readFileSync(new URL("../_headers",import.meta.url),"utf8");
 const app4=fs.readFileSync(new URL("../js/app.js",import.meta.url),"utf8");
 check("open-meteo disclosed",gen.includes("Open-Meteo geocoding API")&&fs.readFileSync(new URL("../index.html",import.meta.url),"utf8").includes("Open-Meteo geocoding"));
 check("share-link not autosaved",app4.includes("__kvFromShareLink) return"));
 check("ad consent denied",consent.includes('ad_storage:"denied"')&&consent.includes('ad_personalization:"denied"'));
 check("privacy opt-in withdraw CF homepage",gen.includes("opt-in")&&gen.includes("Cookie settings")&&gen.includes("homepage only"));
 check("no-tracking softened",!gen.includes("carries no tracking"));
 check("HSTS + widget detach",hdr.includes("Strict-Transport-Security")&&hdr.includes("! X-Frame-Options"));
 check("attribution footer",fs.readFileSync(new URL("../../tools/gen-pages/template.mjs",import.meta.url),"utf8").includes("GeoNames"));
 check("gitignore env",fs.readFileSync(new URL("../../.gitignore",import.meta.url),"utf8").includes(".env"));
 check("api lockfile",fs.existsSync(new URL("../../api/requirements.lock",import.meta.url)));
 check("cors localhost dev only",fs.readFileSync(new URL("../../api/main.py",import.meta.url),"utf8").includes("KV_API_DEV"));
}

// Stage5 i18n/CI
{
 const app5=fs.readFileSync(new URL("../js/app.js",import.meta.url),"utf8");
 check("fmtDate localized",app5.includes("MONTHS_BY_LANG[lang]||MONTHS"));
 check("placeholder/aria i18n",app5.includes("Suggested cities")&&app5.includes("अपना जन्म स्थान"));
 const suites=fs.readFileSync(new URL("./suites.txt",import.meta.url),"utf8").trim().split("\n");
 check("suites single source 45",suites.length===45&&suites.includes("verify-cycle1")&&suites.includes("verify-consent"));
 for(const w of ["verify","generate-pages"]){const y=fs.readFileSync(new URL(`../../.github/workflows/${w}.yml`,import.meta.url),"utf8");check(w+" uses suites.txt",y.includes("cat tests/suites.txt"));}
 check("dead workflow removed",!fs.existsSync(new URL("../../.github/workflows/regenerate-audit-pages.yml",import.meta.url)));
 const lh=fs.readFileSync(new URL("../../.github/workflows/lighthouse.yml",import.meta.url),"utf8");
 check("lighthouse pinned+gated",lh.includes("lighthouse@12.2.1")&&lh.includes("performance budget"));
}
console.log(fail?`\n${fail} FAILURES`:"\nALL PASS"); process.exit(fail?1:0);
