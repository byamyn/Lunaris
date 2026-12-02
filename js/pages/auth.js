function renderAuthPage({esc,authMode,authBusy,authMessage}) {
 const signup=authMode==="signup";
 return `<section class="auth-screen">
  <div class="auth-card">
    <header class="auth-brand" aria-label="Lunaris">
      <span class="auth-brand-mark" aria-hidden="true"></span>
      <div class="auth-wordmark">LUNARIS</div>
      <div class="auth-tagline">THE NIGHT IS WATCHING</div>
    </header>
    <div class="auth-heading"><h1>${signup?"إنشاء حساب":"تسجيل الدخول"}</h1><span>${signup?"انضم إلى ساحة اللعب":"عد إلى ساحة اللعب"}</span></div>
    <form id="auth-form" class="auth-form" novalidate>
      ${signup?`<label for="auth-name">اسم اللاعب</label><input id="auth-name" name="name" type="text" maxlength="14" autocomplete="nickname" placeholder="الاسم الذي سيظهر للاعبين" required>`: ""}
      <label for="auth-email">البريد الإلكتروني</label>
      <input id="auth-email" name="email" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com" dir="ltr" required>
      <label for="auth-password">كلمة المرور</label>
      <input id="auth-password" name="password" type="password" minlength="8" autocomplete="${signup?"new-password":"current-password"}" placeholder="8 أحرف على الأقل" dir="ltr" required>
      ${signup?`<label for="auth-confirm">تأكيد كلمة المرور</label><input id="auth-confirm" name="confirm" type="password" minlength="8" autocomplete="new-password" placeholder="أعد كتابة كلمة المرور" dir="ltr" required>`: `<button class="auth-forgot" type="button" data-a="auth-forgot">نسيت كلمة المرور؟</button>`}
      <button class="btn go auth-submit" type="submit" ${authBusy?"disabled":""}>${authBusy?"جارٍ التحقق…":signup?"إنشاء الحساب":"دخول"}<span aria-hidden="true">←</span></button>
      <p class="auth-feedback" role="status" aria-live="polite">${esc(authMessage)}</p>
    </form>
    <div class="auth-switch"><button type="button" data-a="auth-mode">${signup?"تسجيل الدخول":"إنشاء حساب"}</button></div>
  </div>
</section>`;
}
window.LunarisAuthPage=Object.freeze({render:renderAuthPage});
