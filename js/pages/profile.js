function renderProfile({esc,ROLE,myName,profileAvatar,err}) {
 const e=err?'<p class="mute sm" style="color:var(--blood)">'+esc(err)+'</p>':"";
 let h=[],s={};try{h=JSON.parse(localStorage.getItem("lg_hist")||"[]");s=JSON.parse(localStorage.getItem("lg_stats")||"{}")}catch{}
 const p=s.p||0,w=s.w||0;
 return '<section class="hero"><div class="profile-heading">'+(profileAvatar?'<span class="profile-avatar-frame"><img class="profile-avatar" src="'+esc(profileAvatar)+'" alt="الصورة الشخصية"></span>':"")+'<h1>'+esc(myName)+'</h1></div><div class="card">'+e+'<label for="pn">الاسم</label><input id="pn" maxlength="14" value="'+esc(myName)+'" autocomplete="off"><button class="btn go" data-a="psave">حفظ</button>'+
 '<h3 style="margin-top:14px">إحصائياتك (على هذا الجهاز)</h3><ul class="pl"><li><b>المباريات</b><span class="tag">'+p+'</span></li><li><b>الانتصارات</b><span class="tag g">'+w+'</span></li><li><b>نسبة الفوز</b><span class="tag">'+(p?Math.round(w*100/p)+"٪":"—")+'</span></li></ul>'+
 '<h3 style="margin-top:12px">آخر المباريات</h3>'+(h.length?'<ul class="pl">'+h.slice(0,8).map(x=>'<li><b>'+new Date(x.t).toLocaleDateString("ar")+' · '+(ROLE[x.r]||"—")+'</b><span class="tag '+(x.w?"g":"w")+'">'+(x.w?"فوز":"خسارة")+'</span></li>').join("")+'</ul>':'<p class="mute sm">لا مباريات بعد.</p>')+'<button class="btn" type="button" data-a="hist">سجل المباريات الكامل</button><button class="link" type="button" data-a="back">رجوع</button></div></section>';
}
window.LunarisProfilePage=Object.freeze({render:renderProfile});
