(() => {
  "use strict";

  // Screen templates are intentionally presentation-only. Actions remain in app.js.
  window.LunarisScreenViews = function ({ name, authSession, muted, actionButton, escapeHtml, roles, iconSvg }) {
    return {
      play: {
        title: "ابدأ اللعب",
        body: `<p class="modal-description">اختر كيف تريد دخول القرية.</p>
          ${actionButton("إنشاء غرفة جديدة", "create-room", "menu-row-primary")}
          <div class="join-box"><label for="room-code">الانضمام باستخدام رمز</label><div class="join-controls"><input id="room-code" type="text" maxlength="10" placeholder="LUNA-284" dir="ltr" autocomplete="off" autocapitalize="characters"><button class="compact-button" type="button" data-modal-action="join-room">انضمام</button></div><p class="field-note" id="join-feedback" aria-live="polite">أدخل رمز الغرفة الذي شاركه المضيف.</p></div>
          ${actionButton("استعراض الغرف العامة", "browse-rooms")}`
      },
      profile: {
        title: "الملف الشخصي",
        body: `<div class="profile-summary"><span class="avatar avatar-large" aria-hidden="true">؟</span><div><strong>${escapeHtml(name)}</strong><small>${authSession?.user?.email ? escapeHtml(authSession.user.email) : "غير مسجل الدخول"}</small></div></div>
          <label class="field-label" for="profile-name">اسم اللاعب</label><div class="join-controls"><input id="profile-name" type="text" maxlength="20" value="${escapeHtml(name)}" placeholder="اكتب اسمك"><button class="compact-button" type="button" data-modal-action="save-name">حفظ</button></div>
          ${authSession?.user && !authSession.user.is_anonymous ? '<p class="field-note">حسابك مسجل ويمكنك استخدامه على أجهزة أخرى.</p>' : `<div class="auth-panel"><h2>حساب Lunaris</h2><p class="field-note">يجب تسجيل الدخول أو إنشاء حساب للعب. لا يتوفر الدخول كضيف.</p><label class="field-label" for="auth-email">البريد الإلكتروني</label><input id="auth-email" type="email" autocomplete="email" placeholder="name@example.com"><label class="field-label" for="auth-password">كلمة المرور</label><input id="auth-password" type="password" minlength="6" autocomplete="current-password" placeholder="6 أحرف على الأقل"><div class="join-controls"><button class="compact-button" type="button" data-modal-action="sign-in">تسجيل الدخول</button><button class="compact-button" type="button" data-modal-action="sign-up">إنشاء حساب</button></div><p class="field-note" id="auth-feedback" aria-live="polite"></p></div>`}
          ${actionButton("سجل المباريات", "history")} ${actionButton("لوحة المتصدرين", "leaderboard")}`
      },
      settings: {
        title: "الإعدادات",
        body: `<div class="setting-row"><div><strong>المؤثرات الصوتية</strong><small>أصوات مراحل اللعبة</small></div><label class="switch"><input id="sound-toggle" type="checkbox" ${muted ? "" : "checked"}><span></span></label></div>
          ${actionButton("المساعدة", "help")} ${actionButton("حول Lunaris", "about")}
          ${authSession?.user && !authSession.user.is_anonymous ? actionButton("تسجيل الخروج", "sign-out", "menu-row-danger") : '<p class="field-note">سجّل الدخول من الملف الشخصي لاستخدام حسابك.</p>'}`
      },
      browse: { title: "الغرف العامة", body: `<p class="modal-description">غرف الانتظار المفتوحة للانضمام.</p><div id="public-rooms-list"><p class="field-note">جارٍ تحميل الغرف…</p></div><button class="menu-row" type="button" data-modal-action="browse-rooms"><span>تحديث القائمة</span><span aria-hidden="true">↻</span></button>` },
      friends: {
        title: "الأصدقاء",
        body: `<p class="modal-description">ابحث عن اللاعبين وأرسل طلبات الصداقة لإضافتهم إلى قائمتك.</p>
          <div class="join-controls"><input id="friend-search" type="search" maxlength="32" placeholder="ابحث باسم اللاعب"><button class="compact-button" type="button" data-modal-action="search-friends">بحث</button></div>
          <div id="friends-data"><p class="field-note">جارٍ تحميل الأصدقاء…</p></div>
          <button class="menu-row" type="button" data-modal-action="refresh-friends"><span>تحديث القائمة</span><span aria-hidden="true">↻</span></button>`
      },
      more: {
        title: "المزيد",
        body: `<p class="modal-description">اكتشف قواعد القرية والشخصيات التي قد تواجهها.</p>
          ${actionButton("قوانين اللعبة", "rules")} ${actionButton("الأدوار والشخصيات", "roles")}`
      },
      rules: {
        title: "قوانين اللعبة",
        body: `<div class="info-block"><h2>هدف اللعبة</h2><p>يحاول أهل القرية اكتشاف الذئاب وإخراجها بالتصويت، بينما تحاول الذئاب تقليل عدد أهل القرية دون كشف هويتها.</p></div>
          <div class="info-block"><h2>مراحل الجولة</h2><p><strong>الليل:</strong> تستخدم الأدوار قدراتها السرية.</p><p><strong>النهار:</strong> يناقش اللاعبون ما حدث ويتبادلون الشكوك.</p><p><strong>التصويت:</strong> تختار القرية اللاعب الذي تشتبه فيه.</p></div>
          <p class="field-note">قد تختلف الأدوار والتوقيتات حسب إعدادات الغرفة.</p>`
      },
      roles: {
        title: "الأدوار",
        body: `<div class="role-list">${roles.map(([name, team, description, icon]) => `<article class="role-item"><div class="role-heading">${iconSvg(icon, "role-icon")}<span><strong>${name}</strong><small>${team}</small></span></div><p>${description}</p></article>`).join("")}</div>`
      },
      history: {
        title: "سجل المباريات",
        body: `<div id="match-data"><p class="field-note">جارٍ تحميل سجل المباريات…</p></div>`
      },
      leaderboard: {
        title: "لوحة المتصدرين",
        body: `<div id="match-data"><p class="field-note">جارٍ تحميل الترتيب…</p></div>`
      },
      help: {
        title: "المساعدة",
        body: `<div class="info-block"><h2>كيف أبدأ؟</h2><p>اضغط «ابدأ اللعب»، ثم أنشئ غرفة وشارك رمزها مع أصدقائك، أو أدخل رمز غرفة موجودة.</p></div><div class="info-block"><h2>هل أحتاج إلى أصدقاء؟</h2><p>يمكنك اللعب مع مجموعة عبر مشاركة رمز الغرفة. تحتاج الجولة إلى الحد الأدنى من اللاعبين المحدد في اللعبة.</p></div>`
      },
      about: {
        title: "حول Lunaris",
        body: `<div class="about-mark">☾</div><p class="about-copy">Lunaris لعبة جماعية للاستنتاج والخداع. لكل لاعب دور سري، ولكل ليلة قرار قد يغيّر مصير القرية.</p><p class="field-note">نسخة قيد التطوير.</p>`
      }
    };;
  };
})();
