import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Shared = require("../shared.js");

// 0.3.0 — organização local: tags, lembrete, buscas salvas, lote,
// Connections.csv oficial, snapshot e migração do schema 0.2.0.

test("tags: normaliza texto/lista, dedup sem caixa, teto de 8", () => {
  assert.deepEqual(Shared.normalizeTags("DevOps, #cliente, devops,  SRE "), ["DevOps", "cliente", "SRE"]);
  assert.deepEqual(Shared.normalizeTags(["a", "A", "b"]), ["a", "b"]);
  assert.equal(Shared.normalizeTags("1,2,3,4,5,6,7,8,9,10").length, 8);
  assert.deepEqual(Shared.normalizeTags(null), []);
  assert.equal(Shared.tagColor("DevOps"), Shared.tagColor("devops"));
  assert.ok(Shared.TAG_COLORS.includes(Shared.tagColor("cliente")));
});

test("lembrete: data válida, inválida e estado por vencimento", () => {
  assert.equal(Shared.normalizeReminderDate("2026-12-25"), "2026-12-25");
  assert.equal(Shared.normalizeReminderDate("2026-02-30"), "");
  assert.equal(Shared.normalizeReminderDate("25/12/2026"), "");
  assert.deepEqual(Shared.reminderState("2026-12-20", "2026-12-22"), { kind: "overdue", days: -2 });
  assert.deepEqual(Shared.reminderState("2026-12-22", "2026-12-22"), { kind: "today", days: 0 });
  assert.deepEqual(Shared.reminderState("2026-12-25", "2026-12-22"), { kind: "future", days: 3 });
  assert.equal(Shared.reminderState("", "2026-12-22").kind, "none");
});

test("migração 0.2.0: status/nota preservados, campos novos vazios", () => {
  const migrated = Shared.migrateContactMeta({
    "ana-exemplo": { status: "qualificado", note: "falar terça" },
    "bruno-exemplo": { status: "novo", note: "" },
    "carla-exemplo": { status: "contatado", note: "", tags: ["cliente"], reminder: "2026-12-23" },
  });
  assert.deepEqual(migrated["ana-exemplo"], {
    status: "qualificado", note: "falar terça", tags: [], reminder: "",
    name: "", profileUrl: "", connectedOn: "",
  });
  // Entrada vazia da 0.2.0 não vira contato fantasma.
  assert.equal(migrated["bruno-exemplo"], undefined);
  assert.deepEqual(migrated["carla-exemplo"].tags, ["cliente"]);
  assert.equal(migrated["carla-exemplo"].reminder, "2026-12-23");
});

test("backup v2 leva tags/lembrete/buscas; v1 da 0.2.0 continua importável", () => {
  const backup = Shared.buildContactBackup(
    { ana: { status: "followup", note: "oi", tags: ["vip"], reminder: "2026-12-24" } },
    "2026-12-22T00:00:00.000Z",
    [{ name: "DevOps BR", query: "devops, sre -junior", mode: "network" }]
  );
  assert.equal(backup.version, 2);
  const restored = Shared.validateContactBackup(backup);
  assert.equal(restored.ok, true);
  assert.deepEqual(restored.contactMeta.ana.tags, ["vip"]);
  assert.equal(restored.contactMeta.ana.reminder, "2026-12-24");
  assert.equal(restored.savedSearches[0].name, "DevOps BR");

  const v1 = { type: "lns-contact-backup", version: 1, contactMeta: { bob: { status: "contatado", note: "x" } } };
  const fromV1 = Shared.validateContactBackup(v1);
  assert.equal(fromV1.ok, true);
  assert.equal(fromV1.contactMeta.bob.status, "contatado");
  assert.deepEqual(fromV1.savedSearches, []);
});

test("buscas salvas: valida, substitui por nome e remove", () => {
  let list = Shared.upsertSavedSearch([], { name: "DevOps BR", query: "devops", mode: "network" });
  list = Shared.upsertSavedSearch(list, { name: "cPanel", query: "cpanel", mode: "market" });
  list = Shared.upsertSavedSearch(list, { name: "devops br", query: "devops, sre", mode: "market" });
  assert.equal(list.length, 2);
  assert.equal(list[0].query, "devops, sre");
  assert.equal(list[0].mode, "market");
  assert.deepEqual(Shared.validateSavedSearches([{ name: "", query: "x" }, null, "lixo"]), []);
  assert.equal(Shared.removeSavedSearch(list, "CPANEL").length, 1);
});

test("lote local: status e tag em vários, sem tocar nos demais", () => {
  const before = {
    ana: { status: "novo", note: "nota", tags: ["vip"] },
    bob: { status: "contatado", note: "" },
    carla: { status: "novo", note: "" },
  };
  const { contactMeta, changed } = Shared.applyBulkToMeta(before, ["ana", "bob"], {
    status: "followup",
    addTags: ["cliente"],
  });
  assert.equal(changed, 2);
  assert.equal(contactMeta.ana.status, "followup");
  assert.deepEqual(contactMeta.ana.tags, ["vip", "cliente"]);
  assert.equal(contactMeta.ana.note, "nota");
  assert.equal(contactMeta.carla, undefined);
  const again = Shared.applyBulkToMeta(contactMeta, ["ana"], { status: "followup", addTags: ["cliente"] });
  assert.equal(again.changed, 0);
});

test("ação hoje: vencidos primeiro, depois hoje, follow-up e afins", () => {
  const queue = Shared.buildActionQueueItems([
    { key: "novo-top", name: "Zeca", status: "novo", affinity: 95 },
    { key: "hoje", name: "Bia", status: "contatado", note: "x", reminder: "2026-12-22" },
    { key: "vencido", name: "Ana", status: "contatado", note: "x", reminder: "2026-12-20" },
    { key: "futuro", name: "Caio", status: "qualificado", note: "x", reminder: "2026-12-30" },
    { key: "follow", name: "Duda", status: "followup", note: "" },
  ], "2026-12-22");
  assert.deepEqual(queue.map((item) => item.key), ["vencido", "hoje", "follow", "novo-top"]);
  assert.equal(queue[0].reason, "reminder-overdue");
  assert.equal(queue[0].reminderDays, -2);
});

const CONNECTIONS_FIXTURE = [
  "Notes:",
  '"When exporting your connection data, you may notice that some fields are missing."',
  "",
  "First Name,Last Name,URL,Email Address,Company,Position,Connected On",
  'Ana,"Exemplo, Silva",https://www.linkedin.com/in/ana-exemplo,ana@exemplo.invalid,Exemplo SA,DevOps,01 Jan 2024',
  "Bruno,Exemplo,https://www.linkedin.com/in/bruno-exemplo,,,SRE,15 Feb 2024",
  "Ana,Duplicada,https://www.linkedin.com/in/ana-exemplo,,,,02 Jan 2024",
  "Sem,Url,,,,,",
].join("\r\n");

test("Connections.csv oficial: preâmbulo, aspas, dedup e data", () => {
  const parsed = Shared.parseConnectionsCsv(CONNECTIONS_FIXTURE);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.contacts.length, 2);
  assert.equal(parsed.skipped, 1);
  const ana = parsed.contacts.find((c) => c.key === "ana-exemplo");
  assert.equal(ana.name, "Ana Exemplo, Silva");
  assert.equal(ana.profileUrl, "https://www.linkedin.com/in/ana-exemplo");
  assert.equal(ana.connectedOn, "2024-01-01");
  // E-mail/empresa/cargo do arquivo nunca entram no mini-CRM.
  assert.equal("email" in ana, false);
  assert.equal(Shared.parseConnectionsCsv("lixo,sem,cabecalho\n1,2,3").ok, false);
  assert.equal(Shared.normalizeConnectedOn("01/02/2024"), "2024-02-01");
  assert.equal(Shared.normalizeConnectedOn("Feb 15, 2024"), "2024-02-15");
});

test("importação funde sem apagar status/nota/tags existentes", () => {
  const parsed = Shared.parseConnectionsCsv(CONNECTIONS_FIXTURE);
  const { contactMeta, added, updated } = Shared.mergeImportedContacts(
    { "ana-exemplo": { status: "qualificado", note: "vip", tags: ["cliente"] } },
    parsed.contacts
  );
  assert.equal(added, 1);
  assert.equal(updated, 1);
  assert.equal(contactMeta["ana-exemplo"].status, "qualificado");
  assert.equal(contactMeta["ana-exemplo"].note, "vip");
  assert.deepEqual(contactMeta["ana-exemplo"].tags, ["cliente"]);
  assert.equal(contactMeta["ana-exemplo"].connectedOn, "2024-01-01");
  assert.equal(contactMeta["bruno-exemplo"].name, "Bruno Exemplo");
  const again = Shared.mergeImportedContacts(contactMeta, parsed.contacts);
  assert.equal(again.added, 0);
  assert.equal(again.updated, 0);
});

test("snapshot: novo e mudou de headline; sumido não é anunciado", () => {
  const rowsV1 = [
    { publicIdentifier: "ana", name: "Ana", headline: "DevOps Engineer" },
    { publicIdentifier: "bob", name: "Bob", headline: "SRE" },
  ];
  const previous = Shared.buildSnapshot(rowsV1, "2026-12-20T00:00:00.000Z");
  const rowsV2 = [
    { publicIdentifier: "ana", name: "Ana", headline: "Platform Lead" },
    { publicIdentifier: "carla", name: "Carla", headline: "DevOps Architect" },
  ];
  const diff = Shared.diffSnapshot(previous, rowsV2);
  assert.equal(diff.hasPrevious, true);
  assert.deepEqual(diff.newKeys, ["carla"]);
  assert.equal(diff.changed.length, 1);
  assert.equal(diff.changed[0].before, "DevOps Engineer");
  assert.equal(Shared.diffSnapshot(null, rowsV2).hasPrevious, false);
  const merged = Shared.mergeSnapshot(previous, rowsV2, "2026-12-22T00:00:00.000Z");
  // Parcial não apaga quem não apareceu nesta varredura.
  assert.ok(merged.profiles.bob);
  assert.equal(merged.profiles.ana.headline, "Platform Lead");
  assert.equal(Shared.snapshotKey("market", "DevOps, SRE"), "market:devops, sre");
});

test("filtro por tag e lista de tags", () => {
  const meta = {
    ana: { status: "novo", tags: ["Cliente", "vip"] },
    bob: { status: "novo", tags: ["cliente"] },
  };
  assert.deepEqual(Shared.allTags(meta), ["Cliente", "vip"]);
  assert.equal(Shared.metaHasTag(meta.ana, "CLIENTE"), true);
  assert.equal(Shared.metaHasTag(meta.bob, "vip"), false);
  assert.equal(Shared.metaHasTag(meta.bob, ""), true);
});
