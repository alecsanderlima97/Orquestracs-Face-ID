import assert from "node:assert/strict";
import test from "node:test";
import { changedFields, comparePayslips, parsePayslipSheet } from "../lib/holerite/employee-import.ts";

// Dados ficticios, no formato de texto que o leitor de PDF entrega.
const receipt = (registration, name, role = "SERVICOS GERAIS") => `Empresa: 00001
2.760,00 3.588,00
ESCRITORIO CONTABIL 11.111.111/0001-11 (011)1111-1111
Salario do mês
${registration} ${name}
PIS:00000000000 CBO:7731-20 Folha: 01
Local:00001 GERAL Funcionário desde: 01/02/2020
${role}\tCargo: 0201 Banco: Ag.: C/C.:
22.222.222/0001-22
`;
const person = (registration, name, extra = {}) => ({
  active: true, admissionDate: "01/02/2020", cbo: "7731-20", department: "Geral",
  id: `matricula-${registration}`, name, registration, role: "Serviços Gerais", ...extra,
});

test("le todos os recibos, ignora a segunda via e nao devolve salario nem PIS", () => {
  const sheet = parsePayslipSheet([
    receipt("00001", "ANA DE SOUZA"), receipt("00001", "ANA DE SOUZA"), receipt("00002", "BRUNO DOS REIS", "PEDREIRO"),
  ].join(""));
  assert.deepEqual(sheet.employees, [
    { admissionDate: "01/02/2020", cbo: "7731-20", department: "Geral", name: "Ana de Souza", registration: "00001", role: "Servicos Gerais" },
    { admissionDate: "01/02/2020", cbo: "7731-20", department: "Geral", name: "Bruno dos Reis", registration: "00002", role: "Pedreiro" },
  ]);
  assert.deepEqual(sheet.companyCnpjs, ["22222222000122"]);
  assert.equal(sheet.unread, 0);
});

test("avisa quando um recibo nao pode ser lido", () => {
  assert.equal(parsePayslipSheet("linha solta\nPIS:000 CBO:1\n").unread, 1);
});

test("importar a mesma folha duas vezes nao duplica nem altera ninguem", () => {
  const { employees } = parsePayslipSheet(receipt("00001", "ANA DE SOUZA") + receipt("00002", "BRUNO DOS REIS"));
  const first = comparePayslips(employees, []);
  assert.equal(first.created.length, 2);
  const second = comparePayslips(employees, [person("00001", "Ana de Souza"), person("2", "Bruno dos Reis", { id: "x" })]);
  assert.deepEqual([second.created.length, second.updated.length, second.unchanged, second.missing.length], [0, 0, 2, 0]);
});

test("mudanca grava somente os campos alterados", () => {
  const { employees } = parsePayslipSheet(receipt("00001", "ANA DE SOUZA", "PEDREIRO"));
  const [updated] = comparePayslips(employees, [person("00001", "Ana de Souza")]).updated;
  assert.deepEqual(changedFields(updated.changes), { role: "Pedreiro" });
});

test("casos duvidosos viram aviso e nunca gravacao", () => {
  const { employees } = parsePayslipSheet(
    receipt("00001", "ANA DE SOUZA") + receipt("00002", "BRUNO DOS REIS") + receipt("00003", "CARLA LIMA") + receipt("00004", "DAVI ROCHA"),
  );
  const result = comparePayslips(employees, [
    person("00001", "Ana de Souza", { active: false }),
    person("00002", "Outra Pessoa"),
    person("", "Carla Lima", { id: "colaborador-carla-lima" }),
    person("00004", "Davi Rocha", { id: "a" }), person("4", "Davi Rocha", { id: "b" }),
    person("00009", "Elisa Prado"),
  ]);
  assert.equal(result.attention.length, 4);
  assert.deepEqual([result.created.length, result.updated.length], [0, 0]);
  assert.deepEqual(result.missing.map((item) => item.name), ["Elisa Prado"]);
});

test("campo ausente no holerite nao apaga a ficha", () => {
  const sheet = [{ admissionDate: "", cbo: "", department: "", name: "Ana de Souza", registration: "00001", role: "" }];
  const result = comparePayslips(sheet, [person("00001", "Ana de Souza"), person("00002", "Bruno dos Reis")]);
  assert.deepEqual([result.unchanged, result.missing.length], [1, 0]);
});
