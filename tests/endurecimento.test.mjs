import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Shared = require("../shared.js");

// Fixture 100% fictícia. Endurecimento anti-ban aprovado em
// 22/12/2026: teto de 500 por varredura, pausa de 15 min após
// volume/Mercado completo, pausa de 24 h após limite/verificação,
// detecção de captcha/verificação na página. Reduz risco de
// restrição da conta; não zera.

test("teto padrão de segurança é 500 perfis por varredura", () => {
  assert.equal(Shared.SCAN_SAFETY.maxProfiles, 500);
  const trunc = Shared.pageReadingTruncation({
    profilesSeen: 500, scrollPasses: 40, maxScrollPasses: 160, stillGrowing: true,
  });
  assert.deepEqual(trunc, { truncated: true, reason: "profile-cap" });
  const completa = Shared.assessScanCompleteness({
    scanned: 500, knownTotal: 3003, endReason: "profile-cap",
  });
  assert.equal(completa.partial, true);
  assert.equal(completa.truncated, true);
  assert.equal(completa.expected, 500);
});

test("cooldown: volume >=300 ou Mercado completo pede 15 min", () => {
  assert.deepEqual(
    Shared.cooldownAfterScan({ scanned: 300 }),
    { cooldownMs: 15 * 60 * 1000, reason: "volume" }
  );
  assert.deepEqual(
    Shared.cooldownAfterScan({ scanned: 500 }),
    { cooldownMs: 15 * 60 * 1000, reason: "volume" }
  );
  assert.deepEqual(
    Shared.cooldownAfterScan({ scanned: 154, marketCompleted: true }),
    { cooldownMs: 15 * 60 * 1000, reason: "market-complete" }
  );
});

test("cooldown: varredura pequena ou parada cedo não trava", () => {
  assert.deepEqual(Shared.cooldownAfterScan({ scanned: 50 }), { cooldownMs: 0, reason: "" });
  assert.deepEqual(Shared.cooldownAfterScan({ scanned: 299 }), { cooldownMs: 0, reason: "" });
  assert.deepEqual(Shared.cooldownAfterScan({}), { cooldownMs: 0, reason: "" });
});

test("cooldown: limite 429/403 ou verificação pede 24 h, acima do volume", () => {
  assert.deepEqual(
    Shared.cooldownAfterScan({ scanned: 10, limitSignal: true }),
    { cooldownMs: 24 * 60 * 60 * 1000, reason: "limit-signal" }
  );
  assert.deepEqual(
    Shared.cooldownAfterScan({ scanned: 500, verificationDetected: true }),
    { cooldownMs: 24 * 60 * 60 * 1000, reason: "verification" }
  );
});

test("cooldown persistido: bloqueia até vencer, registro inválido não bloqueia", () => {
  const now = 1_700_000_000_000;
  const record = Shared.buildCooldownRecord(
    { cooldownMs: 15 * 60 * 1000, reason: "volume" },
    now
  );
  assert.deepEqual(record, { until: now + 900000, reason: "volume", setAt: now });
  const active = Shared.cooldownState(record, now + 60000);
  assert.equal(active.active, true);
  assert.equal(active.remainingMs, 840000);
  assert.equal(active.reason, "volume");
  assert.equal(Shared.cooldownState(record, now + 900000).active, false);
  assert.equal(Shared.cooldownState(null, now).active, false);
  assert.equal(Shared.cooldownState({ until: now + 900000, reason: "inventado" }, now).active, false);
  assert.equal(Shared.buildCooldownRecord({ cooldownMs: 0, reason: "volume" }, now), null);
  assert.equal(Shared.buildCooldownRecord({ cooldownMs: 900000, reason: "x" }, now), null);
});

test("cooldown: tempo restante em linguagem leiga", () => {
  assert.equal(Shared.formatCooldownRemaining(45000), "1 min");
  assert.equal(Shared.formatCooldownRemaining(30 * 1000), "1 min");
  assert.equal(Shared.formatCooldownRemaining(15 * 60 * 1000), "15 min");
  assert.equal(Shared.formatCooldownRemaining(24 * 60 * 60 * 1000), "24 h");
  assert.equal(Shared.formatCooldownRemaining(23.5 * 60 * 60 * 1000), "23 h 30 min");
});

test("verificação: detecta captcha/verificação/restrição/limite PT e EN", () => {
  const casos = [
    ["Complete the captcha to continue", "captcha"],
    ["Resolva o captcha para continuar", "captcha"],
    ["Confirme que você não é um robô", "captcha"],
    ["Security verification required", "verification"],
    ["Verificação de segurança necessária", "verification"],
    ["Precisamos verificar sua identidade", "verification"],
    ["Your account has been temporarily restricted", "restriction"],
    ["Detectamos atividade incomum na sua conta", "restriction"],
    ["Você atingiu o limite de pesquisas", "limit"],
    ["Too many requests, please slow down", "limit"],
  ];
  for (const [texto, kind] of casos) {
    const found = Shared.detectVerificationChallenge(texto);
    assert.equal(found.detected, true, texto);
    assert.equal(found.kind, kind, texto);
  }
});

test("verificação: headline comum não dispara falso positivo", () => {
  const limpos = [
    "Analista de segurança | captcha e antifraude",
    "DevOps | verificação de identidade e KYC",
    "Especialista em limites de crédito",
    "Pessoas estão seguindo você",
    "",
  ];
  for (const texto of limpos) {
    assert.equal(Shared.detectVerificationChallenge(texto).detected, false, texto);
  }
});

test("diagnóstico registra cooldown e verificação sem dado pessoal", () => {
  const record = Shared.buildDiagnosticRecord({
    version: "0.2.0",
    cooldownActive: true,
    cooldownReason: "verification",
    cooldownRemainingMinutes: 1439.2,
    verificationDetected: true,
    lastError: "nada",
  });
  assert.equal(record.cooldownActive, true);
  assert.equal(record.cooldownReason, "verification");
  assert.equal(record.cooldownRemainingMinutes, 1440);
  assert.equal(record.verificationDetected, true);
  const sujo = Shared.buildDiagnosticRecord({ cooldownReason: "slug-do-dono" });
  assert.equal(sujo.cooldownReason, "");
});

test("motivo verification vira categoria própria no status", () => {
  assert.equal(Shared.scanEndReasonKind("verification"), "verification");
});
