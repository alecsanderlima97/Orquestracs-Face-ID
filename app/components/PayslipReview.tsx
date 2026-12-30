"use client";

import { useState } from "react";
import type { PayslipComparison } from "@/lib/holerite/employee-import";

export function PayslipReview({
  busy,
  comparison,
  fileName,
  onApply,
  onClose,
  unread,
}: {
  busy: boolean;
  comparison: PayslipComparison;
  fileName: string;
  onApply: (registrations: string[]) => void;
  onClose: () => void;
  unread: number;
}) {
  const { attention, created, missing, unchanged, updated } = comparison;
  const pending = [...created, ...updated].map((item) => item.registration);
  const [excluded, setExcluded] = useState<string[]>([]);
  const selected = pending.filter((registration) => !excluded.includes(registration));

  function toggle(registration: string) {
    setExcluded((current) => current.includes(registration)
      ? current.filter((item) => item !== registration)
      : [...current, registration]);
  }

  const checkbox = (registration: string) => (
    <input
      checked={!excluded.includes(registration)}
      className="mt-1 h-5 w-5 shrink-0"
      disabled={busy}
      onChange={() => toggle(registration)}
      type="checkbox"
    />
  );

  return (
    <section
      aria-labelledby="payslip-review-title"
      className="mt-4 rounded-md border border-[#cfe3dc] bg-[#f7fbfa] p-4 text-sm text-[#26323f]"
      id="payslip-review"
    >
      <h3 className="text-base font-semibold text-[#143f37]" id="payslip-review-title">Conferência da folha</h3>
      <p className="mt-1 break-words text-xs leading-5 text-[#526070]">{fileName}. Nada foi salvo ainda.</p>
      <p className="mt-3 font-semibold">
        {created.length} para cadastrar · {updated.length} para atualizar · {unchanged} sem mudança
      </p>

      {created.length > 0 && (
        <fieldset className="mt-4">
          <legend className="font-semibold">Novos</legend>
          {created.map((employee) => (
            <label className="mt-2 flex cursor-pointer gap-3 rounded-md border border-[#e3e8ee] bg-white p-3" key={employee.registration}>
              {checkbox(employee.registration)}
              <span className="min-w-0">
                <strong className="block">{employee.name}</strong>
                <span className="text-xs text-[#526070]">
                  Matrícula {employee.registration} · {employee.role || "cargo não localizado"} · Admissão {employee.admissionDate || "não localizada"}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {updated.length > 0 && (
        <fieldset className="mt-4">
          <legend className="font-semibold">Com mudança</legend>
          {updated.map((employee) => (
            <label className="mt-2 flex cursor-pointer gap-3 rounded-md border border-[#e3e8ee] bg-white p-3" key={employee.registration}>
              {checkbox(employee.registration)}
              <span className="min-w-0">
                <strong className="block">{employee.name}</strong>
                {employee.changes.map((change) => (
                  <span className="block text-xs text-[#526070]" key={change.field}>
                    {change.label}: {change.from || "vazio"} → <strong>{change.to}</strong>
                  </span>
                ))}
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {(attention.length > 0 || missing.length > 0 || unread > 0) && (
        <div className="mt-4 rounded-md border border-[#e5cf91] bg-[#fffaf0] p-3 text-xs leading-5 text-[#604b16]">
          <p className="text-sm font-semibold">Confira você mesmo (o sistema não altera)</p>
          {unread > 0 && <p className="mt-2">{unread} recibo(s) do PDF não puderam ser lidos. A lista pode estar incompleta.</p>}
          {attention.map(({ employee, reason }) => (
            <p className="mt-2" key={employee.registration}><strong>{employee.name}</strong> (matrícula {employee.registration}): {reason}</p>
          ))}
          {missing.map((employee) => (
            <p className="mt-2" key={employee.id}>
              <strong>{employee.name}</strong>{employee.registration ? ` (matrícula ${employee.registration})` : ""}: ativo no sistema, mas não aparece nesta folha.
            </p>
          ))}
        </div>
      )}

      <p className="mt-4 text-xs leading-5 text-[#526070]">
        PIN, Face ID, horário e batidas de quem já existe não mudam. Os novos entram com o horário da empresa e ainda precisam de PIN e Face ID. Salários não são guardados.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {pending.length > 0 && (
          <button
            className="primary-button min-h-12 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={busy || !selected.length}
            onClick={() => onApply(selected)}
            type="button"
          >
            {busy ? "Salvando..." : `Aplicar ${selected.length} selecionado(s)`}
          </button>
        )}
        <button className="secondary-button min-h-12" disabled={busy} onClick={onClose} type="button">
          {pending.length ? "Descartar" : "Fechar"}
        </button>
      </div>
    </section>
  );
}
