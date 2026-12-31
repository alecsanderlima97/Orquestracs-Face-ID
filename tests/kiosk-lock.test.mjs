import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { clearKioskLock, readKioskLock, resolveStartupAccess, saveKioskLock } from "../lib/face-id/kiosk-lock.ts";

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  };
}

const blockedStorage = {
  getItem() { throw new Error("bloqueado"); },
  removeItem() { throw new Error("bloqueado"); },
  setItem() { throw new Error("bloqueado"); },
};

const accesses = [
  { role: "owner", tenantId: "empresa-a" },
  { role: "admin", tenantId: "empresa-b" },
  { role: "reader", tenantId: "empresa-c" },
];

test("a trava sobrevive ao recarregar e so sai quando o responsavel encerra", () => {
  const storage = memoryStorage();
  assert.equal(readKioskLock(storage, "ana"), "");
  saveKioskLock(storage, { tenantId: "empresa-b", uid: "ana" });
  assert.equal(readKioskLock(storage, "ana"), "empresa-b");
  assert.equal(readKioskLock(storage, "ana"), "empresa-b");
  clearKioskLock(storage);
  assert.equal(readKioskLock(storage, "ana"), "");
});

test("a trava de uma conta nao prende outra conta no mesmo aparelho", () => {
  const storage = memoryStorage();
  saveKioskLock(storage, { tenantId: "empresa-a", uid: "ana" });
  assert.equal(readKioskLock(storage, "bia"), "");
});

test("valor invalido ou navegador sem armazenamento nao quebra a tela", () => {
  const storage = memoryStorage();
  for (const invalid of ["{", "null", "1", "[]", '{"uid":"ana"}', '{"uid":"ana","tenantId":5}']) {
    storage.setItem("orquestracs-kiosk-lock", invalid);
    assert.equal(readKioskLock(storage, "ana"), "");
  }
  saveKioskLock(blockedStorage, { tenantId: "empresa-a", uid: "ana" });
  clearKioskLock(blockedStorage);
  assert.equal(readKioskLock(blockedStorage, "ana"), "");
});

test("ao abrir, volta para a sala de ponto da empresa em que ela ficou aberta", () => {
  assert.deepEqual(resolveStartupAccess(accesses, "empresa-a", "empresa-b"), { access: accesses[1], resumeKiosk: true });
});

test("sem trava, abre a ultima empresa usada, como antes", () => {
  assert.deepEqual(resolveStartupAccess(accesses, "empresa-b", ""), { access: accesses[1], resumeKiosk: false });
  assert.deepEqual(resolveStartupAccess(accesses, null, ""), { access: accesses[0], resumeKiosk: false });
  assert.deepEqual(resolveStartupAccess([], "empresa-b", ""), { access: null, resumeKiosk: false });
});

test("leitor ou conta sem acesso a empresa travada nao fica preso", () => {
  assert.deepEqual(resolveStartupAccess(accesses, "empresa-a", "empresa-c"), { access: accesses[0], resumeKiosk: false });
  assert.deepEqual(resolveStartupAccess(accesses, "empresa-a", "removida"), { access: accesses[0], resumeKiosk: false });
});

test("a tela grava a trava ao entrar, restaura antes de liberar o painel e so limpa apos a confirmacao", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const body = (start, end) => page.slice(page.indexOf(start), page.indexOf(end, page.indexOf(start)));

  assert.match(body("function go(section: Section)", "async function demoAction("), /saveKioskLock\(/);

  const refresh = body("async function refreshAccess(", "useEffect(");
  assert.ok(refresh.indexOf('if (resumeKiosk) setActive("Sala de ponto")') > 0);
  assert.ok(refresh.indexOf('if (resumeKiosk) setActive("Sala de ponto")') < refresh.indexOf("setAccessLoading(false)"));

  const exit = body("async function handleKioskExit(", "async function saveAuthenticationPreferences(");
  assert.ok(exit.indexOf("clearKioskLock(") > exit.indexOf("reauthenticateWithCredential(user, credential)"));

  const logout = body("async function handleLogout()", "async function handleKioskExit(");
  assert.ok(logout.indexOf("clearKioskLock(") > logout.indexOf("signOut(auth)"));
});
