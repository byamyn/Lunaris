(()=>{"use strict";
const {character,icon}=window.LunarisConfig;
const MIN_PLAYERS=6,MAX_PLAYERS=18;
const notice=(esc,text)=>text?'<p class="notice" role="alert">'+esc(text)+'</p>':"";
const options=(values,current,label)=>values.map(v=>`<option value="${v}"${v==current?" selected":""}>${label?label(v):v}</option>`).join("");

function renderCreate({err,cfg,esc}){
 const counts=Array.from({length:MAX_PLAYERS-MIN_PLAYERS+1},(_,i)=>MIN_PLAYERS+i);
 return `<section class="screen screen--hub">
  <header class="page-head"><span class="kicker">ROOM CONFIGURATION</span><h1>تجهيز الغرفة</h1><p>اضبط قواعد جلستك قبل دعوة اللاعبين</p></header>
  ${notice(esc,err)}
  <section class="panel">
   <div class="panel__head"><h2><span class="panel__index">01</span>اللاعبون</h2></div>
   <div class="field"><label for="cn">عدد اللاعبين</label><select id="cn" class="select">${options(counts,cfg.n)}</select><small>من ${MIN_PLAYERS} إلى ${MAX_PLAYERS} لاعباً</small></div>
   <label class="switch" for="cf"><input id="cf" type="checkbox"${cfg.fill?" checked":""}><span class="switch__track" aria-hidden="true"></span><span class="switch__text"><b>إكمال المقاعد بالبوتات</b><small>تُضاف البوتات عند بدء المباراة إن لم يكتمل العدد</small></span></label>
  </section>
  <section class="panel">
   <div class="panel__head"><h2><span class="panel__index">02</span>إيقاع المباراة</h2></div>
   <div class="field-row">
    <div class="field"><label for="cd">مدة النقاش</label><select id="cd" class="select">${options([60,120,180],cfg.d,x=>x+" ثانية")}</select></div>
    <div class="field"><label for="cv">مدة التصويت</label><select id="cv" class="select">${options([30,45,60],cfg.v,x=>x+" ثانية")}</select></div>
   </div>
  </section>
  <section class="panel">
   <div class="panel__head"><h2><span class="panel__index">03</span>الخصوصية</h2></div>
   <div class="field-row">
    <div class="field"><label for="cp">نتائج التصويت</label><select id="cp" class="select">${options([0,1],cfg.pv,x=>x?"علني":"سري")}</select></div>
    <div class="field"><label for="cb">ظهور الغرفة</label><select id="cb" class="select">${options([0,1],cfg.pub,x=>x?"عامة":"خاصة")}</select></div>
   </div>
  </section>
  <button class="btn btn--primary btn--lg" type="button" data-a="mk2">إنشاء الغرفة</button>
  <button class="link" type="button" data-a="back">رجوع</button>
 </section>`;
}

function renderWait({err,ROST,cfg,code,HOST,ME,esc,gameStarted=false}){
 const count=ROST.length,missing=Math.max(0,MIN_PLAYERS-count),canStart=cfg.fill||count>=MIN_PLAYERS;
 const players=ROST.map((member,index)=>{
  const host=index===0,me=member.id===ME;
  return `<li class="player-row${me?" is-me":""}">
   <span class="player-row__avatar">${character.markup(member.characterKey,"char--head")}</span>
   <span class="player-row__name"><b>${esc(member.name)}</b><small>${host?"منشئ الغرفة":me?"أنت":"لاعب"}</small></span>
   <span class="player-row__state"><i aria-hidden="true"></i>متصل</span>
  </li>`;
 }).join("");
 const startLabel=gameStarted?"دخول المباراة":canStart?"ابدأ المباراة":`بانتظار ${missing} ${missing===1?"لاعب":"لاعبين"} آخرين`;
 const action=gameStarted||HOST
  ?`<button class="btn btn--primary btn--lg" type="button" data-a="forest-start" ${!gameStarted&&!canStart?"disabled":""}>${startLabel}</button>`
  :'<p class="empty-note">بانتظار بدء المضيف للمباراة…</p>';
 return `<section class="screen screen--hub">
  <header class="page-head"><span class="kicker">MULTIPLAYER LOBBY</span><h1>غرفة الانتظار</h1><p>${HOST?"شارك الرمز مع أصدقائك ثم ابدأ حين يكتمل العدد":"انتظر حتى يبدأ المضيف المباراة"}</p></header>
  ${notice(esc,err)}
  ${code?`<section class="panel code-panel">
   <small>رمز الدعوة</small>
   <b class="code-panel__code" dir="ltr">${esc(code.toUpperCase())}</b>
   <div class="code-panel__actions"><button class="btn" type="button" data-a="copy">${icon("copy")}نسخ</button><button class="btn" type="button" data-a="share">${icon("share")}مشاركة</button></div>
  </section>`:""}
  <section class="panel">
   <div class="panel__head"><h2><span class="panel__index">01</span>اللاعبون</h2><span class="tag">${icon("users")}<bdi dir="ltr">${count} / ${cfg.n}</bdi></span></div>
   <ul class="player-list">${players||'<li class="empty-note">بانتظار انضمام اللاعبين…</li>'}</ul>
   ${cfg.fill&&count<cfg.n?`<p class="hint">ستُملأ ${cfg.n-count} مقاعد شاغرة ببوتات عند بدء المباراة.</p>`:""}
  </section>
  <section class="panel">
   <div class="panel__head"><h2><span class="panel__index">02</span>قواعد الجلسة</h2></div>
   <div class="rule-grid">
    <div class="rule"><small>النقاش</small><b>${cfg.d} ث</b></div>
    <div class="rule"><small>التصويت</small><b>${cfg.v} ث</b></div>
    <div class="rule"><small>النتائج</small><b>${cfg.pv?"علنية":"سرية"}</b></div>
   </div>
  </section>
  ${action}
  <button class="link" type="button" data-a="exit">مغادرة الغرفة</button>
 </section>`;
}
window.LunarisRoomsPage=Object.freeze({renderCreate,renderWait});
})();
