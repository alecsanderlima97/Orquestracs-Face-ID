// Importacao de holerites: le os colaboradores do PDF da folha e compara com o cadastro.
// Salarios, descontos e PIS nunca saem daqui: so os campos de cadastro abaixo.

export type PayslipEmployee = {
  admissionDate: string;
  cbo: string;
  department: string;
  name: string;
  registration: string;
  role: string;
};

export type PayslipSheet = {
  companyCnpjs: string[];
  employees: PayslipEmployee[];
  unread: number;
};

export type RegisteredEmployee = Partial<PayslipEmployee> & {
  active?: boolean;
  id: string;
};

export type PayslipChange = { field: keyof PayslipEmployee; from: string; label: string; to: string };

export type PayslipComparison = {
  attention: Array<{ employee: PayslipEmployee; reason: string }>;
  created: PayslipEmployee[];
  missing: Array<{ id: string; name: string; registration: string }>;
  unchanged: number;
  updated: Array<{ changes: PayslipChange[]; id: string; name: string; registration: string }>;
};

const FIELD_LABELS: Array<[keyof PayslipEmployee, string]> = [
  ["name", "Nome"],
  ["role", "Cargo"],
  ["admissionDate", "Admissão"],
  ["cbo", "CBO"],
  ["department", "Setor"],
];
const SMALL_WORDS = new Set(["a", "e", "da", "de", "do", "das", "dos"]);

const digits = (value?: string) => (value || "").replace(/\D/g, "");
const registrationKey = (value?: string) => digits(value).replace(/^0+/, "");

function comparable(value?: string) {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function titleCase(value: string) {
  return value
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .split(" ")
    .map((word, index) => (index && SMALL_WORDS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
}

export function parsePayslipSheet(text: string): PayslipSheet {
  const lines = text.replace(/\u00a0/g, " ").replace(/\r/g, "").split("\n").map((line) => line.trim());
  const byRegistration = new Map<string, PayslipEmployee>();
  const companyCnpjs = new Set<string>();
  let unread = 0;

  lines.forEach((line, index) => {
    // O CNPJ da empresa vem sozinho na linha; o do escritorio contabil vem no rodape, com texto junto.
    const cnpj = line.match(/^(?:CNPJ\s*:?\s*)?(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})$/i);
    if (cnpj) companyCnpjs.add(digits(cnpj[1]));
    if (!/^PIS\s*:/i.test(line)) return;

    const identity = (lines[index - 1] || "").match(/^(\d{3,})\s+(\D{5,})$/);
    if (!identity) {
      unread += 1;
      return;
    }

    const following = lines.slice(index + 1, index + 5);
    const nextReceipt = following.findIndex((item) => /^(?:PIS|Empresa)\s*:/i.test(item));
    const details = (nextReceipt >= 0 ? following.slice(0, nextReceipt) : following).join("\n");
    const employee = {
      admissionDate: details.match(/Funcion[aá]rio\s+desde\s*:\s*(\d{2}\/\d{2}\/\d{4})/i)?.[1] || "",
      cbo: line.match(/CBO\s*:\s*(\d[\d.-]{3,})/i)?.[1] || "",
      department: titleCase(details.match(/Local\s*:\s*\d+\s+(.+?)\s+Funcion[aá]rio\b/i)?.[1] || ""),
      name: titleCase(identity[2]),
      registration: identity[1],
      role: titleCase(details.match(/^(.+?)\s+Cargo\s*:\s*\d+/im)?.[1] || ""),
    };
    // O mesmo recibo aparece em duas vias (empregador e colaborador).
    const key = registrationKey(employee.registration);
    if (!byRegistration.has(key)) byRegistration.set(key, employee);
  });

  return { companyCnpjs: [...companyCnpjs], employees: [...byRegistration.values()], unread };
}

export function comparePayslips(sheet: PayslipEmployee[], registered: RegisteredEmployee[]): PayslipComparison {
  const result: PayslipComparison = { attention: [], created: [], missing: [], unchanged: 0, updated: [] };
  const matchedIds = new Set<string>();

  for (const employee of sheet) {
    const key = registrationKey(employee.registration);
    const sameRegistration = registered.filter((item) =>
      registrationKey(item.registration) === key
      || (/^matricula-\d+$/.test(item.id) && registrationKey(item.id) === key));
    sameRegistration.forEach((item) => matchedIds.add(item.id));

    if (sameRegistration.length > 1) {
      result.attention.push({ employee, reason: "Há mais de um cadastro com esta matrícula. Corrija antes de importar." });
      continue;
    }

    const current = sameRegistration[0];
    if (!current) {
      const sameName = registered.find((item) => item.active !== false && comparable(item.name) === comparable(employee.name));
      if (sameName) {
        matchedIds.add(sameName.id);
        result.attention.push({
          employee,
          reason: `Já existe um colaborador ativo com este nome, ${sameName.registration ? `na matrícula ${sameName.registration}` : "sem matrícula na ficha"}. Confira a ficha para não duplicar.`,
        });
      } else {
        result.created.push(employee);
      }
      continue;
    }

    if (current.active === false) {
      result.attention.push({ employee, reason: "Está inativo no sistema, mas aparece na folha." });
      continue;
    }
    if (comparable(current.name).split(" ")[0] !== comparable(employee.name).split(" ")[0]) {
      result.attention.push({ employee, reason: `Esta matrícula pertence a ${current.name || "outra pessoa"} no sistema.` });
      continue;
    }

    const changes = FIELD_LABELS.flatMap(([field, label]) =>
      employee[field] && comparable(employee[field]) !== comparable(current[field])
        ? [{ field, from: current[field] || "", label, to: employee[field] }]
        : []);
    if (changes.length) {
      result.updated.push({ changes, id: current.id, name: current.name || employee.name, registration: employee.registration });
    } else {
      result.unchanged += 1;
    }
  }

  // Um recibo avulso nao diz nada sobre quem ficou de fora.
  if (sheet.length > 1) {
    result.missing = registered
      .filter((item) => item.active !== false && !matchedIds.has(item.id))
      .map((item) => ({ id: item.id, name: item.name || "Sem nome", registration: item.registration || "" }));
  }
  return result;
}

// Somente os campos que mudaram: PIN, Face ID, horario e batidas nunca entram na gravacao.
export function changedFields(changes: PayslipChange[]): Partial<PayslipEmployee> {
  return Object.fromEntries(changes.map((change) => [change.field, change.to]));
}
