(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const backdrop = $("#modal-backdrop");
  const modal = $("#main-modal");
  const content = $("#modal-content");
  const title = $("#modal-title");
  const toast = $("#toast");
  const playerName = $("#player-name");
  const STORAGE = { name: "lunaris_player_name", muted: "lunaris_muted", language: "lunaris_language" };
  let activeView = null;
  let previousFocus = null;
  let toastTimer = null;
  let authClient = null;
  let authSession = null;
  let authReady = false;
  let authBusy = false;

  const roles = [
    ["المستذئب", "فريق الذئاب", "يصطاد ليلاً ويحاول إخفاء هويته نهاراً.", "paw-print"],
    ["القروي", "أهل القرية", "يستخدم الملاحظة والنقاش لكشف الذئاب.", "users"],
    ["العرّافة", "دور خاص", "تكشف حقيقة لاعب واحد في كل ليلة.", "eye"],
    ["الساحرة", "دور خاص", "تمتلك جرعة إنقاذ وجرعة سم، مرة واحدة لكل منهما.", "flask-conical"],
    ["الصياد", "دور خاص", "يمكنه إطلاق رصاصة أخيرة عند خروجه من اللعبة.", "crosshair"],
    ["الحارس", "دور خاص", "يحمي لاعباً من هجوم الذئاب كل ليلة.", "shield"]
  ];

  function safeName() {
    const user = authSession?.user;
    const accountName = user?.user_metadata?.display_name || user?.email?.split("@")[0];
    if (accountName) return accountName;
    try { return localStorage.getItem(STORAGE.name) || "لاعب جديد"; }
    catch { return "لاعب جديد"; }
  }

  async function syncPublicProfile() {
    if (!authClient?.auth || !authSession?.user) return;
    const displayName = safeName().replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 32);
    if (displayName.length < 2) return;
    const { error } = await authClient.from("profiles").upsert({
      id: authSession.user.id, display_name: displayName, updated_at: new Date().toISOString()
    });
    if (error) console.warn("Lunaris profile sync failed", error);
  }

  async function initAuth() {
    try {
      const response = await fetch("/api/config", { cache: "force-cache" });
      if (!response.ok) throw new Error("تعذر تحميل إعدادات الحسابات.");
      const config = await response.json();
      if (!window.supabase?.createClient) throw new Error("مكتبة الحسابات غير متاحة.");
      authClient = window.supabase.createClient(config.url, config.publishableKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      const { data, error } = await authClient.auth.getSession();
      if (error) throw error;
      authSession = data.session;
      // Registered accounts only: never create anonymous sessions.
      if (authSession?.user?.is_anonymous) {
        await authClient.auth.signOut();
        authSession = null;
      }
      if (authSession) await syncPublicProfile();
      window.LunarisEntry?.resolve(authSession);
      authClient.auth.onAuthStateChange((_event, session) => {
        authSession = session?.user?.is_anonymous ? null : session;
        if (session?.user?.is_anonymous) void authClient.auth.signOut();
        window.LunarisEntry?.resolve(authSession);
        void syncPublicProfile();
        updateName();
        if (!backdrop.hidden && activeView === "profile") renderModal();
        if (!backdrop.hidden && (activeView === "history" || activeView === "leaderboard")) {
          renderModal(); void loadMatchData(activeView);
        }
      });
    } catch (error) {
      console.error("Lunaris auth initialization failed", error);
      window.LunarisEntry?.resolve(null);
      announce("تعذر الاتصال بخدمة الحسابات حالياً.");
    } finally {
      authReady = true;
      updateName();
    }
  }

  function authMessage(error) {
    const messages = {
      "Invalid login credentials": "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
      "User already registered": "هذا البريد مسجل بالفعل. سجّل الدخول بدلاً من إنشاء حساب جديد.",
      "Email not confirmed": "أكد بريدك الإلكتروني أولاً من رسالة التحقق.",
      "Password should be at least 6 characters": "كلمة المرور يجب أن تتكون من 6 أحرف على الأقل."
    };
    return messages[error?.message] || "تعذر إكمال العملية. تحقق من البيانات وحاول مجدداً.";
  }

  function announce(message) {
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2800);
  }

  function openModal(view) {
    previousFocus = document.activeElement;
    activeView = view;
    renderModal();
    backdrop.hidden = false;
    document.body.classList.add("modal-open");
    modal.focus();
    const firstControl = content.querySelector("button, input, select");
    if (firstControl) firstControl.focus({ preventScroll: true });
  }

  function closeModal() {
    if (backdrop.hidden) return;
    backdrop.hidden = true;
    document.body.classList.remove("modal-open");
    activeView = null;
    if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
  }

  const iconPaths = {
    "user-round": '<path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="8" r="4"/>',
    settings: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a8 8 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a8 8 0 0 1 0 2Z"/>',
    "users-round": '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    ellipsis: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    swords: '<path d="m14.5 17.5 3 3L22 16l-3-3"/><path d="m3 3 7.5 7.5"/><path d="m13 5 6-2 2 2-2 6"/><path d="m3 21 6-6"/><path d="m5 13 6-6"/><path d="m7 17 4 4"/>',
    "scroll-text": '<path d="M8 21h12a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2H8"/><path d="M4 3h4v18H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M12 8h6M12 12h6M12 16h4"/>',
    history: '<path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    trophy: '<path d="M8 21h8m-4-4v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4"/>',
    "paw-print": '<circle cx="7.5" cy="8" r="2"/><circle cx="16.5" cy="8" r="2"/><circle cx="5" cy="14" r="2"/><circle cx="19" cy="14" r="2"/><path d="M8 19c0-2.2 1.8-4 4-4s4 1.8 4 4c0 1.1-.9 2-2 2h-4c-1.1 0-2-.9-2-2Z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    "flask-conical": '<path d="M9 3h6m-5 0v7l-5.5 8.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 10V3"/><path d="M8 15h8"/>',
    crosshair: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2"/>',
    shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/>'
  };
  function iconSvg(name, extra = "") {
    return `<svg class="game-icon ${extra}" viewBox="-1 -1 26 26" aria-hidden="true" focusable="false">${iconPaths[name] || iconPaths.ellipsis}</svg>`;
  }
  function actionButton(label, action, extra = "") {
    const icons = { history: "history", leaderboard: "trophy", rules: "scroll-text", roles: "users", help: "eye", about: "user-round" };
    const glyph = icons[action] ? iconSvg(icons[action]) : "";
    return `<button class="menu-row ${extra}" type="button" data-modal-action="${action}"><span class="menu-row-label">${glyph}<span>${label}</span></span><span aria-hidden="true">←</span></button>`;
  }

  async function loadMatchData(view) {
    const target = $("#match-data");
    if (!target) return;
    const token = authSession?.access_token;
    if (!token) {
      target.innerHTML = '<div class="empty-state"><strong>تعذر الاتصال بالحساب</strong><p>أعد المحاولة بعد تسجيل الدخول.</p></div>';
      return;
    }
    target.innerHTML = '<p class="field-note">جارٍ تحميل البيانات…</p>';
    try {
      const response = await fetch("/api/matches?view=" + encodeURIComponent(view), {
        headers: { authorization: "Bearer " + token }, cache: "no-store"
      });
      if (!response.ok) throw new Error("matches_unavailable");
      const data = await response.json();
      if (activeView !== view || backdrop.hidden) return;
      if (view === "history") {
        const items = Array.isArray(data.history) ? data.history : [];
        target.innerHTML = items.length ? items.map(item => {
          const date = new Date(item.endedAt).toLocaleString("ar-DZ", { dateStyle: "medium", timeStyle: "short" });
          const roleNames = { wolf: "المستذئب", villager: "القروي", seer: "العرّافة", witch: "الساحرة", hunter: "الصياد", guard: "الحارس" };
          const duration = Math.max(0, Number(item.durationSeconds) || 0);
          const time = duration >= 3600 ? Math.floor(duration / 3600) + " س " + Math.floor(duration % 3600 / 60) + " د" : Math.floor(duration / 60) + " د";
          return '<article class="match-card"><div class="match-card-top"><strong>' + (item.won ? "فوز" : "خسارة") + '</strong><span>' + escapeHtml(date) + '</span></div><p>الغرفة: <b dir="ltr">' + escapeHtml(item.roomCode) + '</b> · ' + (item.winner === "wolves" ? "فريق الذئاب" : "أهل القرية") + '</p><small>دورك: ' + escapeHtml(roleNames[item.role] || "غير معروف") + ' · ' + item.playerCount + ' لاعبين · المدة: ' + time + '</small></article>';
        }).join("") : '<div class="empty-state"><span aria-hidden="true">◷</span><strong>لا توجد مباريات مسجلة</strong><p>ستظهر هنا نتائج الجولات التي تنتهي بعد تفعيل السجل.</p></div>';
      } else {
        const items = Array.isArray(data.leaderboard) ? data.leaderboard : [];
        target.innerHTML = items.length ? items.map(item =>
          '<article class="leader-row"><span class="leader-rank">#' + item.rank + '</span><strong>' + escapeHtml(item.name) + '</strong><span>' + item.wins + ' فوز</span><small>' + item.gamesPlayed + ' مباراة · ' + item.winRate + '%</small></article>'
        ).join("") : '<div class="empty-state"><span aria-hidden="true">♛</span><strong>لا توجد نتائج بعد</strong><p>سيظهر الترتيب بعد انتهاء أولى المباريات.</p></div>';
      }
    } catch (error) {
      console.error("Lunaris match data load failed", error);
      if (activeView === view && !backdrop.hidden) target.innerHTML = '<div class="empty-state"><strong>تعذر تحميل البيانات</strong><p>تحقق من اتصالك ثم أعد فتح الصفحة.</p><button class="compact-button" type="button" data-modal-action="reload-match-data">إعادة المحاولة</button></div>';
    }
  }

  function renderModal() {
    const name = safeName();
    const views = {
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
        body: `<div class="setting-row"><div><strong>المؤثرات الصوتية</strong><small>أصوات مراحل اللعبة</small></div><label class="switch"><input id="sound-toggle" type="checkbox" ${localStorage.getItem(STORAGE.muted) === "1" ? "" : "checked"}><span></span></label></div>
          <div class="setting-row"><div><strong>اللغة</strong><small>لغة واجهة اللعبة</small></div><select id="language-select"><option value="ar" selected>العربية</option><option value="en" disabled>English — قريباً</option></select></div>
          <div class="setting-row"><div><strong>المظهر</strong><small>المظهر الليلي</small></div><span class="setting-value">داكن</span></div>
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
    };
    const view = views[activeView] || views.play;
    title.textContent = view.title;
    content.innerHTML = view.body;
  }


  async function loadPublicRooms() {
    const target = $("#public-rooms-list");
    if (!target) return;
    if (!authClient) {
      target.innerHTML = '<p class="field-note">خدمة الحسابات غير متاحة حالياً. أعد المحاولة بعد قليل.</p>';
      return;
    }
    target.innerHTML = '<p class="field-note">جارٍ تحميل الغرف…</p>';
    try {
      const { data } = await authClient.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("unauthorized");
      const response = await fetch("/api/rooms", {
        headers: { authorization: "Bearer " + token },
        cache: "no-store"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "server_error");
      if (activeView !== "browse") return;
      if (!Array.isArray(result.rooms) || result.rooms.length === 0) {
        target.innerHTML = '<div class="empty-state"><span aria-hidden="true">⌂</span><strong>لا توجد غرف عامة متاحة الآن</strong><p>يمكنك إنشاء غرفة ودعوة أصدقائك.</p></div>';
        return;
      }
      target.innerHTML = result.rooms.map(room => {
        const full = room.playerCount >= room.maxPlayers;
        return `<article class="public-room"><div><strong>${escapeHtml(room.code)}</strong><small>المضيف: ${escapeHtml(room.hostName)} · ${room.playerCount}/${room.maxPlayers} لاعب</small></div><button class="compact-button" type="button" data-modal-action="join-public-room" data-code="${escapeHtml(room.code)}" ${full ? "disabled" : ""}>${full ? "مكتملة" : "انضمام"}</button></article>`;
      }).join("");
    } catch (error) {
      target.innerHTML = '<p class="field-note">تعذر تحميل الغرف. تحقق من اتصالك وحاول مجدداً.</p><button class="compact-button" type="button" data-modal-action="browse-rooms">إعادة المحاولة</button>';
    }
  }


  async function friendsRequest(method, body = null, query = "") {
    if (!authClient) throw new Error("auth_unavailable");
    const { data } = await authClient.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("unauthorized");
    const response = await fetch("/api/friends" + (query ? "?q=" + encodeURIComponent(query) : ""), {
      method,
      headers: { authorization: "Bearer " + token, ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store"
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "friends_error");
    return result;
  }

  function friendRows(items, type) {
    if (!items?.length) return '<p class="field-note">لا يوجد لاعبون هنا حالياً.</p>';
    return items.map(item => {
      let buttons = "";
      if (type === "search") {
        const action = item.relation === "friend" ? "صديق" : item.relation === "outgoing" ? "تم الإرسال" : item.relation === "incoming" ? "راجع الطلبات" : "إضافة";
        const key = item.relation === "none" ? "friend-send" : "";
        buttons = key ? `<button class="compact-button" type="button" data-modal-action="${key}" data-user-id="${escapeHtml(item.id)}">${action}</button>` : `<span class="field-note">${action}</span>`;
      } else if (type === "incoming") {
        buttons = `<button class="compact-button" type="button" data-modal-action="friend-accept" data-user-id="${escapeHtml(item.id)}">قبول</button><button class="compact-button subtle-button" type="button" data-modal-action="friend-decline" data-user-id="${escapeHtml(item.id)}">رفض</button>`;
      } else if (type === "outgoing") {
        buttons = `<button class="compact-button subtle-button" type="button" data-modal-action="friend-cancel" data-user-id="${escapeHtml(item.id)}">إلغاء</button>`;
      } else {
        buttons = `<button class="compact-button subtle-button" type="button" data-modal-action="friend-remove" data-user-id="${escapeHtml(item.id)}">إزالة</button>`;
      }
      const presence = type === "friends"
        ? `<span class="friend-presence ${item.online ? "is-online" : ""}">${item.online ? "متصل" : "غير متصل"}</span>`
        : "";
      return `<article class="friend-row"><span class="friend-avatar" aria-hidden="true">${escapeHtml((item.name || "؟").trim().charAt(0) || "؟")}</span><strong>${escapeHtml(item.name || "لاعب")}</strong>${presence}<div class="friend-actions">${buttons}</div></article>`;
    }).join("");
  }

  async function loadFriends(query = "") {
    const target = $("#friends-data");
    if (!target) return;
    target.innerHTML = '<p class="field-note">جارٍ تحميل القائمة…</p>';
    try {
      const data = await friendsRequest("GET", null, query);
      if (activeView !== "friends") return;
      const section = (heading, rows) => `<section class="friend-section"><h3>${heading}</h3>${rows}</section>`;
      const searchBlock = query.length >= 2
        ? section("نتائج البحث", friendRows(data.search, "search")) : "";
      target.innerHTML = searchBlock +
        section("طلبات واردة", friendRows(data.incoming, "incoming")) +
        section("طلبات مرسلة", friendRows(data.outgoing, "outgoing")) +
        section("الأصدقاء", friendRows(data.friends, "friends"));
    } catch (error) {
      target.innerHTML = '<p class="field-note">تعذر تحميل قائمة الأصدقاء. تحقق من اتصالك وحاول مجدداً.</p>';
    }
  }

  async function runFriendAction(action, userId) {
    const target = $("#friends-data");
    if (target) target.innerHTML = '<p class="field-note">جارٍ تحديث قائمة الأصدقاء…</p>';
    try {
      await friendsRequest("POST", { action, userId, requestId: userId });
      await loadFriends($("#friend-search")?.value.trim() || "");
      announce(action === "send" ? "تم إرسال طلب الصداقة." : "تم تحديث قائمة الأصدقاء.");
    } catch (error) {
      const messages = {
        request_already_sent: "أرسلت طلباً لهذا اللاعب من قبل.",
        request_received: "لديك طلب وارد من هذا اللاعب؛ راجع الطلبات الواردة.",
        user_not_found: "لم نعثر على هذا اللاعب.",
        rate_limited: "تجاوزت عدد المحاولات المسموح. انتظر قليلاً ثم حاول مجدداً.",
        invalid_user: "تعذر تحديد اللاعب المطلوب."
      };
      announce(messages[error.message] || "تعذر تنفيذ العملية. حاول مجدداً.");
      void loadFriends($("#friend-search")?.value.trim() || "");
    }
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }

  function updateName() {
    const name = safeName();
    playerName.textContent = name;
    const avatar = $(".profile-trigger .avatar");
    if (!avatar) return;
    // Keep the profile image mounted when auth state changes; only update the fallback initial.
    if (!avatar.classList.contains("has-profile-image") || !avatar.querySelector("img")) {
      avatar.textContent = name.trim().charAt(0) || "؟";
    }
  }

  function goToPlay(code = "", create = false) {
    if (!authSession?.user || authSession.user.is_anonymous) {
      announce("سجّل الدخول أو أنشئ حساباً أولاً.");
      openModal("profile");
      return;
    }
    try { localStorage.setItem("lunaris_name", safeName()); } catch { /* storage may be unavailable */ }
    const destination = "/play" + (code ? "#" + encodeURIComponent(code) : create ? "?create=1" : "");
    window.location.href = destination;
  }

  document.addEventListener("click", async event => {
    const open = event.target.closest("[data-open]");
    const close = event.target.closest("[data-close]");
    const action = event.target.closest("[data-modal-action]");
    if (open) { openModal(open.dataset.open); if (open.dataset.open === "friends") void loadFriends(); }
    if (close) closeModal();
    if (action) {
      const key = action.dataset.modalAction;
      if (key === "create-room" || key === "open-play") goToPlay("", true);
      else if (key === "browse-rooms") { activeView = "browse"; renderModal(); void loadPublicRooms(); }
      else if (key === "search-friends") { void loadFriends($("#friend-search")?.value.trim() || ""); }
      else if (key === "refresh-friends") { void loadFriends($("#friend-search")?.value.trim() || ""); }
      else if (key === "friend-send") { void runFriendAction("send", action.dataset.userId); }
      else if (key === "friend-accept") { void runFriendAction("accept", action.dataset.userId); }
      else if (key === "friend-decline") { void runFriendAction("decline", action.dataset.userId); }
      else if (key === "friend-cancel") { void runFriendAction("cancel", action.dataset.userId); }
      else if (key === "friend-remove") { void runFriendAction("remove", action.dataset.userId); }
      else if (key === "join-public-room") { const code = action.dataset.code; if (code) goToPlay(code); }
      else if (key === "sign-in" || key === "sign-up") {
        void (async () => {
          if (!authClient) { announce("خدمة الحسابات غير متاحة حالياً."); return; }
          const email = $("#auth-email")?.value.trim();
          const password = $("#auth-password")?.value || "";
          const feedback = $("#auth-feedback");
          if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
            if (feedback) feedback.textContent = "أدخل بريداً صحيحاً وكلمة مرور من 6 أحرف على الأقل.";
            return;
          }
          if (authBusy) return;
          authBusy = true;
          if (feedback) feedback.textContent = "جارٍ الاتصال…";
          try {
            const result = key === "sign-in"
              ? await authClient.auth.signInWithPassword({ email, password })
              : await authClient.auth.signUp({ email, password, options: { data: { display_name: safeName() } } });
            if (result.error) throw result.error;
            authSession = result.data.session || null;
            if (key === "sign-up" && !authSession) {
              if (feedback) feedback.textContent = "أرسلنا رسالة تأكيد إلى بريدك. افتحها ثم ارجع لتسجيل الدخول.";
              return;
            }
            updateName();
            renderModal();
            announce(key === "sign-in" ? "تم تسجيل الدخول." : "تم إنشاء الحساب.");
          } catch (error) {
            if (feedback) feedback.textContent = authMessage(error);
          } finally { authBusy = false; }
        })();
      } else if (key === "sign-out") {
        void (async () => {
          if (!authClient) return;
          const { error } = await authClient.auth.signOut();
          if (error) { announce("تعذر تسجيل الخروج."); return; }
          authSession = null;
          updateName();
          closeModal();
          window.LunarisEntry?.resolve(null);
          announce("تم تسجيل الخروج.");
        })();
      }
      else if (key === "join-room") {
        const input = $("#room-code");
        const feedback = $("#join-feedback");
        const code = (input?.value || "").trim().toUpperCase();
        if (!/^[A-Z0-9]{4,6}-[A-Z0-9]{2,4}$/.test(code)) {
          if (feedback) feedback.textContent = "تحقّق من الرمز. مثال: LUNA-284";
          input?.focus();
          return;
        }
        goToPlay(code);
      } else if (key === "save-name") {
        const input = $("#profile-name");
        const name = input?.value.trim().replace(/\s+/g, " ") || "";
        if (!name || name.length > 20) { announce("اكتب اسماً من 1 إلى 20 حرفاً."); return; }
        try { localStorage.setItem(STORAGE.name, name); } catch { /* storage may be unavailable */ }
        if (authSession?.user) {
          const { error } = await authClient.auth.updateUser({ data: { display_name: name } });
          if (error) { announce("تعذر تحديث اسم اللاعب."); return; }
          authSession = (await authClient.auth.getSession()).data.session;
          await syncPublicProfile();
        }
        updateName();
        renderModal();
        announce(authSession?.user && !authSession.user.is_anonymous ? "تم تحديث اسم الحساب." : "تم حفظ الاسم على هذا الجهاز.");
      } else if (key === "history" || key === "leaderboard" || key === "rules" || key === "roles" || key === "help" || key === "about") {
        activeView = key;
        renderModal();
        if (key === "history" || key === "leaderboard") void loadMatchData(key);
        modal.focus();
      } else if (key === "reload-match-data") {
        if (activeView === "history" || activeView === "leaderboard") void loadMatchData(activeView);
      }
    }
  });

  backdrop.addEventListener("click", event => {
    if (event.target === backdrop) closeModal();
  });

  content.addEventListener("change", event => {
    if (event.target.id === "sound-toggle") {
      try { localStorage.setItem(STORAGE.muted, event.target.checked ? "0" : "1"); } catch { /* storage may be unavailable */ }
      announce(event.target.checked ? "تم تشغيل المؤثرات الصوتية." : "تم كتم المؤثرات الصوتية.");
    }
    if (event.target.id === "language-select") {
      try { localStorage.setItem(STORAGE.language, event.target.value); } catch { /* storage may be unavailable */ }
    }
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeModal();
    if (event.key === "Tab" && !backdrop.hidden) {
      const focusable = [...modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]')];
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });

  updateName();
  void initAuth();
})();