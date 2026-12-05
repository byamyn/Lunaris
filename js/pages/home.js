(()=>{"use strict";
const {character,icon}=window.LunarisConfig;
const notice=(esc,text)=>text?'<p class="notice" role="status">'+esc(text)+'</p>':"";
const levelOf=stats=>Math.floor((Number(stats?.p)||0)/3)+1;

function renderLobby({sv,esc,profileAvatar,profileCover,myName,err}){
 const level=levelOf(sv());
 const initial=esc((myName||"ل").trim().slice(0,1));
 return `<section class="screen screen--lobby">
  <header class="lobby-top">
   <button class="hud" type="button" data-a="prof" aria-label="فتح الملف الشخصي">
    ${profileCover?`<img class="hud__cover" src="${esc(profileCover)}" alt="" aria-hidden="true">`:""}
    <span class="hud__avatar">${profileAvatar?`<img src="${esc(profileAvatar)}" alt="">`:initial}</span>
    <span class="hud__text"><b>${esc(myName)}</b><small>المستوى ${level}</small></span>
   </button>
  </header>
  <div class="lobby-brand" aria-label="Lunaris"><span>LUNARIS</span><small>THE NIGHT IS WATCHING</small></div>
  <div class="lobby-stage">${character.markup(character.equipped(),"lobby-char",true)}</div>
  ${err?`<p class="lobby-feedback" role="status">${esc(err)}</p>`:""}
  <nav class="lobby-rail" aria-label="التنقل الرئيسي">
   <button type="button" data-a="vault" aria-label="الخزنة">${icon("vault")}<span>الخزنة</span></button>
   <button type="button" data-a="events" aria-label="الأحداث">${icon("events")}<span>الأحداث</span></button>
   <button type="button" data-a="settings" aria-label="الإعدادات">${icon("settings")}<span>الإعدادات</span></button>
  </nav>
  <button class="btn btn--primary btn--xl lobby-play" type="button" data-a="play">العب الآن</button>
 </section>`;
}

function renderPublicRooms({rooms,roomsLoading,esc}){
 if(roomsLoading)return '<ul class="room-list" aria-busy="true"><li class="room-row room-row--skeleton"></li><li class="room-row room-row--skeleton"></li></ul>';
 if(!rooms.length)return '<p class="empty-note">لا توجد غرف عامة متاحة حالياً.<br><small>أنشئ غرفة وادعُ أصدقاءك برمزها.</small></p>';
 return '<ul class="room-list">'+rooms.slice(0,5).map(room=>{
  const code=String(room.c||"").replace(/[^a-z0-9]/gi,"").slice(0,4),count=Number(room.n)||0,cap=Number(room.cap)||0,full=count>=cap;
  return '<li class="room-row"><span class="room-row__host">'+icon("crown")+'<b>'+esc(String(room.h||"").slice(0,14))+'</b></span>'
   +'<span class="tag'+(full?" tag--bad":"")+'">'+icon("users")+'<bdi dir="ltr">'+count+' / '+cap+'</bdi></span>'
   +(full?'<span class="room-row__full">ممتلئة</span>':'<button class="btn btn--sm btn--primary" type="button" data-a="jr" data-t="'+code+'">انضم</button>')+'</li>';
 }).join("")+'</ul>';
}

function renderPlay({err,rooms,roomsLoading,esc}){
 return `<section class="screen screen--hub">
  <header class="page-head"><span class="kicker">LUNARIS · MULTIPLAYER</span><h1>قرية الغابة</h1><p>أنشئ غرفة أو انضم إلى لاعبين آخرين</p></header>
  ${notice(esc,err)}
  <section class="panel">
   <div class="panel__head"><h2><span class="panel__index">01</span>الغرف العامة</h2>
    <button class="btn btn--icon" type="button" data-a="refresh-rooms" aria-label="تحديث الغرف" ${roomsLoading?"disabled":""}>${icon("refresh",roomsLoading?"is-spinning":"")}</button></div>
   ${renderPublicRooms({rooms:rooms||[],roomsLoading:!!roomsLoading,esc})}
  </section>
  <section class="panel">
   <div class="panel__head"><h2><span class="panel__index">02</span>دخول غرفة</h2></div>
   <button class="btn btn--primary btn--lg" type="button" data-a="mk">${icon("plus")}إنشاء غرفة</button>
   <div class="join-row">
    <input id="join-code" class="input input--code" type="text" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="رمز الغرفة" aria-label="رمز الغرفة" dir="ltr">
    <button class="btn" type="button" data-a="join">انضمام</button>
   </div>
  </section>
  <button class="link" type="button" data-a="back">العودة إلى الردهة</button>
 </section>`;
}

function renderEvents(){
 return `<section class="screen screen--hub">
  <header class="page-head"><span class="kicker">LUNARIS · CHRONICLE</span><h1>أحداث اللعبة</h1><p>لوحة أخبار وفعاليات Lunaris</p></header>
  <section class="panel">
   <div class="panel__head"><h2>آخر المستجدات</h2></div>
   <div class="empty-state">
    <span class="empty-state__mark">${icon("events")}</span>
    <h3>لا توجد أحداث حالياً</h3>
    <p>ستظهر هنا إعلانات اللعبة والفعاليات القادمة.</p>
   </div>
  </section>
  <button class="link" type="button" data-a="back">العودة إلى الردهة</button>
 </section>`;
}

function renderHistory({history,ROLE,esc}){
 const rows=history.map(x=>`<li class="match-row"><span class="match-row__date">${new Date(x.t).toLocaleDateString("ar")}</span><b>${esc(ROLE[x.r]||"—")}</b><span class="tag ${x.w?"tag--ok":"tag--bad"}">${x.w?"فوز":"خسارة"}</span></li>`).join("");
 return `<section class="screen screen--hub">
  <header class="page-head"><span class="kicker">MATCH RECORD</span><h1>سجل المباريات</h1></header>
  <section class="panel">${history.length?`<ul class="match-list">${rows}</ul>`:'<p class="empty-note">لا توجد مباريات مسجلة بعد.</p>'}</section>
  <button class="link" type="button" data-a="prof">العودة إلى الملف الشخصي</button>
 </section>`;
}

window.LunarisHomePage=Object.freeze({renderLobby,renderPlay,renderHistory,renderEvents});
})();
