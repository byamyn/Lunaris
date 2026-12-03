function renderProfile({esc,ROLE,myName,profileAvatar,err}) {
 const e=err?'<p class="mute sm profile-error" style="color:var(--blood)">'+esc(err)+'</p>':"";
 let h=[],s={};try{h=JSON.parse(localStorage.getItem("lg_hist")||"[]");s=JSON.parse(localStorage.getItem("lg_stats")||"{}")}catch{}
 const p=s.p||0,w=s.w||0;
 const avatar=profileAvatar?'<img class="profile-avatar" src="'+esc(profileAvatar)+'" alt="الصورة الشخصية">':'<div class="profile-avatar profile-avatar-empty" aria-hidden="true"></div>';
 return '<section class="hero profile-screen"><div class="card profile-card">'+e+
 '<div class="profile-identity"><div class="profile-portrait">'+avatar+'</div>'+
 '<div class="profile-details"><h1>'+esc(myName)+'</h1><label for="pn">اسم اللاعب</label><div class="profile-name-edit"><input id="pn" maxlength="14" value="'+esc(myName)+'" autocomplete="off"><button class="btn go" type="button" data-a="psave">حفظ</button></div></div></div>'+
 '<section class="profile-stats" aria-label="إحصائيات اللاعب"><h3>الإحصائيات</h3><div class="profile-stat-grid">'+
 '<div class="profile-stat"><span>المباريات</span><b>'+p+'</b></div>'+
 '<div class="profile-stat"><span>الانتصارات</span><b>'+w+'</b></div>'+
 '<div class="profile-stat"><span>نسبة الفوز</span><b>'+(p?Math.round(w*100/p)+"٪":"—")+'</b></div>'+
 '</div></section>'+
 '<section class="profile-history"><h3>آخر المباريات</h3>'+(h.length?'<ul class="pl">'+h.slice(0,8).map(x=>'<li><b>'+new Date(x.t).toLocaleDateString("ar")+' · '+(ROLE[x.r]||"—")+'</b><span class="tag '+(x.w?"g":"w")+'">'+(x.w?"فوز":"خسارة")+'</span></li>').join("")+'</ul>':'<p class="mute sm">لا مباريات بعد.</p>')+
 '<button class="btn profile-history-button" type="button" data-a="hist">سجل المباريات الكامل</button></section>'+
 '<button class="link profile-back" type="button" data-a="back">رجوع</button></div></section>';
}
window.LunarisProfilePage=Object.freeze({render:renderProfile});
