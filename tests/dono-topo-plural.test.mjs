import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Shared = require("../shared.js");

// Fixture 100% fictícia. Caso real que motivou (20/12/2026): o
// parcial honesto funcionou ("Li 209 de cerca de 3.003"), mas o
// único match era o próprio dono — o link Eu/Me estava escondido
// atrás do botão com foto — e o status dizia "1 matches".

test("dono: foto no header sem texto Eu identifica pelo avatar", () => {
  const html = `<header><nav>
    <a href="/feed/">Início</a>
    <a href="/in/pessoa-sugerida/">Sugestão</a>
    <button aria-label="Eu"><img class="global-nav__me-photo" src="x.jpg" alt=""></button>
    <a href="/in/dono-ficticio/"><img src="foto.jpg" alt=""></a>
  </nav></header>
  <main><a href="/in/outra-pessoa/">Outra</a></main>`;
  const resolved = Shared.resolveOwnerIdentifier(
    Shared.extractOwnerCandidatesFromHtml(html)
  );
  assert.equal(resolved.identified, true);
  assert.equal(resolved.identifier, "dono-ficticio");
  assert.equal(resolved.source, "nav-photo");
});

test("dono: rótulo Eu/Me/Yo no header, PT/EN/ES", () => {
  for (const label of ["Eu", "Me", "Yo", "Ver perfil", "View profile", "Ver mi perfil"]) {
    const html = `<header><a href="/in/dono-ficticio/" aria-label="${label}"><img src="f.jpg"></a>
      <a href="/in/outra-pessoa/">Outra</a></header>`;
    assert.equal(
      Shared.extractOwnerIdentifierFromHtml(html),
      "dono-ficticio",
      label
    );
  }
});

test("dono: viewer nos dados embutidos, inclusive escapado", () => {
  const plain = `<script>{"viewer":{"miniProfile":{"publicIdentifier":"dono-ficticio","firstName":"Dono"}}}</script>
    <main><a href="/in/outra-pessoa/">Outra</a></main>`;
  assert.equal(Shared.extractOwnerIdentifierFromHtml(plain), "dono-ficticio");
  const escaped = `<code>{\\"viewerPublicIdentifier\\":\\"dono-ficticio\\"}</code>`;
  assert.equal(Shared.extractOwnerIdentifierFromHtml(escaped), "dono-ficticio");
  // publicIdentifier solto da lista não é viewer: ninguém excluído.
  const listOnly = `<script>{"elements":[{"publicIdentifier":"primeira-pessoa"}]}</script>`;
  assert.equal(Shared.extractOwnerIdentifierFromHtml(listOnly), "");
});

test("dono: card lateral do perfil próprio identifica", () => {
  const html = `<aside><div class="feed-identity-module">
      <a href="/in/dono-ficticio/">Dono Fictício</a>
      <a href="/in/dono-ficticio/">Ver perfil</a>
    </div></aside>
    <main><a href="/in/outra-pessoa/">Outra</a></main>`;
  const resolved = Shared.resolveOwnerIdentifier(
    Shared.extractOwnerCandidatesFromHtml(html)
  );
  assert.equal(resolved.identifier, "dono-ficticio");
  assert.equal(resolved.source, "sidebar-card");
});

test("dono: fontes em conflito não excluem ninguém", () => {
  const html = `<header><div class="global-nav__me">
      <a href="/in/dono-ficticio/">Eu</a></div></header>
    <script>{"viewer":{"publicIdentifier":"outra-pessoa"}}</script>`;
  const resolved = Shared.resolveOwnerIdentifier(
    Shared.extractOwnerCandidatesFromHtml(html)
  );
  assert.equal(resolved.identified, false);
  assert.equal(resolved.conflict, true);
  assert.equal(resolved.identifier, "");
  assert.equal(Shared.isOwnerProfile({ publicIdentifier: "dono-ficticio" }, resolved.identifier), false);
});

test("dono: ausência total e 'Ver perfil' de card da lista não identificam", () => {
  const html = `<main>
    <a href="/in/primeira-pessoa/" aria-label="Ver perfil">Primeira</a>
    <a href="/in/segunda-pessoa/" aria-label="Ver perfil">Segunda</a>
  </main>`;
  const resolved = Shared.resolveOwnerIdentifier(
    Shared.extractOwnerCandidatesFromHtml(html)
  );
  assert.equal(resolved.identified, false);
  assert.equal(resolved.identifier, "");
});

test("dono: fontes concordando reforçam a mesma identificação", () => {
  const html = `<header><a href="/in/dono-ficticio/"><img class="global-nav__me-photo" src="f.jpg"></a></header>
    <aside><div class="profile-card"><a href="/in/dono-ficticio/">Dono</a></div></aside>
    <script>{"viewer":{"publicIdentifier":"dono-ficticio"}}</script>`;
  const resolved = Shared.resolveOwnerIdentifier(
    Shared.extractOwnerCandidatesFromHtml(html)
  );
  assert.equal(resolved.identified, true);
  assert.equal(resolved.identifier, "dono-ficticio");
});

test("diagnóstico: dono só como identificado e fonte, nunca o slug", () => {
  const record = Shared.buildDiagnosticRecord({
    version: "0.2.0",
    mode: "network",
    scanned: 209,
    matches: 1,
    knownTotal: 3003,
    endReason: "no-growth",
    completeness: "list-stopped",
    ownerIdentified: true,
    ownerSource: "nav-photo",
    at: "2026-12-20T20:42:00.000Z",
  });
  assert.equal(record.ownerIdentified, true);
  assert.equal(record.ownerSource, "nav-photo");
  assert.equal(JSON.stringify(record).includes("dono-ficticio"), false);
  const bogus = Shared.buildDiagnosticRecord({ ownerSource: "dono-ficticio" });
  assert.equal(bogus.ownerSource, "");
});

test("topo: volta só se a lista estava rolada, com espera humana", () => {
  assert.equal(Shared.returnToTopPlan(0, 0).shouldReturn, false);
  assert.equal(Shared.returnToTopPlan(10, 0).shouldReturn, false);
  const plan = Shared.returnToTopPlan(4200, 0);
  assert.equal(plan.shouldReturn, true);
  assert.ok(plan.waitBaseMs >= 800, `espera ${plan.waitBaseMs}`);
  assert.equal(Shared.returnToTopPlan(0, 1800).shouldReturn, true);
});

test("plural: 1 match/perfil, N matches/perfis, PT e EN", () => {
  assert.equal(Shared.pluralNoun(1, "match", "matches"), "match");
  assert.equal(Shared.pluralNoun(2, "match", "matches"), "matches");
  assert.equal(Shared.pluralNoun(0, "match", "matches"), "matches");
  assert.equal(Shared.pluralNoun(1, "perfil", "perfis"), "perfil");
  assert.equal(Shared.pluralNoun(209, "perfil", "perfis"), "perfis");
  assert.equal(Shared.pluralNoun(1, "profile", "profiles"), "profile");
  assert.equal(Shared.pluralNoun(1, "lido", "lidos"), "lido");
});

test("motivo do fim: categoria explicável sem jargão", () => {
  assert.equal(Shared.scanEndReasonKind("no-growth"), "list-stopped");
  assert.equal(Shared.scanEndReasonKind("bottom"), "list-stopped");
  assert.equal(Shared.scanEndReasonKind("profile-cap"), "cap");
  assert.equal(Shared.scanEndReasonKind("page-cap"), "cap");
  assert.equal(Shared.scanEndReasonKind("scroll-cap"), "cap");
  assert.equal(Shared.scanEndReasonKind("fetch-failed"), "fetch-failed");
  assert.equal(Shared.scanEndReasonKind("stopped"), "stopped");
  assert.equal(Shared.scanEndReasonKind("pages-exhausted"), "complete");
  assert.equal(Shared.scanEndReasonKind(""), "unknown");
});
