(()=>{
"use strict";
function renderRoleReveal({role,roleName,description,wolfNames}){
 return `<div style="width:min(440px,100%)"><button class="flip" data-a="flip" aria-label="اضغط لكشف دورك"><div class="fi"><div class="fc f">اضغط لكشف دورك<br>🌙</div><div class="fc b ${role==="wolf"?"wf":""}"><div class="big">${roleName}</div><p>${description}</p>${role==="wolf"?`<p class="sm">زميلك: ${wolfNames}</p>`:""}</div></div></button><button class="btn go" data-a="rok" id="rok" hidden>ابدأ الليلة الأولى</button></div>`;
}
function renderSettings({mute}){
 return `<div class="card settings-panel" role="dialog" aria-modal="true" aria-labelledby="settings-title"><h2 id="settings-title">الإعدادات</h2><button class="btn settings-action settings-sound" type="button" data-a="snd" aria-pressed="${mute}" aria-label="${mute?"تشغيل الصوت":"كتم الصوت"}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4z"/>${mute?'<path d="m17 9 5 6m0-6-5 6"/>':'<path d="M16 9a5 5 0 0 1 0 6m2-9a9 9 0 0 1 0 12"/>'}</svg><span>${mute?"تشغيل الصوت":"كتم الصوت"}</span></button><button class="btn settings-action" type="button" data-a="settings-help"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 1 4 17.5zM4 4.5v13M8 7h8M8 11h8M8 15h6"/></svg><span>القواعد والأدوار</span></button><button class="btn settings-action settings-logout" type="button" data-a="logout">تسجيل الخروج</button><button class="link" type="button" data-a="settings-close">إغلاق</button></div>`;
}
function renderHelp({roles}){
 return `<div class="card" style="width:min(440px,100%)"><h2>الأدوار والقواعد</h2>${roles.map(r=>`<details><summary>${r.name}</summary><p class="mute">${r.description}</p></details>`).join("")}<p class="mute sm">الليل: حارس ← عرّافة ← ذئاب ← ساحرة، ثم فجر ونقاش وتصويت. عند تعادل الأصوات تُعاد الجولة بين المتعادلين، فإن تعادلوا ثانية لا إعدام. يفوز القرويون بموت كل الذئاب، والذئاب بتساوي العدد.</p><button class="btn go" data-a="hclose">فهمت</button></div>`;
}
window.LunarisDialogs=Object.freeze({renderRoleReveal,renderSettings,renderHelp});
})();