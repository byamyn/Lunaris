(() => {
  "use strict";

  const splash = document.getElementById("lunaris-splash");
  const auth = document.getElementById("lunaris-entry");
  const home = document.getElementById("main");
  const accountButton = document.getElementById("entry-account");
  const guestButton = document.getElementById("entry-guest");
  const profileButton = document.querySelector('[data-open="profile"]');

  if (!splash || !auth || !home) return;
  document.body.classList.add("entry-active");
  home.inert = true;
  home.setAttribute("aria-hidden", "true");

  function showLogin() {
    splash.hidden = true;
    auth.hidden = false;
    const first = auth.querySelector("button");
    first?.focus({ preventScroll: true });
  }

  function enterHome() {
    auth.hidden = true;
    home.inert = false;
    home.removeAttribute("aria-hidden");
    document.body.classList.remove("entry-active");
  }

  window.setTimeout(showLogin, 1350);

  accountButton?.addEventListener("click", () => {
    enterHome();
    profileButton?.click();
  });

  guestButton?.addEventListener("click", enterHome);
})();
