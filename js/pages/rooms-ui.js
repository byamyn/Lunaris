function renderCreate({e,cfg}) {
 const o=(arr,cur,f)=>arr.map(x=>`<option value="${x}"${x==cur?" selected":""}>${f?f(x):x}</option>`).join("");
 return `<section class="hero create-hub">
  <header class="create-heading"><span class="create-kicker">ROOM CONFIGURATION</span><h1>تجهيز الغرفة</h1><p>اضبط قواعد جلستك قبل دعوة اللاعبين</p></header>
  <div class="card create-card">${e}
   <section class="create-group">
    <div class="create-group-title"><span>01</span><h2>إعدادات اللاعبين</h2></div>
    <div class="create-fields">
     <div class="create-field"><label for="cn">عدد اللاعبين</label><select id="cn">${o([6,7,8,9,10,11,12,13,14,15,16,17,18],cfg.n)}</select><small>من ٦ إلى ١٨ لاعباً</small></div>
     <div class="create-field"><label for="cf">إكمال المقاعد</label><select id="cf">${o([1,0],cfg.fill,x=>x?"نعم، بالبوتات":"لا، لاعبون حقيقيون فقط")}</select><small>املأ المقاعد غير المكتملة تلقائياً</small></div>
    </div>
   </section>
   <section class="create-group">
    <div class="create-group-title"><span>02</span><h2>إيقاع المباراة</h2></div>
    <div class="create-fields">
     <div class="create-field"><label for="cd">مدة النقاش</label><select id="cd">${o([60,120,180],cfg.d,x=>x+" ثانية")}</select></div>
     <div class="create-field"><label for="cv">مدة التصويت</label><select id="cv">${o([30,45,60],cfg.v,x=>x+" ثانية")}</select></div>
    </div>
   </section>
   <section class="create-group">
    <div class="create-group-title"><span>03</span><h2>خصوصية التصويت والغرفة</h2></div>
    <div class="create-fields">
     <div class="create-field"><label for="cp">نتائج التصويت</label><select id="cp">${o([0,1],cfg.pv,x=>x?"علني":"سري")}</select></div>
     <div class="create-field"><label for="cb">ظهور الغرفة</label><select id="cb">${o([0,1],cfg.pub,x=>x?"عامة":"خاصة · بالرمز فقط")}</select></div>
    </div>
   </section>
   <div class="create-actions"><button class="btn go" type="button" data-a="mk2">إنشاء الغرفة</button><button class="link" type="button" data-a="back">رجوع</button></div>
  </div>
 </section>`;
}
function renderWait({e,ROST,cfg,remote,code,HOST,ME,esc}) {
 const n=ROST.length,tot=cfg.fill?Math.max(cfg.n,n):n,okk=tot>=6&&tot<=18;
 return `<section class="hero"><div><h1>غرفة الانتظار</h1>${remote?`<p>رمز الغرفة: <b style="letter-spacing:4px;direction:ltr;display:inline-block">${esc(code.toUpperCase())}</b></p>`:"<p>تدرّب ضد البوتات</p>"}</div>
<div class="card">${e}<h3>اللاعبون (${n})</h3><ul class="pl">${ROST.map((r,i)=>`<li><b>${esc(r.name)}</b><span class="tag ${i?"":"g"}">${i?(r.id===ME?"أنت · جاهز":"🟢 متصل · جاهز"):"👑 المضيف"}</span></li>`).join("")}</ul>
<p class="mute sm">النقاش ${cfg.d} ث · التصويت ${cfg.v} ث · ${cfg.pv?"علني":"سري"} · ${cfg.rr?"تُكشف هوية الخارج":"هوية الخارج مخفية"}${cfg.fill?" · يكمّل البوتات حتى "+tot:""}</p>
${HOST?`<button class="btn go" data-a="go" ${okk?"":"disabled"}>ابدأ المباراة</button>${okk?"":'<p class="mute sm">يلزم ٦ لاعبين على الأقل (أو فعّل البوتات).</p>'}`:'<p class="mute">بانتظار المضيف ليبدأ المباراة…</p>'}${remote?'<div class="row"><button class="btn" data-a="copy">نسخ الرمز</button><button class="btn" data-a="share">مشاركة</button></div>':""}<button class="link" data-a="exit">خروج</button></div></section>`;
}
window.LunarisRoomsPage=Object.freeze({renderCreate,renderWait});
