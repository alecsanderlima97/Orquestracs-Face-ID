import assert from "node:assert/strict";
import test from "node:test";
import { LIVENESS_TIMEOUT_MS, estimateYaw, startLiveness, stepLiveness } from "../lib/face-id/liveness.ts";

function landmarks(noseX, rotation = 0, squeeze = 1) {
  const rotate = ([x, y]) => ({
    x: 200 + x * squeeze * Math.cos(rotation) - y * Math.sin(rotation),
    y: 200 + x * squeeze * Math.sin(rotation) + y * Math.cos(rotation),
  });
  const points = Array.from({ length: 68 }, () => ({ x: 0, y: 0 }));
  points[0] = rotate([-100, 0]);
  points[16] = rotate([100, 0]);
  points[30] = rotate([noseX, 0]);
  return points;
}

const begin = (direction) => startLiveness({ direction, employeeId: "ana", now: 0, yaw: 0 });
const frame = (yaw, extra = {}) => ({ distance: 0.35, matchedEmployeeId: "ana", yaw, ...extra });

function run(direction, frames) {
  let state = begin(direction);
  let result = { status: "waiting", state };
  let now = 0;
  for (const item of frames) {
    now += 200;
    result = stepLiveness(state, item, now);
    if (result.status !== "waiting") return result;
    state = result.state;
  }
  return result;
}

test("medida do giro ignora inclinar ou estreitar uma foto plana", () => {
  assert.ok(Math.abs(estimateYaw(landmarks(5)) - 0.05) < 1e-9);
  assert.ok(Math.abs(estimateYaw(landmarks(5, 0.7)) - 0.05) < 1e-9);
  assert.ok(Math.abs(estimateYaw(landmarks(5, 0, 0.5)) - 0.05) < 1e-9);
  assert.ok(estimateYaw(landmarks(50)) > 0.4);
  assert.equal(estimateYaw([]), null);
});

test("virar para o lado pedido e voltar aprova", () => {
  assert.equal(run("left", [frame(0.1), frame(0.4), frame(0.5), frame(0.05)]).status, "passed");
  assert.equal(run("right", [frame(-0.1), frame(-0.4), frame(-0.5), frame(-0.05)]).status, "passed");
});

test("sem virar, com movimento pequeno, nunca aprova", () => {
  const result = run("left", [frame(0.04), frame(-0.04), frame(0.1), frame(0)]);
  assert.equal(result.status, "waiting");
  assert.equal(result.state.phase, "turn");
  assert.equal(stepLiveness(result.state, frame(0), LIVENESS_TIMEOUT_MS + 1).reason, "timeout");
});

test("uma leitura isolada de rosto virado nao vale como giro", () => {
  const result = run("left", [frame(0.4), frame(0), frame(0.4), frame(0)]);
  assert.equal(result.status, "waiting");
  assert.equal(result.state.phase, "turn");
});

test("foto balancada (desvio medido de ate 0,24) nao aprova nem repetindo", () => {
  assert.equal(run("left", Array.from({ length: 40 }, (_, i) => frame(i % 4 < 2 ? 0.24 : 0))).state.phase, "turn");
});

test("virar sem voltar de frente nao aprova", () => {
  assert.equal(run("left", [frame(0.4), frame(0.4), frame(0.4)]).status, "waiting");
});

test("lado errado reprova", () => {
  assert.equal(run("left", [frame(-0.4)]).reason, "wrong-side");
});

test("trocar de pessoa durante o desafio reprova", () => {
  assert.equal(run("left", [frame(0.4, { matchedEmployeeId: "bia" })]).reason, "different-face");
  // Rosto desconhecido virando nao conta como giro.
  assert.equal(run("left", [frame(0.4, { distance: 0.8, matchedEmployeeId: null })]).state.phase, "turn");
  // Rosto desconhecido no final nao aprova.
  assert.equal(run("left", [frame(0.4), frame(0.4), frame(0, { matchedEmployeeId: null })]).status, "waiting");
});

test("tolera poucas falhas de leitura e reprova se o rosto sumir", () => {
  assert.equal(run("left", [null, frame(0.4), frame(0.4), null, null, frame(0)]).status, "passed");
  assert.equal(run("left", [null, null, null, null]).reason, "face-lost");
});

test("nao comeca com o rosto de lado", () => {
  assert.equal(startLiveness({ direction: "left", employeeId: "ana", now: 0, yaw: 0.5 }), null);
});
