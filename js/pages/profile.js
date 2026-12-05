(()=>{"use strict";
const {character,icon}=window.LunarisConfig;
const readJson=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||"")??fallback}catch{return fallback}};
const pad=n=>String(n).padStart(2,"0");

function renderProfile({esc,ROLE,myName,profileAvatar,profileCover,err}){
 const history=readJson("lg_hist",[]),stats=readJson("lg_stats",{});
 const played=Number(stats.p)||0,won=Number(stats.w)||0,rate=played?Math.round(won*100/played):0;
 const level=Math.floor(played/3)+1,xp=played%3;
 const recent=history.slice(0,3).map(x=>{
  const d=new Date(x.t);
  return `<li class="match-row"><span class="match-row__date">${d.getFullYear()}/${pad(d.getMonth()+1)}/${pad(d.getDate())}</span><b>${esc(ROLE[x.r]||"—")}</b><span class="tag ${x.w?"tag--ok":"tag--bad"}">${x.w?"فوز":"خسارة"}</span></li>`;
 }).join("");
 const initial=esc((myName||"ل").trim().slice(0,1));
 return `<section class="screen screen--profile">
  <header class="page-head page-head--row">
   <button class="btn btn--icon" type="button" data-a="back" aria-label="رجوع">${icon("back")}</button>
   <div><span class="kicker">PLAYER PROFILE</span><h1>ملف اللاعب</h1></div>
  </header>
  ${err?`<p class="notice" role="status">${esc(err)}</p>`:""}
  <article class="panel profile-card">
   <div class="profile-banner">${profileCover?`<img src="${esc(profileCover)}" alt="" aria-hidden="true">`:""}</div>
   <div class="profile-identity">
    <span class="hud__avatar hud__avatar--lg">${profileAvatar?`<img src="${esc(profileAvatar)}" alt="">`:initial}</span>
    <div class="profile-name">
     <label for="pn">اسم اللاعب</label>
     <div class="name-edit">
      <input id="pn" class="input" type="text" inputmode="text" enterkeyhint="done" autocapitalize="off" spellcheck="false" maxlength="14" value="${esc(myName)}" autocomplete="off">
      <button class="btn btn--primary" type="button" data-a="psave" disabled>حفظ</button>
     </div>
    </div>
   </div>
   <div class="level">
    <div class="level__meta"><span>المستوى ${level}</span><bdi dir="ltr">${xp} / 3 XP</bdi></div>
    <div class="level__track" role="progressbar" aria-label="خبرة المستوى" aria-valuemin="0" aria-valuemax="3" aria-valuenow="${xp}"><i style="width:${Math.round(xp/3*100)}%"></i></div>
   </div>
  </article>
  <section class="panel showcase" aria-label="شخصية اللاعب">
   <span class="showcase__platform"></span>
   ${character.markup(character.equipped(),"profile-char",true)}
   <small class="showcase__hint">اسحب لتدوير الشخصية</small>
  </section>
  <section class="stats" aria-label="إحصائيات اللاعب">
   <div class="stat"><span>المباريات</span><b>${played}</b></div>
   <div class="stat"><span>الانتصارات</span><b>${won}</b></div>
   <div class="stat"><span>نسبة الفوز</span><b>${rate}<small>٪</small></b></div>
  </section>
  <section class="panel">
   <div class="panel__head"><h2>آخر المباريات</h2><span class="tag"><bdi dir="ltr">${Math.min(history.length,3)} / ${history.length}</bdi></span></div>
   ${history.length?`<ul class="match-list">${recent}</ul>`:'<p class="empty-note">لا توجد مباريات مسجلة بعد.</p>'}
   <button class="btn" type="button" data-a="hist">سجل المباريات الكامل</button>
  </section>
 </section>`;
}
window.LunarisProfilePage=Object.freeze({render:renderProfile});
})();
