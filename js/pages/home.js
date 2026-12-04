function renderLobby({sv,esc,profileAvatar,profileCover,myName,err}) {
 const equippedCharacter=(()=>{try{return localStorage.getItem("lg_vault_equipped_character")||localStorage.getItem("lg_vault_preview_character")||"lunaris-original-character"}catch{return"lunaris-original-character"}})();
 const characterMarkup=equippedCharacter==="lunaris-maid-character"?'<iframe class="lobby-character lobby-character-frame" src="./assets/Lunaris_maid_transparent.html?embed=1" title="شخصية اللاعب" loading="eager" allowtransparency="true"></iframe>':'<div class="lobby-character"></div>';
 const e=err?'<p class="mute sm" style="color:var(--blood)">'+esc(err)+'</p>':"";
 const st=sv(),lv=Math.floor((st.p||0)/3)+1;
 return `<section class="hero lob">
<header class="lobby-top">
  <button class="hud" type="button" data-a="prof" aria-label="فتح الملف الشخصي">${profileCover?`<img class="hud-cover" src="${esc(profileCover)}" alt="" aria-hidden="true">`:``}<span class="pav">${profileAvatar?`<img src="${esc(profileAvatar)}" alt="" loading="lazy">`:esc((myName||"ل").trim().slice(0,1))}</span><span class="hn"><b>${esc(myName)}</b><small>المستوى ${lv}</small></span></button>
</header>
<div class="lobby-brand" aria-label="Lunaris"><span>LUNARIS</span></div>
<div class="lobby-stage" aria-hidden="true"><div class="lobby-stage-character"></div>${characterMarkup}</div>
<div class="lobby-feedback">${e}</div>
<nav class="dock lobby-rail" aria-label="التنقل الرئيسي">
  <button type="button" data-a="vault" aria-label="الخزنة"><i class="rail-icon rail-vault" aria-hidden="true"></i><span>الخزنة</span></button>
  <button type="button" data-a="events" aria-label="الأحداث" data-new="false"><i class="rail-icon rail-events" aria-hidden="true">✦</i><span>الأحداث</span></button>
  <button type="button" data-a="settings" aria-label="الإعدادات"><i class="rail-icon rail-settings" aria-hidden="true">⚙</i><span>الإعدادات</span></button>
</nav>
<button class="btn go play lobby-play" type="button" data-a="play">العب الآن</button>
</section>`;
}
function renderPublicRooms({rooms,roomsLoading,esc}) {
 const head='<div class="public-rooms-head"><strong>الغرف العامة</strong><button class="btn public-refresh" type="button" data-a="refresh-rooms" '+(roomsLoading?'disabled':'')+'>'+(roomsLoading?'جارٍ التحديث…':'↻ تحديث')+'</button></div>';
 if(roomsLoading)return head+'<p class="mute public-rooms-empty">جارٍ تحميل الغرف…</p>';
 if(!rooms.length)return head+'<p class="mute public-rooms-empty">لا توجد غرف عامة متاحة حالياً.</p>';
 const list=rooms.slice(0,5).map(r=>{const c=String(r.c||'').replace(/[^a-z0-9]/gi,'').slice(0,4),full=(+r.n)>=(+r.cap);return '<li><b>'+esc(String(r.h||'').slice(0,14))+' <span class="public-room-count">'+(Number(r.n)||0)+'/'+(Number(r.cap)||0)+'</span></b>'+(full?'<span class="tag">ممتلئة</span>':'<button class="btn public-join" type="button" data-a="jr" data-t="'+c+'">انضم</button>')+'</li>'}).join('');
 return head+'<ul class="pl public-rooms-list">'+list+'</ul>';
}
function renderPlay({e,rooms,roomsLoading,esc}) {
 return `<section class="hero play-hub">
  <header class="play-heading"><span class="play-kicker">LUNARIS · MULTIPLAYER</span><h1>اختر طريقة اللعب</h1></header>
  ${e}
  <div class="play-options play-layout">
   <div class="play-action-grid">
    <button class="play-action play-create" type="button" data-a="mk"><span class="play-action-mark" aria-hidden="true">＋</span><span class="play-action-copy"><b>إنشاء غرفة</b><small>أنشئ جلسة وادعُ أصدقاءك</small></span><span class="play-action-arrow" aria-hidden="true">←</span></button>
    <button class="play-action play-training" type="button" data-a="solo"><span class="play-action-mark" aria-hidden="true">◇</span><span class="play-action-copy"><b>التدريب</b><small>العب وتدرّب ضد البوتات</small></span><span class="play-action-arrow" aria-hidden="true">←</span></button>
   </div>
   <section class="play-join-panel" aria-labelledby="join-title">
    <div class="play-section-heading"><span class="play-section-index">01</span><h2 id="join-title">الانضمام إلى غرفة</h2></div>
    <div class="play-join-row"><input id="join-code" type="text" maxlength="4" minlength="4" inputmode="text" autocomplete="off" placeholder="رمز الغرفة" aria-label="رمز الغرفة" dir="ltr"><button class="btn go" type="button" data-a="join">انضمام</button></div>
   </section>
   <section class="public-rooms play-public-panel" aria-label="الغرف العامة">${renderPublicRooms({rooms,roomsLoading,esc})}</section>
   <button class="link play-back" type="button" data-a="back">العودة إلى الردهة</button>
  </div>
 </section>`;
}

function renderEvents() {
 return `<section class="hero events-screen">
  <header class="events-heading">
   <span class="events-kicker">LUNARIS · CHRONICLE</span>
   <h1>أحداث اللعبة</h1>
   <p>لوحة أخبار وفعاليات Lunaris</p>
  </header>
  <section class="events-feed" aria-label="آخر أحداث اللعبة">
   <div class="events-feed-head">
    <div><span class="events-section-kicker">THE BULLETIN</span><h2>آخر المستجدات</h2></div>
    <span class="events-live-mark" aria-label="التحديثات"></span>
   </div>
   <div class="events-empty">
    <div class="events-empty-mark" aria-hidden="true"><span></span><i></i></div>
    <div class="events-empty-copy">
     <h3>لا توجد أحداث حالياً</h3>
     <p>ستظهر هنا إعلانات اللعبة والفعاليات القادمة.</p>
    </div>
   </div>
  </section>
  <button class="link events-back" type="button" data-a="back">العودة إلى الردهة</button>
 </section>`;
}

function renderHistory({history,ROLE}) {
 return `<section class="hero"><div><h1>سجل المباريات</h1></div><div class="card">${history.length?`<ul class="pl">${history.map(x=>`<li><b>${new Date(x.t).toLocaleDateString("ar")} · ${ROLE[x.r]||"—"}</b><span class="tag ${x.w?"g":"w"}">${x.w?"فوز":"خسارة"}</span></li>`).join("")}</ul>`:'<p class="mute">لا مباريات بعد.</p>'}<button class="link" data-a="back">رجوع</button></div></section>`;
}
window.LunarisHomePage=Object.freeze({renderLobby,renderPlay,renderHistory,renderEvents});
