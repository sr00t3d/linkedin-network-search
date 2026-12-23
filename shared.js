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

  function buildContactBackup(contactMeta, exportedAtIso, savedSearches) {
    // Versão 2: tags, lembrete, nome/URL/data de conexão e buscas
    // salvas. A importação aceita v1 (0.2.0) e v2.
    return {
      type: "lns-contact-backup",
      version: 2,
      exportedAt: exportedAtIso || new Date().toISOString(),
      contactMeta: migrateContactMeta(contactMeta),
      savedSearches: validateSavedSearches(savedSearches),
    };
  }

  /**
   * Valida e limpa um backup importado. Aceita o formato exportado
   * ({type, version, contactMeta}) ou o objeto de contatos direto.
   * Nunca confia no arquivo: chave, status e nota são saneados.
   */
  function validateContactBackup(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return { ok: false, error: "not-an-object", contactMeta: {}, count: 0, savedSearches: [] };
    }
    const rawMeta = data.contactMeta && typeof data.contactMeta === "object"
      ? data.contactMeta
      : data;
    if (!rawMeta || typeof rawMeta !== "object" || Array.isArray(rawMeta)) {
      return { ok: false, error: "missing-contact-meta", contactMeta: {}, count: 0, savedSearches: [] };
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
      const meta = normalizeContactMeta(rawValue);
      if (!isMeaningfulContactMeta(meta)) {
        continue;
      }
      contactMeta[key] = meta;
      count += 1;
    }

    const savedSearches = validateSavedSearches(data.savedSearches);
    if (count === 0 && savedSearches.length === 0) {
      return { ok: false, error: "empty", contactMeta: {}, count: 0, savedSearches: [] };
    }
    return { ok: true, error: "", contactMeta, count, savedSearches };
  }

  /**
   * Decisão de degradação da varredura Rede (inversão de dependência):
   * a leitura da página é o caminho principal e sempre conclui;
   * a consulta direta interna é só acelerador opcional. Qualquer falha
   * dela é invisível (sem banner); 401/403/429 param as consultas
   * diretas na sessão. Não depende de texto de mensagem de erro.
   */
  function decideDirectLookupFailure(status) {
    const code = Number(status) || 0;
    return {
      showErrorToUser: false,
      stopDirectLookupForSession: code === 401 || code === 403 || code === 429,
      continueWithPageReading: true,
    };
  }

  /** A consulta direta só complementa quando a página rendeu pouco. */
  function shouldTryDirectLookupComplement(pageProfilesSeen, threshold) {
    const seen = Math.max(0, Number(pageProfilesSeen) || 0);
    const limit = Math.max(0, Number(threshold) || 0);
    return seen < limit;
  }

  /**
   * Endurecimento anti-ban (decisão do Percio em 22/12/2026, conta
   * e termos acima de velocidade): teto por varredura menor e
   * pausa obrigatória entre varreduras grandes. Reduz o risco de
   * restrição da conta; não zera — automação de leitura continua
   * zona cinzenta dos termos, e a extensão nunca promete o
   * contrário. Sinal de limite/verificação da plataforma vira
   * pausa longa: repetir depois de aviso é o que transforma
   * restrição temporária em problema maior.
   */
  const SCAN_SAFETY = {
    maxProfiles: 500,
    cooldownVolumeThreshold: 300,
    cooldownMs: 15 * 60 * 1000,
    limitCooldownMs: 24 * 60 * 60 * 1000,
  };

  const COOLDOWN_REASONS = ["volume", "market-complete", "limit-signal", "verification"];

  /**
   * Pausa após uma varredura: volume relevante (>=300 perfis) ou
   * Mercado que rodou até o fim pedem 15 min; sinal 429/403 ou
   * verificação/captcha detectado pedem 24 h. Varredura pequena ou
   * parada cedo não trava o uso.
   */
  function cooldownAfterScan(input) {
    if (input?.verificationDetected) {
      return { cooldownMs: SCAN_SAFETY.limitCooldownMs, reason: "verification" };
    }
    if (input?.limitSignal) {
      return { cooldownMs: SCAN_SAFETY.limitCooldownMs, reason: "limit-signal" };
    }
    const scanned = Math.max(0, Number(input?.scanned) || 0);
    if (scanned >= SCAN_SAFETY.cooldownVolumeThreshold) {
      return { cooldownMs: SCAN_SAFETY.cooldownMs, reason: "volume" };
    }
    if (input?.marketCompleted) {
      return { cooldownMs: SCAN_SAFETY.cooldownMs, reason: "market-complete" };
    }
    return { cooldownMs: 0, reason: "" };
  }

  /** Registro persistível do cooldown: só prazo e motivo, sem dado pessoal. */
  function buildCooldownRecord(input, nowMs) {
    const cooldownMs = Math.max(0, Number(input?.cooldownMs) || 0);
    const reason = COOLDOWN_REASONS.includes(normalizeText(input?.reason || ""))
      ? normalizeText(input.reason)
      : "";
    const now = Math.max(0, Number(nowMs) || 0);
    if (cooldownMs <= 0 || !reason || now <= 0) {
      return null;
    }
    return { until: now + cooldownMs, reason, setAt: now };
  }

  /** Cooldown ativo? Registro inválido ou vencido nunca bloqueia. */
  function cooldownState(record, nowMs) {
    const until = Number(record?.until) || 0;
    const now = Number(nowMs) || 0;
    const reason = COOLDOWN_REASONS.includes(normalizeText(record?.reason || ""))
      ? normalizeText(record.reason)
      : "";
    if (!until || !reason || now <= 0 || until <= now) {
      return { active: false, remainingMs: 0, until: 0, reason: "" };
    }
    return { active: true, remainingMs: until - now, until, reason };
  }

  /** Tempo restante em linguagem leiga: "45 s", "15 min", "23 h 59 min". */
  function formatCooldownRemaining(remainingMs, lang) {
    const ms = Math.max(0, Number(remainingMs) || 0);
    const totalMinutes = Math.ceil(ms / 60000);
    if (totalMinutes < 1) {
      return `${Math.max(1, Math.ceil(ms / 1000))} s`;
    }
    if (totalMinutes < 60) {
      return `${totalMinutes} min`;
    }
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
  }

  /**
   * Verificação/captcha/limite que a própria página mostra (PT/EN):
   * frases completas de desafio ou restrição, nunca palavra solta
   * que possa estar numa headline. Detectou, quem chama para na
   * hora, preserva o parcial e aplica a pausa longa — sem tentar
   * contornar verificação nenhuma.
   */
  const VERIFICATION_PATTERNS = [
    ["captcha", [
      "complete the captcha", "resolva o captcha", "digite o captcha",
      "enter the captcha", "captcha verification", "verificacao captcha",
      "i'm not a robot", "im not a robot", "nao sou um robo",
      "verify you are human", "verify you're human",
      "verifique que voce e humano", "confirme que voce nao e um robo",
      "prove you are human", "prove que voce e humano",
    ]],
    ["verification", [
      "security verification", "verificacao de seguranca",
      "identity verification required", "verificacao de identidade necessaria",
      "we need to verify your identity", "precisamos verificar sua identidade",
      "verify your identity to continue", "verifique sua identidade para continuar",
      "confirm your identity to continue", "confirme sua identidade para continuar",
    ]],
    ["restriction", [
      "temporarily restricted", "temporariamente restrita",
      "temporariamente restrito", "your account has been restricted",
      "sua conta foi restrita", "account restricted",
      "unusual activity", "atividade incomum",
      "suspicious activity detected", "atividade suspeita detectada",
    ]],
    ["limit", [
      "you've reached the limit", "you have reached the limit",
      "voce atingiu o limite", "atingiu o limite de",
      "too many requests", "muitas solicitacoes",
      "rate limit exceeded", "limite de solicitacoes excedido",
    ]],
  ];

  function detectVerificationChallenge(text) {
    const clean = normalizeForMatch(text).replace(/\s+/g, " ");
    if (!clean) {
      return { detected: false, kind: "" };
    }
    for (const [kind, phrases] of VERIFICATION_PATTERNS) {
      if (phrases.some((phrase) => clean.includes(phrase))) {
        return { detected: true, kind };
      }
    }
    return { detected: false, kind: "" };
  }

  /**
   * Truncamento da leitura da página: parou pelo teto de perfis ou
   * pelo teto de rolagens ainda surgindo perfis novos.
   */
  function pageReadingTruncation(input) {
    const seen = Math.max(0, Number(input?.profilesSeen) || 0);
    const maxProfiles = Math.max(1, Number(input?.maxProfiles) || SCAN_SAFETY.maxProfiles);
    const passes = Math.max(0, Number(input?.scrollPasses) || 0);
    const maxPasses = Math.max(1, Number(input?.maxScrollPasses) || 1);
    const stillGrowing = Boolean(input?.stillGrowing);
    if (seen >= maxProfiles) {
      return { truncated: true, reason: "profile-cap" };
    }
    if (passes >= maxPasses && stillGrowing) {
      return { truncated: true, reason: "scroll-cap" };
    }
    return { truncated: false, reason: "" };
  }

  function profileRowKey(row) {
    return normalizeIdentifier(
      row?.publicIdentifier || row?.sourceIdentifier || row?.profileUrl || row?.name || ""
    );
  }

  /**
   * Deduplica linhas de fontes diferentes (página + consulta direta,
   * ou página atual + resultados do Mercado), mantendo a de maior
   * afinidade e preenchendo campos vazios com a outra fonte.
   */
  function mergeProfileRows(...lists) {
    const byKey = new Map();
    for (const list of lists) {
      for (const row of Array.isArray(list) ? list : []) {
        if (!row || typeof row !== "object") {
          continue;
        }
        const key = profileRowKey(row);
        if (!key) {
          continue;
        }
        const current = byKey.get(key);
        if (!current) {
          byKey.set(key, { ...row });
          continue;
        }
        const preferred = (Number(row.affinity) || 0) >= (Number(current.affinity) || 0)
          ? row
          : current;
        const other = preferred === row ? current : row;
        byKey.set(key, {
          ...other,
          ...preferred,
          affinity: Math.max(Number(current.affinity) || 0, Number(row.affinity) || 0),
          name: pickDisplayName([preferred.name, other.name], preferred.publicIdentifier || other.publicIdentifier || preferred.sourceIdentifier || other.sourceIdentifier || ""),
          headline: normalizeText(preferred.headline || other.headline || ""),
          publicIdentifier: normalizeText(preferred.publicIdentifier || other.publicIdentifier || ""),
          sourceIdentifier: normalizeText(preferred.sourceIdentifier || other.sourceIdentifier || ""),
          profileUrl: normalizeText(preferred.profileUrl || other.profileUrl || ""),
          avatarUrl: pickAvatarUrl([preferred.avatarUrl, other.avatarUrl]),
          degree: normalizeText(preferred.degree || other.degree || ""),
        });
      }
    }
    return [...byKey.values()];
  }

  function stripHtmlToLines(html) {
    return String(html ?? "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|span|a|h\d)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, " ")
      .split("\n")
      .map((line) => normalizeText(line.replace(/\s+/g, " ")))
      .filter(Boolean);
  }

  const CARD_NOISE_LINE = /^(conectar|connect|mensagem|message|seguir|follow|seguindo|following|ver perfil|view profile|\d+(º|o|st|nd|rd)|1º|2º|3º)$/i;

  /**
   * Extração genérica de perfis de um HTML de página (fixture nos
   * testes; reserva quando a leitura do documento vivo rende zero).
   * Ancora em links /in/<id> e no texto do card, sem classe específica.
   * Retorna só matches (afinidade > 0) e a contagem de perfis vistos.
   */
  function extractProfilesFromHtml(html, targetArea, source) {
    const text = String(html ?? "");
    const anchorRegex = /<a\b[^>]*href="([^"]*\/in\/([^"/?#]+)[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
    const anchors = [];
    let match = null;
    while ((match = anchorRegex.exec(text)) !== null) {
      anchors.push({
        href: match[1],
        identifier: normalizePublicIdentifier(decodeUriComponentSafe(match[2])),
        anchorHtml: match[3],
        index: match.index,
        end: match.index + match[0].length,
      });
    }
    const seen = new Set();
    const rows = [];
    for (let i = 0; i < anchors.length; i += 1) {
      const anchor = anchors[i];
      if (!anchor.identifier || seen.has(anchor.identifier)) {
        continue;
      }
      seen.add(anchor.identifier);
      // Card pode ter vários links do mesmo perfil (foto + nome):
      // o card só termina no próximo perfil diferente.
      const nextOther = anchors.slice(i + 1).find((other) => other.identifier !== anchor.identifier);
      const cardEnd = nextOther ? nextOther.index : Math.min(text.length, anchor.end + 1200);
      const cardHtml = text.slice(anchor.index, Math.min(cardEnd, anchor.end + 1200));
      const lines = stripHtmlToLines(cardHtml);
      const anchorLines = stripHtmlToLines(anchor.anchorHtml);
      const { avatarUrl, alt } = extractAvatarFromHtml(cardHtml);
      const ariaLabel = readHtmlAttr(anchor.anchorHtml, "aria-label")
        || readHtmlAttr(text.slice(anchor.index, anchor.end), "aria-label");
      const name = pickDisplayName([
        anchorLines.find((line) => line.length >= 2 && !CARD_NOISE_LINE.test(line) && !isPresenceStatusText(line) && !isSlugLikeName(line, anchor.identifier)) || "",
        alt,
        ariaLabel.replace(/^(ver|view|abrir|open)\s+/i, "").replace(/('s|’s)?\s+(perfil|profile)$/i, ""),
        lines.find((line) => !isPresenceStatusText(line) && !isSlugLikeName(line, anchor.identifier)) || "",
      ], anchor.identifier);
      const headline = lines
        .filter((line) => line !== name && !CARD_NOISE_LINE.test(line) && !isPresenceStatusText(line) && !isSlugLikeName(line, anchor.identifier) && line.length >= 4)
        .sort((a, b) => b.length - a.length)[0] || "";
      const affinity = calculateScore(headline, targetArea);
      if (affinity <= 0) {
        continue;
      }
      const publicIdentifier = isLikelyPublicIdentifier(anchor.identifier) ? anchor.identifier : "";
      rows.push({
        name: name || "Perfil do LinkedIn",
        headline: headline || "Sem headline",
        publicIdentifier,
        sourceIdentifier: anchor.identifier,
        profileUrl: publicIdentifier
          ? `https://www.linkedin.com/in/${encodeURIComponent(publicIdentifier)}/`
          : "",
        avatarUrl,
        degree: "",
        source: normalizeText(source || "Rede"),
        affinity,
      });
    }
    return { rows, profilesSeen: seen.size };
  }


  /** Foto de perfil: só https do CDN do LinkedIn ou do próprio site. */
  function isSafeAvatarUrl(rawUrl) {
    const text = normalizeText(rawUrl).replace(/\\\//g, "/");
    if (!text || /\s/.test(text) || text.startsWith("data:")) {
      return false;
    }
    try {
      const parsed = new URL(text);
      const host = normalizeText(parsed.hostname || "").toLowerCase();
      if (parsed.protocol !== "https:") {
        return false;
      }
      return host === "licdn.com" || host.endsWith(".licdn.com")
        || host === "linkedin.com" || host === "www.linkedin.com";
    } catch (_) {
      return false;
    }
  }

  function sanitizeAvatarUrl(rawUrl) {
    const text = normalizeText(rawUrl).replace(/\\\//g, "/").replace(/&amp;/g, "&");
    return isSafeAvatarUrl(text) ? text : "";
  }

  /** Extrai URLs de um srcset ("url 100w, url2 200w"), maior primeiro. */
  function parseSrcsetUrls(srcset) {
    const text = normalizeText(srcset);
    if (!text) {
      return [];
    }
    return text
      .split(",")
      .map((part) => {
        const bits = normalizeText(part).split(/\s+/).filter(Boolean);
        const descriptor = bits[1] || "";
        const width = Number((descriptor.match(/^(\d+)w$/) || [])[1] || 0);
        const density = Number((descriptor.match(/^([\d.]+)x$/) || [])[1] || 0);
        return { url: bits[0] || "", score: width || density * 100 };
      })
      .filter((entry) => entry.url)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.url);
  }

  /** Primeira foto válida entre candidatos (src, srcset, data-*...). */
  function pickAvatarUrl(candidates) {
    for (const candidate of Array.isArray(candidates) ? candidates : []) {
      const text = normalizeText(candidate);
      if (!text) {
        continue;
      }
      const direct = sanitizeAvatarUrl(text);
      if (direct) {
        return direct;
      }
      for (const url of parseSrcsetUrls(text)) {
        const safe = sanitizeAvatarUrl(url);
        if (safe) {
          return safe;
        }
      }
    }
    return "";
  }

  function readHtmlAttr(tagHtml, attrName) {
    const pattern = new RegExp(`${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i");
    const match = String(tagHtml ?? "").match(pattern);
    return normalizeText(match?.[1] || match?.[2] || "").replace(/&amp;/g, "&");
  }

  /** Foto + texto alternativo do primeiro <img> válido de um HTML de card. */
  function extractAvatarFromHtml(html) {
    const text = String(html ?? "");
    const imgRegex = /<img\b[^>]*>/gi;
    let match = null;
    let firstAlt = "";
    while ((match = imgRegex.exec(text)) !== null) {
      const tag = match[0];
      if (!firstAlt) {
        firstAlt = readHtmlAttr(tag, "alt");
      }
      const avatarUrl = pickAvatarUrl([
        readHtmlAttr(tag, "data-delayed-url"),
        readHtmlAttr(tag, "data-src"),
        readHtmlAttr(tag, "srcset"),
        readHtmlAttr(tag, "data-srcset"),
        readHtmlAttr(tag, "src"),
      ]);
      if (avatarUrl) {
        return { avatarUrl, alt: readHtmlAttr(tag, "alt") || firstAlt };
      }
    }
    return { avatarUrl: "", alt: firstAlt };
  }

  /**
   * Texto de presença do card ("O status está off-line", "Status is
   * offline", "Está online", "El estado es en línea"...) nunca é nome
   * de pessoa. Sem isto, a linha de presença do card vencia as fontes
   * reais (aria-label, alt da foto, slug formatado).
   */
  function isPresenceStatusText(value) {
    const text = normalizeForMatch(value)
      .replace(/[:;]+/g, " ")
      .replace(/[.!¡!¿?]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!text) {
      return false;
    }
    const presence = "(?:off-?line|on-?line|en linea|ausente|away|ocupado|ocupada|busy|disponivel|disponible|available|invisivel|invisible|nao perturbe|do not disturb)";
    if (new RegExp(`^${presence}$`).test(text)) {
      return true;
    }
    if (new RegExp(`^(?:o |a |the |el |la )?(?:status|estado)(?: esta| is| es)? ${presence}$`).test(text)) {
      return true;
    }
    if (new RegExp(`^(?:esta|is|es|estoy|i am|im) ${presence}$`).test(text)) {
      return true;
    }
    // Forma longa qualquer citando status/estado + presença.
    return /\b(?:status|estado)\b/.test(text) && new RegExp(`\b${presence}\b`).test(text);
  }

  /**
   * Nome que na verdade é o slug do perfil ("ana-exemplo",
   * "ana-exemplo-7a36751ba"): sem espaço, minúsculo, com hífen.
   * Não confundir com nome real de uma palavra ou com hífen e espaço.
   */
  function isSlugLikeName(name, identifier) {
    const text = normalizeText(name);
    if (!text) {
      return false;
    }
    const slug = normalizePublicIdentifier(identifier || "");
    if (slug && normalizePublicIdentifier(text) === slug) {
      return true;
    }
    if (/\s/.test(text)) {
      return false;
    }
    return /^[a-z0-9]+(?:[-_.][a-z0-9]+)+$/.test(text);
  }

  function formatIdentifierAsName(identifier) {
    const raw = normalizeIdentifier(identifier);
    if (!raw) {
      return "";
    }
    const tokens = raw
      .split(/[-_.]+/g)
      .map((part) => part.trim())
      .filter((part) => /[a-z]/i.test(part) && part.length >= 2 && !/^\d+$/.test(part))
      .filter((part) => !(part.length >= 5 && /\d/.test(part)))
      .slice(0, 4);
    if (tokens.length === 0) {
      return "";
    }
    return tokens
      .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
      .join(" ");
  }

  /**
   * Nome de exibição: primeiro candidato que pareça nome de pessoa e
   * não seja o slug; sem candidato, formata o slug; por fim, genérico.
   */
  function pickDisplayName(candidates, identifier) {
    for (const candidate of Array.isArray(candidates) ? candidates : []) {
      const text = normalizeText(candidate).replace(/\s+/g, " ");
      if (!text || text.length < 3 || text.length > 80 || text.includes("|")) {
        continue;
      }
      if (isSlugLikeName(text, identifier) || isPresenceStatusText(text)) {
        continue;
      }
      if (/^(conectar|connect|mensagem|message|seguir|follow|seguindo|following|ver perfil|view profile)$/i.test(text)) {
        continue;
      }
      if (/[\p{L}]/u.test(text)) {
        return text;
      }
    }
    return formatIdentifierAsName(identifier) || "Perfil do LinkedIn";
  }

  /**
   * Auto-varredura ao reabrir pela troca de modo: só com flag válida
   * (uso único, modo certo, fresca) e nicho preenchido. Abertura
   * manual pelo ícone não tem flag, então nunca dispara sozinha.
   */
  function shouldAutoScanOnReopen(flag, nowMs, pageKind, niche) {
    if (!normalizeText(niche)) {
      return false;
    }
    return isPendingReopenValid(flag, nowMs, pageKind);
  }

  /**
   * Diagnóstico persistível: nunca guarda dado de contato nem valor
   * de parâmetro interno (memberIdentity, urn, ids longos).
   */
  function sanitizeDiagnosticText(value) {
    return String(value ?? "")
      .replace(/(memberIdentity=)[^&\s|]+/gi, "$1[removido]")
      .replace(/(urn:li:[a-z]+:)[A-Za-z0-9_-]+/gi, "$1[removido]")
      .replace(/\bACoA[A-Za-z0-9_-]{8,}\b/g, "[removido]")
      .slice(0, 600);
  }

  function buildDiagnosticRecord(input) {
    return {
      version: normalizeText(input?.version || ""),
      mode: input?.mode === "market" ? "market" : "network",
      page: normalizeText(input?.page || ""),
      scanned: Math.max(0, Number(input?.scanned) || 0),
      matches: Math.max(0, Number(input?.matches) || 0),
      knownTotal: Math.max(0, Number(input?.knownTotal) || 0),
      knownTotalIsFloor: Boolean(input?.knownTotalIsFloor),
      endReason: normalizeText(input?.endReason || "").slice(0, 40),
      completeness: normalizeText(input?.completeness || "").slice(0, 40),
      // Dono: só identificado sim/não e a fonte, nunca o slug.
      ownerIdentified: Boolean(input?.ownerIdentified),
      ownerSource: ["in-me", "in-me-url", "in-me-canonical", "in-me-og", "in-me-viewer", "voyager-me", "pagina", "nenhuma", "nav-me", "nav-label", "nav-photo", "embedded-viewer", "sidebar-card", "nav-single", "conflict"]
        .includes(normalizeText(input?.ownerSource || ""))
        ? normalizeText(input.ownerSource)
        : "",
      // Consulta /in/me: só tentada sim/não e status HTTP, nunca a URL final.
      ownerMeAttempted: Boolean(input?.ownerMeAttempted),
      ownerMeStatus: (() => {
        const status = Math.floor(Number(input?.ownerMeStatus) || 0);
        return status >= 100 && status <= 999 ? status : 0;
      })(),
      // Padrão do caminho final da consulta /in/me (ex.: /in/me,
      // /feed/), nunca slug nem identificador.
      ownerMeFinalPath: sanitizeMeFinalPath(input?.ownerMeFinalPath || ""),
      // Corpo do /in/me: só tamanho, teto e presença das fontes
      // (sim/não), nunca valores. Distingue ausência de conflito.
      ownerMeBodyRead: Boolean(input?.ownerMeBodyRead),
      ownerMeBodyBytes: Math.min(10485760, Math.max(0, Math.floor(Number(input?.ownerMeBodyBytes) || 0))),
      ownerMeBodyCapHit: Boolean(input?.ownerMeBodyCapHit),
      ownerMeHasCanonical: Boolean(input?.ownerMeHasCanonical),
      ownerMeHasOg: Boolean(input?.ownerMeHasOg),
      ownerMeHasViewer: Boolean(input?.ownerMeHasViewer),
      ownerMeConflict: Boolean(input?.ownerMeConflict),
      // Segunda consulta de identidade (voyager/api/me), só quando
      // o /in/me não identifica: tentada, status e presença do
      // publicIdentifier, nunca o valor.
      ownerVoyagerMeAttempted: Boolean(input?.ownerVoyagerMeAttempted),
      ownerVoyagerMeStatus: (() => {
        const status = Math.floor(Number(input?.ownerVoyagerMeStatus) || 0);
        return status >= 100 && status <= 999 ? status : 0;
      })(),
      ownerVoyagerMeSkipReason: ["sem-csrf", "bloqueado", "parado", "nao-precisou"]
        .includes(normalizeText(input?.ownerVoyagerMeSkipReason || ""))
        ? normalizeText(input.ownerVoyagerMeSkipReason)
        : "",
      ownerVoyagerMeHasPublicIdentifier: Boolean(input?.ownerVoyagerMeHasPublicIdentifier),
      ownerVoyagerMeJsonOk: ["sim", "nao"].includes(normalizeText(input?.ownerVoyagerMeJsonOk || ""))
        ? normalizeText(input.ownerVoyagerMeJsonOk)
        : "",
      ownerVoyagerMeBodyBytes: Math.min(10485760, Math.max(0, Math.floor(Number(input?.ownerVoyagerMeBodyBytes) || 0))),
      ownerVoyagerMeBodyCapHit: Boolean(input?.ownerVoyagerMeBodyCapHit),
      ownerVoyagerMeConflict: Boolean(input?.ownerVoyagerMeConflict),
      ownerConflict: Boolean(input?.ownerConflict),
      // Cooldown anti-ban: só ativo sim/não, motivo e minutos
      // restantes, nunca dado pessoal nem prazo absoluto.
      cooldownActive: Boolean(input?.cooldownActive),
      cooldownReason: COOLDOWN_REASONS.includes(normalizeText(input?.cooldownReason || ""))
        ? normalizeText(input.cooldownReason)
        : "",
      cooldownRemainingMinutes: Math.min(1440, Math.max(0, Math.ceil(Number(input?.cooldownRemainingMinutes) || 0))),
      verificationDetected: Boolean(input?.verificationDetected),
      lastError: sanitizeDiagnosticText(input?.lastError || ""),
      at: normalizeText(input?.at || ""),
    };
  }

  /**
   * Flag de uso único para reabrir o painel após navegar pelos botões
   * Ir para Rede/Mercado: válida por pouco tempo e só na página do
   * modo pedido. Navegação manual sem flag nunca injeta painel.
   */
  function isPendingReopenValid(flag, nowMs, pageKind, maxAgeMs) {
    if (!flag || typeof flag !== "object") {
      return false;
    }
    const mode = flag.mode === "market" ? "market" : flag.mode === "network" ? "network" : "";
    if (!mode || mode !== pageKind) {
      return false;
    }
    const at = Number(flag.at) || 0;
    const now = Number(nowMs) || 0;
    const maxAge = Math.max(1000, Number(maxAgeMs) || 120000);
    return at > 0 && now >= at && now - at <= maxAge;
  }


  /**
   * Varredura progressiva: aplica um lote novo sobre as linhas já
   * conhecidas sem mover nem duplicar quem já apareceu. Cada linha
   * ganha `_seq` (ordem de chegada) na primeira vez; lote repetido
   * só atualiza campos da linha existente, mantendo posição e _seq.
   * É o que permite mostrar resultado pingando sem embaralhar a
   * lista que o usuário está lendo — e parar no meio mantendo tudo
   * que já foi lido como parcial válido.
   */
  function applyScanBatch(existingRows, batchRows, nextSeq) {
    const rows = (Array.isArray(existingRows) ? existingRows : []).map((row) => ({ ...row }));
    const indexByKey = new Map();
    rows.forEach((row, index) => {
      const key = profileRowKey(row);
      if (key && !indexByKey.has(key)) {
        indexByKey.set(key, index);
      }
    });
    let seq = Math.max(0, Number(nextSeq) || 0);
    let added = 0;
    for (const batchRow of Array.isArray(batchRows) ? batchRows : []) {
      if (!batchRow || typeof batchRow !== "object") {
        continue;
      }
      const key = profileRowKey(batchRow);
      if (!key) {
        continue;
      }
      const existingIndex = indexByKey.get(key);
      if (existingIndex === undefined) {
        seq += 1;
        indexByKey.set(key, rows.length);
        rows.push({ ...batchRow, _seq: seq });
        added += 1;
      } else {
        const current = rows[existingIndex];
        rows[existingIndex] = {
          ...current,
          ...batchRow,
          _seq: Number(current._seq) || seq,
          affinity: Math.max(Number(current.affinity) || 0, Number(batchRow.affinity) || 0),
          avatarUrl: pickAvatarUrl([batchRow.avatarUrl, current.avatarUrl]),
        };
      }
    }
    return { rows, added, nextSeq: seq };
  }

  /**
   * Ordem de exibição: durante a varredura, ordem de chegada (novos
   * matches entram no fim, nada do que já está na tela se move);
   * ao concluir ou parar, ordenação escolhida (afinidade/nome),
   * com a chegada como desempate estável.
   */
  function orderMatchesForDisplay(rows, options) {
    const list = [...(Array.isArray(rows) ? rows : [])];
    const byArrival = (a, b) => (Number(a?._seq) || 0) - (Number(b?._seq) || 0);
    if (options?.scanning) {
      return list.sort(byArrival);
    }
    const direction = options?.sortDir === "asc" ? 1 : -1;
    if (options?.sortBy === "name") {
      return list.sort((a, b) => {
        const cmp = normalizeText(a?.name || "").localeCompare(
          normalizeText(b?.name || ""),
          "pt-BR",
          { sensitivity: "base" }
        );
        return cmp !== 0 ? cmp * (options?.sortDir === "asc" ? 1 : -1) : byArrival(a, b);
      });
    }
    return list.sort((a, b) => {
      const diff = (Number(a?.affinity) || 0) - (Number(b?.affinity) || 0);
      return diff !== 0 ? diff * direction : byArrival(a, b);
    });
  }

  /**
   * Throttle da renderização progressiva: contadores atualizam na
   * hora, mas a lista só re-renderiza no máximo a cada intervalo —
   * lote forçado (primeiro resultado, fim, parada) passa direto.
   */
  function shouldRenderProgressBatch(lastRenderAtMs, nowMs, options) {
    if (options?.force) {
      return true;
    }
    const minInterval = Math.max(0, Number(options?.minIntervalMs) || 600);
    const last = Number(lastRenderAtMs) || 0;
    const now = Number(nowMs) || 0;
    return last <= 0 || now - last >= minInterval;
  }

  /**
   * Anúncio para leitor de tela em marcos, não a cada perfil:
   * primeiro resultado e depois a cada 100 perfis lidos.
   */
  function shouldAnnounceScanProgress(lastAnnouncedScanned, scanned, matches) {
    const last = Math.max(0, Number(lastAnnouncedScanned) || 0);
    const current = Math.max(0, Number(scanned) || 0);
    if (current <= last) {
      return false;
    }
    if (last === 0 && (current > 0 || (Number(matches) || 0) > 0)) {
      return true;
    }
    return Math.floor(current / 100) > Math.floor(last / 100);
  }


  /**
   * Total exibido na página da lista ("3.003 pessoas estão seguindo
   * você", "3,003 followers", "500+ conexões"). "500+" é piso, não
   * total exato: isFloor marca isso para a completude não declarar
   * conclusão em cima de número que a própria página arredondou.
   */
  function parseKnownListTotal(text) {
    const clean = normalizeText(text).replace(/\s+/g, " ");
    if (!clean) {
      return null;
    }
    const numberPattern = "(\\d{1,3}(?:[.,\\s]\\d{3})+|\\d+)";
    const keyword = "(?:pessoas\\s+est[aã]o\\s+seguindo|seguindo\\s+voc[eê]|seguidores|followers|conex[oõ]es|connections|contactos)";
    const patterns = [
      new RegExp(`${numberPattern}(\\+)?\\s*(?:pessoas\\s+)?${keyword}`, "i"),
      new RegExp(`${keyword}\\s*[:\\-]?\\s*${numberPattern}(\\+)?`, "i"),
    ];
    for (const pattern of patterns) {
      const match = clean.match(pattern);
      if (!match) {
        continue;
      }
      const total = Number(String(match[1]).replace(/[.,\s]/g, ""));
      if (Number.isFinite(total) && total > 0) {
        return { total, isFloor: Boolean(match[2]) };
      }
    }
    return null;
  }

  /**
   * Honestidade de completude: resultado incompleto nunca se
   * apresenta como completo. Só é "completo" quando o total exato
   * conhecido foi coberto ou quando a fonte declarou o fim
   * (Mercado sem mais páginas). Teto de perfis/páginas, lista que
   * parou de entregar, total conhecido maior que o lido e "500+"
   * (piso, total real desconhecido) são parciais declarados.
   */
  function assessScanCompleteness(input) {
    const scanned = Math.max(0, Number(input?.scanned) || 0);
    const maxProfiles = Math.max(1, Number(input?.maxProfiles) || SCAN_SAFETY.maxProfiles);
    const knownTotal = Math.max(0, Number(input?.knownTotal) || 0);
    const knownTotalIsFloor = Boolean(input?.knownTotalIsFloor);
    const endReason = normalizeText(input?.endReason || "");
    const expected = knownTotal > 0 ? Math.min(knownTotal, maxProfiles) : 0;
    if (input?.stopped) {
      return { complete: false, partial: true, truncated: false, reason: "stopped", expected, knownTotal, knownTotalIsFloor };
    }
    if (scanned >= maxProfiles || endReason === "profile-cap" || endReason === "page-cap") {
      return { complete: false, partial: true, truncated: true, reason: endReason || "profile-cap", expected: expected || maxProfiles, knownTotal, knownTotalIsFloor };
    }
    if (knownTotal > 0 && !knownTotalIsFloor) {
      const tolerance = Math.max(3, Math.ceil(expected * 0.01));
      if (scanned >= expected - tolerance) {
        return { complete: true, partial: false, truncated: false, reason: "known-total-covered", expected, knownTotal, knownTotalIsFloor };
      }
      return { complete: false, partial: true, truncated: false, reason: "list-stopped", expected, knownTotal, knownTotalIsFloor };
    }
    if (endReason === "pages-exhausted") {
      return { complete: true, partial: false, truncated: false, reason: "pages-exhausted", expected, knownTotal, knownTotalIsFloor };
    }
    if (knownTotal > 0 && knownTotalIsFloor && scanned < knownTotal) {
      return { complete: false, partial: true, truncated: false, reason: "list-stopped", expected, knownTotal, knownTotalIsFloor };
    }
    // Sem total exato coberto e a lista parou de entregar (ou o
    // total é só piso "500+"): pode ser parcial, e dizemos isso.
    return { complete: false, partial: true, truncated: false, reason: endReason || "may-be-partial", expected, knownTotal, knownTotalIsFloor };
  }

  /**
   * Dono da conta, só de fonte confiante e sem chute. O layout real
   * já escondeu o link "Eu/Me" atrás de botão com foto (o slug só
   * aparece no menu aberto), então uma fonte só não basta. Fontes:
   * bloco Eu/Me da navegação, rótulo Eu/Me/Yo no header/nav, foto
   * do próprio perfil no header/nav, viewer nos dados embutidos e
   * card lateral do perfil próprio. Se as fontes discordarem entre
   * si, ninguém é excluído: conflito não vira chute. Nada é
   * guardado: o slug vive só na sessão da varredura e o diagnóstico
   * registra apenas identificado sim/não e a fonte.
   */
  const OWNER_SOURCE_PRIORITY = [
    "in-me", "nav-me", "nav-label", "nav-photo", "embedded-viewer", "sidebar-card", "nav-single",
  ];

  function pushOwnerCandidate(out, rawIdentifier, source) {
    const identifier = normalizePublicIdentifier(decodeUriComponentSafe(rawIdentifier || ""));
    if (!isLikelyPublicIdentifier(identifier)) {
      return;
    }
    if (!out.some((item) => item.identifier === identifier && item.source === source)) {
      out.push({ identifier, source });
    }
  }

  function anchorsInHtmlSegment(segment) {
    const anchors = [];
    const pattern = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
    let match;
    while ((match = pattern.exec(segment)) !== null) {
      const attrs = match[1] || "";
      const href = attrs.match(/href="[^"]*\/in\/([^/"?#]+)/i);
      if (!href) {
        continue;
      }
      const label = normalizeText(
        (attrs.match(/(?:aria-label|title)="([^"]*)"/i) || [])[1] || ""
      ).toLowerCase();
      const inner = match[2] || "";
      const imgClass = normalizeText(
        (inner.match(/<img\b[^>]*class="([^"]*)"/i) || [])[1] || ""
      );
      const text = normalizeText(inner.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").toLowerCase();
      anchors.push({ identifier: href[1], label, imgClass, text, hasImg: /<img\b/i.test(inner) });
    }
    return anchors;
  }

  function htmlTagSegments(source, tag) {
    const segments = [];
    const pattern = new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, "gi");
    let match;
    while ((match = pattern.exec(source)) !== null) {
      segments.push(match[0]);
    }
    return segments;
  }

  function extractOwnerCandidatesFromHtml(html) {
    const source = String(html ?? "");
    const candidates = [];
    if (!source) {
      return candidates;
    }
    // Bloco Eu/Me clássico da navegação global.
    const meMatch = source.match(/global-nav__me(?![-\w])[\s\S]{0,1600}?href="[^"]*\/in\/([^/"?#]+)/i);
    if (meMatch) {
      pushOwnerCandidate(candidates, meMatch[1], "nav-me");
    }
    // Header/nav: rótulo Eu/Me/Yo, foto do próprio perfil ou o
    // único perfil linkado ali. Card da lista não entra: só header/nav.
    const headerNav = [...htmlTagSegments(source, "header"), ...htmlTagSegments(source, "nav")].join("\n");
    if (headerNav) {
      const anchors = anchorsInHtmlSegment(headerNav);
      const labels = ["eu", "me", "yo", "ver perfil", "view profile", "meu perfil", "my profile", "ver mi perfil", "mi perfil"];
      const photoIds = new Set();
      const allIds = new Set();
      for (const anchor of anchors) {
        const identifier = normalizePublicIdentifier(decodeUriComponentSafe(anchor.identifier));
        if (isLikelyPublicIdentifier(identifier)) {
          allIds.add(identifier);
        }
        if (labels.includes(anchor.label) || labels.includes(anchor.text)) {
          pushOwnerCandidate(candidates, anchor.identifier, "nav-label");
        }
        if (/me-photo|profile-member-photo|global-nav__me-photo/i.test(anchor.imgClass)) {
          pushOwnerCandidate(candidates, anchor.identifier, "nav-photo");
        }
        if (anchor.hasImg && isLikelyPublicIdentifier(identifier)) {
          photoIds.add(identifier);
        }
      }
      // Foto sem texto "Eu": se só um perfil tem foto no header/nav,
      // é o avatar do dono; com vários, não dá para saber qual.
      if (photoIds.size === 1) {
        pushOwnerCandidate(candidates, [...photoIds][0], "nav-photo");
      }
      if (allIds.size === 1) {
        pushOwnerCandidate(candidates, [...allIds][0], "nav-single");
      }
    }
    // Card lateral do perfil próprio (identity/profile-card). Um
    // "Ver perfil" solto na lista não conta: precisa do card lateral.
    const cardMarker = /(?:feed-identity-module|profile-card|identity-module)/gi;
    let markerMatch;
    while ((markerMatch = cardMarker.exec(source)) !== null) {
      const slice = source.slice(markerMatch.index, markerMatch.index + 5000)
        .split(/<\/aside>|<main\b/i)[0];
      const ids = new Set(
        anchorsInHtmlSegment(slice)
          .map((anchor) => normalizePublicIdentifier(decodeUriComponentSafe(anchor.identifier)))
          .filter((identifier) => isLikelyPublicIdentifier(identifier))
      );
      if (ids.size === 1) {
        pushOwnerCandidate(candidates, [...ids][0], "sidebar-card");
      }
    }
    // Viewer nos dados embutidos: publicIdentifier associado ao
    // usuário logado, nunca um publicIdentifier qualquer da lista.
    const embeddedPatterns = [
      /"viewerPublicIdentifier"\s*:\s*"([^"]+)"/,
      /\\"viewerPublicIdentifier\\"\s*:\s*\\"([^\\"]+)\\"/,
      /"viewer"\s*:\s*\{[\s\S]{0,900}?"publicIdentifier"\s*:\s*"([^"]+)"/,
      /\\"viewer\\"\s*:\s*\{[\s\S]{0,900}?\\"publicIdentifier\\"\s*:\s*\\"([^\\"]+)\\"/,
      /"currentMember"\s*:\s*\{[\s\S]{0,900}?"publicIdentifier"\s*:\s*"([^"]+)"/,
      /\\"currentMember\\"\s*:\s*\{[\s\S]{0,900}?\\"publicIdentifier\\"\s*:\s*\\"([^\\"]+)\\"/,
    ];
    for (const pattern of embeddedPatterns) {
      const match = source.match(pattern);
      if (match) {
        pushOwnerCandidate(candidates, match[1], "embedded-viewer");
      }
    }
    return candidates;
  }

  /** Resolve os candidatos: concordância ou fonte única exclui;
   * conflito entre fontes não exclui ninguém. */
  function resolveOwnerIdentifier(candidates) {
    const valid = (Array.isArray(candidates) ? candidates : [])
      .map((item) => ({
        identifier: normalizePublicIdentifier(decodeUriComponentSafe(item?.identifier || "")),
        source: normalizeText(item?.source || ""),
      }))
      .filter((item) => isLikelyPublicIdentifier(item.identifier) && OWNER_SOURCE_PRIORITY.includes(item.source));
    const distinct = [...new Set(valid.map((item) => item.identifier))];
    if (distinct.length === 0) {
      return { identifier: "", source: "", identified: false, conflict: false };
    }
    if (distinct.length > 1) {
      return { identifier: "", source: "conflict", identified: false, conflict: true };
    }
    const source = OWNER_SOURCE_PRIORITY.find(
      (name) => valid.some((item) => item.source === name)
    ) || valid[0].source;
    return { identifier: distinct[0], source, identified: true, conflict: false };
  }

  function extractOwnerIdentifierFromHtml(html) {
    return resolveOwnerIdentifier(extractOwnerCandidatesFromHtml(html)).identifier;
  }

  /**
   * Dono sem heurística de layout: GET same-origin em /in/me seguindo
   * o redirecionamento e lendo só a URL final (/in/<slug>/). No layout
   * real nenhuma fonte da página identificou o dono (diagnóstico de
   * 20/12/2026: "dono identificado: nao") e ele vazava pela colheita
   * de dados embutidos. Uma consulta por sessão do painel, contando
   * no teto de consultas existente, corpo da resposta descartado sem
   * ler, slug só na memória da sessão. Falha é invisível: quem chama
   * cai para as fontes da página. 401/403/429 param as consultas
   * diretas da sessão, como no complemento.
   */
  /**
   * Padrão do caminho final da consulta /in/me para o diagnóstico:
   * só a forma do caminho (/in/me, /in/:perfil, /feed/), nunca o
   * slug nem qualquer identificador.
   */
  function sanitizeMeFinalPath(finalUrl) {
    let url = null;
    try {
      url = new URL(String(finalUrl ?? ""));
    } catch (_) {
      const raw = normalizeText(finalUrl || "");
      return /^\/(in\/me|in\/:perfil|[a-z][a-z-]*\/|outro\/|)$/.test(raw) && raw !== "/"
        ? raw
        : "";
    }
    if (url.protocol !== "https:"
      || !["www.linkedin.com", "linkedin.com"].includes(url.hostname)) {
      return "/outro/";
    }
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments[0] === "in") {
      return segments[1] === "me" || !segments[1] ? "/in/me" : "/in/:perfil";
    }
    const known = ["feed", "mynetwork", "login", "checkpoint", "authwall", "uas", "home", "search", "jobs", "messaging", "notifications"];
    return known.includes(segments[0] || "") ? `/${segments[0]}/` : "/outro/";
  }

  function parseOwnerSlugFromMeUrl(finalUrl) {
    let url = null;
    try {
      url = new URL(String(finalUrl ?? ""));
    } catch (_) {
      return "";
    }
    if (url.protocol !== "https:"
      || !["www.linkedin.com", "linkedin.com"].includes(url.hostname)) {
      return "";
    }
    const match = url.pathname.match(/^\/in\/([^/]+)\/?$/);
    if (!match) {
      return "";
    }
    const identifier = normalizePublicIdentifier(decodeUriComponentSafe(match[1]));
    if (identifier === "me" || !isLikelyPublicIdentifier(identifier)) {
      return "";
    }
    return identifier;
  }

  /**
   * Caso real (diagnóstico de 22/12/2026): /in/me respondeu HTTP
   * 200 sem redirecionar para /in/<slug>/, então a URL final não
   * trouxe o dono. A mesma resposta, porém, é a página do próprio
   * perfil: o link canonical, o og:url ou o publicIdentifier do
   * viewer nela são determinísticos. Host validado estrito pelo
   * mesmo parser da URL final; conflito ou ausência não exclui
   * ninguém. O corpo é lido com teto e descartado após extrair.
   */
  function extractOwnerFromMeHtml(html) {
    const source = String(html ?? "");
    const found = [];
    const push = (identifier, sourceName) => {
      if (identifier && !found.some((item) => item.identifier === identifier && item.source === sourceName)) {
        found.push({ identifier, source: sourceName });
      }
    };
    const attrUrl = (tagPattern) => {
      const tag = source.match(tagPattern);
      if (!tag) return "";
      const href = tag[0].match(/(?:href|content)\s*=\s*"([^"]+)"/i)
        || tag[0].match(/(?:href|content)\s*=\s*'([^']+)'/i);
      return href ? href[1].replaceAll("&amp;", "&") : "";
    };
    const presence = {
      canonical: /<link\b[^>]*rel\s*=\s*["']canonical["'][^>]*>/i.test(source),
      og: /<meta\b[^>]*(?:property|name)\s*=\s*["']og:url["'][^>]*>/i.test(source),
      viewer: false,
    };
    push(parseOwnerSlugFromMeUrl(attrUrl(/<link\b[^>]*rel\s*=\s*"canonical"[^>]*>/i)), "in-me-canonical");
    push(parseOwnerSlugFromMeUrl(attrUrl(/<link\b[^>]*href\s*=\s*"[^"]*"[^>]*rel\s*=\s*"canonical"[^>]*>/i)), "in-me-canonical");
    push(parseOwnerSlugFromMeUrl(attrUrl(/<meta\b[^>]*(?:property|name)\s*=\s*"og:url"[^>]*>/i)), "in-me-og");
    push(parseOwnerSlugFromMeUrl(attrUrl(/<meta\b[^>]*content\s*=\s*"[^"]*"[^>]*(?:property|name)\s*=\s*"og:url"[^>]*>/i)), "in-me-og");
    const viewerPatterns = [
      /"viewerPublicIdentifier"\s*:\s*"([^"]+)"/,
      /\\"viewerPublicIdentifier\\"\s*:\s*\\"([^\\"]+)\\"/,
      /"viewer"\s*:\s*\{[\s\S]{0,900}?"publicIdentifier"\s*:\s*"([^"]+)"/,
      /\\"viewer\\"\s*:\s*\{[\s\S]{0,900}?\\"publicIdentifier\\"\s*:\s*\\"([^\\"]+)\\"/,
      /"currentMember"\s*:\s*\{[\s\S]{0,900}?"publicIdentifier"\s*:\s*"([^"]+)"/,
      /\\"currentMember\\"\s*:\s*\{[\s\S]{0,900}?\\"publicIdentifier\\"\s*:\s*\\"([^\\"]+)\\"/,
    ];
    for (const pattern of viewerPatterns) {
      const match = source.match(pattern);
      if (match) {
        presence.viewer = true;
        const identifier = normalizePublicIdentifier(decodeUriComponentSafe(match[1]));
        if (identifier !== "me" && isLikelyPublicIdentifier(identifier)) {
          push(identifier, "in-me-viewer");
        }
      }
    }
    const distinct = [...new Set(found.map((item) => item.identifier))];
    if (distinct.length !== 1) {
      return { identifier: "", source: "", conflict: distinct.length > 1, presence };
    }
    const priority = ["in-me-canonical", "in-me-og", "in-me-viewer"];
    const sourceName = priority.find((name) => found.some((item) => item.source === name)) || found[0].source;
    return { identifier: distinct[0], source: sourceName, conflict: false, presence };
  }

  /**
   * Lê o corpo com teto de bytes e descarta o resto. Devolve também
   * quantos bytes foram lidos e se o teto foi atingido, para o
   * diagnóstico distinguir "fonte ausente" de "fonte além do teto"
   * sem guardar valor nenhum.
   */
  async function readResponseTextCapped(response, capBytes) {
    const cap = Math.max(1024, Number(capBytes) || 524288);
    try {
      const reader = response?.body?.getReader?.();
      if (reader) {
        const decoder = new TextDecoder();
        let text = "";
        let total = 0;
        let capHit = false;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value?.length || 0;
          text += decoder.decode(value, { stream: true });
          if (total >= cap) {
            capHit = true;
            try { await reader.cancel(); } catch (_) {}
            break;
          }
        }
        text += decoder.decode();
        return { text: text.slice(0, cap), bytesRead: Math.min(total, cap), capHit };
      }
    } catch (_) {
      return { text: "", bytesRead: 0, capHit: false };
    }
    try {
      if (typeof response?.text === "function") {
        const full = String(await response.text());
        const byteLength = new TextEncoder().encode(full).length;
        return {
          text: full.slice(0, cap),
          bytesRead: Math.min(byteLength, cap),
          capHit: byteLength > cap,
        };
      }
    } catch (_) {}
    return { text: "", bytesRead: 0, capHit: false };
  }

  async function resolveOwnerViaInMe(deps) {
    const emptyBody = {
      bodyRead: false, bodyBytes: 0, bodyCapHit: false,
      hasCanonical: false, hasOg: false, hasViewer: false, conflict: false,
    };
    const empty = { identifier: "", source: "", identified: false, attempted: false, status: 0, ...emptyBody };
    if (typeof deps?.fetchFn !== "function") {
      return empty;
    }
    if (deps.isBlocked && deps.isBlocked()) {
      return { ...empty, skipped: true };
    }
    if (deps.signal?.aborted) {
      return { ...empty, aborted: true };
    }
    if (deps.beforeRequest) {
      await deps.beforeRequest();
    }
    // Parar durante a espera do teto: nenhuma consulta foi enviada.
    if (deps.signal?.aborted) {
      return { ...empty, aborted: true };
    }
    let response = null;
    try {
      response = await deps.fetchFn("https://www.linkedin.com/in/me", {
        method: "GET",
        credentials: "include",
        redirect: "follow",
        headers: { accept: "text/html,application/xhtml+xml" },
        signal: deps.signal,
      });
    } catch (_) {
      return { ...empty, attempted: true, aborted: Boolean(deps.signal?.aborted) };
    }
    const status = Math.floor(Number(response?.status) || 0);
    const finalPath = sanitizeMeFinalPath(response?.url || "");
    const cancelBody = () => {
      try {
        const cancel = response?.body?.cancel?.();
        if (cancel && typeof cancel.catch === "function") {
          cancel.catch(() => {});
        }
      } catch (_) {
        // Corpo não cancelável termina sozinho; nada foi guardado.
      }
    };
    if ([401, 403, 429].includes(status)) {
      cancelBody();
      if (deps.onBlocked) {
        deps.onBlocked(status);
      }
      return { ...empty, attempted: true, status, blocked: true, finalPath };
    }
    if (!response?.ok) {
      cancelBody();
      return { ...empty, attempted: true, status, finalPath };
    }
    const fromUrl = parseOwnerSlugFromMeUrl(response.url || "");
    if (fromUrl) {
      // Redirecionou para o perfil: corpo descartado sem ler.
      cancelBody();
      return {
        identifier: fromUrl,
        source: "in-me-url",
        identified: true,
        attempted: true,
        status,
        finalPath,
      };
    }
    // HTTP 200 sem slug na URL final (caso real de 22/12/2026): a
    // própria resposta é a página do dono. Lê com teto, extrai o
    // canonical/og:url/viewer e descarta; nenhuma consulta extra.
    const body = await readResponseTextCapped(response, deps.bodyCapBytes);
    const fromBody = extractOwnerFromMeHtml(body.text);
    return {
      identifier: fromBody.identifier,
      source: fromBody.source,
      identified: Boolean(fromBody.identifier),
      attempted: true,
      status,
      finalPath,
      conflict: Boolean(fromBody.conflict),
      bodyRead: true,
      bodyBytes: body.bytesRead,
      bodyCapHit: body.capHit,
      hasCanonical: Boolean(fromBody.presence?.canonical),
      hasOg: Boolean(fromBody.presence?.og),
      hasViewer: Boolean(fromBody.presence?.viewer),
    };
  }

  /**
   * Cache de sessão do painel: duas varreduras, uma consulta só.
   * Tentativa que nem saiu (Parar antes do envio) não fica em cache,
   * para a próxima varredura poder tentar; resposta, falha de rede e
   * 401/403/429 ficam — repetir consulta barrada é o que não pode.
   */
  function createInMeOwnerResolver(deps) {
    let cached = null;
    return {
      resolve(signal) {
        if (!cached) {
          cached = resolveOwnerViaInMe({ ...deps, signal }).then((result) => {
            if (!result.attempted && !result.skipped) {
              cached = null;
            }
            return result;
          });
        }
        return cached;
      },
    };
  }


  /**
   * Caso real (diagnóstico de 22/12/2026, rodada 2): o /in/me
   * respondeu HTTP 200 com caminho final /in/me e o corpo não
   * trouxe canonical/og/viewer aproveitável — dono seguiu sem
   * identificação e apareceu como lead. O fallback seguinte é o
   * endpoint de identidade da própria sessão que o mapeamento
   * Voyager já conhece: GET voyager/api/me com o CSRF do
   * JSESSIONID e os mesmos headers da consulta direta existente.
   * Só o publicIdentifier do miniProfile/viewer da resposta vale,
   * com validação estrita de slug; mais de um distinto é conflito
   * e ninguém é excluído por chute.
   */
  function extractOwnerFromVoyagerMeJson(data) {
    const found = [];
    let hasPublicIdentifier = false;
    const push = (raw) => {
      if (typeof raw !== "string" || !raw) return;
      hasPublicIdentifier = true;
      const identifier = normalizePublicIdentifier(decodeUriComponentSafe(raw));
      if (identifier !== "me" && isLikelyPublicIdentifier(identifier)
        && !found.includes(identifier)) {
        found.push(identifier);
      }
    };
    const fromMiniProfile = (node) => {
      if (node && typeof node === "object") push(node.publicIdentifier);
    };
    const visitIdentityNode = (node) => {
      if (!node || typeof node !== "object") return;
      fromMiniProfile(node.miniProfile);
      if (node.viewer && typeof node.viewer === "object") {
        push(node.viewer.publicIdentifier);
        fromMiniProfile(node.viewer.miniProfile);
      }
      if (node.currentMember && typeof node.currentMember === "object") {
        push(node.currentMember.publicIdentifier);
        fromMiniProfile(node.currentMember.miniProfile);
      }
    };
    if (data && typeof data === "object") {
      visitIdentityNode(data);
      visitIdentityNode(data.data);
      // Resposta normalizada: o miniProfile do dono vem em included.
      // Só vale se houver um único publicIdentifier distinto entre
      // os nós MiniProfile; vários distintos é conflito.
      const included = Array.isArray(data.included) ? data.included : [];
      for (const entry of included) {
        if (entry && typeof entry === "object"
          && String(entry.$type || "").includes("MiniProfile")) {
          push(entry.publicIdentifier);
        }
      }
    }
    if (found.length !== 1) {
      return {
        identifier: "",
        source: "",
        conflict: found.length > 1,
        hasPublicIdentifier,
      };
    }
    return { identifier: found[0], source: "voyager-me", conflict: false, hasPublicIdentifier };
  }

  async function resolveOwnerViaVoyagerMe(deps) {
    const empty = {
      identifier: "", source: "", identified: false, attempted: false,
      status: 0, skipReason: "", hasPublicIdentifier: false, jsonOk: "",
      bodyBytes: 0, bodyCapHit: false, conflict: false,
    };
    if (typeof deps?.fetchFn !== "function") {
      return empty;
    }
    if (deps.isBlocked && deps.isBlocked()) {
      return { ...empty, skipped: true, skipReason: "bloqueado" };
    }
    if (deps.signal?.aborted) {
      return { ...empty, aborted: true, skipReason: "parado" };
    }
    const csrfToken = typeof deps.csrfToken === "function"
      ? deps.csrfToken()
      : deps.csrfToken;
    if (!csrfToken) {
      // Sem confirmação de login na página não há consulta: o
      // diagnóstico registra o motivo em vez de silêncio.
      return { ...empty, skipped: true, skipReason: "sem-csrf" };
    }
    if (deps.beforeRequest) {
      await deps.beforeRequest();
    }
    if (deps.signal?.aborted) {
      return { ...empty, aborted: true, skipReason: "parado" };
    }
    let response = null;
    try {
      response = await deps.fetchFn("https://www.linkedin.com/voyager/api/me", {
        method: "GET",
        credentials: "include",
        headers: {
          "csrf-token": csrfToken,
          "x-restli-protocol-version": "2.0.0",
          accept: "application/vnd.linkedin.normalized+json+2.1",
        },
        signal: deps.signal,
      });
    } catch (_) {
      return { ...empty, attempted: true, aborted: Boolean(deps.signal?.aborted) };
    }
    const status = Math.floor(Number(response?.status) || 0);
    const cancelBody = () => {
      try {
        const cancel = response?.body?.cancel?.();
        if (cancel && typeof cancel.catch === "function") {
          cancel.catch(() => {});
        }
      } catch (_) {}
    };
    if ([401, 403, 429].includes(status)) {
      cancelBody();
      if (deps.onBlocked) {
        deps.onBlocked(status);
      }
      return { ...empty, attempted: true, status, blocked: true };
    }
    if (!response?.ok) {
      cancelBody();
      return { ...empty, attempted: true, status };
    }
    const body = await readResponseTextCapped(response, deps.bodyCapBytes);
    let data = null;
    try {
      data = JSON.parse(body.text);
    } catch (_) {
      return {
        ...empty, attempted: true, status, jsonOk: "nao",
        bodyBytes: body.bytesRead, bodyCapHit: body.capHit,
      };
    }
    const extracted = extractOwnerFromVoyagerMeJson(data);
    return {
      identifier: extracted.identifier,
      source: extracted.source,
      identified: Boolean(extracted.identifier),
      attempted: true,
      status,
      hasPublicIdentifier: extracted.hasPublicIdentifier,
      jsonOk: "sim",
      bodyBytes: body.bytesRead,
      bodyCapHit: body.capHit,
      conflict: Boolean(extracted.conflict),
    };
  }

  /**
   * Orquestrador do dono: /in/me primeiro; só se ele não
   * identificar (e a sessão não estiver barrada) entra UMA
   * consulta voyager/api/me. Cada consulta tem cache próprio de
   * sessão — resultado e falha ficam, Parar antes do envio não
   * envenena o cache da consulta que nem saiu. As duas contam no
   * teto de 20 consultas/min via beforeRequest.
   */
  function createOwnerResolver(deps) {
    let cachedMe = null;
    let cachedVoyager = null;
    const resolveMe = (signal) => {
      if (!cachedMe) {
        cachedMe = resolveOwnerViaInMe({ ...deps, signal }).then((result) => {
          if (!result.attempted && !result.skipped) cachedMe = null;
          return result;
        });
      }
      return cachedMe;
    };
    const resolveVoyager = (signal) => {
      if (!cachedVoyager) {
        cachedVoyager = resolveOwnerViaVoyagerMe({ ...deps, signal }).then((result) => {
          if (!result.attempted && !result.skipped) cachedVoyager = null;
          return result;
        });
      }
      return cachedVoyager;
    };
    return {
      async resolve(signal) {
        const me = await resolveMe(signal);
        const notTried = {
          attempted: false, status: 0, skipReason: "nao-precisou",
          hasPublicIdentifier: false, jsonOk: "", bodyBytes: 0,
          bodyCapHit: false, conflict: false,
        };
        if (me.identifier) {
          return { ...me, meConflict: Boolean(me.conflict), voyagerMe: notTried };
        }
        if (me.blocked || (deps.isBlocked && deps.isBlocked())) {
          return { ...me, meConflict: Boolean(me.conflict), voyagerMe: { ...notTried, skipReason: "bloqueado" } };
        }
        if (signal?.aborted) {
          return { ...me, meConflict: Boolean(me.conflict), voyagerMe: { ...notTried, skipReason: "parado" } };
        }
        const voyager = await resolveVoyager(signal);
        if (voyager.identifier) {
          return {
            ...me,
            identifier: voyager.identifier,
            source: voyager.source,
            identified: true,
            meConflict: Boolean(me.conflict),
            conflict: Boolean(me.conflict),
            voyagerMe: voyager,
          };
        }
        return {
          ...me,
          meConflict: Boolean(me.conflict),
          conflict: Boolean(me.conflict || voyager.conflict),
          voyagerMe: voyager,
        };
      },
    };
  }

  /** /in/me manda; sem ele, valem as fontes da página; sem nenhuma, ninguém é excluído. */
  function combineOwnerResolution(meResult, pageResolved) {
    if (meResult?.identifier) {
      return { identifier: meResult.identifier, source: meResult.source || "in-me", identified: true, conflict: false };
    }
    if (pageResolved?.identified && pageResolved.identifier) {
      return {
        identifier: pageResolved.identifier,
        source: pageResolved.source || "",
        identified: true,
        conflict: false,
      };
    }
    return {
      identifier: "",
      source: pageResolved?.source || "",
      identified: false,
      conflict: Boolean(pageResolved?.conflict),
    };
  }

  /** Plural simples de contador: 1 match / 2 matches, 1 perfil / 2 perfis. */
  function pluralNoun(count, singular, plural) {
    return Number(count) === 1 ? singular : plural;
  }

  /**
   * Começar a leitura da Rede do topo: a cobertura não pode depender
   * de onde a página estava rolada (varredura anterior deixa a lista
   * no meio e o começo fica de fora). Voltar ao topo é uma rolagem
   * só, com espera em ritmo humano para a lista entregar o começo;
   * a posição original é restaurada ao fim/parar por quem chama.
   */
  function returnToTopPlan(initialTop, alternateTop) {
    const farthest = Math.max(
      Math.max(0, Number(initialTop) || 0),
      Math.max(0, Number(alternateTop) || 0)
    );
    return {
      shouldReturn: farthest > 24,
      waitBaseMs: 900,
      waitJitterMs: 400,
    };
  }

  /** Motivo do fim em categoria que o status explica sem jargão. */
  function scanEndReasonKind(endReason) {
    const reason = normalizeText(endReason || "");
    if (["profile-cap", "page-cap", "scroll-cap"].includes(reason)) {
      return "cap";
    }
    if (reason === "fetch-failed") {
      return "fetch-failed";
    }
    if (["no-growth", "bottom", "list-stopped"].includes(reason)) {
      return "list-stopped";
    }
    if (reason === "stopped") {
      return "stopped";
    }
    if (reason === "verification") {
      return "verification";
    }
    if (reason === "pages-exhausted" || reason === "known-total-covered") {
      return "complete";
    }
    return "unknown";
  }

  /** A linha/chave é o próprio dono da conta? Só com dono identificado. */
  function isOwnerProfile(candidate, ownerIdentifier) {
    const owner = normalizePublicIdentifier(ownerIdentifier || "");
    if (!owner) {
      return false;
    }
    const values = typeof candidate === "string"
      ? [candidate]
      : [candidate?.publicIdentifier, candidate?.sourceIdentifier, candidate?.profileUrl];
    return values.some((value) => {
      const raw = normalizeText(value || "");
      const fromUrl = raw.match(/\/in\/([^/?#]+)/i);
      const identifier = normalizePublicIdentifier(decodeUriComponentSafe(fromUrl ? fromUrl[1] : raw));
      return identifier === owner;
    });
  }

  /**
   * Desfecho da varredura: parar no meio é resultado parcial válido
   * (exportável, mini-CRM utilizável), não erro nem conclusão —
   * e não dispara pedido de avaliação.
   */
  function scanOutcome(input) {
    const stopped = Boolean(input?.stopped);
    const scanned = Math.max(0, Number(input?.scanned) || 0);
    const matches = Math.max(0, Number(input?.matches) || 0);
    const completeness = input?.completeness && typeof input.completeness === "object"
      ? input.completeness
      : null;
    // Parcial declarado (lista parou, teto, total não coberto) não
    // é conclusão: sem selo de completo e sem pedido de avaliação.
    const partial = stopped || Boolean(completeness?.partial);
    const completed = !stopped && !partial && scanned > 0;
    return {
      stopped,
      partial,
      completed,
      completeness,
      hasResult: scanned > 0 || matches > 0,
      shouldPromptReview: completed && matches > 0,
      progressLabelKey: stopped ? "stopped" : partial && scanned > 0 ? "partial" : scanned > 0 ? "completed" : "notFinished",
    };
  }


  /**
   * Ritmo da varredura — conta e termos mandam, velocidade é
   * secundária (decisão do Percio em 20/12/2026). Nada aqui é
   * paralelismo nem rajada: uma rolagem por vez, com piso de espera
   * em ritmo de leitura rápida plausível (800–1.200 ms entre
   * rolagens, nunca zero, nunca instantâneo) e teto de espera por
   * passe. O ganho vem de não dormir à toa depois que os cards já
   * chegaram e de um passo de rolagem um pouco maior — não de
   * acelerar consultas nem de furar teto algum.
   * Ganho recusado por risco de conta: piso de 350–600 ms e passo
   * de 1,5–2x a tela dariam ~30–40% a mais de velocidade, mas
   * pareceriam automação agressiva e poderiam pular cards da lista
   * virtualizada. Ficou o conservador.
   */
  const SCAN_PACING = {
    floorBaseMs: 800,
    floorJitterMs: 400,
    capBaseMs: 2800,
    backoffFloorStepMs: 350,
    backoffCapStepMs: 700,
    maxFloorMs: 2400,
    maxCapMs: 6000,
    pollMs: 120,
    stepViewportRatio: 1.2,
    minStepPx: 320,
  };

  /** Passo de rolagem: 1,2x a altura visível (antes 0,82x). */
  function scrollStepPx(clientHeight) {
    const height = Math.max(0, Number(clientHeight) || 0);
    return Math.max(SCAN_PACING.minStepPx, Math.floor(height * SCAN_PACING.stepViewportRatio));
  }

  /**
   * Plano de espera após uma rolagem. Piso: tempo mínimo entre
   * rolagens mesmo se os cards chegarem na hora (ritmo humano).
   * Teto: se nada novo aparecer até lá, o passe conta como vazio e
   * o próximo espera mais (backoff), até a regra de parada.
   */
  function scrollWaitPlan(noGrowthStreak, randomValue) {
    const streak = Math.max(0, Math.floor(Number(noGrowthStreak) || 0));
    const random = Math.min(0.999999, Math.max(0, Number(randomValue) || 0));
    const floorMs = Math.min(
      SCAN_PACING.maxFloorMs,
      SCAN_PACING.floorBaseMs + streak * SCAN_PACING.backoffFloorStepMs
        + Math.floor(random * SCAN_PACING.floorJitterMs)
    );
    const capMs = Math.min(
      SCAN_PACING.maxCapMs,
      SCAN_PACING.capBaseMs + streak * SCAN_PACING.backoffCapStepMs
    );
    return { floorMs, capMs: Math.max(capMs, floorMs), pollMs: SCAN_PACING.pollMs };
  }

  /** A espera pós-rolagem acabou? Cards novos + piso cumprido, ou teto, ou Parar. */
  function shouldFinishScrollWait(input) {
    if (input?.stopRequested) {
      return true;
    }
    const elapsed = Math.max(0, Number(input?.elapsedMs) || 0);
    const plan = input?.plan || scrollWaitPlan(0, 0.5);
    if (elapsed >= plan.capMs) {
      return true;
    }
    return Boolean(input?.newCards) && elapsed >= plan.floorMs;
  }

  /**
   * Identificador opaco não é para a tela: ACoAA..., urn:... ou
   * sequência longa sem hífen com dígitos. Continua interno
   * (deduplicação/exportação); a linha secundária só mostra slug
   * legível, ou nada.
   */
  function isOpaqueDisplayIdentifier(identifier) {
    const raw = normalizeText(identifier);
    if (!raw) {
      return false;
    }
    if (/^urn:/i.test(raw) || isOpaquePublicIdentifier(raw)) {
      return true;
    }
    const value = normalizePublicIdentifier(raw);
    return /^[a-z0-9]+$/i.test(value) && value.length >= 20 && /\d/.test(value);
  }

  function identifierLabelForRow(row) {
    const candidate = row?.publicIdentifier || row?.sourceIdentifier || "";
    if (!candidate || isOpaqueDisplayIdentifier(candidate)) {
      return "";
    }
    return normalizePublicIdentifier(candidate);
  }

  /**
   * Simulação honesta de lista virtualizada para medir o desenho
   * sem tocar conta real: a janela renderiza `renderWindowCards`
   * cards, cada passe avança `stepCards` e os cards novos levam
   * `cardArrivalMs` para aparecer. Antes: passo 0,82x + sono fixo
   * médio de 1.250 ms. Depois: passo 1,2x + espera orientada a
   * evento com piso médio de 1.000 ms (800 + metade do jitter).
   * É modelo, não medição ao vivo.
   */
  function simulateVirtualListScan(input) {
    const total = Math.max(0, Math.floor(Number(input?.totalProfiles) || 0));
    const viewportCards = Math.max(1, Number(input?.viewportCards) || 10);
    const renderWindowCards = Math.max(viewportCards, Number(input?.renderWindowCards) || viewportCards * 3);
    const cardArrivalMs = Math.max(0, Number(input?.cardArrivalMs) || 250);
    const run = (stepRatio, waitMs) => {
      if (total <= renderWindowCards) {
        return { passes: 1, simulatedMs: waitMs };
      }
      const stepCards = Math.max(1, viewportCards * stepRatio);
      const passes = Math.ceil((total - renderWindowCards) / stepCards) + 1;
      return { passes, simulatedMs: passes * waitMs };
    };
    const before = run(0.82, 1250);
    const floorAvgMs = SCAN_PACING.floorBaseMs + SCAN_PACING.floorJitterMs / 2;
    const after = run(SCAN_PACING.stepViewportRatio, Math.max(floorAvgMs, cardArrivalMs));
    return { before, after, floorAvgMs };
  }


  // ===== 0.3.0: organização local (tags, lembrete, buscas salvas,
  // lote, importação oficial, snapshot) — tudo puro e local. =====

  const TAG_COLORS = ["#0a66c2", "#057642", "#b24020", "#7b3fe4", "#c37d16", "#0f7b8a", "#a61c5c", "#4d5b6a"];
  const MAX_TAGS_PER_CONTACT = 8;
  const MAX_SAVED_SEARCHES = 24;

  /** Tags livres: aceita texto "a, b" ou lista; dedup sem caixa. */
  function normalizeTags(input) {
    const parts = Array.isArray(input)
      ? input
      : String(input ?? "").split(/[,;]/);
    const seen = new Set();
    const tags = [];
    for (const part of parts) {
      const tag = normalizeText(part).replace(/^#+/, "").replace(/\s+/g, " ").slice(0, 24).trim();
      const key = normalizeForMatch(tag);
      if (!tag || !key || seen.has(key)) continue;
      seen.add(key);
      tags.push(tag);
      if (tags.length >= MAX_TAGS_PER_CONTACT) break;
    }
    return tags;
  }

  /** Cor estável por tag (mesma tag, mesma cor em qualquer tela). */
  function tagColor(tag) {
    const key = normalizeForMatch(tag);
    let hash = 0;
    for (let i = 0; i < key.length; i += 1) {
      hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0;
    }
    return TAG_COLORS[Math.abs(hash) % TAG_COLORS.length];
  }

  /** Data de lembrete válida no formato ISO curto, ou "". */
  function normalizeReminderDate(value) {
    const text = normalizeText(value);
    const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return "";
    const [, y, m, d] = match;
    const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    if (date.getUTCFullYear() !== Number(y) || date.getUTCMonth() !== Number(m) - 1 || date.getUTCDate() !== Number(d)) {
      return "";
    }
    return text;
  }

  function reminderState(reminder, todayIso) {
    const date = normalizeReminderDate(reminder);
    const today = normalizeReminderDate(todayIso);
    if (!date || !today) return { kind: "none", days: 0 };
    const diff = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
    if (diff < 0) return { kind: "overdue", days: diff };
    if (diff === 0) return { kind: "today", days: 0 };
    return { kind: "future", days: diff };
  }

  /**
   * Meta de contato saneada (schema 0.3.0). Aceita o formato da
   * 0.2.0 ({status, note}) sem perder nada: migração é aditiva.
   */
  function normalizeContactMeta(raw) {
    const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const profileUrl = normalizeText(value.profileUrl || "").slice(0, 300);
    return {
      status: CONTACT_STATUS_ORDER.includes(value.status) ? value.status : "novo",
      note: normalizeText(value.note || "").slice(0, 500),
      tags: normalizeTags(value.tags),
      reminder: normalizeReminderDate(value.reminder),
      name: normalizeText(value.name || "").slice(0, 120),
      profileUrl: isSafeLinkedInUrl(profileUrl) ? profileUrl : "",
      connectedOn: normalizeReminderDate(value.connectedOn),
    };
  }

  function isMeaningfulContactMeta(meta) {
    return Boolean(meta && (
      meta.status !== "novo" || meta.note || meta.tags.length
      || meta.reminder || meta.name || meta.profileUrl || meta.connectedOn
    ));
  }

  /** Migra o mapa inteiro da 0.2.0 preservando status/notas. */
  function migrateContactMeta(rawMap) {
    const out = {};
    if (!rawMap || typeof rawMap !== "object" || Array.isArray(rawMap)) return out;
    let count = 0;
    for (const [rawKey, rawValue] of Object.entries(rawMap)) {
      if (count >= 20000) break;
      const key = normalizeIdentifier(rawKey);
      if (!key || key.length > 200 || key === "__proto__" || key === "constructor" || key === "prototype") continue;
      const meta = normalizeContactMeta(rawValue);
      if (!isMeaningfulContactMeta(meta)) continue;
      out[key] = meta;
      count += 1;
    }
    return out;
  }

  function allTags(contactMeta) {
    const byKey = new Map();
    for (const meta of Object.values(migrateContactMeta(contactMeta))) {
      for (const tag of meta.tags) {
        const key = normalizeForMatch(tag);
        if (!byKey.has(key)) byKey.set(key, tag);
      }
    }
    return [...byKey.values()].sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }));
  }

  function metaHasTag(meta, tag) {
    const wanted = normalizeForMatch(tag);
    if (!wanted) return true;
    return normalizeTags(meta?.tags).some((item) => normalizeForMatch(item) === wanted);
  }

  // --- Buscas salvas (nicho + modo; reexecução sempre manual) ---
  function validateSavedSearches(input) {
    const list = Array.isArray(input) ? input : [];
    const seen = new Set();
    const out = [];
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const name = normalizeText(item.name || "").slice(0, 48);
      const query = normalizeText(item.query || "").slice(0, 200);
      const mode = item.mode === "market" ? "market" : "network";
      if (!name || !query) continue;
      const key = normalizeForMatch(name);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ name, query, mode });
      if (out.length >= MAX_SAVED_SEARCHES) break;
    }
    return out;
  }

  function upsertSavedSearch(list, entry) {
    const clean = validateSavedSearches([entry])[0];
    const current = validateSavedSearches(list);
    if (!clean) return current;
    const key = normalizeForMatch(clean.name);
    return validateSavedSearches([clean, ...current.filter((item) => normalizeForMatch(item.name) !== key)]);
  }

  function removeSavedSearch(list, name) {
    const key = normalizeForMatch(name);
    return validateSavedSearches(list).filter((item) => normalizeForMatch(item.name) !== key);
  }

  // --- Ações em lote locais (status/tag em vários contatos) ---
  function applyBulkToMeta(contactMeta, keys, patch) {
    const out = migrateContactMeta(contactMeta);
    const wanted = [...new Set((Array.isArray(keys) ? keys : []).map(normalizeIdentifier).filter(Boolean))];
    const status = CONTACT_STATUS_ORDER.includes(patch?.status) ? patch.status : "";
    const addTags = normalizeTags(patch?.addTags);
    let changed = 0;
    for (const key of wanted) {
      if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
      const before = normalizeContactMeta(out[key]);
      const after = { ...before };
      if (status) after.status = status;
      if (addTags.length) after.tags = normalizeTags([...before.tags, ...addTags]);
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        out[key] = after;
        changed += 1;
      }
    }
    return { contactMeta: out, changed };
  }

  // --- Fila "Ação hoje" com vencimento (vencidos primeiro) ---
  function buildActionQueueItems(entries, todayIso, limit) {
    const items = [];
    for (const entry of Array.isArray(entries) ? entries : []) {
      const meta = normalizeContactMeta(entry);
      const reminder = reminderState(meta.reminder, todayIso);
      let reason = "";
      let rank = 99;
      if (reminder.kind === "overdue") { reason = "reminder-overdue"; rank = 0; }
      else if (reminder.kind === "today") { reason = "reminder-today"; rank = 1; }
      else if (meta.status === "followup") { reason = "followup"; rank = 2; }
      else if (meta.status === "contatado" && !meta.note) { reason = "next-step"; rank = 3; }
      else if (meta.status === "novo" && Number(entry?.affinity || 0) >= 90) { reason = "first-outreach"; rank = 4; }
      if (!reason) continue;
      items.push({
        key: normalizeIdentifier(entry.key || ""),
        name: normalizeText(entry.name || meta.name || ""),
        profileUrl: normalizeText(entry.profileUrl || meta.profileUrl || ""),
        reason,
        rank,
        reminder: meta.reminder,
        reminderDays: reminder.days,
        note: meta.note,
      });
    }
    items.sort((a, b) => a.rank - b.rank
      || a.reminderDays - b.reminderDays
      || a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }));
    return items.slice(0, Math.max(1, Number(limit) || 12));
  }

  // --- Connections.csv oficial do LinkedIn ---
  /** Parser CSV (aspas, vírgula dentro de campo, CRLF, BOM). */
  function parseCsvRows(text) {
    const input = String(text ?? "").replace(/^\uFEFF/, "");
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;
    for (let i = 0; i < input.length; i += 1) {
      const ch = input[i];
      if (inQuotes) {
        if (ch === '"') {
          if (input[i + 1] === '"') { field += '"'; i += 1; }
          else inQuotes = false;
        } else field += ch;
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field); field = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && input[i + 1] === "\n") i += 1;
        row.push(field); field = "";
        if (row.some((cell) => normalizeText(cell))) rows.push(row);
        row = [];
      } else {
        field += ch;
      }
    }
    row.push(field);
    if (row.some((cell) => normalizeText(cell))) rows.push(row);
    return rows;
  }

  const CONNECTED_MONTHS = { jan: 1, feb: 2, fev: 2, mar: 3, apr: 4, abr: 4, may: 5, mai: 5, jun: 6, jul: 7, aug: 8, ago: 8, sep: 9, set: 9, oct: 10, out: 10, nov: 11, dec: 12, dez: 12 };

  function normalizeConnectedOn(value) {
    const text = normalizeText(value);
    if (normalizeReminderDate(text)) return text;
    let match = text.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (match) {
      return normalizeReminderDate(`${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`);
    }
    match = text.match(/^(\d{1,2})\s+([A-Za-z]{3,})\.?\s+(\d{4})$/)
      || text.match(/^([A-Za-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})$/);
    if (match) {
      const firstIsDay = /^\d/.test(match[1]);
      const day = firstIsDay ? match[1] : match[2];
      const month = CONNECTED_MONTHS[normalizeForMatch(firstIsDay ? match[2] : match[1]).slice(0, 3)];
      if (month) {
        return normalizeReminderDate(`${match[3]}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`);
      }
    }
    return "";
  }

  /**
   * Lê o Connections.csv que o próprio LinkedIn entrega nas
   * configurações da conta. O arquivo tem um preâmbulo ("Notes:")
   * antes do cabeçalho real; desde 20/12/2026 ele não traz mais
   * e-mail/empresa/cargo — importamos só nome, URL e data, e a UI
   * diz isso. Dedup por identificador do perfil.
   */
  function parseConnectionsCsv(text) {
    const rows = parseCsvRows(text);
    const headerIndex = rows.findIndex((row) => {
      const cells = row.map((cell) => normalizeForMatch(cell));
      return cells.some((cell) => cell === "url" || cell.includes("profile url"))
        && cells.some((cell) => cell.includes("first name") || cell === "nome" || cell === "name");
    });
    if (headerIndex < 0) {
      return { ok: false, error: "header-not-found", contacts: [], skipped: 0 };
    }
    const header = rows[headerIndex].map((cell) => normalizeForMatch(cell));
    const col = (names) => header.findIndex((cell) => names.includes(cell));
    const firstCol = col(["first name", "nome", "name"]);
    const lastCol = col(["last name", "sobrenome"]);
    const urlCol = header.findIndex((cell) => cell === "url" || cell.includes("profile url"));
    const dateCol = col(["connected on", "data de conexao", "conectado em"]);
    const byKey = new Map();
    let skipped = 0;
    for (const row of rows.slice(headerIndex + 1)) {
      const rawUrl = normalizeText(row[urlCol] || "");
      const idMatch = rawUrl.match(/\/in\/([^/?#]+)/i);
      const key = idMatch ? normalizePublicIdentifier(decodeUriComponentSafe(idMatch[1])) : "";
      if (!key) { skipped += 1; continue; }
      const name = normalizeText(`${row[firstCol] || ""} ${lastCol >= 0 ? row[lastCol] || "" : ""}`).replace(/\s+/g, " ");
      const contact = {
        key,
        name: name.slice(0, 120),
        profileUrl: `https://www.linkedin.com/in/${key}`,
        connectedOn: dateCol >= 0 ? normalizeConnectedOn(row[dateCol]) : "",
      };
      if (!byKey.has(key)) byKey.set(key, contact);
    }
    return { ok: byKey.size > 0, error: byKey.size > 0 ? "" : "empty", contacts: [...byKey.values()], skipped };
  }

  /** Funde importados no mini-CRM sem apagar organização existente. */
  function mergeImportedContacts(contactMeta, imported) {
    const out = migrateContactMeta(contactMeta);
    let added = 0;
    let updated = 0;
    for (const contact of Array.isArray(imported) ? imported : []) {
      const key = normalizeIdentifier(contact?.key || "");
      if (!key || key === "__proto__" || key === "constructor" || key === "prototype") continue;
      const before = out[key] ? normalizeContactMeta(out[key]) : null;
      const after = normalizeContactMeta({
        ...(before || {}),
        name: before?.name || contact.name,
        profileUrl: before?.profileUrl || contact.profileUrl,
        connectedOn: before?.connectedOn || contact.connectedOn,
      });
      if (!before) { out[key] = after; added += 1; }
      else if (JSON.stringify(before) !== JSON.stringify(after)) { out[key] = after; updated += 1; }
    }
    return { contactMeta: out, added, updated };
  }

  // --- Snapshot "novos e mudaram desde a última varredura" ---
  function snapshotKey(mode, query) {
    return `${mode === "market" ? "market" : "network"}:${normalizeForMatch(query)}`;
  }

  function buildSnapshot(rows, atIso) {
    const profiles = {};
    for (const row of Array.isArray(rows) ? rows : []) {
      const key = profileRowKey(row);
      if (!key) continue;
      profiles[key] = {
        name: normalizeText(row.name || "").slice(0, 120),
        headline: normalizeText(row.headline || "").slice(0, 300),
      };
    }
    return { at: normalizeText(atIso || ""), profiles };
  }

  /**
   * Compara a varredura atual com o snapshot anterior da mesma
   * busca. Só afirma novo/mudou entre quem apareceu agora — quem
   * sumiu pode ser parcial, então remoção nunca é anunciada.
   */
  function diffSnapshot(previous, rows) {
    const before = previous?.profiles && typeof previous.profiles === "object" ? previous.profiles : null;
    const current = buildSnapshot(rows).profiles;
    if (!before) {
      return { hasPrevious: false, newKeys: [], changed: [] };
    }
    const newKeys = [];
    const changed = [];
    for (const [key, profile] of Object.entries(current)) {
      if (!before[key]) { newKeys.push(key); continue; }
      if (normalizeForMatch(before[key].headline) !== normalizeForMatch(profile.headline)) {
        changed.push({ key, name: profile.name, before: before[key].headline, after: profile.headline });
      }
    }
    return { hasPrevious: true, newKeys, changed };
  }

  /** Snapshot novo = anterior + atual (parcial não apaga ninguém). */
  function mergeSnapshot(previous, rows, atIso) {
    const before = previous?.profiles && typeof previous.profiles === "object" ? previous.profiles : {};
    const current = buildSnapshot(rows, atIso);
    return { at: current.at, profiles: { ...before, ...current.profiles } };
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
    decideDirectLookupFailure,
    shouldTryDirectLookupComplement,
    pageReadingTruncation,
    profileRowKey,
    mergeProfileRows,
    extractProfilesFromHtml,
    sanitizeDiagnosticText,
    buildDiagnosticRecord,
    isPendingReopenValid,
    isSafeAvatarUrl,
    sanitizeAvatarUrl,
    parseSrcsetUrls,
    pickAvatarUrl,
    extractAvatarFromHtml,
    isSlugLikeName,
    isPresenceStatusText,
    formatIdentifierAsName,
    pickDisplayName,
    shouldAutoScanOnReopen,
    applyScanBatch,
    orderMatchesForDisplay,
    shouldRenderProgressBatch,
    shouldAnnounceScanProgress,
    parseKnownListTotal,
    assessScanCompleteness,
    extractOwnerIdentifierFromHtml,
    extractOwnerCandidatesFromHtml,
    resolveOwnerIdentifier,
    parseOwnerSlugFromMeUrl,
    sanitizeMeFinalPath,
    extractOwnerFromMeHtml,
    resolveOwnerViaInMe,
    createInMeOwnerResolver,
    extractOwnerFromVoyagerMeJson,
    resolveOwnerViaVoyagerMe,
    createOwnerResolver,
    combineOwnerResolution,
    pluralNoun,
    returnToTopPlan,
    scanEndReasonKind,
    isOwnerProfile,
    scanOutcome,
    SCAN_PACING,
    scrollStepPx,
    scrollWaitPlan,
    shouldFinishScrollWait,
    isOpaqueDisplayIdentifier,
    identifierLabelForRow,
    simulateVirtualListScan,
    SCAN_SAFETY,
    cooldownAfterScan,
    buildCooldownRecord,
    cooldownState,
    formatCooldownRemaining,
    detectVerificationChallenge,
    TAG_COLORS,
    normalizeTags,
    tagColor,
    normalizeReminderDate,
    reminderState,
    normalizeContactMeta,
    isMeaningfulContactMeta,
    migrateContactMeta,
    allTags,
    metaHasTag,
    validateSavedSearches,
    upsertSavedSearch,
    removeSavedSearch,
    applyBulkToMeta,
    buildActionQueueItems,
    parseCsvRows,
    normalizeConnectedOn,
    parseConnectionsCsv,
    mergeImportedContacts,
    snapshotKey,
    buildSnapshot,
    diffSnapshot,
    mergeSnapshot,
  };
});
