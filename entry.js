(() => {
  "use strict";

  const splash = document.getElementById("lunaris-splash");
  const auth = document.getElementById("lunaris-entry");
  const home = document.getElementById("main");
  const accountButton = document.getElementById("entry-account");
  const profileButton = document.querySelector('[data-open="profile"]');

  if (!splash || !auth || !home) return;
  document.body.classList.add("entry-active");
  home.inert = true;
  home.setAttribute("aria-hidden", "true");

  function showLogin() {
    splash.hidden = true;
    auth.hidden = false;
    home.inert = true;
    home.setAttribute("aria-hidden", "true");
  }

  function enterHome() {
    splash.hidden = true;
    auth.hidden = true;
    home.inert = false;
    home.removeAttribute("aria-hidden");
    document.body.classList.remove("entry-active");
  }

  // app.js calls resolve only after Supabase has restored and checked the saved session.
  window.LunarisEntry = {
    resolve(session) {
      if (session?.user && !session.user.is_anonymous) enterHome();
      else showLogin();
    }
  };

  accountButton?.addEventListener("click", () => {
    enterHome();
    profileButton?.click();
  });
})();