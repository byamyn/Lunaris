function renderLobby({sv,esc,profileAvatar,myName,err}) {
 const e=err?`<p class="mute sm" style="color:var(--blood)">${esc(err)}</p>`:"";
 const st=sv(),lv=Math.floor((st.p||0)/3)+1,xp=((st.p||0)%3)/3*100;
 return `<section class="hero lob">
<header class="lobby-top">
  <button class="hud" type="button" data-a="prof" aria-label="فتح الملف الشخصي"><span class="pav">${profileAvatar?`<img src="${esc(profileAvatar)}" alt="" loading="lazy">`:esc((myName||"ل").trim().slice(0,1))}</span><span class="hn"><b>${esc(myName)}</b><small style="--xp:${xp}%">المستوى ${lv}</small></span></button>
  <button class="lobby-settings" type="button" data-a="settings" aria-label="الإعدادات" title="الإعدادات"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.7Z"/></svg></button>
</header>
<div class="lobby-feedback">${e}</div>
<nav class="dock" aria-label="التنقل الرئيسي">
  <button class="btn go play lobby-play" type="button" data-a="play">العب الآن</button>
  <button type="button" data-a="vault"><i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 8.5 4.5 5h15L21 8.5v11H3zM3 9h18M8 5l1 4m7-4-1 4M10 13h4v3h-4zM3 12h2m14 0h2"/></svg></i><span>الخزنة</span></button>
  <button type="button" data-a="solo"><i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m4 4 6 3 2-2 2 2 6-3-1 9-4 7h-6l-4-7zM8.5 12h.01M15.5 12h.01M9 16q3 2 6 0"/></svg></i><span>تدرّب</span></button>
</nav></section>`;
}
function renderPublicRooms({rooms,roomsLoading,esc}) {
 const head='<div class="public-rooms-head"><strong>الغرف العامة</strong><button class="btn public-refresh" type="button" data-a="refresh-rooms" '+(roomsLoading?'disabled':'')+'>'+(roomsLoading?'جارٍ التحديث…':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3"/></svg> تحديث')+'</button></div>';
 if(roomsLoading)return head+'<p class="mute public-rooms-empty">جارٍ تحميل الغرف…</p>';
 if(!rooms.length)return head+'<p class="mute public-rooms-empty">لا توجد غرف عامة متاحة حالياً.</p>';
 const list=rooms.slice(0,5).map(r=>{const c=String(r.c||'').replace(/[^a-z0-9]/gi,'').slice(0,4),full=(+r.n)>=(+r.cap);return '<li><b>'+esc(String(r.h||'').slice(0,14))+' <span class="public-room-count">'+(Number(r.n)||0)+'/'+(Number(r.cap)||0)+'</span></b>'+(full?'<span class="tag">ممتلئة</span>':'<button class="btn public-join" type="button" data-a="jr" data-t="'+c+'">انضم</button>')+'</li>'}).join('');
 return head+'<ul class="pl public-rooms-list">'+list+'</ul>';
}
function renderPlay({e,rooms,roomsLoading,esc}) {
 return `<section class="hero"><div><h1>ابدأ اللعب</h1></div><div class="card play-options">${e}<button class="btn go" data-a="mk">فتح غرفة</button><div class="play-divider"><span>أو</span></div><label for="join-code">رمز الغرفة</label><div class="row"><input id="join-code" type="text" maxlength="4" minlength="4" inputmode="text" autocomplete="off" placeholder="أدخل الرمز" dir="ltr" style="text-align:center;letter-spacing:5px;text-transform:uppercase"><button class="btn" data-a="join" style="width:auto;margin:0">انضمام</button></div><div class="public-rooms">${renderPublicRooms({rooms,roomsLoading,esc})}</div><button class="link" data-a="back">رجوع</button></div></section>`;
}

function renderHistory({history,ROLE}) {
 return `<section class="hero"><div><h1>سجل المباريات</h1></div><div class="card">${history.length?`<ul class="pl">${history.map(x=>`<li><b>${new Date(x.t).toLocaleDateString("ar")} · ${ROLE[x.r]||"—"}</b><span class="tag ${x.w?"g":"w"}">${x.w?"فوز":"خسارة"}</span></li>`).join("")}</ul>`:'<p class="mute">لا مباريات بعد.</p>'}<button class="link" data-a="back">رجوع</button></div></section>`;
}
window.LunarisHomePage=Object.freeze({renderLobby,renderPlay,renderHistory});
