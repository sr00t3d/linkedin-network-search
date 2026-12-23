import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Shared = require("../shared.js");

test("escapeHtml neutraliza HTML e aspas", () => {
  assert.equal(
    Shared.escapeHtml('<img src="x" onerror=\'a\'>&'),
    "&lt;img src=&quot;x&quot; onerror=&#39;a&#39;&gt;&amp;"
  );
  assert.equal(Shared.escapeHtml(null), "");
});

test("normalizeForMatch remove acentos e caixa", () => {
  assert.equal(Shared.normalizeForMatch("  Engenheiro de Operações "), "engenheiro de operacoes");
  assert.deepEqual(Shared.tokenizeWords("DevOps / SRE - Cloud"), ["devops", "sre", "cloud"]);
});

test("calculateScore: match exato e parcial", () => {
  assert.equal(Shared.calculateScore("DevOps Engineer", "devops"), 100);
  assert.equal(Shared.calculateScore("Engenheiro DevOps e Cloud", "devops cloud aws"), 50);
  assert.equal(Shared.calculateScore("Designer de produto", "devops"), 0);
  assert.equal(Shared.calculateScore("", "devops"), 0);
  assert.equal(Shared.calculateScore("DevOps", ""), 0);
});

test("calculateScore: vírgula é OU entre alternativas", () => {
  assert.equal(Shared.calculateScore("SRE Pleno", "devops, sre"), 100);
  assert.equal(Shared.calculateScore("DevOps Pleno", "devops, sre"), 100);
  assert.equal(Shared.calculateScore("Analista de suporte", "devops, sre"), 0);
});

test("calculateScore: -termo exclui, com acento e frase", () => {
  assert.equal(Shared.calculateScore("DevOps Junior", "devops, sre -junior"), 0);
  assert.equal(Shared.calculateScore("DevOps Júnior", "devops -junior"), 0);
  assert.equal(Shared.calculateScore("DevOps Senior", "devops -junior"), 100);
  assert.equal(Shared.calculateScore("Tech Lead DevOps", 'devops -"tech lead"'), 0);
  assert.equal(Shared.calculateScore("DevOps", "-junior"), 0);
});

test("parseNicheQuery separa grupos e exclusões", () => {
  const parsed = Shared.parseNicheQuery("devops, sre -junior -estagio");
  assert.deepEqual(parsed.groups.map((g) => g.phrase), ["devops", "sre"]);
  assert.deepEqual(parsed.exclusions, ["junior", "estagio"]);
  assert.equal(parsed.positiveQuery, "devops, sre");
});

test("buildMarketQuery não manda exclusão para o LinkedIn", () => {
  assert.deepEqual(Shared.buildMarketQuery("devops -junior"), {
    keywords: "devops",
    title: "devops",
  });
  assert.deepEqual(Shared.buildMarketQuery("devops, sre -junior"), {
    keywords: "devops OR sre",
    title: "",
  });
  assert.deepEqual(Shared.buildMarketQuery("-junior"), { keywords: "", title: "" });
});

test("isSafeLinkedInUrl só aceita https do LinkedIn", () => {
  assert.equal(Shared.isSafeLinkedInUrl("https://www.linkedin.com/in/ana"), true);
  assert.equal(Shared.isSafeLinkedInUrl("https://linkedin.com/in/ana"), true);
  assert.equal(Shared.isSafeLinkedInUrl("http://www.linkedin.com/in/ana"), false);
  assert.equal(Shared.isSafeLinkedInUrl("https://www.linkedin.com.evil.com/in/ana"), false);
  assert.equal(Shared.isSafeLinkedInUrl("javascript:alert(1)"), false);
  assert.equal(Shared.isSafeLinkedInUrl("/in/ana", "https://www.linkedin.com"), true);
  assert.equal(Shared.isSafeLinkedInUrl(""), false);
});

test("identificadores públicos x opacos", () => {
  assert.equal(Shared.normalizePublicIdentifier("Ana-Silva%20"), "ana-silva");
  assert.equal(Shared.isLikelyPublicIdentifier("ana-silva-123"), true);
  assert.equal(Shared.isOpaquePublicIdentifier("ACoAABcdef123456"), true);
  assert.equal(Shared.isLikelyPublicIdentifier("ACoAABcdef123456"), false);
  assert.equal(Shared.isLikelyPublicIdentifier("ab"), false);
});

test("jitterDelay fica dentro da faixa", () => {
  assert.equal(Shared.jitterDelay(1200, 1000, 0), 1200);
  assert.ok(Shared.jitterDelay(1200, 1000, 0.999) <= 2200);
  assert.ok(Shared.jitterDelay(1200, 1000, 0.5) >= 1200);
});

test("nextRateLimitDelay respeita teto por janela", () => {
  const now = 100000;
  assert.equal(Shared.nextRateLimitDelay([], now, 20, 60000), 0);
  const stamps = Array.from({ length: 20 }, (_, i) => now - 1000 - i);
  const delay = Shared.nextRateLimitDelay(stamps, now, 20, 60000);
  assert.ok(delay > 58000 && delay <= 60000);
  const old = Array.from({ length: 20 }, () => now - 61000);
  assert.equal(Shared.nextRateLimitDelay(old, now, 20, 60000), 0);
});

test("backup: exporta e valida importação saneando dados", () => {
  const backup = Shared.buildContactBackup(
    { "ana-silva": { status: "qualificado", note: "falar terça" } },
    "2026-12-20T00:00:00.000Z"
  );
  const result = Shared.validateContactBackup(backup);
  assert.equal(result.ok, true);
  assert.equal(result.count, 1);
  // Schema 0.3.0: status/nota da 0.2.0 preservados, campos novos vazios.
  assert.deepEqual(result.contactMeta["ana-silva"], {
    status: "qualificado",
    note: "falar terça",
    tags: [],
    reminder: "",
    name: "",
    profileUrl: "",
    connectedOn: "",
  });
});

test("backup: rejeita lixo e limpa status/nota/chave perigosa", () => {
  assert.equal(Shared.validateContactBackup(null).ok, false);
  assert.equal(Shared.validateContactBackup({}).ok, false);
  const dirty = JSON.parse(
    '{"__proto__":{"status":"qualificado","note":"x"},' +
      '"bob":{"status":"hackeado","note":"' + "a".repeat(900) + '"},' +
      '"carol":{"status":"novo","note":""}}'
  );
  const result = Shared.validateContactBackup(dirty);
  assert.equal(result.ok, true);
  assert.equal(result.count, 1);
  assert.equal(result.contactMeta.bob.status, "novo");
  assert.equal(result.contactMeta.bob.note.length, 500);
  assert.equal({}.polluted, undefined);
});

test("toCsvValue escapa aspas", () => {
  assert.equal(Shared.toCsvValue('a"b'), '"a""b"');
});
