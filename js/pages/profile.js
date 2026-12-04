function renderProfile({esc,ROLE,myName,profileAvatar,profileCover,err}) {
 const e=err?'<p class="mute sm profile-error" role="status">'+esc(err)+'</p>':"";
 let h=[],s={};try{h=JSON.parse(localStorage.getItem("lg_hist")||"[]");s=JSON.parse(localStorage.getItem("lg_stats")||"{}")}catch{}
 const p=s.p||0,w=s.w||0,rate=p?Math.round(w*100/p):0;
 const recent=h.length?'<ul class="profile-match-list">'+h.slice(0,4).map(x=>{const d=new Date(x.t),date=d.getFullYear()+"/"+String(d.getMonth()+1).padStart(2,"0")+"/"+String(d.getDate()).padStart(2,"0");return '<li class="profile-match"><span class="profile-match-date">'+date+'</span><span class="profile-match-role">'+esc(ROLE[x.r]||"—")+'</span><span class="tag '+(x.w?"g":"w")+'">'+(x.w?"فوز":"خسارة")+'</span></li>'}).join("")+'</ul>':'<p class="mute sm profile-empty">لا توجد مباريات مسجلة بعد.</p>';
 return '<section class="hero profile-screen"><div class="card profile-card">'+(profileCover?'<img class="profile-card-frame" src="'+esc(profileCover)+'" alt="" aria-hidden="true">':'')+'<div class="profile-card-content">'+e+
 '<header class="profile-card-heading"><div><span class="profile-kicker">PLAYER PROFILE</span><h1>ملف اللاعب</h1></div><button class="link profile-heading-back" type="button" data-a="back">رجوع</button></header>'+
 '<section class="profile-identity-panel" aria-label="هوية اللاعب"><div class="profile-character-showcase" aria-label="شخصية اللاعب"><div class="profile-character-platform"></div><div class="profile-character"></div></div><div class="profile-identity-details"><span class="profile-section-label">الهوية</span><label class="profile-name-label" for="pn">اسم اللاعب</label><div class="profile-name-edit"><input id="pn" maxlength="14" value="'+esc(myName)+'" autocomplete="off"><button class="btn go" type="button" data-a="psave" disabled>حفظ</button></div></div></section>'+
 '<section class="profile-stats" aria-label="إحصائيات اللاعب"><div class="profile-stat"><span>المباريات</span><b>'+p+'</b></div><div class="profile-stat"><span>الانتصارات</span><b>'+w+'</b></div><div class="profile-stat"><span>نسبة الفوز</span><b>'+rate+'<small>٪</small></b></div></section>'+
 '<section class="profile-history"><div class="profile-section-heading"><div><span class="profile-section-label">MATCH RECORD</span><h2>آخر المباريات</h2></div><span class="profile-history-count">'+h.length+'</span></div>'+recent+
 '<div class="profile-card-actions"><button class="btn profile-history-button" type="button" data-a="hist">سجل المباريات الكامل</button></div></section>'+
 '</div></div></section>';
}
window.LunarisProfilePage=Object.freeze({render:renderProfile});
