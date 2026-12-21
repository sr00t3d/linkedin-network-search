import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Shared = require("../shared.js");

// Fixture 100% fictícia, fetch mockado: nenhum teste toca conta real.
// Caso real que motivou (20/12/2026): diagnóstico "dono identificado:
// nao" — nenhuma fonte da página pegou o dono no layout real e ele
// continuou entrando como match, provavelmente pela colheita de
// dados embutidos. A saída é determinística: GET /in/me seguindo o
// redirecionamento e lendo só a URL final.

function fakeResponse({ status = 200, url = "", ok } = {}) {
  const response = {
    status,
    url,
    ok: ok ?? (status >= 200 && status < 300),
    bodyCancelled: false,
    body: null,
  };
  response.body = {
    cancel: async () => {
      response.bodyCancelled = true;
    },
  };
  return response;
}

test("dono /in/me: slug só da URL final do redirecionamento", () => {
  assert.equal(
    Shared.parseOwnerSlugFromMeUrl("https://www.linkedin.com/in/dono-ficticio/"),
    "dono-ficticio"
  );
  assert.equal(
    Shared.parseOwnerSlugFromMeUrl("https://www.linkedin.com/in/dono-ficticio"),
    "dono-ficticio"
  );
  // Sem redirecionamento, outro host, http ou caminho estranho: nada.
  assert.equal(Shared.parseOwnerSlugFromMeUrl("https://www.linkedin.com/in/me/"), "");
  assert.equal(Shared.parseOwnerSlugFromMeUrl("https://www.linkedin.com/in/me"), "");
  assert.equal(Shared.parseOwnerSlugFromMeUrl("https://evil.example/in/dono-ficticio/"), "");
  assert.equal(Shared.parseOwnerSlugFromMeUrl("http://www.linkedin.com/in/dono-ficticio/"), "");
  assert.equal(Shared.parseOwnerSlugFromMeUrl("https://www.linkedin.com/feed/"), "");
  assert.equal(Shared.parseOwnerSlugFromMeUrl(""), "");
  assert.equal(Shared.parseOwnerSlugFromMeUrl("não é url"), "");
});

test("dono /in/me: uma consulta same-origin, corpo descartado, dono fora da colheita embutida", async () => {
  const calls = [];
  let throttled = 0;
  const response = fakeResponse({ url: "https://www.linkedin.com/in/dono-ficticio/" });
  const me = await Shared.resolveOwnerViaInMe({
    fetchFn: async (url, options) => {
      calls.push({ url, options });
      return response;
    },
    beforeRequest: async () => {
      throttled += 1;
    },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://www.linkedin.com/in/me");
  assert.equal(calls[0].options.method, "GET");
  assert.equal(calls[0].options.credentials, "include");
  assert.equal(calls[0].options.redirect, "follow");
  assert.equal(throttled, 1, "conta no teto de consultas existente");
  assert.equal(response.bodyCancelled, true, "corpo descartado sem ler");
  assert.equal(me.identifier, "dono-ficticio");
  assert.equal(me.source, "in-me");
  assert.equal(me.attempted, true);
  assert.equal(me.status, 200);

  // O dono vindo da colheita embutida é excluído pelo slug resolvido.
  const embeddedRows = [
    { publicIdentifier: "dono-ficticio", profileUrl: "https://www.linkedin.com/in/dono-ficticio/", affinity: 100 },
    { publicIdentifier: "outra-pessoa", profileUrl: "https://www.linkedin.com/in/outra-pessoa/", affinity: 90 },
  ];
  const leads = embeddedRows.filter((row) => !Shared.isOwnerProfile(row, me.identifier));
  assert.deepEqual(leads.map((row) => row.publicIdentifier), ["outra-pessoa"]);
});

test("dono /in/me: falha de rede cai para as fontes da página; sem nenhuma, ninguém excluído", async () => {
  const me = await Shared.resolveOwnerViaInMe({
    fetchFn: async () => {
      throw new Error("rede caiu");
    },
  });
  assert.equal(me.identifier, "");
  assert.equal(me.attempted, true);
  assert.equal(me.status, 0);

  const page = Shared.resolveOwnerIdentifier(
    Shared.extractOwnerCandidatesFromHtml(
      `<header><a href="/in/dono-ficticio/" aria-label="Eu"><img src="f.jpg"></a></header>`
    )
  );
  const combined = Shared.combineOwnerResolution(me, page);
  assert.equal(combined.identifier, "dono-ficticio");
  assert.equal(combined.source, "nav-label");

  const nobody = Shared.combineOwnerResolution(me, { identifier: "", source: "", identified: false });
  assert.equal(nobody.identified, false);
  assert.equal(Shared.isOwnerProfile({ publicIdentifier: "dono-ficticio" }, nobody.identifier), false);

  // /in/me manda mesmo se a página apontar outra pessoa.
  const meWins = Shared.combineOwnerResolution(
    { identifier: "dono-ficticio", source: "in-me", identified: true },
    { identifier: "outra-pessoa", source: "nav-photo", identified: true }
  );
  assert.equal(meWins.identifier, "dono-ficticio");
  assert.equal(meWins.source, "in-me");
});

test("dono /in/me: 401/403/429 param consultas da sessão e não repetem", async () => {
  for (const status of [401, 403, 429]) {
    let fetches = 0;
    let blockedWith = 0;
    const resolver = Shared.createInMeOwnerResolver({
      fetchFn: async () => {
        fetches += 1;
        return fakeResponse({ status, url: "https://www.linkedin.com/in/me" });
      },
      onBlocked: (code) => {
        blockedWith = code;
      },
    });
    const first = await resolver.resolve();
    assert.equal(first.identifier, "");
    assert.equal(first.attempted, true);
    assert.equal(first.status, status);
    assert.equal(blockedWith, status);
    const second = await resolver.resolve();
    assert.equal(second.status, status);
    assert.equal(fetches, 1, `HTTP ${status} não repete a consulta`);
  }

  // Sessão já barrada: nem tenta.
  let fetches = 0;
  const skipped = await Shared.resolveOwnerViaInMe({
    fetchFn: async () => {
      fetches += 1;
      return fakeResponse({ url: "https://www.linkedin.com/in/dono-ficticio/" });
    },
    isBlocked: () => true,
  });
  assert.equal(fetches, 0);
  assert.equal(skipped.attempted, false);
  assert.equal(skipped.skipped, true);
});

test("dono /in/me: cache de sessão faz uma consulta só em duas varreduras", async () => {
  let fetches = 0;
  let throttled = 0;
  const resolver = Shared.createInMeOwnerResolver({
    fetchFn: async () => {
      fetches += 1;
      return fakeResponse({ url: "https://www.linkedin.com/in/dono-ficticio/" });
    },
    beforeRequest: async () => {
      throttled += 1;
    },
  });
  const scan1 = await resolver.resolve();
  const scan2 = await resolver.resolve();
  assert.equal(scan1.identifier, "dono-ficticio");
  assert.equal(scan2.identifier, "dono-ficticio");
  assert.equal(fetches, 1);
  assert.equal(throttled, 1);
});

test("dono /in/me: Parar antes do envio não consulta nem envenena o cache", async () => {
  let fetches = 0;
  const resolver = Shared.createInMeOwnerResolver({
    fetchFn: async () => {
      fetches += 1;
      return fakeResponse({ url: "https://www.linkedin.com/in/dono-ficticio/" });
    },
  });
  const controller = new AbortController();
  controller.abort();
  const stopped = await resolver.resolve(controller.signal);
  assert.equal(stopped.attempted, false);
  assert.equal(fetches, 0);
  const retry = await resolver.resolve();
  assert.equal(retry.identifier, "dono-ficticio");
  assert.equal(fetches, 1);
});

test("diagnóstico: fonte in-me e status da consulta, nunca o slug", () => {
  const record = Shared.buildDiagnosticRecord({
    version: "0.2.0",
    mode: "network",
    scanned: 61,
    matches: 0,
    knownTotal: 3003,
    endReason: "stopped",
    completeness: "stopped",
    ownerIdentified: true,
    ownerSource: "in-me",
    ownerMeAttempted: true,
    ownerMeStatus: 200,
    at: "2026-12-20T20:58:00.000Z",
  });
  assert.equal(record.ownerIdentified, true);
  assert.equal(record.ownerSource, "in-me");
  assert.equal(record.ownerMeAttempted, true);
  assert.equal(record.ownerMeStatus, 200);
  assert.equal(JSON.stringify(record).includes("dono-ficticio"), false);

  const bogus = Shared.buildDiagnosticRecord({
    ownerSource: "dono-ficticio",
    ownerMeAttempted: true,
    ownerMeStatus: 99999,
  });
  assert.equal(bogus.ownerSource, "");
  assert.equal(bogus.ownerMeStatus, 0);
});
