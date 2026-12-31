// PIN para encerrar a Sala de ponto. Fica na ficha da empresa, sempre derivado (PBKDF2 + sal), nunca em texto.
// E uma trava de tela: quem protege os dados continua sendo as regras do Firestore e as Functions.
export type KioskExitPin = { hash: string; iterations: number; salt: string };

const PIN_ITERATIONS = 200_000;
const MAX_FAILURES = 5;
const LOCK_MS = 60_000;

type AttemptStorage = Pick<Storage, "getItem" | "removeItem" | "setItem">;

const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const fromHex = (value: string) => Uint8Array.from(value.match(/../g) || [], (pair) => Number.parseInt(pair, 16));

async function derivePin(pin: string, salt: string, iterations: number) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ hash: "SHA-256", iterations, name: "PBKDF2", salt: fromHex(salt) }, key, 256);
  return toHex(new Uint8Array(bits));
}

// Vazio quando o PIN serve; senao, o motivo para mostrar na tela.
export function kioskPinProblem(pin: string) {
  if (!/^\d{6}$/.test(pin)) return "O PIN precisa ter 6 números.";
  if (/^(\d)\1+$/.test(pin) || "01234567890".includes(pin) || "09876543210".includes(pin)) {
    return "Escolha um PIN menos óbvio: evite números repetidos ou em sequência.";
  }
  return "";
}

export async function createKioskExitPin(pin: string): Promise<KioskExitPin> {
  const problem = kioskPinProblem(pin);
  if (problem) throw new Error(problem);
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  return { hash: await derivePin(pin, salt, PIN_ITERATIONS), iterations: PIN_ITERATIONS, salt };
}

// Registro incompleto ou adulterado nunca libera a saida.
export async function matchesKioskExitPin(pin: string, saved: Partial<KioskExitPin>) {
  const { hash, iterations, salt } = saved;
  if (typeof hash !== "string" || hash.length !== 64 || typeof salt !== "string" || !/^[0-9a-f]{32}$/.test(salt)) return false;
  if (typeof iterations !== "number" || !Number.isInteger(iterations) || iterations < 100_000 || iterations > 1_000_000) return false;
  return (await derivePin(pin, salt, iterations)) === hash;
}

// Limite de tentativas neste aparelho: recarregar a pagina nao zera a contagem.
const attemptsKey = (companyId: string) => `orquestracs-kiosk-pin-attempts:${companyId}`;

function readAttempts(storage: AttemptStorage, companyId: string) {
  try {
    const saved = JSON.parse(storage.getItem(attemptsKey(companyId)) || "null");
    return { failures: Number(saved?.failures) || 0, lockedUntil: Number(saved?.lockedUntil) || 0 };
  } catch {
    return { failures: 0, lockedUntil: 0 };
  }
}

// Segundos que faltam para tentar de novo; o teto cobre relogio do aparelho alterado.
export function kioskPinWaitSeconds(storage: AttemptStorage, companyId: string, now = Date.now()) {
  return Math.ceil(Math.min(Math.max(readAttempts(storage, companyId).lockedUntil - now, 0), LOCK_MS) / 1000);
}

export function recordKioskPinFailure(storage: AttemptStorage, companyId: string, now = Date.now()) {
  const failures = readAttempts(storage, companyId).failures + 1;
  const locked = failures >= MAX_FAILURES;
  try {
    storage.setItem(attemptsKey(companyId), JSON.stringify({ failures: locked ? 0 : failures, lockedUntil: locked ? now + LOCK_MS : 0 }));
  } catch (error) {
    console.warn("Este navegador não guardou a contagem de tentativas do PIN.", error);
  }
}

export function clearKioskPinFailures(storage: AttemptStorage, companyId: string) {
  try {
    storage.removeItem(attemptsKey(companyId));
  } catch (error) {
    console.warn("Este navegador não limpou a contagem de tentativas do PIN.", error);
  }
}
