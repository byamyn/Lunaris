(() => {
  const menuButton = document.querySelector(".menu-toggle");
  const nav = document.querySelector("#primary-nav");
  const toast = document.querySelector("#toast");
  const roomInput = document.querySelector("#room-code");
  const joinForm = document.querySelector("#join-form");
  const joinFeedback = document.querySelector("#join-feedback");
  let toastTimer;

  function announce(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 3400);
  }

  function closeMenu() {
    if (!menuButton || !nav) return;
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-label", "فتح القائمة");
    nav.classList.remove("is-open");
  }

  if (menuButton && nav) {
    menuButton.addEventListener("click", () => {
      const isOpen = menuButton.getAttribute("aria-expanded") === "true";
      menuButton.setAttribute("aria-expanded", String(!isOpen));
      menuButton.setAttribute("aria-label", isOpen ? "فتح القائمة" : "إغلاق القائمة");
      nav.classList.toggle("is-open", !isOpen);
    });
    nav.querySelectorAll("a").forEach(link => link.addEventListener("click", closeMenu));
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeMenu();
    });
    document.addEventListener("click", event => {
      if (!nav.contains(event.target) && !menuButton.contains(event.target)) closeMenu();
    });
  }

  if (roomInput) {
    roomInput.addEventListener("input", () => {
      const clean = roomInput.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 10);
      if (roomInput.value !== clean) roomInput.value = clean;
      roomInput.setAttribute("aria-invalid", "false");
      if (joinFeedback) joinFeedback.textContent = "";
    });
  }

  if (joinForm && roomInput && joinFeedback) {
    joinForm.addEventListener("submit", event => {
      event.preventDefault();
      const code = roomInput.value.trim();
      if (!code) {
        joinFeedback.textContent = "أدخل رمز الغرفة أولاً.";
        roomInput.setAttribute("aria-invalid", "true");
        roomInput.focus();
        return;
      }
      if (!/^[A-Z0-9]{4,6}-[A-Z0-9]{2,4}$/.test(code)) {
        joinFeedback.textContent = "تحقّق من صيغة الرمز. مثال: LUNA-284";
        roomInput.setAttribute("aria-invalid", "true");
        roomInput.focus();
        return;
      }
      roomInput.setAttribute("aria-invalid", "false");
      joinFeedback.textContent = "تم قبول صيغة الرمز. ربط الغرف بالخادم غير مفعّل في هذه النسخة.";
    });
  }

  document.querySelectorAll("[data-action]").forEach(button => {
    button.addEventListener("click", () => {
      const action = button.dataset.action;
      if (action === "create-room") {
        announce("إنشاء الغرف سيُتاح بعد ربط خادم اللعبة.");
      } else if (action === "quick-play") {
        announce("البحث عن لاعبين يحتاج إلى خدمة المطابقة والخادم.");
      }
    });
  });

  const sections = [...document.querySelectorAll("main section[id]")];
  const navLinks = [...document.querySelectorAll(".nav-link")];
  if ("IntersectionObserver" in window && sections.length && navLinks.length) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        navLinks.forEach(link => {
          const active = link.getAttribute("href") === "#" + entry.target.id;
          link.classList.toggle("active", active);
          if (active) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        });
      });
    }, { rootMargin: "-35% 0px -55% 0px" });
    sections.forEach(section => observer.observe(section));
  }
})();