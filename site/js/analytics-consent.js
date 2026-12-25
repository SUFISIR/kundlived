/* Google Analytics is opt-in. No GA request or cookie before consent. */
(() => {
  "use strict";
  const KEY="kv-analytics-consent-v1", ID="G-YQWE1V59GM";
  const read=()=>{try{return localStorage.getItem(KEY)}catch{return null}};
  const save=v=>{try{localStorage.setItem(KEY,v)}catch{}};
  const clearCookies=()=>{
    const names=document.cookie.split(";").map(x=>x.trim().split("=")[0]).filter(n=>/^(_ga|_gid|_gat|_gac_|_gcl_)/.test(n));
    for(const n of names){document.cookie=n+"=; Max-Age=0; path=/; SameSite=Lax";document.cookie=n+"=; Max-Age=0; path=/; domain=."+location.hostname+"; SameSite=Lax";}
  };
  const load=()=>{
    window["ga-disable-"+ID]=false;
    if(window.__kvGaLoaded){if(window.gtag)window.gtag("consent","update",{analytics_storage:"granted",ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied"});return;}
    window.__kvGaLoaded=true;
    window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer.push(arguments)};
    window.gtag("consent","default",{analytics_storage:"granted",ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied"});
    window.gtag("js",new Date());window.gtag("config",ID,{anonymize_ip:true});
    const s=document.createElement("script");s.async=true;s.src="https://www.googletagmanager.com/gtag/js?id="+ID;document.head.appendChild(s);
  };
  const style=document.createElement("style");
  style.textContent="#kv-cookie-banner{position:fixed;z-index:99999;left:16px;right:16px;bottom:16px;max-width:760px;margin:auto;padding:18px 20px;background:#fffdf7;color:#241b17;border:1px solid #d8c9ad;border-radius:16px;box-shadow:0 12px 40px #160d0d38;font:500 14px/1.55 system-ui,sans-serif}#kv-cookie-banner[hidden],#kv-cookie-settings[hidden]{display:none}#kv-cookie-banner p{margin:0 0 12px}#kv-cookie-banner a{color:#8c1616;text-decoration:underline}.kv-cookie-actions{display:flex;gap:9px;flex-wrap:wrap}#kv-cookie-banner button,#kv-cookie-settings{min-height:40px;padding:8px 14px;border-radius:9px;border:1px solid #8c1616;font:700 13px system-ui,sans-serif;cursor:pointer}#kv-cookie-accept{background:#8c1616;color:#fff}#kv-cookie-reject,#kv-cookie-settings{background:#fff;color:#741414}#kv-cookie-settings{position:fixed;z-index:9998;right:12px;bottom:12px;min-height:34px;padding:6px 10px;font-size:12px;box-shadow:0 2px 12px #0002}#kv-cookie-banner button:focus-visible,#kv-cookie-settings:focus-visible{outline:3px solid #c68b17;outline-offset:3px}@media(prefers-color-scheme:dark){#kv-cookie-banner{background:#171421;color:#f5f0e8;border-color:#494052}#kv-cookie-banner a{color:#ff9b91}#kv-cookie-reject,#kv-cookie-settings{background:#241e2d;color:#fff;border-color:#c76b65}}";
  document.head.appendChild(style);
  const banner=document.createElement("section");banner.id="kv-cookie-banner";banner.setAttribute("role","dialog");banner.setAttribute("aria-labelledby","kv-cookie-title");banner.hidden=true;
  banner.innerHTML='<p id="kv-cookie-title"><strong>Privacy choices</strong></p><p>Google Analytics uses cookies to measure visits. It stays off unless you allow it. Birth details are not sent to Google Analytics. Read our <a href="/privacy/">privacy notice</a>. You can change this choice at any time.</p><div class="kv-cookie-actions"><button type="button" id="kv-cookie-accept">Allow analytics</button><button type="button" id="kv-cookie-reject">Reject analytics</button></div>';
  document.body.appendChild(banner);
  const settings=document.createElement("button");settings.id="kv-cookie-settings";settings.type="button";settings.textContent="Cookie settings";settings.setAttribute("aria-label","Change cookie and analytics settings");document.body.appendChild(settings);
  const show=()=>{banner.hidden=false;settings.hidden=true},hide=()=>{banner.hidden=true;settings.hidden=false};
  const choose=v=>{save(v);if(v==="accepted")load();else{window["ga-disable-"+ID]=true;if(window.gtag)window.gtag("consent","update",{analytics_storage:"denied",ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied"});clearCookies()}hide()};
  document.getElementById("kv-cookie-accept").addEventListener("click",()=>choose("accepted"));
  document.getElementById("kv-cookie-reject").addEventListener("click",()=>choose("rejected"));
  settings.addEventListener("click",show);
  const choice=read();if(choice==="accepted")load();else if(choice==="rejected")clearCookies();else show();
})();