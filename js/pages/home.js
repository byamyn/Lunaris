function renderLobby({sv,esc,profileAvatar,myName,err}) {
 const e=err?`<p class="mute sm" style="color:var(--blood)">${esc(err)}</p>`:"";
 const st=sv(),lv=Math.floor((st.p||0)/3)+1,xp=((st.p||0)%3)/3*100;
 return `<section class="hero lob">
<header class="lobby-top">
  <button class="hud" type="button" data-a="prof" aria-label="فتح الملف الشخصي"><span class="pav">${profileAvatar?`<img src="${esc(profileAvatar)}" alt="" loading="lazy">`:esc((myName||"ل").trim().slice(0,1))}</span><span class="hn"><b>${esc(myName)}</b><small style="--xp:${xp}%">المستوى ${lv}</small></span></button>
</header>
<div class="lobby-feedback">${e}</div>
<nav class="dock lobby-rail" aria-label="التنقل الرئيسي">
  <button type="button" data-a="vault"><i aria-hidden="true">▣</i><span>الخزنة</span></button>
  <button type="button" data-a="events"><i aria-hidden="true">◇</i><span>الأحداث</span></button>
  <button type="button" data-a="settings"><i aria-hidden="true">⚙</i><span>الإعدادات</span></button>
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
 return `<section class="hero"><div><h1>ابدأ اللعب</h1></div><div class="card play-options">${e}<button class="btn go" data-a="mk">فتح غرفة</button><button class="btn" type="button" data-a="solo">تدرّب</button><div class="play-divider"><span>أو</span></div><label for="join-code">رمز الغرفة</label><div class="row"><input id="join-code" type="text" maxlength="4" minlength="4" inputmode="text" autocomplete="off" placeholder="أدخل الرمز" dir="ltr" style="text-align:center;letter-spacing:5px;text-transform:uppercase"><button class="btn" data-a="join" style="width:auto;margin:0">انضمام</button></div><div class="public-rooms">${renderPublicRooms({rooms,roomsLoading,esc})}</div><button class="link" data-a="back">رجوع</button></div></section>`;
}

function renderEvents() {
 return `<section class="hero"><div><h1>أحداث اللعبة</h1></div><div class="card events-page"><p class="mute">لا توجد أحداث معلنة حالياً.</p><button class="link" data-a="back">رجوع</button></div></section>`;
}

function renderHistory({history,ROLE}) {
 return `<section class="hero"><div><h1>سجل المباريات</h1></div><div class="card">${history.length?`<ul class="pl">${history.map(x=>`<li><b>${new Date(x.t).toLocaleDateString("ar")} · ${ROLE[x.r]||"—"}</b><span class="tag ${x.w?"g":"w"}">${x.w?"فوز":"خسارة"}</span></li>`).join("")}</ul>`:'<p class="mute">لا مباريات بعد.</p>'}<button class="link" data-a="back">رجوع</button></div></section>`;
}
window.LunarisHomePage=Object.freeze({renderLobby,renderPlay,renderHistory,renderEvents});
