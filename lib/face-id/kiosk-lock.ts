// Trava de tela da Sala de ponto: lembra, neste aparelho, que o quiosque ainda nao foi encerrado pelo responsavel.
// Nao e fronteira de seguranca: quem protege os dados sao as regras do Firestore e as Functions.
const KIOSK_LOCK_KEY = "orquestracs-kiosk-lock";

type KioskLock = { tenantId: string; uid: string };
type LockStorage = Pick<Storage, "getItem" | "removeItem" | "setItem">;

export function saveKioskLock(storage: LockStorage, lock: KioskLock) {
  try {
    storage.setItem(KIOSK_LOCK_KEY, JSON.stringify({ tenantId: lock.tenantId, uid: lock.uid }));
  } catch (error) {
    console.warn("Este navegador não guardou a trava da sala de ponto.", error);
  }
}

// Empresa em que a conta deixou a sala de ponto aberta; vazio quando nao ha trava ou ela e de outra conta.
export function readKioskLock(storage: LockStorage, uid: string) {
  try {
    const lock = JSON.parse(storage.getItem(KIOSK_LOCK_KEY) || "null") as Partial<KioskLock> | null;
    return lock?.uid === uid && typeof lock.tenantId === "string" ? lock.tenantId : "";
  } catch {
    return "";
  }
}

export function clearKioskLock(storage: LockStorage) {
  try {
    storage.removeItem(KIOSK_LOCK_KEY);
  } catch (error) {
    console.warn("Este navegador não removeu a trava da sala de ponto.", error);
  }
}

// Escolhe a empresa ao abrir o sistema e diz se a tela volta para a sala de ponto.
// Quem perdeu o acesso de gestao (ou virou leitor) nao fica preso no quiosque.
export function resolveStartupAccess<Access extends { role: string; tenantId: string }>(
  accesses: Access[],
  rememberedTenantId: string | null,
  lockedTenantId: string,
) {
  const locked = accesses.find((item) => item.tenantId === lockedTenantId && item.role !== "reader");
  return {
    access: locked || accesses.find((item) => item.tenantId === rememberedTenantId) || accesses[0] || null,
    resumeKiosk: Boolean(locked),
  };
}
