"use client";

import { useEffect, useState } from "react";
import { kioskPinProblem } from "@/lib/face-id/kiosk-pin";
import { getKioskExitPin, removeKioskExitPin, saveKioskExitPin } from "@/lib/services/kiosk-exit-pin";

type PinStatus = "loading" | "active" | "absent" | "error";

export function KioskExitPinSettings({ canEdit, companyId }: { canEdit: boolean; companyId: string }) {
  const [status, setStatus] = useState<PinStatus>("loading");
  const [attempt, setAttempt] = useState(0);
  const [pin, setPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);

  useEffect(() => {
    let mounted = true;
    getKioskExitPin(companyId)
      .then((saved) => { if (mounted) setStatus(saved ? "active" : "absent"); })
      .catch((error) => {
        console.error("Não foi possível consultar o PIN da sala de ponto.", error);
        if (mounted) setStatus("error");
      });
    return () => { mounted = false; };
  }, [attempt, companyId]);

  async function run(action: () => Promise<void>, next: PinStatus, success: string) {
    setSaving(true);
    setFeedback(null);
    try {
      await action();
      setStatus(next);
      setPin("");
      setConfirmation("");
      setFeedback({ error: false, text: success });
    } catch (error) {
      console.error(error);
      setFeedback({ error: true, text: "Não foi possível salvar. Confira a internet, sua permissão e se a empresa já está cadastrada." });
    } finally {
      setSaving(false);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const problem = kioskPinProblem(pin) || (pin !== confirmation ? "Os dois PINs não são iguais." : "");
    if (problem) {
      setFeedback({ error: true, text: problem });
      return;
    }
    void run(() => saveKioskExitPin(companyId, pin), "active", "PIN salvo. Ele já vale em todos os aparelhos desta empresa.");
  }

  function remove() {
    if (!window.confirm("Remover o PIN? A saída da Sala de ponto volta a pedir o Google ou a senha da conta.")) return;
    void run(() => removeKioskExitPin(companyId), "absent", "PIN removido.");
  }

  const locked = !canEdit || saving;
  return (
    <section aria-labelledby="kiosk-pin-title" className="app-panel overflow-hidden">
      <div className="app-panel-heading app-panel-heading-soft">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#187e69]">Sala de ponto</p>
        <h2 className="mt-1 text-lg font-semibold text-[#102a35]" id="kiosk-pin-title">PIN para sair da Sala de ponto</h2>
        <p className="mt-1 max-w-3xl text-sm leading-5 text-[#526773]">
          Com o PIN ativo, só ele encerra a Sala de ponto. Recomendado para quem entra pelo Google, porque a conta pode ficar aberta no tablet. Não é o PIN dos colaboradores.
        </p>
      </div>
      <div className="app-panel-content">
        {status === "loading" && <p className="text-sm text-[#526773]" role="status">Consultando o PIN...</p>}
        {status === "error" && (
          <div className="flex flex-wrap items-center gap-3" role="alert">
            <p className="text-sm font-medium text-[#b42318]">Não foi possível consultar o PIN. Confira a internet.</p>
            <button className="secondary-button" onClick={() => { setStatus("loading"); setAttempt((value) => value + 1); }} type="button">Tentar novamente</button>
          </div>
        )}
        {(status === "active" || status === "absent") && (
          <form className="grid gap-4" onSubmit={submit}>
            <p className="text-sm font-semibold text-[#102a35]">{status === "active" ? "PIN ativo" : "Nenhum PIN criado"}</p>
            <div className="grid gap-3 sm:max-w-xl sm:grid-cols-2">
              <label className="app-field">
                {status === "active" ? "Novo PIN (6 números)" : "PIN (6 números)"}
                <input autoComplete="off" className="input" disabled={locked} inputMode="numeric" maxLength={6} name="kiosk-exit-pin" onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))} type="password" value={pin} />
              </label>
              <label className="app-field">
                Repita o PIN
                <input autoComplete="off" className="input" disabled={locked} inputMode="numeric" maxLength={6} name="kiosk-exit-pin-confirmation" onChange={(event) => setConfirmation(event.target.value.replace(/\D/g, ""))} type="password" value={confirmation} />
              </label>
            </div>
            <p className="max-w-3xl text-xs leading-5 text-[#60717d]">
              Esqueceu? Entre no sistema por outro aparelho, com conta de administrador, e salve um PIN novo aqui.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button className="primary-button" disabled={locked} type="submit">{saving ? "Salvando..." : status === "active" ? "Trocar PIN" : "Criar PIN"}</button>
              {status === "active" && <button className="secondary-button" disabled={locked} onClick={remove} type="button">Remover PIN</button>}
              {!canEdit && <span className="text-xs text-[#667085]">Somente administradores podem alterar.</span>}
            </div>
          </form>
        )}
        <p aria-live="polite" className={`mt-3 text-sm font-medium empty:hidden ${feedback?.error ? "text-[#b42318]" : "text-[#187e69]"}`}>{feedback?.text}</p>
      </div>
    </section>
  );
}
