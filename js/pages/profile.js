function renderProfile({esc,ROLE,myName,profileAvatar,profileCover,err}) {
 const e=err?'<p class="mute sm profile-error" style="color:var(--blood)">'+esc(err)+'</p>':"";
 let h=[],s={};try{h=JSON.parse(localStorage.getItem("lg_hist")||"[]");s=JSON.parse(localStorage.getItem("lg_stats")||"{}")}catch{}
 const p=s.p||0,w=s.w||0;
 const avatar=profileAvatar?'<img class="profile-avatar" src="'+esc(profileAvatar)+'" alt="الصورة الشخصية">':'<div class="profile-avatar profile-avatar-empty" aria-hidden="true"></div>';
 return '<section class="hero profile-screen"><div class="card profile-card">'+(profileCover?'<img class="profile-card-frame" src="'+esc(profileCover)+'" alt="" aria-hidden="true">':'')+'<div class="profile-card-content">'+e+
 '<header class="profile-card-heading"><span>ملف اللاعب</span><i></i></header>'+
 '<div class="profile-card-main"><div class="profile-portrait">'+avatar+'</div>'+
 '<div class="profile-data">'+
 '<div class="profile-data-row"><span>الاسم</span><div class="profile-data-value"><input id="pn" maxlength="14" value="'+esc(myName)+'" autocomplete="off"><button class="btn go" type="button" data-a="psave">حفظ</button></div></div>'+
 '<div class="profile-data-row"><span>المباريات</span><b>'+p+'</b></div>'+
 '<div class="profile-data-row"><span>الانتصارات</span><b>'+w+'</b></div>'+
 '<div class="profile-data-row"><span>نسبة الفوز</span><b>'+(p?Math.round(w*100/p)+"٪":"—")+'</b></div>'+
 '</div></div>'+
 '<footer class="profile-card-footer"><div class="profile-footer-title">آخر المباريات</div>'+
 (h.length?'<ul class="pl">'+h.slice(0,4).map(x=>'<li><b>'+new Date(x.t).toLocaleDateString("ar")+' · '+(ROLE[x.r]||"—")+'</b><span class="tag '+(x.w?"g":"w")+'">'+(x.w?"فوز":"خسارة")+'</span></li>').join("")+'</ul>':'<p class="mute sm">لا مباريات بعد.</p>')+
 '<div class="profile-card-actions"><button class="btn profile-history-button" type="button" data-a="hist">سجل المباريات الكامل</button><button class="link profile-back" type="button" data-a="back">رجوع</button></div></footer>'+
 '</div></div></section>';
}
window.LunarisProfilePage=Object.freeze({render:renderProfile});
