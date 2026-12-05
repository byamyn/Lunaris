(()=>{"use strict";
const {icon}=window.LunarisConfig;
function renderAuthPage({esc,authMode,authBusy,authMessage}){
 const signup=authMode==="signup";
 return `<section class="screen screen--auth">
  <div class="panel auth-card">
   <header class="auth-brand" aria-label="Lunaris">
    <span class="auth-brand__mark">${icon("moon")}</span>
    <div class="auth-brand__word">LUNARIS</div>
    <div class="auth-brand__tag">THE NIGHT IS WATCHING</div>
   </header>
   <div class="auth-heading"><h1>${signup?"إنشاء حساب":"تسجيل الدخول"}</h1><span>${signup?"انضم إلى ساحة اللعب":"عد إلى ساحة اللعب"}</span></div>
   <form id="auth-form" class="auth-form" novalidate>
    ${signup?`<div class="field"><label for="auth-name">اسم اللاعب</label><input id="auth-name" class="input" name="name" type="text" maxlength="14" autocomplete="nickname" placeholder="الاسم الذي سيظهر للاعبين" required></div>`:""}
    <div class="field"><label for="auth-email">البريد الإلكتروني</label><input id="auth-email" class="input" name="email" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com" dir="ltr" required></div>
    <div class="field"><label for="auth-password">كلمة المرور</label><input id="auth-password" class="input" name="password" type="password" minlength="8" autocomplete="${signup?"new-password":"current-password"}" placeholder="8 أحرف على الأقل" dir="ltr" required></div>
    ${signup?`<div class="field"><label for="auth-confirm">تأكيد كلمة المرور</label><input id="auth-confirm" class="input" name="confirm" type="password" minlength="8" autocomplete="new-password" placeholder="أعد كتابة كلمة المرور" dir="ltr" required></div>`
     :`<button class="link auth-forgot" type="button" data-a="auth-forgot">نسيت كلمة المرور؟</button>`}
    <button class="btn btn--primary btn--lg" type="submit" ${authBusy?"disabled":""}>${authBusy?"جارٍ التحقق…":signup?"إنشاء الحساب":"دخول"}</button>
    <p class="auth-feedback" role="status" aria-live="polite">${esc(authMessage)}</p>
   </form>
   <div class="auth-switch">${signup?"لديك حساب؟":"ليس لديك حساب؟"} <button class="link" type="button" data-a="auth-mode">${signup?"تسجيل الدخول":"إنشاء حساب"}</button></div>
  </div>
 </section>`;
}
window.LunarisAuthPage=Object.freeze({render:renderAuthPage});
})();
