/**
 * LinkedIn Networking Search - helpers puros compartilhados.
 * Roda no navegador (global LNSShared, injetado antes do content script)
 * e no Node (module.exports) para os testes automatizados.
 * Sem acesso a DOM, rede ou storage: só transformação de dados.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LNSShared = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const CONTACT_STATUS_ORDER = ["novo", "contatado", "followup", "qualificado"];

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function normalizeText(value) {
    return String(value ?? "").trim();
  }

  function normalizeForMatch(value) {
    return normalizeText(value)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function tokenizeWords(value) {
    return normalizeForMatch(value)
      .split(/[^a-z0-9]+/g)
      .map((part) => part.trim())
      .filter((part) => part.length >= 3);
  }

  function normalizeIdentifier(value) {
    return normalizeText(value).replace(/^\/+|\/+$/g, "").toLowerCase();
  }

  function decodeUriComponentSafe(value) {
    const input = String(value ?? "");
    try {
      return decodeURIComponent(input);
    } catch (_) {
      return input;
    }
  }

  function normalizePublicIdentifier(value) {
    const decoded = decodeUriComponentSafe(value);
    return normalizeIdentifier(decoded)
      .replace(/[%]/g, "")
      .replace(/[^a-z0-9._-]+/gi, "-")
      .replace(/-{2,}/g, "-")
      .replace(/^[-._]+|[-._]+$/g, "");
  }

  function isOpaquePublicIdentifier(identifier) {
    const value = normalizePublicIdentifier(identifier);
    if (!value) {
      return false;
    }
    return /^acoa[a-z0-9_-]{8,}$/i.test(value);
  }

  function isLikelyPublicIdentifier(identifier) {
    const value = normalizePublicIdentifier(identifier);
    if (!value || value.length < 3 || value.length > 64) {
      return false;
    }
    if (isOpaquePublicIdentifier(value)) {
      return false;
    }
    if (/%/.test(value)) {
      return false;
    }
    const digits = (value.match(/\d/g) || []).length;
    const letters = (value.match(/[a-z]/gi) || []).length;
    if (letters < 3) {
      return false;
    }
    if (digits > 8) {
      return false;
    }
    return true;
  }

  function isSafeLinkedInUrl(rawUrl, baseUrl) {
    if (!rawUrl) {
      return false;
    }
    try {
      const parsed = baseUrl ? new URL(rawUrl, baseUrl) : new URL(rawUrl);
      const host = normalizeText(parsed.hostname || "").toLowerCase();
      if (parsed.protocol !== "https:") {
        return false;
      }
      return host === "www.linkedin.com" || host === "linkedin.com";
    } catch (_) {
      return false;
    }
  }

  /**
   * Consulta de nicho:
   * - vírgula (ou ; ou |) separa alternativas: "devops, sre" = devops OU sre
   * - -termo exclui: "devops -junior" ignora headline com "junior"
   * - -"frase exata" exclui a frase
   * Exclusões valem para a consulta inteira, em qualquer grupo.
   */
  function parseNicheQuery(query) {
    let rest = normalizeText(query);
    const exclusions = [];

    rest = rest.replace(/-"([^"]+)"/g, (_, phrase) => {
      const clean = normalizeForMatch(phrase);
      if (clean) {
        exclusions.push(clean);
      }
      return " ";
    });
    rest = rest.replace(/(^|\s)-([^\s,;|]+)/g, (_, prefix, term) => {
      const clean = normalizeForMatch(term).replace(/^[-.]+|[-.]+$/g, "");
      if (clean) {
        exclusions.push(clean);
      }
      return prefix;
    });

    const groups = rest
      .split(/[,;|]/g)
      .map((part) => normalizeText(part))
      .filter(Boolean)
      .map((phrase) => ({
        phrase,
        normalized: normalizeForMatch(phrase),
        words: tokenizeWords(phrase),
      }))
      .filter((group) => group.normalized);

    return {
      groups,
      exclusions,
      positiveQuery: groups.map((group) => group.phrase).join(", "),
    };
  }

  function headlineMatchesExclusion(headlineText, exclusions) {
    const headlineWords = tokenizeWords(headlineText);
    for (const exclusion of exclusions) {
      if (!exclusion) {
        continue;
      }
      if (headlineText.includes(exclusion)) {
        return true;
      }
      const words = tokenizeWords(exclusion);
      if (words.length > 0 && words.every((word) => headlineWords.includes(word))) {
        return true;
      }
    }
    return false;
  }

  function calculateScore(headline, targetArea) {
    const headlineText = normalizeForMatch(headline);
    const parsed = parseNicheQuery(targetArea);

    if (!headlineText || parsed.groups.length === 0) {
      return 0;
    }
    if (headlineMatchesExclusion(headlineText, parsed.exclusions)) {
      return 0;
    }

    let maxScore = 0;
    for (const group of parsed.groups) {
      if (headlineText === group.normalized || headlineText.includes(group.normalized)) {
        return 100;
      }
      if (group.words.length === 0) {
        continue;
      }
      const headlineWords = tokenizeWords(headlineText);
      const overlap = group.words.filter((word) => headlineWords.includes(word)).length;
      if (overlap > 0) {
        const partial = Math.min(75, Math.round((overlap / group.words.length) * 75));
        maxScore = Math.max(maxScore, partial);
      }
    }
    return maxScore;
  }

  /**
   * Termo enviado à busca de pessoas do LinkedIn (modo Mercado):
   * só a parte positiva, sem as exclusões locais.
   * Com uma alternativa só, usa também o filtro de cargo (title).
   */
  function buildMarketQuery(query) {
    const parsed = parseNicheQuery(query);
    if (parsed.groups.length === 0) {
      return { keywords: "", title: "" };
    }
    if (parsed.groups.length === 1) {
      return { keywords: parsed.groups[0].phrase, title: parsed.groups[0].phrase };
    }
    return {
      keywords: parsed.groups.map((group) => group.phrase).join(" OR "),
      title: "",
    };
  }

  function toCsvValue(value) {
    const text = String(value ?? "").replaceAll('"', '""');
    return `"${text}"`;
  }

  /** Delay com jitter: base + [0, spread) conforme randomValue em [0, 1). */
  function jitterDelay(baseMs, spreadMs, randomValue) {
    const base = Math.max(0, Number(baseMs) || 0);
    const spread = Math.max(0, Number(spreadMs) || 0);
    const rand = Math.min(0.999999, Math.max(0, Number(randomValue) || 0));
    return Math.round(base + rand * spread);
  }

  /**
   * Quanto esperar antes da próxima requisição para respeitar
   * maxPerWindow requisições em windowMs (janela deslizante).
   */
  function nextRateLimitDelay(timestamps, nowMs, maxPerWindow, windowMs) {
    const now = Number(nowMs) || 0;
    const max = Math.max(1, Number(maxPerWindow) || 1);
    const windowSize = Math.max(1000, Number(windowMs) || 60000);
    const recent = (Array.isArray(timestamps) ? timestamps : [])
      .map((value) => Number(value) || 0)
      .filter((value) => value > now - windowSize && value <= now)
      .sort((a, b) => a - b);
    if (recent.length < max) {
      return 0;
    }
    const oldestBlocking = recent[recent.length - max];
    return Math.max(0, oldestBlocking + windowSize - now);
  }

  function buildContactBackup(contactMeta, exportedAtIso) {
    return {
      type: "lns-contact-backup",
      version: 1,
      exportedAt: exportedAtIso || new Date().toISOString(),
      contactMeta: contactMeta && typeof contactMeta === "object" ? contactMeta : {},
    };
  }

  /**
   * Valida e limpa um backup importado. Aceita o formato exportado
   * ({type, version, contactMeta}) ou o objeto de contatos direto.
   * Nunca confia no arquivo: chave, status e nota são saneados.
   */
  function validateContactBackup(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return { ok: false, error: "not-an-object", contactMeta: {}, count: 0 };
    }
    const rawMeta = data.contactMeta && typeof data.contactMeta === "object"
      ? data.contactMeta
      : data;
    if (!rawMeta || typeof rawMeta !== "object" || Array.isArray(rawMeta)) {
      return { ok: false, error: "missing-contact-meta", contactMeta: {}, count: 0 };
    }

    const contactMeta = {};
    let count = 0;
    for (const [rawKey, rawValue] of Object.entries(rawMeta)) {
      if (count >= 10000) {
        break;
      }
      const key = normalizeIdentifier(rawKey);
      if (!key || key.length > 200 || key === "__proto__" || key === "constructor" || key === "prototype") {
        continue;
      }
      if (!rawValue || typeof rawValue !== "object" || Array.isArray(rawValue)) {
        continue;
      }
      const status = CONTACT_STATUS_ORDER.includes(rawValue.status) ? rawValue.status : "novo";
      const note = normalizeText(rawValue.note || "").slice(0, 500);
      if (status === "novo" && !note) {
        continue;
      }
      contactMeta[key] = { status, note };
      count += 1;
    }

    if (count === 0) {
      return { ok: false, error: "empty", contactMeta: {}, count: 0 };
    }
    return { ok: true, error: "", contactMeta, count };
  }

  return {
    CONTACT_STATUS_ORDER,
    escapeHtml,
    normalizeText,
    normalizeForMatch,
    tokenizeWords,
    normalizeIdentifier,
    decodeUriComponentSafe,
    normalizePublicIdentifier,
    isOpaquePublicIdentifier,
    isLikelyPublicIdentifier,
    isSafeLinkedInUrl,
    parseNicheQuery,
    calculateScore,
    buildMarketQuery,
    toCsvValue,
    jitterDelay,
    nextRateLimitDelay,
    buildContactBackup,
    validateContactBackup,
  };
});
