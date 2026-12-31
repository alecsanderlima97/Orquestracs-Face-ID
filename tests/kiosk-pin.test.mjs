import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  clearKioskPinFailures,
  createKioskExitPin,
  kioskPinProblem,
  kioskPinWaitSeconds,
  matchesKioskExitPin,
  recordKioskPinFailure,
} from "../lib/face-id/kiosk-pin.ts";

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  };
}

test("PIN exige 6 numeros e recusa os obvios", () => {
  for (const pin of ["", "12345", "1234567", "12a456", "111111", "123456", "654321", "567890", "098765"]) {
    assert.notEqual(kioskPinProblem(pin), "", pin);
  }
  assert.equal(kioskPinProblem("482915"), "");
});

test("PIN salvo nao guarda o numero e so o PIN certo confere", async () => {
  const saved = await createKioskExitPin("482915");
  assert.doesNotMatch(JSON.stringify(saved), /482915/);
  assert.equal(await matchesKioskExitPin("482915", saved), true);
  assert.equal(await matchesKioskExitPin("482916", saved), false);
  assert.equal(await matchesKioskExitPin("", saved), false);
  assert.notEqual((await createKioskExitPin("482915")).hash, saved.hash, "cada PIN salvo usa um sal proprio");
  await assert.rejects(createKioskExitPin("111111"));
});

test("registro incompleto ou adulterado nunca libera a saida", async () => {
  const saved = await createKioskExitPin("482915");
  for (const broken of [{}, { ...saved, hash: "" }, { ...saved, hash: undefined }, { ...saved, salt: "" }, { ...saved, salt: "zz" }, { ...saved, iterations: 1 }, { ...saved, iterations: 1e12 }]) {
    assert.equal(await matchesKioskExitPin("482915", broken), false);
  }
});

test("cinco erros travam por um minuto, mesmo recarregando, e so nesta empresa", () => {
  const storage = memoryStorage();
  const now = 1_000_000;
  for (let i = 0; i < 4; i++) recordKioskPinFailure(storage, "a", now);
  assert.equal(kioskPinWaitSeconds(storage, "a", now), 0);
  recordKioskPinFailure(storage, "a", now);
  assert.equal(kioskPinWaitSeconds(storage, "a", now), 60);
  assert.equal(kioskPinWaitSeconds(storage, "a", now + 59_500), 1);
  assert.equal(kioskPinWaitSeconds(storage, "a", now + 60_000), 0);
  assert.equal(kioskPinWaitSeconds(storage, "a", now - 86_400_000), 60, "relogio atrasado nao prende por horas");
  assert.equal(kioskPinWaitSeconds(storage, "b", now), 0);
  clearKioskPinFailures(storage, "a");
  assert.equal(kioskPinWaitSeconds(storage, "a", now), 0);
});

test("com PIN ativo, a sala de ponto nao oferece Google, senha nem saida que solte a trava", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.match(page, /const confirmWithAccount = exitPinStatus === "ready" && !exitPin;/);
  assert.match(page, /\{confirmWithAccount && canExitWithGoogle && \(/);
  assert.match(page, /\{confirmWithAccount && canExitWithPassword && \(/);
  const logout = page.match(/async function handleKioskLogout\(\) \{[\s\S]*?\n  \}/)?.[0] || "";
  assert.match(logout, /signOut\(auth\)/);
  assert.doesNotMatch(logout, /clearKioskLock/);
});
