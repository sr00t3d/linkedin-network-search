import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Shared = require("../shared.js");

// Fixture 100% fictícia: nenhum nome/foto de contato real.
const FOTO = "https://media.licdn.com/dms/image/v2/ficticio/profile-displayphoto-shrink_100_100/0/1?e=2&v=beta&t=abc";
const row = (id, affinity, extra = {}) => ({
  name: `Pessoa ${id}`,
  headline: "DevOps fictício",
  publicIdentifier: `pessoa-${id}`,
  sourceIdentifier: `pessoa-${id}`,
  profileUrl: `https://www.linkedin.com/in/pessoa-${id}/`,
  avatarUrl: "",
  affinity,
  ...extra,
});

test("progressivo: lotes pingam sem duplicar nem mover quem já apareceu", () => {
  let state = Shared.applyScanBatch([], [row("a", 90), row("b", 60)], 0);
  assert.equal(state.added, 2);
  assert.deepEqual(state.rows.map((r) => r.publicIdentifier), ["pessoa-a", "pessoa-b"]);

  // Segundo lote repete "a" (agora com foto) e traz "c".
  state = Shared.applyScanBatch(
    state.rows,
    [row("a", 95, { avatarUrl: FOTO }), row("c", 100)],
    state.nextSeq
  );
  assert.equal(state.added, 1);
  assert.deepEqual(
    state.rows.map((r) => r.publicIdentifier),
    ["pessoa-a", "pessoa-b", "pessoa-c"],
    "ordem de chegada preservada, repetido não muda de lugar"
  );
  const a = state.rows[0];
  assert.equal(a._seq, 1, "_seq original mantido");
  assert.equal(a.affinity, 95, "afinidade atualiza para a maior");
  assert.equal(a.avatarUrl, FOTO, "foto do lote novo entra na linha existente");
});

test("progressivo: durante a varredura ordem é chegada; no fim, afinidade", () => {
  const { rows } = Shared.applyScanBatch(
    [],
    [row("baixa", 55), row("alta", 100), row("media", 80)],
    0
  );
  const durante = Shared.orderMatchesForDisplay(rows, {
    scanning: true, sortBy: "affinity", sortDir: "desc",
  });
  assert.deepEqual(
    durante.map((r) => r.publicIdentifier),
    ["pessoa-baixa", "pessoa-alta", "pessoa-media"],
    "novo match entra no fim, nada se move na tela"
  );
  const fim = Shared.orderMatchesForDisplay(rows, {
    scanning: false, sortBy: "affinity", sortDir: "desc",
  });
  assert.deepEqual(
    fim.map((r) => r.publicIdentifier),
    ["pessoa-alta", "pessoa-media", "pessoa-baixa"],
    "concluir/parar ordena por afinidade"
  );
  const porNome = Shared.orderMatchesForDisplay(rows, {
    scanning: false, sortBy: "name", sortDir: "asc",
  });
  assert.deepEqual(
    porNome.map((r) => r.name),
    ["Pessoa alta", "Pessoa baixa", "Pessoa media"]
  );
});

test("progressivo: parar preserva o parcial como resultado válido", () => {
  let state = Shared.applyScanBatch([], [row("a", 90)], 0);
  state = Shared.applyScanBatch(state.rows, [row("b", 70)], state.nextSeq);
  // Usuário parou aqui: nenhum lote novo é aplicado.
  const outcome = Shared.scanOutcome({ stopped: true, scanned: 240, matches: state.rows.length });
  assert.equal(outcome.partial, true);
  assert.equal(outcome.completed, false);
  assert.equal(outcome.hasResult, true, "parcial é utilizável/exportável");
  assert.equal(outcome.shouldPromptReview, false, "parada não pede avaliação");
  assert.equal(outcome.progressLabelKey, "stopped");
  assert.equal(state.rows.length, 2, "o que já pingou continua na lista");

  const completo = Shared.scanOutcome({ stopped: false, scanned: 1000, matches: 31 });
  assert.equal(completo.completed, true);
  assert.equal(completo.shouldPromptReview, true);
  assert.equal(completo.progressLabelKey, "completed");
});

test("progressivo: throttle da lista sem atrasar o primeiro lote", () => {
  assert.equal(
    Shared.shouldRenderProgressBatch(0, 1000, { minIntervalMs: 600 }),
    true,
    "primeiro lote aparece na hora"
  );
  assert.equal(Shared.shouldRenderProgressBatch(1000, 1300, { minIntervalMs: 600 }), false);
  assert.equal(Shared.shouldRenderProgressBatch(1000, 1600, { minIntervalMs: 600 }), true);
  assert.equal(
    Shared.shouldRenderProgressBatch(1000, 1100, { minIntervalMs: 600, force: true }),
    true,
    "fim/parada força render"
  );
});

test("progressivo: leitor de tela ouve marcos, não cada perfil", () => {
  assert.equal(Shared.shouldAnnounceScanProgress(0, 12, 3), true, "primeiro resultado anuncia");
  assert.equal(Shared.shouldAnnounceScanProgress(12, 40, 9), false);
  assert.equal(Shared.shouldAnnounceScanProgress(40, 101, 20), true, "marco de 100");
  assert.equal(Shared.shouldAnnounceScanProgress(101, 150, 25), false);
  assert.equal(Shared.shouldAnnounceScanProgress(150, 205, 30), true, "marco de 200");
  assert.equal(Shared.shouldAnnounceScanProgress(205, 205, 30), false, "sem avanço, sem anúncio");
});

test("progressivo: interação do usuário sobrevive aos lotes seguintes", () => {
  // O mini-CRM vive fora das linhas (status/nota por chave) e a
  // renderização incremental só acrescenta: aplicar lote novo não
  // apaga nem reordena a linha que o usuário está mexendo.
  let state = Shared.applyScanBatch([], [row("a", 90), row("b", 60)], 0);
  const chaveEmUso = Shared.profileRowKey(state.rows[0]);
  const seqEmUso = state.rows[0]._seq;
  state = Shared.applyScanBatch(state.rows, [row("c", 100), row("d", 85)], state.nextSeq);
  assert.equal(Shared.profileRowKey(state.rows[0]), chaveEmUso);
  assert.equal(state.rows[0]._seq, seqEmUso);
  assert.equal(state.rows.length, 4);
});
