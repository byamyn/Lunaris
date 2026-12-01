(() => {
  "use strict";
  const content = document.querySelector("#modal-content");
  const title = document.querySelector("#modal-title");
  const backdrop = document.querySelector("#modal-backdrop");
  if (!content || !title || !backdrop) return;

  let clientPromise;
  let requestVersion = 0;

  async function getClient() {
    if (!clientPromise) {
      clientPromise = (async () => {
        const response = await fetch("/api/config", { cache: "force-cache" });
        if (!response.ok || !window.supabase?.createClient) throw new Error("auth_unavailable");
        const config = await response.json();
        return window.supabase.createClient(config.url, config.publishableKey, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });
      })();
    }
    return clientPromise;
  }

  function safeText(value) {
    return String(value ?? "").replace(/[&<>"']/g, char =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }

  function avatarMarkup(url, name) {
    const safeUrl = typeof url === "string" && /^https:\/\//i.test(url) ? url : "";
    return safeUrl
      ? '<img class="profile-avatar-image" src="' + safeText(safeUrl) + '" alt="" referrerpolicy="no-referrer">'
      : '<span class="profile-avatar-fallback" aria-hidden="true">' + safeText((name || "؟").trim().charAt(0) || "؟") + '</span>';
  }

  function statsMarkup(stats) {
    const entries = [
      ["المباريات", stats.gamesPlayed], ["الانتصارات", stats.wins],
      ["الخسائر", stats.losses], ["نسبة الفوز", stats.winRate + "%"]
    ];
    return '<div class="profile-stats">' + entries.map(([label, value]) =>
      '<div class="profile-stat"><strong>' + safeText(value) + '</strong><small>' + label + '</small></div>'
    ).join("") + '</div>';
  }

  function achievementsMarkup(stats) {
    const games = Number(stats.gamesPlayed) || 0;
    const wins = Number(stats.wins) || 0;
    const achievements = [
      { icon: "✦", title: "أول ليلة", detail: "أكمل أول مباراة", current: games, target: 1 },
      { icon: "☾", title: "وجه مألوف", detail: "أكمل 5 مباريات", current: games, target: 5 },
      { icon: "♜", title: "من أهل القرية", detail: "أكمل 10 مباريات", current: games, target: 10 },
      { icon: "⚔", title: "أول انتصار", detail: "اربح أول مباراة", current: wins, target: 1 },
      { icon: "♛", title: "صاحب خبرة", detail: "اربح 5 مباريات", current: wins, target: 5 },
      { icon: "★", title: "أسطورة الليل", detail: "اربح 10 مباريات", current: wins, target: 10 }
    ];
    return '<div class="profile-achievements">' + achievements.map(item => {
      const unlocked = item.current >= item.target;
      const progress = Math.min(item.current, item.target);
      return '<article class="achievement-card' + (unlocked ? ' is-unlocked' : ' is-locked') + '">' +
        '<span class="achievement-icon" aria-hidden="true">' + item.icon + '</span>' +
        '<span class="achievement-copy"><strong>' + item.title + '</strong><small>' + item.detail + '</small></span>' +
        '<span class="achievement-state">' + (unlocked ? 'مفتوحة' : progress + '/' + item.target) + '</span>' +
      '</article>';
    }).join("") + '</div>';
  }

  function historyMarkup(items) {
    if (!items.length) return '<p class="field-note">لا توجد مباريات مسجلة حتى الآن.</p>';
    const roles = { wolf: "المستذئب", villager: "القروي", seer: "العرّافة", witch: "الساحرة", hunter: "الصياد", guard: "الحارس" };
    return '<div class="profile-recent">' + items.map(item => {
      const date = item.endedAt ? new Date(item.endedAt).toLocaleDateString("ar-DZ") : "—";
      return '<div class="profile-recent-row"><strong>' + (item.won ? "فوز" : "خسارة") +
        '</strong><span>' + safeText(roles[item.role] || "لاعب") + '</span><small>' + safeText(date) + '</small></div>';
    }).join("") + '</div>';
  }

  async function loadProfile(panel, version) {
    try {
      const client = await getClient();
      const { data } = await client.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("unauthorized");
      const response = await fetch("/api/profile", { headers: { authorization: "Bearer " + token }, cache: "no-store" });
      if (!response.ok) throw new Error("profile_unavailable");
      const dataJson = await response.json();
      if (version !== requestVersion || !panel.isConnected) return;
      const profile = dataJson.profile || {};
      const avatar = panel.querySelector("[data-profile-avatar]");
      const input = panel.querySelector("#profile-avatar-url");
      if (avatar) avatar.innerHTML = avatarMarkup(profile.avatar_url, profile.display_name);
      const homeAvatar = document.querySelector(".profile-trigger .avatar");
      if (homeAvatar) {
        homeAvatar.innerHTML = avatarMarkup(profile.avatar_url, profile.display_name);
        homeAvatar.classList.toggle("has-profile-image", !!profile.avatar_url);
      }
      if (input) input.value = profile.avatar_url || "";
      const stats = dataJson.stats || { gamesPlayed: 0, wins: 0, losses: 0, winRate: 0 };
      panel.querySelector("[data-profile-stats]").innerHTML = statsMarkup(stats);
      panel.querySelector("[data-profile-achievements]").innerHTML = achievementsMarkup(stats);
      panel.querySelector("[data-profile-history]").innerHTML = historyMarkup(dataJson.history || []);
    } catch {
      if (version === requestVersion && panel.isConnected) {
        panel.querySelector("[data-profile-stats]").innerHTML = '<p class="field-note">تعذر تحميل الإحصائيات.</p>';
        panel.querySelector("[data-profile-history]").innerHTML = "";
      }
    }
  }

  function mount() {
    if (backdrop.hidden || title.textContent.trim() !== "الملف الشخصي") return;
    if (content.querySelector("#profile-enhancements")) return;
    const panel = document.createElement("section");
    panel.id = "profile-enhancements";
    panel.innerHTML = '<div class="profile-extra-head"><div class="profile-avatar-preview" data-profile-avatar><span class="profile-avatar-fallback">؟</span></div><div><strong>إحصائيات اللاعب</strong><small>ملخص أدائك في القرية</small></div></div>' +
      '<div data-profile-stats><p class="field-note">جارٍ تحميل الإحصائيات…</p></div>' +
      '<div class="profile-achievements-wrap"><strong>الإنجازات</strong><div data-profile-achievements><p class="field-note">جارٍ احتساب الإنجازات…</p></div></div>' +
      '<div class="profile-avatar-editor"><label class="field-label" for="profile-avatar-url">رابط الصورة الرمزية (HTTPS)</label><input id="profile-avatar-url" type="url" inputmode="url" maxlength="500" placeholder="https://example.com/avatar.png"><button class="compact-button" type="button" data-profile-save>حفظ الصورة</button><p class="field-note" data-profile-feedback>استخدم رابط صورة مباشر يبدأ بـ https://</p></div>' +
      '<div class="profile-recent-wrap"><strong>آخر المباريات</strong><div data-profile-history><p class="field-note">جارٍ التحميل…</p></div></div>';
    const summary = content.querySelector(".profile-summary");
    if (summary) summary.insertAdjacentElement("afterend", panel);
    else content.prepend(panel);
    const version = ++requestVersion;
    void loadProfile(panel, version);
  }

  content.addEventListener("click", async event => {
    const button = event.target.closest("[data-profile-save]");
    if (!button) return;
    const panel = content.querySelector("#profile-enhancements");
    const input = panel?.querySelector("#profile-avatar-url");
    const feedback = panel?.querySelector("[data-profile-feedback]");
    if (!panel || !input || !feedback) return;
    const value = input.value.trim();
    if (value && (!/^https:\/\//i.test(value) || value.length > 500)) {
      feedback.textContent = "أدخل رابط صورة صحيحاً يبدأ بـ https://";
      return;
    }
    button.disabled = true;
    feedback.textContent = "جارٍ حفظ الصورة…";
    try {
      const client = await getClient();
      const { data } = await client.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("unauthorized");
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { authorization: "Bearer " + token, "content-type": "application/json" },
        body: JSON.stringify({ avatarUrl: value || null }), cache: "no-store"
      });
      if (!response.ok) throw new Error("save_failed");
      feedback.textContent = "تم حفظ الصورة الرمزية.";
      const currentName = content.querySelector(".profile-summary strong")?.textContent || "؟";
      panel.querySelector("[data-profile-avatar]").innerHTML = avatarMarkup(value, currentName);
      const homeAvatar = document.querySelector(".profile-trigger .avatar");
      if (homeAvatar) {
        homeAvatar.innerHTML = avatarMarkup(value, currentName);
        homeAvatar.classList.toggle("has-profile-image", !!value);
      }
    } catch {
      feedback.textContent = "تعذر حفظ الصورة. تحقق من اتصالك والرابط.";
    } finally {
      button.disabled = false;
    }
  });

  const observer = new MutationObserver(mount);
  observer.observe(content, { childList: true, subtree: true });
  observer.observe(title, { childList: true, characterData: true, subtree: true });
  observer.observe(backdrop, { attributes: true, attributeFilter: ["hidden"] });
  mount();
})();
