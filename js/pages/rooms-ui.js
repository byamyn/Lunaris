function renderCreate({e,cfg}) {
 const o=(arr,cur,f)=>arr.map(x=>`<option value="${x}"${x==cur?" selected":""}>${f?f(x):x}</option>`).join("");
 return `<section class="hero create-hub">
  <header class="create-heading"><span class="create-kicker">ROOM CONFIGURATION</span><h1>تجهيز الغرفة</h1><p>اضبط قواعد جلستك قبل دعوة اللاعبين</p></header>
  <div class="card create-card">${e}
   <section class="create-group">
    <div class="create-group-title"><span>01</span><h2>إعدادات اللاعبين</h2></div>
    <div class="create-fields">
     <div class="create-field"><label for="cn">عدد اللاعبين</label><select id="cn">${o([6,7,8,9,10,11,12,13,14,15,16,17,18],cfg.n)}</select><small>من ٦ إلى ١٨ لاعباً</small></div>
     <div class="create-field create-bot-option"><label for="cf">ملء المقاعد</label><label class="create-toggle"><input id="cf" type="checkbox"${cfg.fill?" checked":""}><span>إكمال المقاعد المتبقية بالبوتات</span></label><small>تُضاف البوتات تلقائياً عند بدء المباراة إذا لم يكتمل عدد اللاعبين الحقيقيين</small></div>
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
function renderWait({e,ROST,cfg,remote,code,HOST,ME,esc,gameStarted=false}) {
 const n=ROST.length,tot=cfg.fill?Math.max(cfg.n,n):n,okk=tot>=6&&tot<=18;
 const characterMarkup=(key)=>key==="lunaris-maid-character"?'<iframe class="wait-character wait-character-frame" src="./assets/Lunaris_maid_transparent.html?embed=1" title="شخصية اللاعب" loading="lazy" scrolling="no" tabindex="-1"></iframe>':'<img class="wait-character" src="./assets/lunaris-lobby-character.webp" alt="" loading="lazy">';
 const players=ROST.map((r,i)=>`<li class="wait-player"><span class="wait-player-avatar">${characterMarkup(r.characterKey||"lunaris-original-character")}</span><span class="wait-player-name"><b>${esc(r.name)}</b><small>${i===0?"منشئ الغرفة":r.id===ME?"أنت":"لاعب"}</small></span><span class="wait-player-state ${i===0?"is-host":""}">${r.id===ME?(i===0?"أنت · المضيف · متصل":"أنت · متصل"):i===0?"المضيف · متصل":"متصل"}</span></li>`).join("");
 return `<section class="hero wait-hub">
  <header class="wait-heading"><span class="wait-kicker">${remote?"MULTIPLAYER LOBBY":"PRACTICE SESSION"}</span><h1>غرفة الانتظار</h1><p>${remote?"الغرفة جاهزة لاستقبال اللاعبين":"جلسة تدريب محلية"}</p></header>
  ${e}
  ${remote?`<section class="wait-code-panel"><div><small>رمز الدعوة</small><b class="wait-room-code" dir="ltr">${esc(code.toUpperCase())}</b></div><div class="wait-code-actions"><button class="btn" type="button" data-a="copy">نسخ</button><button class="btn" type="button" data-a="share">مشاركة</button></div></section>`:""}
  <section class="card wait-roster-card">
   <div class="wait-roster-heading"><div><span class="wait-section-index">01</span><h2>اللاعبون</h2></div><span class="wait-count">${n} / ${cfg.n}${cfg.fill&&n<cfg.n?` <small class="wait-bot-count">+ ${cfg.n-n} بوت عند البدء</small>`:""}</span></div>
   <ul class="wait-player-list">${players||'<li class="wait-empty">بانتظار انضمام اللاعبين…</li>'}</ul>
   ${cfg.fill?`<p class="wait-fill-note">عند بدء المباراة ستُملأ المقاعد الشاغرة ببوتات تلقائياً حتى ${cfg.n} لاعباً</p>`:""}
  </section>
  <section class="wait-rules-panel">
   <div class="wait-section-heading"><span class="wait-section-index">02</span><h2>قواعد الجلسة</h2></div>
   <div class="wait-rule-grid">
    <div class="wait-rule"><small>النقاش</small><b>${cfg.d} ثانية</b></div>
    <div class="wait-rule"><small>التصويت</small><b>${cfg.v} ثانية</b></div>
    <div class="wait-rule"><small>النتائج</small><b>${cfg.pv?"علنية":"سرية"}</b></div>
    <div class="wait-rule"><small>هوية الخارج</small><b>${cfg.rr?"تُكشف":"مخفية"}</b></div>
   </div>
  </section>
  <footer class="wait-footer">
   ${gameStarted?`<button class="btn wait-start" type="button" data-a="forest-start">دخول المباراة</button>`:HOST?`<button class="btn wait-start" type="button" data-a="forest-start" ${(cfg.fill?n<1:n<6)?"disabled":""}>${(cfg.fill?n<1:n<6)?(cfg.fill?"بانتظار المضيف":"بانتظار 6 لاعبين"):"ابدأ المباراة"}</button>`:'<p class="wait-host-note">بانتظار بدء المضيف للمباراة.</p>'}
   <button class="link wait-exit" type="button" data-a="exit">مغادرة الغرفة</button>
  </footer>
 </section>`;
}
window.LunarisRoomsPage=Object.freeze({renderCreate,renderWait});
