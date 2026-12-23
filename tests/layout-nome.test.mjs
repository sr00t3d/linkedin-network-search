import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const Shared = require("../shared.js");

// Fixture 100% fictícia: nenhum nome/foto de contato real.
const FOTO = "https://media.licdn.com/dms/image/v2/ficticio/profile-displayphoto-shrink_100_100/0/1?e=2&v=beta&t=abc";

test("nome: texto de presença nunca é nome (PT/EN/ES)", () => {
  const presencas = [
    "O status está off-line",
    "O status está online",
    "Status está offline",
    "Está online",
    "Está off-line",
    "Status is offline",
    "Status is online",
    "Is online",
    "El estado es en línea",
    "Estado: ausente",
    "Offline",
    "Online",
    "Ocupado",
  ];
  for (const texto of presencas) {
    assert.equal(Shared.isPresenceStatusText(texto), true, texto);
    assert.equal(
      Shared.pickDisplayName([texto, "Ana Fictícia"], "ana-ficticia"),
      "Ana Fictícia",
      texto
    );
  }
  // Nome real não é confundido com presença.
  for (const nome of ["Ana Fictícia", "Mary-Jane Watson", "Online Silva", "Status Quo"]) {
    assert.equal(Shared.isPresenceStatusText(nome), false, nome);
  }
  // Sem fonte real, cai para o slug formatado, nunca para a presença.
  assert.equal(
    Shared.pickDisplayName(["O status está off-line"], "ana-ficticia-exemplo"),
    "Ana Ficticia Exemplo"
  );
});

test("extração HTML: presença no card não vence alt nem vira headline", () => {
  const html = `
    <li>
      <a href="/in/ana-ficticia/"><span>O status está off-line</span></a>
      <img alt="Ana Fictícia" data-delayed-url="${FOTO}">
      <p>Analista de Infraestrutura | DevOps | Cloud</p>
    </li>
    <li>
      <a href="/in/bruno-exemplo/"><span>Status is offline</span></a>
      <p>SRE | DevOps | Linux</p>
    </li>`;
  const { rows, profilesSeen } = Shared.extractProfilesFromHtml(html, "devops");
  assert.equal(profilesSeen, 2);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, "Ana Fictícia");
  assert.match(rows[0].headline, /DevOps/);
  assert.equal(rows[1].name, "Bruno Exemplo");
});

test("layout: lista domina o painel e contadores ficam numa fileira", () => {
  const css = readFileSync(new URL("../contentScript.css", import.meta.url), "utf8");
  const js = readFileSync(new URL("../contentScript.js", import.meta.url), "utf8");
  // Modal ocupa a viewport e a lista fica com a fração restante.
  assert.match(css, /height:\s*calc\(100dvh - 16px\)/);
  assert.match(css, /grid-template-rows:\s*auto auto auto minmax\(240px, 1fr\)/);
  // Contadores principais + sessão numa fileira só; progresso numa linha;
  // filtros e Ação hoje na mesma fileira.
  assert.match(js, /class="lns-kpi-row"/);
  assert.match(js, /class="lns-progress-row"/);
  assert.match(js, /class="lns-list-controls"/);
  // Destaque off não gasta mais uma fileira da busca.
  const searchRow = js.slice(js.indexOf('class="lns-search-container"'), js.indexOf('class="lns-query-hint"'));
  assert.equal(searchRow.includes('id="lns-highlight-btn"'), true); // dentro de Ações rápidas
  assert.match(css, /\.lns-action-queue\[open\] \.lns-action-list\s*\{[^}]*position:\s*absolute/);
});

test("onboarding: Entendi persiste e varredura concluída dispensa o guia", () => {
  const js = readFileSync(new URL("../contentScript.js", import.meta.url), "utf8");
  assert.match(js, /onboardingDismissed: state\.onboardingDismissed/);
  assert.match(js, /prefs\.onboardingDismissed === true \|\| state\.completedScans > 0/);
  assert.match(js, /state\.onboardingDismissed = true;\s*\n\s*updateOnboarding\(\);/);
});
