import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Shared = require("../shared.js");

// Fixture 100% fictícia. Caso real que motivou: lista com 3.003
// seguidores, varredura parou em 358 e declarou "Concluído" seco,
// e o dono da conta apareceu como match. Incompleto nunca se
// apresenta como completo; dono não é lead.

test("total conhecido: lê o número que a página exibe, PT/EN/ES", () => {
  assert.deepEqual(
    Shared.parseKnownListTotal("3.003 pessoas estão seguindo você"),
    { total: 3003, isFloor: false }
  );
  assert.deepEqual(
    Shared.parseKnownListTotal("3,003 followers"),
    { total: 3003, isFloor: false }
  );
  assert.deepEqual(
    Shared.parseKnownListTotal("1.234 conexões"),
    { total: 1234, isFloor: false }
  );
  assert.deepEqual(
    Shared.parseKnownListTotal("Seguidores: 842"),
    { total: 842, isFloor: false }
  );
  assert.equal(Shared.parseKnownListTotal("Analista DevOps | Cloud"), null);
  assert.equal(Shared.parseKnownListTotal(""), null);
});

test("total conhecido: '500+' é piso, não total exato", () => {
  assert.deepEqual(
    Shared.parseKnownListTotal("500+ conexões"),
    { total: 500, isFloor: true }
  );
  assert.deepEqual(
    Shared.parseKnownListTotal("500+ connections"),
    { total: 500, isFloor: true }
  );
});

test("completude: lista parou antes do total conhecido = parcial declarado", () => {
  const result = Shared.assessScanCompleteness({
    scanned: 358,
    maxProfiles: 1000,
    knownTotal: 3003,
    knownTotalIsFloor: false,
    endReason: "no-growth",
  });
  assert.equal(result.complete, false);
  assert.equal(result.partial, true);
  assert.equal(result.reason, "list-stopped");
  assert.equal(result.expected, 1000);
});

test("completude: total exato coberto = concluído de verdade", () => {
  const result = Shared.assessScanCompleteness({
    scanned: 842,
    maxProfiles: 1000,
    knownTotal: 842,
    knownTotalIsFloor: false,
    endReason: "bottom",
  });
  assert.equal(result.complete, true);
  assert.equal(result.partial, false);
});

test("completude: teto de 1.000 = truncamento, nunca completo", () => {
  const result = Shared.assessScanCompleteness({
    scanned: 1000,
    maxProfiles: 1000,
    knownTotal: 3003,
    knownTotalIsFloor: false,
    endReason: "profile-cap",
  });
  assert.equal(result.complete, false);
  assert.equal(result.partial, true);
  assert.equal(result.truncated, true);
});

test("completude: '500+' não autoriza declarar completo", () => {
  const belowFloor = Shared.assessScanCompleteness({
    scanned: 358, maxProfiles: 1000, knownTotal: 500,
    knownTotalIsFloor: true, endReason: "bottom",
  });
  assert.equal(belowFloor.partial, true);
  assert.equal(belowFloor.reason, "list-stopped");
  const aboveFloor = Shared.assessScanCompleteness({
    scanned: 640, maxProfiles: 1000, knownTotal: 500,
    knownTotalIsFloor: true, endReason: "no-growth",
  });
  assert.equal(aboveFloor.complete, false);
  assert.equal(aboveFloor.partial, true);
});

test("completude: sem total conhecido, lista que parou pode ser parcial", () => {
  for (const endReason of ["no-growth", "bottom", "scroll-cap", "fetch-failed"]) {
    const result = Shared.assessScanCompleteness({
      scanned: 358, maxProfiles: 1000, knownTotal: 0, endReason,
    });
    assert.equal(result.complete, false, endReason);
    assert.equal(result.partial, true, endReason);
  }
  const exhausted = Shared.assessScanCompleteness({
    scanned: 154, maxProfiles: 1000, knownTotal: 0, endReason: "pages-exhausted",
  });
  assert.equal(exhausted.complete, true);
});

test("desfecho: parcial declarado não é conclusão nem pede avaliação", () => {
  const completeness = Shared.assessScanCompleteness({
    scanned: 358, maxProfiles: 1000, knownTotal: 3003, endReason: "no-growth",
  });
  const outcome = Shared.scanOutcome({
    stopped: false, scanned: 358, matches: 15, completeness,
  });
  assert.equal(outcome.partial, true);
  assert.equal(outcome.completed, false);
  assert.equal(outcome.shouldPromptReview, false);
  assert.equal(outcome.progressLabelKey, "partial");
  assert.equal(outcome.hasResult, true);
});

test("dono da conta: identificado pela navegação, excluído dos resultados", () => {
  const html = `<header><div class="global-nav__me">
    <a href="https://www.linkedin.com/in/dono-ficticio/">Eu</a></div>
    <a href="/in/outra-pessoa/">Outra</a></header>`;
  assert.equal(Shared.extractOwnerIdentifierFromHtml(html), "dono-ficticio");
  assert.equal(
    Shared.isOwnerProfile({ publicIdentifier: "dono-ficticio" }, "dono-ficticio"),
    true
  );
  assert.equal(
    Shared.isOwnerProfile(
      { profileUrl: "https://www.linkedin.com/in/dono-ficticio/" },
      "dono-ficticio"
    ),
    true
  );
  assert.equal(Shared.isOwnerProfile("dono-ficticio", "dono-ficticio"), true);
  assert.equal(
    Shared.isOwnerProfile({ publicIdentifier: "outra-pessoa" }, "dono-ficticio"),
    false
  );
});

test("dono da conta: sem identificação confiante, ninguém é excluído", () => {
  const html = `<main><a href="/in/primeira-pessoa/">Primeira</a>
    <a href="/in/segunda-pessoa/">Segunda</a></main>`;
  assert.equal(Shared.extractOwnerIdentifierFromHtml(html), "");
  assert.equal(Shared.isOwnerProfile({ publicIdentifier: "primeira-pessoa" }, ""), false);
  assert.equal(Shared.isOwnerProfile("primeira-pessoa", ""), false);
});

test("diagnóstico registra total, motivo do fim e completude, sem dado pessoal", () => {
  const record = Shared.buildDiagnosticRecord({
    version: "0.2.0",
    mode: "network",
    page: "network",
    scanned: 358,
    matches: 15,
    knownTotal: 3003,
    knownTotalIsFloor: false,
    endReason: "no-growth",
    completeness: "list-stopped",
    lastError: "",
    at: "2026-12-20T20:29:00.000Z",
  });
  assert.equal(record.knownTotal, 3003);
  assert.equal(record.endReason, "no-growth");
  assert.equal(record.completeness, "list-stopped");
  assert.equal(JSON.stringify(record).includes("dono-ficticio"), false);
});

test("paciência não fura o piso humano de rolagem", () => {
  for (const streak of [0, 2, 6, 12]) {
    const plan = Shared.scrollWaitPlan(streak, 0.5);
    assert.ok(plan.floorMs >= 800, `piso ${plan.floorMs}`);
    assert.ok(plan.capMs <= 6000, `teto ${plan.capMs}`);
  }
});
