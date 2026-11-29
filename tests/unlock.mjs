import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const js = await readFile(new URL("../unlock.js", import.meta.url), "utf8");
const loginHtml = await readFile(new URL("../index.html", import.meta.url), "utf8");
const plannerHtml = await readFile(new URL("../planner.html", import.meta.url), "utf8");
const build = await readFile(new URL("../scripts/build.mjs", import.meta.url), "utf8");
assert(loginHtml.includes("<form>"));
assert(loginHtml.includes("unlock.js?v=shared-1"));
assert(plannerHtml.includes("src/main.js"));
assert(plannerHtml.includes("charmy:shared-session"));
assert(build.includes("planner.html"));
assert(!build.includes("protect.mjs"));
assert(!js.includes("crypto.subtle"));
assert(!js.includes("serviceWorker.register"));

async function scenario(password, blockStorage = false) {
  const input = { value: password, type: "password", focus() {}, setAttribute() {} };
  const message = { textContent: "" };
  const toggle = { setAttribute() {} };
  let submit, destination = null, stored = null;
  const form = { querySelector: () => ({ disabled: false }), addEventListener(type, callback) {
    assert.equal(type, "submit");
    submit = callback;
  } };
  const document = { querySelector(selector) {
    return { form, "#password": input, "#message": message, "#togglePassword": toggle }[selector];
  } };
  const sessionStorage = { setItem(key, value) {
    if (blockStorage) throw Error("blocked");
    stored = [key, value];
  } };
  const location = { href: "https://site.test/charmy-plan/" };
  const window = { location: { assign(url) { destination = url; } } };
  const calendarRequest = async (action, { password }) => {
    assert.equal(action, "login");
    if (password !== "test-password") throw Error("Senha incorreta.");
    return { token: "test-session" };
  };
  vm.runInNewContext(js.replace(/^import .*\n/, ""), {
    document, sessionStorage, window, location, navigator: {}, URL,
    calendarRequest, SESSION_KEY: "charmy:shared-session",
  });
  let prevented = false;
  await submit({ preventDefault() { prevented = true; } });
  assert(prevented);
  return { destination, message: message.textContent, stored, input };
}

const good = await scenario("test-password");
assert.equal(good.destination, "https://site.test/charmy-plan/planner.html");
assert.equal(good.stored?.[0], "charmy:shared-session");
assert.equal(good.stored?.[1], "test-session");
assert.equal(good.input.value, "");
const bad = await scenario("senha-errada");
assert.equal(bad.destination, null);
assert.match(bad.message, /Senha incorreta/);
const unavailable = await scenario("test-password", true);
assert.equal(unavailable.destination, null);
assert.match(unavailable.message, /bloqueou/);
console.log("OK: login simples, erro de senha, sessão, redirecionamento e build sem criptografia.");
