function renderCreate({e,cfg}) {
 const o=(arr,cur,f)=>arr.map(x=>`<option value="${x}"${x==cur?" selected":""}>${f?f(x):x}</option>`).join("");
 return `<section class="hero"><div class="card">${e}
<label for="cn">عدد اللاعبين (٦ إلى ١٨)</label><select id="cn">${o([6,7,8,9,10,11,12,13,14,15,16,17,18],cfg.n)}</select>
<label for="cd">مدة النقاش</label><select id="cd">${o([60,120,180],cfg.d,x=>x+" ثانية")}</select>
<label for="cv">مدة التصويت</label><select id="cv">${o([30,45,60],cfg.v,x=>x+" ثانية")}</select>
<label for="cp">نوع التصويت</label><select id="cp">${o([0,1],cfg.pv,x=>x?"علني":"سري")}</select>
<label for="cf">إكمال النقص بالبوتات</label><select id="cf">${o([1,0],cfg.fill,x=>x?"نعم":"لا، لاعبون حقيقيون فقط")}</select>
<label for="cb">ظهور الغرفة</label><select id="cb">${o([0,1],cfg.pub,x=>x?"عامة (تظهر في اختيار غرفة)":"خاصة (بالرمز فقط)")}</select>
<button class="btn go" data-a="mk2">إنشاء الغرفة</button><button class="link" data-a="back">رجوع</button></div></section>`;
}
function renderWait({e,ROST,cfg,remote,code,HOST,ME,esc}) {
 const n=ROST.length,tot=cfg.fill?Math.max(cfg.n,n):n,okk=tot>=6&&tot<=18;
 return `<section class="hero"><div><h1>غرفة الانتظار</h1>${remote?`<p>رمز الغرفة: <b style="letter-spacing:4px;direction:ltr;display:inline-block">${esc(code.toUpperCase())}</b></p>`:"<p>تدرّب ضد البوتات</p>"}</div>
<div class="card">${e}<h3>اللاعبون (${n})</h3><ul class="pl">${ROST.map((r,i)=>`<li><b>${esc(r.name)}</b><span class="tag ${i?"":"g"}">${i?(r.id===ME?"أنت · جاهز":"🟢 متصل · جاهز"):"👑 المضيف"}</span></li>`).join("")}</ul>
<p class="mute sm">النقاش ${cfg.d} ث · التصويت ${cfg.v} ث · ${cfg.pv?"علني":"سري"} · ${cfg.rr?"تُكشف هوية الخارج":"هوية الخارج مخفية"}${cfg.fill?" · يكمّل البوتات حتى "+tot:""}</p>
${HOST?`<button class="btn go" data-a="go" ${okk?"":"disabled"}>ابدأ المباراة</button>${okk?"":'<p class="mute sm">يلزم ٦ لاعبين على الأقل (أو فعّل البوتات).</p>'}`:'<p class="mute">بانتظار المضيف ليبدأ المباراة…</p>'}${remote?'<div class="row"><button class="btn" data-a="copy">نسخ الرمز</button><button class="btn" data-a="share">مشاركة</button></div>':""}<button class="link" data-a="exit">خروج</button></div></section>`;
}
window.LunarisRoomsPage=Object.freeze({renderCreate,renderWait});
