import { calendarRequest, SESSION_KEY } from "./src/services/shared-calendar.js";

"use strict";

const form = document.querySelector("form");
const passwordInput = document.querySelector("#password");
const message = document.querySelector("#message");
const togglePassword = document.querySelector("#togglePassword");

if (passwordInput && togglePassword) {
  togglePassword.onclick = () => {
    const visible = passwordInput.type === "password";
    passwordInput.type = visible ? "text" : "password";
    togglePassword.setAttribute("aria-label", visible ? "Ocultar senha" : "Mostrar senha");
    togglePassword.setAttribute("aria-pressed", String(visible));
    passwordInput.focus();
  };
}

// Retire the OLD encrypted site's Service Worker without registering another.
// Cleanup is best-effort and never blocks submitting the login form.
function cleanupOldSite() {
  const base = new URL("./", location.href);
  try {
    if (navigator.serviceWorker?.getRegistrations) {
      navigator.serviceWorker.getRegistrations().then((registrations) =>
        Promise.all(registrations
          .filter((registration) => registration.scope === base.href)
          .map((registration) => registration.unregister()))
      ).catch(() => {});
    }
  } catch { /* Some embedded browsers restrict worker access. */ }
  try {
    if (globalThis.caches?.keys) {
      caches.keys().then(async (names) => {
        for (const name of names) {
          const cache = await caches.open(name);
          for (const request of await cache.keys()) {
            const url = new URL(request.url);
            if (url.origin === base.origin && url.pathname.startsWith(base.pathname))
              await cache.delete(request);
          }
        }
      }).catch(() => {});
    }
  } catch { /* Cache Storage may be disabled; login still works. */ }
}
cleanupOldSite();

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;
  message.textContent = "";
  try {
    const { token } = await calendarRequest("login", { password: passwordInput.value });
    try {
      sessionStorage.setItem(SESSION_KEY, token);
    } catch {
      message.textContent = "Este navegador bloqueou o armazenamento de sessão.";
      return;
    }
    passwordInput.value = "";
    window.location.assign(new URL("planner.html", location.href).href);
  } catch (error) {
    message.textContent = error.message || "Não foi possível entrar. Tente novamente.";
    passwordInput.focus();
  } finally {
    submit.disabled = false;
  }
});
