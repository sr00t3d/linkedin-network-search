import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Shared = require("../shared.js");

// Fixture 100% fictícia. Ritmo conservador: conta e termos mandam,
// velocidade é secundária — piso nunca abaixo de 800 ms entre
// rolagens, sem paralelismo, sem furar teto.

test("ritmo: piso de espera entre rolagens é humano e nunca zero", () => {
  for (const streak of [0, 1, 3, 6, 20]) {
    for (const random of [0, 0.5, 0.999]) {
      const plan = Shared.scrollWaitPlan(streak, random);
      assert.ok(plan.floorMs >= 800, `piso ${plan.floorMs} abaixo de 800`);
      assert.ok(plan.floorMs <= 2400, "piso com teto");
      assert.ok(plan.capMs >= plan.floorMs, "teto nunca abaixo do piso");
      assert.ok(plan.capMs <= 6000, "teto de espera limitado");
    }
  }
});

test("espera adaptativa: card cedo não fura o piso; sem card, backoff e teto", () => {
  const plan = Shared.scrollWaitPlan(0, 0.5); // piso 1000, teto 2800
  assert.equal(plan.floorMs, 1000);
  // Cards chegaram aos 200 ms: ainda espera o piso (ritmo humano).
  assert.equal(Shared.shouldFinishScrollWait({ elapsedMs: 200, newCards: true, plan }), false);
  // Piso cumprido com cards novos: libera sem dormir o resto.
  assert.equal(Shared.shouldFinishScrollWait({ elapsedMs: 1000, newCards: true, plan }), true);
  // Sem cards novos: só libera no teto (passe vazio).
  assert.equal(Shared.shouldFinishScrollWait({ elapsedMs: 1500, newCards: false, plan }), false);
  assert.equal(Shared.shouldFinishScrollWait({ elapsedMs: 2800, newCards: false, plan }), true);
  // Parar interrompe na hora, em qualquer ponto.
  assert.equal(Shared.shouldFinishScrollWait({ elapsedMs: 10, newCards: false, plan, stopRequested: true }), true);
  // Backoff: passe vazio aumenta piso e teto do próximo.
  const later = Shared.scrollWaitPlan(3, 0.5);
  assert.ok(later.floorMs > plan.floorMs && later.capMs > plan.capMs);
});

test("passo de rolagem: 1,2x a tela, maior que os 0,82x de antes, sem exagero", () => {
  assert.equal(Shared.scrollStepPx(900), 1080);
  assert.ok(Shared.scrollStepPx(900) > Math.floor(900 * 0.82));
  assert.ok(Shared.SCAN_PACING.stepViewportRatio <= 1.2, "passo conservador, não 1,5-2x");
  assert.equal(Shared.scrollStepPx(100), 320, "mínimo em tela pequena");
});

test("simulação de lista virtualizada: ganho pelo desenho, com piso intacto", () => {
  // Rede grande fictícia: 1.000 perfis, ~12 cards por tela,
  // janela renderizada de ~36, cards novos em 250 ms.
  const sim = Shared.simulateVirtualListScan({
    totalProfiles: 1000,
    viewportCards: 12,
    renderWindowCards: 36,
    cardArrivalMs: 250,
  });
  assert.ok(sim.after.passes < sim.before.passes, "menos passes com passo maior");
  assert.ok(sim.after.simulatedMs < sim.before.simulatedMs, "menos tempo simulado");
  assert.ok(sim.floorAvgMs >= 800, "ganho não vem de furar o piso");
  // Referência ao vivo dele: 120 perfis em 24 s (~5/s). O modelo
  // depois projeta 120 em bem menos que isso, sem prometer número.
  const small = Shared.simulateVirtualListScan({
    totalProfiles: 120,
    viewportCards: 12,
    renderWindowCards: 36,
    cardArrivalMs: 250,
  });
  assert.ok(small.after.simulatedMs < 24000);
});

test("colheita inicial deduplicada com a leitura dos cards", () => {
  const fromHtml = [{
    name: "Ana Exemplo", headline: "DevOps fictício",
    publicIdentifier: "ana-exemplo", sourceIdentifier: "ana-exemplo",
    profileUrl: "https://www.linkedin.com/in/ana-exemplo/", avatarUrl: "", affinity: 100,
  }];
  const fromEmbedded = [
    { ...fromHtml[0] },
    {
      name: "Beto Exemplo", headline: "SRE fictício",
      publicIdentifier: "beto-exemplo", sourceIdentifier: "beto-exemplo",
      profileUrl: "https://www.linkedin.com/in/beto-exemplo/", avatarUrl: "", affinity: 90,
    },
  ];
  const merged = Shared.mergeProfileRows(fromHtml, fromEmbedded);
  assert.deepEqual(merged.map((r) => r.publicIdentifier), ["ana-exemplo", "beto-exemplo"]);
});

test("ID opaco some da linha secundária; slug legível fica", () => {
  assert.equal(Shared.identifierLabelForRow({
    publicIdentifier: "",
    sourceIdentifier: "acoaad8iekwbcamda2tqga31pamc2wlw5b7h8hg",
  }), "");
  assert.equal(Shared.isOpaqueDisplayIdentifier("urn:li:fsd_profile:ACoAAexemplo123"), true);
  assert.equal(Shared.identifierLabelForRow({
    publicIdentifier: "ana-exemplo-7a36751ba",
    sourceIdentifier: "acoaad8iekwbcamda2tqga31pamc2wlw5b7h8hg",
  }), "ana-exemplo-7a36751ba");
  assert.equal(Shared.identifierLabelForRow({}), "");
});

test("tetos de segurança intactos no desenho", () => {
  // O ritmo novo não mexe em teto de perfis nem de consultas:
  // truncamento continua avisando e o rate limit continua segurando.
  const truncation = Shared.pageReadingTruncation({
    profilesSeen: 1000, maxProfiles: 1000, scrollPasses: 40, maxScrollPasses: 80, stillGrowing: true,
  });
  assert.equal(truncation.truncated, true);
  const now = 1_000_000;
  const stamps = Array.from({ length: 20 }, (_, i) => now - i * 1000);
  assert.ok(Shared.nextRateLimitDelay(stamps, now, 20, 60000) > 0, "20/min continua teto");
});
