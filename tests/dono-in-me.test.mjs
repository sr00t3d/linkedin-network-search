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
  assert.equal(me.source, "in-me-url");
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
    { identifier: "dono-ficticio", source: "in-me-url", identified: true },
    { identifier: "outra-pessoa", source: "nav-photo", identified: true }
  );
  assert.equal(meWins.identifier, "dono-ficticio");
  assert.equal(meWins.source, "in-me-url");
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

// Caso real de 22/12/2026: /in/me respondeu HTTP 200, dono não
// identificado — sem redirect para /in/<slug>/. A própria resposta
// é a página do dono; canonical/og:url/viewer nela resolvem, sem
// consulta extra e com o corpo lido sob teto e descartado.
function fakeHtmlResponse({ status = 200, url = "https://www.linkedin.com/in/me", html = "" } = {}) {
  const response = fakeResponse({ status, url });
  response.text = async () => html;
  response.body = { cancel: async () => { response.bodyCancelled = true; } };
  return response;
}

test("dono /in/me 200 sem redirect: canonical da própria resposta resolve", async () => {
  const html = `<html><head><link rel="canonical" href="https://www.linkedin.com/in/dono-ficticio/"></head><body>perfil</body></html>`;
  const me = await Shared.resolveOwnerViaInMe({
    fetchFn: async () => fakeHtmlResponse({ html }),
  });
  assert.equal(me.identifier, "dono-ficticio");
  assert.equal(me.source, "in-me-canonical");
  assert.equal(me.attempted, true);
  assert.equal(me.status, 200);
  assert.equal(me.finalPath, "/in/me");
  assert.equal(Shared.isOwnerProfile({ publicIdentifier: "dono-ficticio" }, me.identifier), true);
});

test("dono /in/me 200 sem redirect: og:url e viewer resolvem; ordem de atributos não importa", async () => {
  const og = await Shared.resolveOwnerViaInMe({
    fetchFn: async () => fakeHtmlResponse({
      html: `<meta content="https://www.linkedin.com/in/dono-ficticio/" property="og:url">`,
    }),
  });
  assert.equal(og.identifier, "dono-ficticio");
  assert.equal(og.source, "in-me-og");

  const viewer = await Shared.resolveOwnerViaInMe({
    fetchFn: async () => fakeHtmlResponse({
      html: `<script>{"viewer":{"publicIdentifier":"dono-ficticio"}}</script>`,
    }),
  });
  assert.equal(viewer.identifier, "dono-ficticio");
  assert.equal(viewer.source, "in-me-viewer");

  const canonicalReversed = Shared.extractOwnerFromMeHtml(
    `<link href="https://linkedin.com/in/dono-ficticio" rel="canonical">`
  );
  assert.equal(canonicalReversed.identifier, "dono-ficticio");
  assert.equal(canonicalReversed.source, "in-me-canonical");
});

test("dono /in/me 200 sem nada aproveitável: ninguém excluído, caminho final no diagnóstico", async () => {
  const me = await Shared.resolveOwnerViaInMe({
    fetchFn: async () => fakeHtmlResponse({
      url: "https://www.linkedin.com/feed/",
      html: `<html><head><title>Feed</title></head><body>sem dono aqui</body></html>`,
    }),
  });
  assert.equal(me.identifier, "");
  assert.equal(me.identified, false);
  assert.equal(me.finalPath, "/feed/");
  const nobody = Shared.combineOwnerResolution(me, { identifier: "", source: "", identified: false });
  assert.equal(nobody.identified, false);
});

test("dono /in/me: canonical de host estranho ou http é rejeitado; conflito não exclui", async () => {
  const evil = await Shared.resolveOwnerViaInMe({
    fetchFn: async () => fakeHtmlResponse({
      html: `<link rel="canonical" href="https://evil.example/in/dono-ficticio/">`,
    }),
  });
  assert.equal(evil.identifier, "");

  const http = Shared.extractOwnerFromMeHtml(
    `<link rel="canonical" href="http://www.linkedin.com/in/dono-ficticio/">`
  );
  assert.equal(http.identifier, "");

  const conflict = Shared.extractOwnerFromMeHtml(
    `<link rel="canonical" href="https://www.linkedin.com/in/dono-ficticio/">`
    + `<meta property="og:url" content="https://www.linkedin.com/in/outra-pessoa/">`
  );
  assert.equal(conflict.identifier, "");
  assert.equal(conflict.conflict, true);
});

test("dono /in/me: corpo lido com teto; redirect com slug não lê corpo", async () => {
  const big = "x".repeat(600000)
    + `<link rel="canonical" href="https://www.linkedin.com/in/dono-ficticio/">`;
  const capped = await Shared.resolveOwnerViaInMe({
    fetchFn: async () => fakeHtmlResponse({ html: big }),
  });
  assert.equal(capped.identifier, "", "canonical além do teto não é lido");

  let textRead = false;
  const redirected = fakeResponse({ url: "https://www.linkedin.com/in/dono-ficticio/" });
  redirected.text = async () => { textRead = true; return ""; };
  const me = await Shared.resolveOwnerViaInMe({ fetchFn: async () => redirected });
  assert.equal(me.source, "in-me-url");
  assert.equal(me.finalPath, "/in/:perfil");
  assert.equal(textRead, false);
  assert.equal(redirected.bodyCancelled, true);
});

test("diagnóstico: sub-fonte e caminho final sanitizado, nunca slug", () => {
  const record = Shared.buildDiagnosticRecord({
    ownerIdentified: true,
    ownerSource: "in-me-canonical",
    ownerMeAttempted: true,
    ownerMeStatus: 200,
    ownerMeFinalPath: "/in/me",
  });
  assert.equal(record.ownerSource, "in-me-canonical");
  assert.equal(record.ownerMeFinalPath, "/in/me");

  // Slug cru ou URL completa nunca entram no registro.
  const dirty = Shared.buildDiagnosticRecord({
    ownerSource: "in-me-og",
    ownerMeFinalPath: "https://www.linkedin.com/in/dono-ficticio/",
  });
  assert.equal(dirty.ownerMeFinalPath, "/in/:perfil");
  assert.equal(JSON.stringify(dirty).includes("dono-ficticio"), false);
  assert.equal(Shared.sanitizeMeFinalPath("https://www.linkedin.com/in/me"), "/in/me");
  assert.equal(Shared.sanitizeMeFinalPath("https://evil.example/in/dono-ficticio/"), "/outro/");
});

// Caso real de 22/12/2026, rodada 2: /in/me HTTP 200, caminho final
// /in/me, corpo sem canonical/og/viewer aproveitável, dono ainda
// como match. Fallback: UMA consulta voyager/api/me da própria
// sessão (CSRF da página), publicIdentifier do miniProfile/viewer.
function fakeJsonResponse({ status = 200, json = null, text = null } = {}) {
  const response = fakeResponse({ status, url: "https://www.linkedin.com/voyager/api/me" });
  response.text = async () => (text !== null ? text : JSON.stringify(json));
  response.body = { cancel: async () => { response.bodyCancelled = true; } };
  return response;
}

test("dono rodada 3: /in/me 200 sem fontes, voyager/api/me identifica e exclui", async () => {
  const calls = [];
  let throttled = 0;
  const resolver = Shared.createOwnerResolver({
    fetchFn: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith("/in/me")) {
        return fakeHtmlResponse({ html: `<html><head><title>Perfil</title></head><body>sem fontes</body></html>` });
      }
      return fakeJsonResponse({ json: { miniProfile: { publicIdentifier: "dono-ficticio" } } });
    },
    beforeRequest: async () => { throttled += 1; },
    csrfToken: () => "csrf-ficticio",
  });
  const me = await resolver.resolve();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://www.linkedin.com/in/me");
  assert.equal(calls[1].url, "https://www.linkedin.com/voyager/api/me");
  assert.equal(calls[1].options.method, "GET");
  assert.equal(calls[1].options.credentials, "include");
  assert.equal(calls[1].options.headers["csrf-token"], "csrf-ficticio");
  assert.equal(calls[1].options.headers["x-restli-protocol-version"], "2.0.0");
  assert.equal(throttled, 2, "as duas consultas contam no teto");
  assert.equal(me.identifier, "dono-ficticio");
  assert.equal(me.source, "voyager-me");
  assert.equal(me.voyagerMe.attempted, true);
  assert.equal(me.voyagerMe.status, 200);
  assert.equal(me.voyagerMe.hasPublicIdentifier, true);
  assert.equal(me.voyagerMe.jsonOk, "sim");
  assert.equal(me.bodyRead, true);
  assert.equal(me.hasCanonical, false);
  assert.equal(me.hasOg, false);
  assert.equal(me.hasViewer, false);
  assert.equal(Shared.isOwnerProfile({ publicIdentifier: "dono-ficticio" }, me.identifier), true);
});

test("dono rodada 3: /in/me que identifica não gasta a segunda consulta", async () => {
  let fetches = 0;
  const resolver = Shared.createOwnerResolver({
    fetchFn: async () => {
      fetches += 1;
      return fakeResponse({ url: "https://www.linkedin.com/in/dono-ficticio/" });
    },
    csrfToken: () => "csrf-ficticio",
  });
  const me = await resolver.resolve();
  assert.equal(me.source, "in-me-url");
  assert.equal(fetches, 1);
  assert.equal(me.voyagerMe.attempted, false);
  assert.equal(me.voyagerMe.skipReason, "nao-precisou");
});

test("dono rodada 3: voyager/api/me 401/403/429 bloqueia a sessão e não repete", async () => {
  for (const status of [401, 403, 429]) {
    const calls = [];
    let blockedWith = 0;
    const resolver = Shared.createOwnerResolver({
      fetchFn: async (url) => {
        calls.push(url);
        if (url.endsWith("/in/me")) return fakeHtmlResponse({ html: "<html>sem fontes</html>" });
        return fakeJsonResponse({ status, json: {} });
      },
      csrfToken: () => "csrf-ficticio",
      onBlocked: (code) => { blockedWith = code; },
    });
    const first = await resolver.resolve();
    assert.equal(first.identifier, "");
    assert.equal(first.voyagerMe.attempted, true);
    assert.equal(first.voyagerMe.status, status);
    assert.equal(blockedWith, status);
    const second = await resolver.resolve();
    assert.equal(second.voyagerMe.status, status);
    assert.equal(calls.length, 2, `HTTP ${status}: uma consulta de cada, sem repetir`);
  }
});

test("dono rodada 3: JSON sem publicIdentifier, slug inválido ou conflito não exclui", async () => {
  const semId = Shared.extractOwnerFromVoyagerMeJson({ miniProfile: { firstName: "Dono" } });
  assert.equal(semId.identifier, "");
  assert.equal(semId.hasPublicIdentifier, false);

  const invalido = Shared.extractOwnerFromVoyagerMeJson({
    miniProfile: { publicIdentifier: "ACoAA1234567890abcdef" },
  });
  assert.equal(invalido.identifier, "");
  assert.equal(invalido.hasPublicIdentifier, true);

  const conflito = Shared.extractOwnerFromVoyagerMeJson({
    miniProfile: { publicIdentifier: "dono-ficticio" },
    included: [{ $type: "com.linkedin.voyager.identity.shared.MiniProfile", publicIdentifier: "outra-pessoa" }],
  });
  assert.equal(conflito.identifier, "");
  assert.equal(conflito.conflict, true);

  // Formas normalizadas que o endpoint pode devolver.
  const viewer = Shared.extractOwnerFromVoyagerMeJson({
    data: { viewer: { miniProfile: { publicIdentifier: "dono-ficticio" } } },
  });
  assert.equal(viewer.identifier, "dono-ficticio");
  const included = Shared.extractOwnerFromVoyagerMeJson({
    data: {},
    included: [{ $type: "com.linkedin.voyager.identity.shared.MiniProfile", publicIdentifier: "dono-ficticio" }],
  });
  assert.equal(included.identifier, "dono-ficticio");

  const ilegivel = await Shared.resolveOwnerViaVoyagerMe({
    fetchFn: async () => fakeJsonResponse({ text: "<html>não é json</html>" }),
    csrfToken: "csrf-ficticio",
  });
  assert.equal(ilegivel.identifier, "");
  assert.equal(ilegivel.jsonOk, "nao");
  assert.equal(ilegivel.attempted, true);
});

test("dono rodada 3: cache de sessão, uma consulta de cada em duas varreduras", async () => {
  const calls = [];
  const resolver = Shared.createOwnerResolver({
    fetchFn: async (url) => {
      calls.push(url);
      if (url.endsWith("/in/me")) return fakeHtmlResponse({ html: "<html>sem fontes</html>" });
      return fakeJsonResponse({ json: { miniProfile: {} } });
    },
    csrfToken: () => "csrf-ficticio",
  });
  const scan1 = await resolver.resolve();
  const scan2 = await resolver.resolve();
  assert.equal(scan1.identifier, "");
  assert.equal(scan2.identifier, "");
  assert.equal(calls.length, 2, "falha também fica em cache: não repete na sessão");
});

test("dono rodada 3: sem CSRF não consulta e o diagnóstico diz o motivo", async () => {
  const calls = [];
  const resolver = Shared.createOwnerResolver({
    fetchFn: async (url) => {
      calls.push(url);
      return fakeHtmlResponse({ html: "<html>sem fontes</html>" });
    },
    csrfToken: () => "",
  });
  const me = await resolver.resolve();
  assert.equal(calls.length, 1, "só o /in/me");
  assert.equal(me.voyagerMe.attempted, false);
  assert.equal(me.voyagerMe.skipReason, "sem-csrf");
});

test("diagnóstico rodada 3: corpo, presença, conflito e voyager, nunca slug", async () => {
  const resolver = Shared.createOwnerResolver({
    fetchFn: async (url) => {
      if (url.endsWith("/in/me")) {
        return fakeHtmlResponse({
          html: `<link rel="canonical" href="https://www.linkedin.com/in/dono-ficticio/">`
            + `<meta property="og:url" content="https://www.linkedin.com/in/outra-pessoa/">`,
        });
      }
      return fakeJsonResponse({ json: { miniProfile: { publicIdentifier: "dono-ficticio" } } });
    },
    csrfToken: () => "csrf-ficticio",
  });
  const me = await resolver.resolve();
  assert.equal(me.source, "voyager-me");
  assert.equal(me.hasCanonical, true);
  assert.equal(me.hasOg, true);
  assert.equal(me.hasViewer, false);
  assert.equal(me.meConflict, true, "canonical x og discordando é conflito registrado");

  const record = Shared.buildDiagnosticRecord({
    ownerIdentified: true,
    ownerSource: me.source,
    ownerMeAttempted: me.attempted,
    ownerMeStatus: me.status,
    ownerMeFinalPath: me.finalPath,
    ownerMeBodyRead: me.bodyRead,
    ownerMeBodyBytes: me.bodyBytes,
    ownerMeBodyCapHit: me.bodyCapHit,
    ownerMeHasCanonical: me.hasCanonical,
    ownerMeHasOg: me.hasOg,
    ownerMeHasViewer: me.hasViewer,
    ownerMeConflict: me.meConflict,
    ownerVoyagerMeAttempted: me.voyagerMe.attempted,
    ownerVoyagerMeStatus: me.voyagerMe.status,
    ownerVoyagerMeSkipReason: me.voyagerMe.skipReason,
    ownerVoyagerMeHasPublicIdentifier: me.voyagerMe.hasPublicIdentifier,
    ownerVoyagerMeJsonOk: me.voyagerMe.jsonOk,
    ownerVoyagerMeBodyBytes: me.voyagerMe.bodyBytes,
    ownerVoyagerMeBodyCapHit: me.voyagerMe.bodyCapHit,
    ownerVoyagerMeConflict: me.voyagerMe.conflict,
    ownerConflict: me.conflict,
  });
  assert.equal(record.ownerSource, "voyager-me");
  assert.equal(record.ownerMeBodyRead, true);
  assert.ok(record.ownerMeBodyBytes > 0);
  assert.equal(record.ownerMeHasCanonical, true);
  assert.equal(record.ownerVoyagerMeAttempted, true);
  assert.equal(record.ownerVoyagerMeStatus, 200);
  assert.equal(record.ownerVoyagerMeHasPublicIdentifier, true);
  assert.equal(record.ownerVoyagerMeJsonOk, "sim");
  assert.equal(JSON.stringify(record).includes("dono-ficticio"), false);
  assert.equal(JSON.stringify(record).includes("outra-pessoa"), false);

  const bogus = Shared.buildDiagnosticRecord({
    ownerSource: "nenhuma",
    ownerVoyagerMeSkipReason: "dono-ficticio",
    ownerVoyagerMeJsonOk: "talvez",
    ownerVoyagerMeStatus: 99999,
  });
  assert.equal(bogus.ownerSource, "nenhuma");
  assert.equal(bogus.ownerVoyagerMeSkipReason, "");
  assert.equal(bogus.ownerVoyagerMeJsonOk, "");
  assert.equal(bogus.ownerVoyagerMeStatus, 0);
});
