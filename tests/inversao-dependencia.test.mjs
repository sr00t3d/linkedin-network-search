import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Shared = require("../shared.js");

// Fixture 100% fictícia: nenhum nome/foto de contato real.
const FIXTURE_HTML = `
<ul>
  <li class="qualquer-classe-nova">
    <a href="/in/ana-ficticia/"><span>Ana Fictícia</span></a>
    <p>DevOps Engineer | Cloud</p>
    <button>Mensagem</button>
  </li>
  <li>
    <a href="https://www.linkedin.com/in/bruno-exemplo/?trk=public"><span>Bruno Exemplo</span></a>
    <p>SRE Júnior</p>
    <button>Conectar</button>
  </li>
  <li>
    <a href="/in/carla-teste/"><span>Carla Teste</span></a>
    <p>Designer de produto</p>
  </li>
  <li>
    <a href="/in/ana-ficticia/"><span>Ana Fictícia</span></a>
    <p>DevOps Engineer | Cloud</p>
  </li>
</ul>`;

test("extração de perfis do HTML da página, sem depender de classe", () => {
  const { rows, profilesSeen } = Shared.extractProfilesFromHtml(
    FIXTURE_HTML,
    "devops, sre -junior"
  );
  assert.equal(profilesSeen, 3);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, "Ana Fictícia");
  assert.equal(rows[0].headline, "DevOps Engineer | Cloud");
  assert.equal(rows[0].publicIdentifier, "ana-ficticia");
  assert.equal(rows[0].affinity, 100);
});

test("extração conta perfis vistos mesmo sem match", () => {
  const { rows, profilesSeen } = Shared.extractProfilesFromHtml(FIXTURE_HTML, "kubernetes");
  assert.equal(profilesSeen, 3);
  assert.equal(rows.length, 0);
  assert.deepEqual(Shared.extractProfilesFromHtml("", "devops"), { rows: [], profilesSeen: 0 });
});

test("deduplicação página + complemento mantém maior afinidade", () => {
  const fromPage = [{
    name: "Ana Fictícia",
    headline: "DevOps",
    publicIdentifier: "ana-ficticia",
    sourceIdentifier: "ana-ficticia",
    profileUrl: "https://www.linkedin.com/in/ana-ficticia/",
    avatarUrl: "",
    affinity: 75,
    source: "Rede",
  }];
  const fromComplement = [{
    name: "Ana Fictícia",
    headline: "DevOps Engineer | Cloud",
    publicIdentifier: "ana-ficticia",
    sourceIdentifier: "ana-ficticia",
    profileUrl: "https://www.linkedin.com/in/ana-ficticia/",
    avatarUrl: "https://media.licdn.com/dms/image/v2/ficticio/profile-displayphoto-shrink_100_100/0/1",
    affinity: 100,
    source: "Rede",
  }, {
    name: "Diego Fictício",
    headline: "SRE",
    publicIdentifier: "diego-ficticio",
    sourceIdentifier: "diego-ficticio",
    profileUrl: "https://www.linkedin.com/in/diego-ficticio/",
    avatarUrl: "",
    affinity: 100,
    source: "Rede",
  }];
  const merged = Shared.mergeProfileRows(fromPage, fromComplement);
  assert.equal(merged.length, 2);
  const ana = merged.find((row) => row.publicIdentifier === "ana-ficticia");
  assert.equal(ana.affinity, 100);
  assert.equal(ana.headline, "DevOps Engineer | Cloud");
  assert.equal(ana.avatarUrl, "https://media.licdn.com/dms/image/v2/ficticio/profile-displayphoto-shrink_100_100/0/1");
});

test("falha da consulta direta é invisível e não depende de texto de erro", () => {
  for (const status of [400, 404, 500, 0]) {
    const decision = Shared.decideDirectLookupFailure(status);
    assert.equal(decision.showErrorToUser, false, `status ${status}`);
    assert.equal(decision.continueWithPageReading, true, `status ${status}`);
    assert.equal(decision.stopDirectLookupForSession, false, `status ${status}`);
  }
});

test("401/403/429 param a consulta direta na sessão, leitura da página segue", () => {
  for (const status of [401, 403, 429]) {
    const decision = Shared.decideDirectLookupFailure(status);
    assert.equal(decision.stopDirectLookupForSession, true, `status ${status}`);
    assert.equal(decision.showErrorToUser, false, `status ${status}`);
    assert.equal(decision.continueWithPageReading, true, `status ${status}`);
  }
});

test("complemento só entra quando a página rendeu pouco", () => {
  assert.equal(Shared.shouldTryDirectLookupComplement(0, 200), true);
  assert.equal(Shared.shouldTryDirectLookupComplement(37, 200), true);
  assert.equal(Shared.shouldTryDirectLookupComplement(200, 200), false);
  assert.equal(Shared.shouldTryDirectLookupComplement(1000, 200), false);
});

test("truncamento: teto de perfis, teto de rolagens crescendo, fim natural", () => {
  assert.deepEqual(
    Shared.pageReadingTruncation({ profilesSeen: 1000, maxProfiles: 1000, scrollPasses: 40, maxScrollPasses: 80, stillGrowing: true }),
    { truncated: true, reason: "profile-cap" }
  );
  assert.deepEqual(
    Shared.pageReadingTruncation({ profilesSeen: 640, maxProfiles: 1000, scrollPasses: 80, maxScrollPasses: 80, stillGrowing: true }),
    { truncated: true, reason: "scroll-cap" }
  );
  assert.deepEqual(
    Shared.pageReadingTruncation({ profilesSeen: 640, maxProfiles: 1000, scrollPasses: 80, maxScrollPasses: 80, stillGrowing: false }),
    { truncated: false, reason: "" }
  );
  assert.deepEqual(
    Shared.pageReadingTruncation({ profilesSeen: 120, maxProfiles: 1000, scrollPasses: 15, maxScrollPasses: 80, stillGrowing: false }),
    { truncated: false, reason: "" }
  );
});

test("diagnóstico persistido não guarda parâmetro interno nem id opaco", () => {
  const record = Shared.buildDiagnosticRecord({
    version: "0.2.0",
    mode: "network",
    page: "network",
    scanned: 42,
    matches: 3,
    lastError: "direct-lookup dash-member-identity start=0: HTTP 400 memberIdentity=urn:li:member:123456 ACoAABcdef123456789",
    at: "2026-12-20T00:00:00.000Z",
  });
  assert.equal(record.scanned, 42);
  assert.ok(!record.lastError.includes("123456"));
  assert.ok(!record.lastError.includes("ACoAABcdef"));
  assert.ok(record.lastError.includes("HTTP 400"));
});

test("flag de reabrir painel: uso único, expira e exige o modo certo", () => {
  const now = 1_000_000;
  const flag = { mode: "market", targetArea: "devops", at: now - 5000 };
  assert.equal(Shared.isPendingReopenValid(flag, now, "market"), true);
  assert.equal(Shared.isPendingReopenValid(flag, now, "network"), false);
  assert.equal(Shared.isPendingReopenValid({ ...flag, at: now - 121000 }, now, "market"), false);
  assert.equal(Shared.isPendingReopenValid(null, now, "market"), false);
  assert.equal(Shared.isPendingReopenValid({ mode: "outro", at: now }, now, "market"), false);
});
