import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Shared = require("../shared.js");

// Fixture 100% fictícia: nenhum nome/foto de contato real.
const FOTO = "https://media.licdn.com/dms/image/v2/ficticio/profile-displayphoto-shrink_100_100/0/1?e=2&v=beta&t=abc";

test("foto: allowlist só aceita https do CDN/site do LinkedIn", () => {
  assert.equal(Shared.isSafeAvatarUrl(FOTO), true);
  assert.equal(Shared.isSafeAvatarUrl("https://www.linkedin.com/in/ana-ficticia/"), true);
  assert.equal(Shared.isSafeAvatarUrl("https://exemplo.invalid/avatar.png"), false);
  assert.equal(Shared.isSafeAvatarUrl("http://media.licdn.com/a.jpg"), false);
  assert.equal(Shared.isSafeAvatarUrl("data:image/gif;base64,R0lGOD"), false);
  assert.equal(Shared.isSafeAvatarUrl("https://licdn.com.evil.example/a.jpg"), false);
  assert.equal(Shared.pickAvatarUrl(["https://exemplo.invalid/x.png", FOTO]), FOTO);
  assert.equal(Shared.pickAvatarUrl(["data:image/gif;base64,R0lGOD", ""]), "");
});

test("foto: srcset escolhe a maior e ignora fora da allowlist", () => {
  const srcset = `https://exemplo.invalid/a.jpg 400w, ${FOTO} 100w`;
  assert.equal(Shared.pickAvatarUrl([srcset]), FOTO);
  assert.equal(
    Shared.pickAvatarUrl([`${FOTO} 100w, https://media.licdn.com/maior.jpg 400w`]),
    "https://media.licdn.com/maior.jpg"
  );
});

test("foto: extração do card lê data-delayed-url, srcset e alt", () => {
  const delayed = Shared.extractAvatarFromHtml(
    `<li><img alt="Ana Fictícia" src="data:image/gif;base64,R0lGOD" data-delayed-url="${FOTO}"></li>`
  );
  assert.equal(delayed.avatarUrl, FOTO);
  assert.equal(delayed.alt, "Ana Fictícia");

  const srcsetOnly = Shared.extractAvatarFromHtml(
    `<img alt="Bruno Exemplo" srcset="${FOTO} 100w">`
  );
  assert.equal(srcsetOnly.avatarUrl, FOTO);

  const semFoto = Shared.extractAvatarFromHtml(
    `<img alt="Carla Teste" src="https://exemplo.invalid/x.png">`
  );
  assert.equal(semFoto.avatarUrl, "");
  assert.equal(semFoto.alt, "Carla Teste");
});

test("nome: slug não vence nome real; slug com hash é reconhecido", () => {
  assert.equal(Shared.isSlugLikeName("ana-ficticia-7a36751ba", "ana-ficticia-7a36751ba"), true);
  assert.equal(Shared.isSlugLikeName("ana-ficticia", ""), true);
  assert.equal(Shared.isSlugLikeName("Ana Fictícia", "ana-ficticia"), false);
  assert.equal(Shared.isSlugLikeName("Mary-Jane Watson", ""), false);
  assert.equal(
    Shared.pickDisplayName(["ana-ficticia-7a36751ba", "Ana Fictícia"], "ana-ficticia-7a36751ba"),
    "Ana Fictícia"
  );
  assert.equal(Shared.pickDisplayName(["ana-ficticia"], "ana-ficticia"), "Ana Ficticia");
  assert.equal(Shared.formatIdentifierAsName("ana-ficticia-7a36751ba"), "Ana Ficticia");
});

test("extração HTML: foto e nome real do alt vencem o slug do link", () => {
  const html = `
    <li>
      <a href="/in/ana-ficticia-7a36751ba/"><img alt="Ana Fictícia" data-delayed-url="${FOTO}"></a>
      <a href="/in/ana-ficticia-7a36751ba/"><span>ana-ficticia-7a36751ba</span></a>
      <p>DevOps Engineer | Cloud</p>
    </li>`;
  const { rows, profilesSeen } = Shared.extractProfilesFromHtml(html, "devops");
  assert.equal(profilesSeen, 1);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, "Ana Fictícia");
  assert.equal(rows[0].avatarUrl, FOTO);
});

test("deduplicação prefere registro com foto e nome real", () => {
  const semFoto = [{
    name: "ana-ficticia", headline: "DevOps", publicIdentifier: "ana-ficticia",
    sourceIdentifier: "ana-ficticia", profileUrl: "https://www.linkedin.com/in/ana-ficticia/",
    avatarUrl: "", affinity: 100, source: "Mercado",
  }];
  const comFoto = [{
    name: "Ana Fictícia", headline: "DevOps", publicIdentifier: "ana-ficticia",
    sourceIdentifier: "ana-ficticia", profileUrl: "https://www.linkedin.com/in/ana-ficticia/",
    avatarUrl: FOTO, affinity: 75, source: "Mercado",
  }];
  const merged = Shared.mergeProfileRows(semFoto, comFoto);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].avatarUrl, FOTO);
  assert.equal(merged[0].name, "Ana Fictícia");
});

test("auto-varredura: só flag válida da troca de modo e nicho preenchido", () => {
  const now = 1_000_000;
  const flag = { mode: "network", targetArea: "devops, sre -junior", autoScan: true, at: now - 3000 };
  assert.equal(Shared.shouldAutoScanOnReopen(flag, now, "network", flag.targetArea), true);
  assert.equal(Shared.shouldAutoScanOnReopen(flag, now, "network", ""), false);
  assert.equal(Shared.shouldAutoScanOnReopen(flag, now, "market", flag.targetArea), false);
  assert.equal(Shared.shouldAutoScanOnReopen(null, now, "network", "devops"), false);
  assert.equal(
    Shared.shouldAutoScanOnReopen({ ...flag, at: now - 121000 }, now, "network", "devops"),
    false
  );
});
