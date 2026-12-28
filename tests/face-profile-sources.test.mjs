import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { toFaceProfileSources } from "../lib/face-id/profile-sources.ts";

test("gera ate 3 referencias por colaborador, com o aprendizado e o horario", () => {
  const sources = toFaceProfileSources([
    { employeeId: "1", name: "Ana", photoUrls: ["a", "b", "c", "d"], adaptiveDescriptors: [[1]], schedule: { start: "08:00" } },
    { employeeId: "2", name: "Bia", photoUrls: [] },
  ]);
  assert.deepEqual(sources.map((source) => source.photoUrl), ["a", "b", "c"]);
  assert.deepEqual(sources[0].adaptiveDescriptors, [[1]]);
  assert.equal(sources[0].punchMode, "automatic");
  assert.equal(sources[0].schedule.start, "08:00");
  assert.equal(sources[0].schedule.end, "17:15");
});

test("sala de ponto e ponto externo entregam os rostos cadastrados para a camera", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const start = page.indexOf("function ExternalPunchScreen(");
  const kiosk = page.indexOf("function KioskScreen(");
  for (const screen of [page.slice(start, kiosk), page.slice(kiosk)]) {
    assert.match(screen, /listFaceIdSources\(companyId\)/);
    assert.match(screen, /profileSources=\{faceProfileSources\}/);
  }
});
