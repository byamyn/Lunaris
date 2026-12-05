(()=>{"use strict";
const {icon}=window.LunarisConfig;
function renderSettings({mute}){
 return `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="settings-title">
  <span class="sheet__grip" aria-hidden="true"></span>
  <h2 id="settings-title">الإعدادات</h2>
  <button class="menu-item" type="button" data-a="snd" aria-pressed="${mute}">${icon(mute?"mute":"sound")}<span>${mute?"تشغيل الصوت":"كتم الصوت"}</span></button>
  <button class="menu-item" type="button" data-a="settings-help">${icon("book")}<span>القواعد والأدوار</span></button>
  <button class="menu-item menu-item--danger" type="button" data-a="logout">${icon("logout")}<span>تسجيل الخروج</span></button>
  <button class="link" type="button" data-a="settings-close">إغلاق</button>
 </div>`;
}
function renderHelp({roles}){
 return `<div class="sheet sheet--wide" role="dialog" aria-modal="true" aria-labelledby="help-title">
  <span class="sheet__grip" aria-hidden="true"></span>
  <h2 id="help-title">الأدوار والقواعد</h2>
  <div class="role-list">${roles.map(r=>`<details><summary>${r.name}</summary><p>${r.description}</p></details>`).join("")}</div>
  <p class="hint">الليل: حارس ← عرّافة ← ذئاب ← ساحرة، ثم فجر ونقاش وتصويت. عند تعادل الأصوات تُعاد الجولة بين المتعادلين، فإن تعادلوا ثانية لا إعدام. يفوز القرويون بموت كل الذئاب، والذئاب بتساوي العدد.</p>
  <button class="btn btn--primary" type="button" data-a="hclose">فهمت</button>
 </div>`;
}
window.LunarisDialogs=Object.freeze({renderSettings,renderHelp});
})();
