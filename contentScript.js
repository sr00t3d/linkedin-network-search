(function initLinkedInNetworkingSearch() {
  if (document.getElementById("lns-overlay")) {
    return;
  }

  const state = {
    lang: "auto",
    targetArea: "",
    matches: [],
    matchIndex: new Map(),
    loading: false,
    scanned: 0,
    highlightedCount: 0,
    hunterObserver: null,
    connectionStrategyKey: "",
    connectionHeaderVariant: 0,
    memberIdentity: "",
    voyagerBlocked: false,
    scannedProfileKeys: new Set(),
    directLookupUsed: false,
    viewFilter: "all",
    sortBy: "affinity",
    sortDir: "desc",
    scannerOnlyMode: true,
    contactMeta: {},
    scanStartedAt: 0,
    scanEndedAt: 0,
    highlightLayer: null,
    hunterScrollHandler: null,
    lastStatus: "",
    sourceMode: "network",
    runStats: {
      newLeads: 0,
      repeatedLeads: 0,
      avgMs: 0,
      rate: 0,
    },
    sessionStats: {
      runs: 0,
      totalMs: 0,
      totalScanned: 0,
      totalMatches: 0,
      newLeads: 0,
      repeatedLeads: 0,
      seenKeys: new Set(),
    },
    actionQueue: [],
    tagFilter: "",
    selectedKeys: new Set(),
    savedSearches: [],
    snapshotBadges: {},
    queueNameCache: {},
    queueNameEnriching: false,
    queueNamePending: {},
    queueNamePendingSince: {},
    queueNameRetryAt: {},
    progress: {
      pagesRead: 0,
      totalPages: 0,
      percent: 0,
      label: "",
    },
    uiPrefs: {},
    onboardingDismissed: false,
    reviewDismissed: false,
    completedScans: 0,
    hasScanned: false,
    lastError: "",
    truncationNotice: "",
    requestTimestamps: [],
    pendingAutoScan: null,
    overlayReady: false,
    stopRequested: false,
    arrivalSeq: 0,
    renderedRowKeys: new Set(),
    lastProgressRenderAt: 0,
    progressRenderTimer: null,
    lastAnnouncedScanned: 0,
    liveCounterTimer: null,
    scanAbortController: null,
    ownerIdentifier: "",
    ownerSource: "",
    cooldownRecord: null,
    cooldownTimer: null,
    limitSignal: false,
    verificationDetected: false,
    scanRan: false,
    ownerMeResolver: null,
    scanMeta: {
      knownTotal: 0, knownTotalIsFloor: false, endReason: "", completeness: null,
      ownerIdentified: false, ownerSource: "", ownerConflict: false,
      ownerMeAttempted: false, ownerMeStatus: 0, ownerMeFinalPath: "",
      ownerMeBodyRead: false, ownerMeBodyBytes: 0, ownerMeBodyCapHit: false,
      ownerMeHasCanonical: false, ownerMeHasOg: false, ownerMeHasViewer: false,
      ownerMeConflict: false,
      ownerVoyagerMeAttempted: false, ownerVoyagerMeStatus: 0,
      ownerVoyagerMeSkipReason: "", ownerVoyagerMeHasPublicIdentifier: false,
      ownerVoyagerMeJsonOk: "", ownerVoyagerMeBodyBytes: 0,
      ownerVoyagerMeBodyCapHit: false, ownerVoyagerMeConflict: false,
    },
  };
  const scrollLockState = {
    locked: false,
    htmlOverflow: "",
    bodyOverflow: "",
    htmlPaddingRight: "",
    bodyPaddingRight: "",
  };

  const refs = {};
  const CONTACT_META_STORAGE_KEY = "lns_contact_meta_v1";
  const UI_PREFS_STORAGE_KEY = "lns_ui_prefs_v1";
  const DIAGNOSTIC_STORAGE_KEY = "lns_diagnostic_v1";
  const PENDING_REOPEN_STORAGE_KEY = "lns_pending_reopen_v1";
  const COOLDOWN_STORAGE_KEY = "lns_cooldown_v1";
  const SAVED_SEARCHES_STORAGE_KEY = "lns_saved_searches_v1";
  const SNAPSHOT_STORAGE_KEY = "lns_snapshot_v1";
  // Teto de segurança por varredura (endurecimento anti-ban de
  // 22/12/2026): 500 perfis, com parcial honesto ao parar nele.
  const MAX_NETWORK_PROFILES = 500;
  const DIRECT_LOOKUP_COMPLEMENT_THRESHOLD = 200;
  const CONTACT_STATUS_ORDER = ["novo", "contatado", "followup", "qualificado"];
  const PROJECT_LINKS = {
    site: "https://perciocastelo.com.br/",
    github: "https://github.com/sr00t3d/linkedin-network-search",
    support: "https://perciocastelo.com.br/doar.html",
  };
  const TARGET_NETWORK_URL = "https://www.linkedin.com/mynetwork/network-manager/people-follow/followers/";
  const TARGET_MARKET_URL = "https://www.linkedin.com/search/results/people/?origin=FACETED_SEARCH&network=%5B%22S%22%2C%22O%22%5D";
  const Shared = typeof globalThis !== "undefined" ? globalThis.LNSShared : null;
  const APP_VERSION = (() => {
    try {
      return chrome.runtime.getManifest().version || "";
    } catch (_) {
      return "";
    }
  })();
  const STORE_URL = "https://chromewebstore.google.com/detail/linkedin-networking-searc/blmbbckkbmapidbgapalcgkcmdiblbml";
  const MAX_REQUESTS_PER_MINUTE = 20;
  const BROWSER_LOCALE = String((navigator.language || "pt-BR")).toLowerCase();
  function isEnglishUi() {
    if (state.lang === "en") {
      return true;
    }
    if (state.lang === "pt") {
      return false;
    }
    return BROWSER_LOCALE.startsWith("en");
  }
  const t = (pt, en) => (isEnglishUi() ? en : pt);
  // Helpers puros vem do shared.js (testado); as copias locais abaixo
  // ficam só como reserva se a injecao do shared falhar.
  if (Shared) {
    escapeHtml = Shared.escapeHtml;
    normalizeText = Shared.normalizeText;
    normalizeForMatch = Shared.normalizeForMatch;
    tokenizeWords = Shared.tokenizeWords;
    normalizeIdentifier = Shared.normalizeIdentifier;
    decodeUriComponentSafe = Shared.decodeUriComponentSafe;
    normalizePublicIdentifier = Shared.normalizePublicIdentifier;
    isOpaquePublicIdentifier = Shared.isOpaquePublicIdentifier;
    isLikelyPublicIdentifier = Shared.isLikelyPublicIdentifier;
    calculateScore = Shared.calculateScore;
    toCsvValue = Shared.toCsvValue;
    isSafeLinkedInNavigableUrl = (url) => Shared.isSafeLinkedInUrl(url, window.location.origin);
  }
  function getUiLabels() {
    return {
      searchIdle: t("Buscar Network", "Search Network"),
      searchBusy: t("Buscando...", "Searching..."),
    };
  }
  state.lastStatus = t("Defina um nicho e clique em Buscar Network.", "Define your niche and click Search Network.");
  state.progress.label = t("Aguardando execução...", "Waiting to run...");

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

  function buildProfileKey(row) {
    return normalizeIdentifier(
      row?.publicIdentifier
      || row?.sourceIdentifier
      || row?.profileUrl
      || row?.name
      || ""
    );
  }

  function getStorageApi() {
    if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) {
      return null;
    }
    return chrome.storage.local;
  }

  function getVisibleRows() {
    return getSortedMatches(getFilteredMatches());
  }

  async function loadContactMeta() {
    const storage = getStorageApi();
    if (!storage) {
      state.contactMeta = {};
      return;
    }

    const payload = await new Promise((resolve) => {
      storage.get([CONTACT_META_STORAGE_KEY], (result) => resolve(result || {}));
    });

    const loaded = payload?.[CONTACT_META_STORAGE_KEY];
    // Migração aditiva 0.2.0 -> 0.3.0: status/notas preservados.
    state.contactMeta = Shared?.migrateContactMeta
      ? Shared.migrateContactMeta(loaded)
      : (loaded && typeof loaded === "object" ? loaded : {});
  }

  async function loadUiPrefs() {
    const storage = getStorageApi();
    if (!storage) {
      return;
    }
    const payload = await new Promise((resolve) => {
      storage.get([UI_PREFS_STORAGE_KEY], (result) => resolve(result || {}));
    });
    const prefs = payload?.[UI_PREFS_STORAGE_KEY];
    if (!prefs || typeof prefs !== "object") {
      return;
    }
    state.uiPrefs = { ...prefs };
    const savedTarget = normalizeText(prefs.targetArea);
    if (savedTarget) {
      state.targetArea = savedTarget;
    }
    const savedLang = normalizeText(prefs.lang).toLowerCase();
    if (savedLang === "pt" || savedLang === "en" || savedLang === "auto") {
      state.lang = savedLang;
    }
    if (prefs.sourceMode === "market" || prefs.sourceMode === "network") {
      state.sourceMode = prefs.sourceMode;
    }
    state.completedScans = Math.max(0, Number(prefs.completedScans) || 0);
    // "Entendi" persiste; e quem já concluiu uma varredura não precisa
    // do guia de novo a cada F5 — ele só volta se nunca foi dispensado
    // nem houve varredura concluída.
    state.onboardingDismissed = prefs.onboardingDismissed === true || state.completedScans > 0;
    state.reviewDismissed = prefs.reviewDismissed === true;
  }

  async function saveUiPrefs() {
    const storage = getStorageApi();
    if (!storage) {
      return;
    }
    const payload = {
      ...state.uiPrefs,
      targetArea: state.targetArea,
      lang: state.lang,
      sourceMode: state.sourceMode,
      onboardingDismissed: state.onboardingDismissed,
      reviewDismissed: state.reviewDismissed,
      completedScans: state.completedScans,
    };
    state.uiPrefs = payload;
    await new Promise((resolve) => {
      storage.set({ [UI_PREFS_STORAGE_KEY]: payload }, () => resolve());
    });
  }

  async function saveContactMeta() {
    const storage = getStorageApi();
    if (!storage) {
      return;
    }

    await new Promise((resolve) => {
      storage.set({ [CONTACT_META_STORAGE_KEY]: state.contactMeta }, () => resolve());
    });
  }

  async function loadSavedSearches() {
    const storage = getStorageApi();
    if (!storage) return;
    const payload = await new Promise((resolve) => {
      storage.get([SAVED_SEARCHES_STORAGE_KEY], (result) => resolve(result || {}));
    });
    state.savedSearches = Shared?.validateSavedSearches
      ? Shared.validateSavedSearches(payload?.[SAVED_SEARCHES_STORAGE_KEY])
      : [];
  }

  async function saveSavedSearches() {
    const storage = getStorageApi();
    if (!storage) return;
    await new Promise((resolve) => {
      storage.set({ [SAVED_SEARCHES_STORAGE_KEY]: state.savedSearches }, () => resolve());
    });
  }

  function todayIsoLocal() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }

  function formatReminderLabel(reminder) {
    const stateInfo = Shared?.reminderState ? Shared.reminderState(reminder, todayIsoLocal()) : { kind: "none", days: 0 };
    if (stateInfo.kind === "overdue") {
      return t(`Lembrete vencido há ${Math.abs(stateInfo.days)}d`, `Reminder ${Math.abs(stateInfo.days)}d overdue`);
    }
    if (stateInfo.kind === "today") return t("Lembrete hoje", "Reminder today");
    if (stateInfo.kind === "future") return `${t("Lembrete", "Reminder")} ${reminder}`;
    return "";
  }

  async function updateSnapshotAfterScan(mode) {
    state.snapshotBadges = {};
    if (!Shared?.diffSnapshot || state.matches.length === 0) return "";
    const storage = getStorageApi();
    if (!storage) return "";
    const key = Shared.snapshotKey(mode, state.targetArea);
    const payload = await new Promise((resolve) => {
      storage.get([SNAPSHOT_STORAGE_KEY], (result) => resolve(result || {}));
    });
    const all = payload?.[SNAPSHOT_STORAGE_KEY] && typeof payload[SNAPSHOT_STORAGE_KEY] === "object"
      ? payload[SNAPSHOT_STORAGE_KEY] : {};
    const rows = state.matches.map((row) => ({
      publicIdentifier: row.publicIdentifier || row.sourceIdentifier || buildProfileKey(row),
      name: getDisplayNameForRow(row),
      headline: row.headline || "",
    }));
    const diff = Shared.diffSnapshot(all[key], rows);
    diff.newKeys.forEach((k) => { state.snapshotBadges[k] = "new"; });
    diff.changed.forEach((item) => { state.snapshotBadges[item.key] = "changed"; });
    all[key] = Shared.mergeSnapshot(all[key], rows, new Date().toISOString());
    await new Promise((resolve) => {
      storage.set({ [SNAPSHOT_STORAGE_KEY]: all }, () => resolve());
    });
    if (!diff.hasPrevious) return "";
    if (diff.newKeys.length === 0 && diff.changed.length === 0) {
      return t("Desde a última varredura desta busca: ninguém novo nem mudou de headline.", "Since the last scan of this search: nobody new and no headline changes.");
    }
    return t(
      `Desde a última varredura desta busca: ${diff.newKeys.length} novo(s), ${diff.changed.length} mudou(aram) de headline (marcados na lista).`,
      `Since the last scan of this search: ${diff.newKeys.length} new, ${diff.changed.length} changed headline (marked in the list).`
    );
  }

  function recordLastError(message) {
    const clean = Shared
      ? Shared.sanitizeDiagnosticText(message)
      : String(message ?? "").slice(0, 600);
    state.lastError = clean;
    persistDiagnostic().catch(() => {});
  }

  async function persistDiagnostic() {
    const storage = getStorageApi();
    if (!storage) {
      return;
    }
    const record = Shared
      ? Shared.buildDiagnosticRecord({
        version: APP_VERSION,
        mode: state.sourceMode,
        page: getCurrentPageKind(),
        scanned: state.scanned,
        matches: state.matches.length,
        knownTotal: state.scanMeta.knownTotal,
        knownTotalIsFloor: state.scanMeta.knownTotalIsFloor,
        endReason: state.scanMeta.endReason,
        completeness: state.scanMeta.completeness?.reason || "",
        ownerIdentified: state.scanMeta.ownerIdentified,
        ownerSource: state.scanMeta.ownerSource,
        ownerMeAttempted: state.scanMeta.ownerMeAttempted,
        ownerMeStatus: state.scanMeta.ownerMeStatus,
        ownerMeFinalPath: state.scanMeta.ownerMeFinalPath,
        ownerMeBodyRead: state.scanMeta.ownerMeBodyRead,
        ownerMeBodyBytes: state.scanMeta.ownerMeBodyBytes,
        ownerMeBodyCapHit: state.scanMeta.ownerMeBodyCapHit,
        ownerMeHasCanonical: state.scanMeta.ownerMeHasCanonical,
        ownerMeHasOg: state.scanMeta.ownerMeHasOg,
        ownerMeHasViewer: state.scanMeta.ownerMeHasViewer,
        ownerMeConflict: state.scanMeta.ownerMeConflict,
        ownerVoyagerMeAttempted: state.scanMeta.ownerVoyagerMeAttempted,
        ownerVoyagerMeStatus: state.scanMeta.ownerVoyagerMeStatus,
        ownerVoyagerMeSkipReason: state.scanMeta.ownerVoyagerMeSkipReason,
        ownerVoyagerMeHasPublicIdentifier: state.scanMeta.ownerVoyagerMeHasPublicIdentifier,
        ownerVoyagerMeJsonOk: state.scanMeta.ownerVoyagerMeJsonOk,
        ownerVoyagerMeBodyBytes: state.scanMeta.ownerVoyagerMeBodyBytes,
        ownerVoyagerMeBodyCapHit: state.scanMeta.ownerVoyagerMeBodyCapHit,
        ownerVoyagerMeConflict: state.scanMeta.ownerVoyagerMeConflict,
        ownerConflict: state.scanMeta.ownerConflict,
        cooldownActive: currentCooldownState().active,
        cooldownReason: currentCooldownState().reason,
        cooldownRemainingMinutes: Math.ceil(currentCooldownState().remainingMs / 60000),
        verificationDetected: state.verificationDetected,
        lastError: state.lastError,
        at: new Date().toISOString(),
      })
      : { lastError: String(state.lastError || "").slice(0, 600), at: new Date().toISOString() };
    await new Promise((resolve) => {
      storage.set({ [DIAGNOSTIC_STORAGE_KEY]: record }, () => resolve());
    });
  }

  async function loadPersistedDiagnostic() {
    const storage = getStorageApi();
    if (!storage) {
      return;
    }
    const payload = await new Promise((resolve) => {
      storage.get([DIAGNOSTIC_STORAGE_KEY], (result) => resolve(result || {}));
    });
    const record = payload?.[DIAGNOSTIC_STORAGE_KEY];
    if (record && typeof record === "object" && !state.lastError) {
      state.lastError = Shared
        ? Shared.sanitizeDiagnosticText(record.lastError || "")
        : String(record.lastError || "").slice(0, 600);
    }
  }

  /**
   * Cooldown anti-ban persistido: pausa obrigatória entre
   * varreduras grandes (15 min) e pausa longa após sinal de
   * limite/verificação (24 h). Vive no storage local, então
   * fechar o painel, navegar ou trocar de modo não contorna.
   * Reduz risco de restrição da conta; não zera.
   */
  function currentCooldownState() {
    if (Shared?.cooldownState) {
      return Shared.cooldownState(state.cooldownRecord, Date.now());
    }
    const until = Number(state.cooldownRecord?.until) || 0;
    return until > Date.now()
      ? { active: true, remainingMs: until - Date.now(), until, reason: state.cooldownRecord.reason || "" }
      : { active: false, remainingMs: 0, until: 0, reason: "" };
  }

  function cooldownRemainingLabel(remainingMs) {
    return Shared?.formatCooldownRemaining
      ? Shared.formatCooldownRemaining(remainingMs, isEnglishUi() ? "en" : "pt")
      : `${Math.max(1, Math.ceil(remainingMs / 60000))} min`;
  }

  function cooldownStatusMessage(cooldown) {
    const remaining = cooldownRemainingLabel(cooldown.remainingMs);
    if (cooldown.reason === "limit-signal" || cooldown.reason === "verification") {
      return t(
        `Pausa de segurança ativa: o LinkedIn sinalizou limite/verificação, então não varro de novo hoje. Faltam ${remaining}. Repetir depois de aviso é o que coloca a conta em risco.`,
        `Safety pause active: LinkedIn signaled a limit/verification, so I will not scan again today. ${remaining} to go. Repeating after a warning is what puts the account at risk.`
      );
    }
    return t(
      `Pausa entre varreduras: a última leu muita gente, então espero ${remaining} antes da próxima para proteger sua conta. O que já foi lido continua na lista.`,
      `Pause between scans: the last one read a lot of people, so I wait ${remaining} before the next to protect your account. What was already read stays in the list.`
    );
  }

  async function loadCooldown() {
    const storage = getStorageApi();
    if (!storage) {
      return currentCooldownState();
    }
    const payload = await new Promise((resolve) => {
      storage.get([COOLDOWN_STORAGE_KEY], (result) => resolve(result || {}));
    });
    const record = payload?.[COOLDOWN_STORAGE_KEY];
    state.cooldownRecord = record && typeof record === "object" ? record : null;
    syncCooldownUi();
    return currentCooldownState();
  }

  async function saveCooldownRecord(record) {
    state.cooldownRecord = record;
    const storage = getStorageApi();
    if (storage) {
      await new Promise((resolve) => {
        storage.set({ [COOLDOWN_STORAGE_KEY]: record }, () => resolve());
      });
    }
    syncCooldownUi();
  }

  function syncCooldownUi() {
    const cooldown = currentCooldownState();
    if (state.cooldownTimer) {
      window.clearTimeout(state.cooldownTimer);
      state.cooldownTimer = null;
    }
    if (cooldown.active) {
      state.cooldownTimer = window.setTimeout(() => {
        state.cooldownTimer = null;
        syncCooldownUi();
        syncPageContextUi();
        if (!state.loading) {
          updateStatus(t(
            "Pausa encerrada. Pode varrer de novo — com moderação, sem emendar varreduras.",
            "Pause over. You can scan again — in moderation, without chaining scans."
          ));
        }
      }, Math.min(cooldown.remainingMs + 500, 2147483000));
    }
    if (refs.searchButton) {
      refs.searchButton.disabled = state.loading
        || getCurrentPageKind() === "other"
        || cooldown.active;
      refs.searchButton.title = cooldown.active ? cooldownStatusMessage(cooldown) : "";
    }
  }

  /**
   * Aplica a pausa ao fim da varredura que acabou de rodar:
   * volume/Mercado completo = 15 min; limite/verificação = 24 h;
   * varredura pequena ou parada cedo não trava.
   */
  async function applyCooldownAfterScan() {
    if (!state.scanRan || !Shared?.cooldownAfterScan) {
      return;
    }
    const marketCompleted = state.sourceMode === "market"
      && !state.stopRequested
      && ["pages-exhausted", "page-cap"].includes(state.scanMeta.endReason);
    const decision = Shared.cooldownAfterScan({
      scanned: state.scanned,
      marketCompleted,
      limitSignal: state.limitSignal,
      verificationDetected: state.verificationDetected,
    });
    if (decision.cooldownMs <= 0) {
      return;
    }
    const record = Shared.buildCooldownRecord(decision, Date.now());
    if (!record) {
      return;
    }
    // Nunca encurta uma pausa longa já ativa.
    const current = currentCooldownState();
    if (current.active && current.until >= record.until) {
      return;
    }
    await saveCooldownRecord(record);
  }

  /**
   * Verificação/captcha/limite na própria página: para na hora,
   * preserva o parcial e marca a pausa longa. O texto do painel
   * fica de fora (o onboarding cita captcha e não pode disparar).
   * Nunca tenta contornar a verificação.
   */
  function checkVerificationChallenge(extraText = "") {
    if (state.verificationDetected) {
      return true;
    }
    if (!Shared?.detectVerificationChallenge) {
      return false;
    }
    let pageText = normalizeText(extraText || "");
    if (!pageText) {
      try {
        const clone = document.body?.cloneNode(true);
        clone?.querySelector("#lns-overlay")?.remove();
        // Script/style fora: frase em bundle não é desafio na tela.
        clone?.querySelectorAll("script, style, noscript").forEach((node) => node.remove());
        pageText = String(clone?.textContent || "").slice(0, 200000);
      } catch (_) {
        pageText = "";
      }
    }
    const found = Shared.detectVerificationChallenge(pageText);
    if (!found.detected) {
      return false;
    }
    state.verificationDetected = true;
    state.scanMeta.endReason = "verification";
    state.truncationNotice = t(
      "O LinkedIn mostrou uma verificação/limite, então parei aqui para proteger sua conta e não vou varrer de novo hoje. O que já foi lido ficou nesta lista; resolva a verificação na página se ela pedir, sem repetir a varredura.",
      "LinkedIn showed a verification/limit, so I stopped here to protect your account and will not scan again today. What was already read stays in this list; complete the verification on the page if it asks, without repeating the scan."
    );
    updateNotice();
    if (state.loading && !state.stopRequested) {
      state.stopRequested = true;
      try {
        state.scanAbortController?.abort();
      } catch (_) {
        // Consulta em voo termina sozinha; os loops checam a flag.
      }
      syncScanControls();
    }
    persistDiagnostic().catch(() => {});
    return true;
  }

  function isOwnerKeyOrRow(candidate) {
    return Boolean(Shared?.isOwnerProfile && Shared.isOwnerProfile(candidate, state.ownerIdentifier));
  }

  function noteScannedProfiles(keys) {
    for (const key of keys || []) {
      const clean = normalizeIdentifier(key);
      // O dono da conta não é lead: nem conta como escaneado.
      if (clean && !isOwnerKeyOrRow(clean)) {
        state.scannedProfileKeys.add(clean);
      }
    }
    state.scanned = state.scannedProfileKeys.size;
  }

  /**
   * Identifica o dono da conta por várias fontes confiantes (nav,
   * foto do header, viewer embutido, card lateral), com regra de
   * conflito: fontes discordando não excluem ninguém. O slug vive
   * só nesta sessão; o diagnóstico guarda só identificado e fonte.
   */
  function detectOwnerIdentifier() {
    try {
      if (Shared?.extractOwnerCandidatesFromHtml && Shared?.resolveOwnerIdentifier) {
        const resolved = Shared.resolveOwnerIdentifier(
          Shared.extractOwnerCandidatesFromHtml(document.documentElement?.innerHTML || "")
        );
        state.ownerIdentifier = resolved.identifier;
        state.ownerSource = resolved.source;
        state.scanMeta.ownerIdentified = resolved.identified;
        state.scanMeta.ownerSource = resolved.source;
        return resolved.identifier;
      }
    } catch (_) {
      // Sem identificação confiante, ninguém é excluído.
    }
    state.ownerIdentifier = "";
    state.ownerSource = "";
    state.scanMeta.ownerIdentified = false;
    state.scanMeta.ownerSource = "";
    return "";
  }

  /**
   * Dono determinístico: uma consulta same-origin a /in/me por sessão
   * do painel (cache em memória, slug nunca persistido), seguindo o
   * redirecionamento; se responder 200 sem slug na URL final, lê
   * o canonical/og:url/viewer da própria resposta (com teto) e
   * descarta o corpo. Se ainda assim não identificar (caso real de
   * 22/12/2026), uma segunda consulta de identidade à própria
   * sessão (voyager/api/me, CSRF da página) lê o publicIdentifier
   * do miniProfile/viewer — também uma vez por sessão, corpo com
   * teto e descartado. As duas contam no teto de
   * 20 consultas/min, respeita o Parar e 401/403/429 param as
   * consultas diretas da sessão. Falha é invisível e cai para as
   * fontes da página; sem nenhuma, ninguém é excluído por chute.
   * Resolve antes da coleta para o dono não entrar nem pela colheita
   * de dados embutidos, que a exclusão de moldura não alcança.
   */
  async function resolveOwnerIdentifierForScan() {
    try {
      if (Shared?.createOwnerResolver) {
        if (!state.ownerMeResolver) {
          state.ownerMeResolver = Shared.createOwnerResolver({
            fetchFn: (...args) => fetch(...args),
            beforeRequest: throttleRequest,
            isBlocked: () => state.voyagerBlocked,
            onBlocked: (status) => {
              state.voyagerBlocked = true;
              if (status === 429 || status === 403) {
                state.limitSignal = true;
              }
            },
            csrfToken: () => getCsrfToken(),
          });
        }
        const me = await state.ownerMeResolver.resolve(state.scanAbortController?.signal);
        state.scanMeta.ownerMeAttempted = Boolean(me?.attempted);
        state.scanMeta.ownerMeStatus = Number(me?.status) || 0;
        state.scanMeta.ownerMeFinalPath = Shared.sanitizeMeFinalPath
          ? Shared.sanitizeMeFinalPath(me?.finalPath || "")
          : "";
        state.scanMeta.ownerMeBodyRead = Boolean(me?.bodyRead);
        state.scanMeta.ownerMeBodyBytes = Number(me?.bodyBytes) || 0;
        state.scanMeta.ownerMeBodyCapHit = Boolean(me?.bodyCapHit);
        state.scanMeta.ownerMeHasCanonical = Boolean(me?.hasCanonical);
        state.scanMeta.ownerMeHasOg = Boolean(me?.hasOg);
        state.scanMeta.ownerMeHasViewer = Boolean(me?.hasViewer);
        state.scanMeta.ownerMeConflict = Boolean(me?.meConflict);
        const voyager = me?.voyagerMe || {};
        state.scanMeta.ownerVoyagerMeAttempted = Boolean(voyager.attempted);
        state.scanMeta.ownerVoyagerMeStatus = Number(voyager.status) || 0;
        state.scanMeta.ownerVoyagerMeSkipReason = voyager.skipReason || "";
        state.scanMeta.ownerVoyagerMeHasPublicIdentifier = Boolean(voyager.hasPublicIdentifier);
        state.scanMeta.ownerVoyagerMeJsonOk = voyager.jsonOk || "";
        state.scanMeta.ownerVoyagerMeBodyBytes = Number(voyager.bodyBytes) || 0;
        state.scanMeta.ownerVoyagerMeBodyCapHit = Boolean(voyager.bodyCapHit);
        state.scanMeta.ownerVoyagerMeConflict = Boolean(voyager.conflict);
        state.scanMeta.ownerConflict = Boolean(me?.conflict);
        if (me?.identifier) {
          state.ownerIdentifier = me.identifier;
          state.ownerSource = me.source || "in-me";
          state.scanMeta.ownerIdentified = true;
          state.scanMeta.ownerSource = me.source || "in-me";
          return me.identifier;
        }
      }
    } catch (_) {
      // Falha invisível: as fontes da página decidem abaixo.
    }
    const fromPage = detectOwnerIdentifier();
    if (!fromPage && !state.scanMeta.ownerSource) {
      // Sub-fonte final explícita no diagnóstico: nenhuma.
      state.scanMeta.ownerSource = "nenhuma";
    }
    if (state.ownerSource === "conflict") {
      state.scanMeta.ownerConflict = true;
    }
    return fromPage;
  }


  /**
   * Total que a própria página exibe ("3.003 pessoas estão seguindo
   * você", "500+ conexões"). Só textos curtos de cabeçalho, para não
   * pescar número de headline de card. Sem total, devolve null e a
   * completude se declara pelo motivo do encerramento.
   */
  function readKnownListTotal() {
    if (!Shared?.parseKnownListTotal) {
      return null;
    }
    try {
      const candidates = [document.title || ""];
      document.querySelectorAll("main h1, main h2, main h3").forEach((node) => {
        candidates.push(node.textContent || "");
      });
      const nodes = document.querySelectorAll("main div, main span, main p");
      for (let i = 0; i < nodes.length && i < 900; i += 1) {
        const text = normalizeText(nodes[i].textContent || "");
        if (text.length > 0 && text.length <= 140
          && /(seguindo|seguidores|followers|conex|connections)/i.test(text)) {
          candidates.push(text);
        }
      }
      for (const candidate of candidates) {
        const parsed = Shared.parseKnownListTotal(candidate);
        if (parsed && parsed.total > 0) {
          return parsed;
        }
      }
    } catch (_) {
      // Total desconhecido: a completude declara parcial pelo fim.
    }
    return null;
  }

  function formatCount(value) {
    const number = Math.max(0, Number(value) || 0);
    try {
      return number.toLocaleString(isEnglishUi() ? "en-US" : "pt-BR");
    } catch (_) {
      return String(number);
    }
  }

  function matchesLabel(count) {
    const noun = Shared ? Shared.pluralNoun(count, "match", "matches") : (Number(count) === 1 ? "match" : "matches");
    return `${formatCount(count)} ${noun}`;
  }

  function profilesLabel(count) {
    const noun = Shared
      ? Shared.pluralNoun(count, t("perfil", "profile"), t("perfis", "profiles"))
      : (Number(count) === 1 ? t("perfil", "profile") : t("perfis", "profiles"));
    return `${formatCount(count)} ${noun}`;
  }

  function profilesReadLabel(count) {
    const participle = Shared
      ? Shared.pluralNoun(count, t("lido", "read"), t("lidos", "read"))
      : (Number(count) === 1 ? t("lido", "read") : t("lidos", "read"));
    return `${profilesLabel(count)} ${participle}`;
  }

  // Header/nav/aside/footer são a moldura da página (perfil próprio,
  // sugestões), não a lista que o usuário mandou ler.
  function isInPageChrome(anchor) {
    return Boolean(anchor?.closest?.(
      "header, nav, aside, footer, .global-nav, .scaffold-layout__sidebar"
    ));
  }

  function getMetaForRow(row) {
    const key = buildProfileKey(row);
    if (!key) {
      return { key: "", status: "novo", note: "", tags: [], reminder: "", name: "", profileUrl: "", connectedOn: "" };
    }
    const meta = Shared?.normalizeContactMeta
      ? Shared.normalizeContactMeta(state.contactMeta[key])
      : { status: "novo", note: "", tags: [], reminder: "", name: "", profileUrl: "", connectedOn: "" };
    return { key, ...meta };
  }

  function getNextStatus(currentStatus) {
    const currentIndex = CONTACT_STATUS_ORDER.indexOf(currentStatus);
    const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % CONTACT_STATUS_ORDER.length : 0;
    return CONTACT_STATUS_ORDER[nextIndex];
  }

  function getStatusLabel(statusKey) {
    const key = normalizeText(statusKey || "").toLowerCase();
    if (key === "contatado") {
      return t("Contatado", "Contacted");
    }
    if (key === "followup") {
      return t("Follow-up", "Follow-up");
    }
    if (key === "qualificado") {
      return t("Qualificado", "Qualified");
    }
    return t("Novo", "New");
  }

  function extractPublicIdentifierFromUrl(rawHref) {
    if (!rawHref) {
      return "";
    }
    try {
      const parsed = new URL(rawHref, window.location.origin);
      const match = parsed.pathname.match(/^\/in\/([^/]+)/i);
      return normalizePublicIdentifier(match ? match[1] : "");
    } catch (_) {
      const fallback = String(rawHref).match(/\/in\/([^/?#]+)/i);
      return normalizePublicIdentifier(fallback ? fallback[1] : "");
    }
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
    const normalized = normalizeIdentifier(decoded)
      .replace(/[%]/g, "")
      .replace(/[^a-z0-9._-]+/gi, "-")
      .replace(/-{2,}/g, "-")
      .replace(/^[-._]+|[-._]+$/g, "");
    return normalized;
  }

  function normalizeSearchKeywords(value) {
    return normalizeText(value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\w\s.-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function getDirectLinkedinProfileUrl(rawHref) {
    if (!rawHref) {
      return "";
    }
    try {
      const parsed = new URL(rawHref, window.location.origin);
      const host = normalizeText(parsed.hostname || "").toLowerCase();
      if (host !== "www.linkedin.com" && host !== "linkedin.com") {
        return "";
      }
      if (!/^\/in\/[^/]+/i.test(parsed.pathname || "")) {
        return "";
      }
      return parsed.toString();
    } catch (_) {
      return "";
    }
  }

  function getSafeProfilePath(row) {
    const directUrl = getDirectLinkedinProfileUrl(row?.profileUrl || "");
    if (directUrl) {
      return directUrl;
    }

    const explicitUrl = normalizeProfileUrl(row?.profileUrl || "");
    if (explicitUrl) {
      return explicitUrl;
    }

    const validPublicId = normalizePublicIdentifier(row?.publicIdentifier || "");
    if (isLikelyPublicIdentifier(validPublicId)) {
      return `https://www.linkedin.com/in/${encodeURIComponent(validPublicId)}/`;
    }

    const fallbackKeyword = normalizeSearchKeywords(
      row?.name
      || row?.sourceIdentifier
      || row?.publicIdentifier
      || "LinkedIn"
    );
    return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(fallbackKeyword)}`;
  }

  function normalizeProfileUrl(rawHref) {
    if (!rawHref) {
      return "";
    }
    try {
      const parsed = new URL(rawHref, window.location.origin);
      const match = parsed.pathname.match(/^\/in\/([^/]+)/i);
      const normalizedId = normalizePublicIdentifier(match ? match[1] : "");
      if (!normalizedId || !isLikelyPublicIdentifier(normalizedId)) {
        return "";
      }
      return `https://www.linkedin.com/in/${encodeURIComponent(normalizedId)}/`;
    } catch (_) {
      return "";
    }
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
    // LinkedIn internal opaque identifiers (not public profile slugs).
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

  function getCsrfToken() {
    const match = document.cookie.match(/JSESSIONID="([^"]+)"/);
    return match ? match[1] : "";
  }

  function isSafeLinkedInNavigableUrl(rawUrl) {
    if (!rawUrl) {
      return false;
    }
    try {
      const parsed = new URL(rawUrl, window.location.origin);
      const host = normalizeText(parsed.hostname || "").toLowerCase();
      if (parsed.protocol !== "https:") {
        return false;
      }
      if (host !== "www.linkedin.com" && host !== "linkedin.com") {
        return false;
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function getMemberIdentity() {
    if (state.memberIdentity) {
      return state.memberIdentity;
    }

    const html = document.documentElement?.innerHTML || "";
    const patterns = [
      /"memberIdentity":"([^"]+)"/,
      /\\"memberIdentity\\":\\"([^\\]+)\\"/,
    ];

    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match && match[1]) {
        state.memberIdentity = String(match[1]).trim();
        return state.memberIdentity;
      }
    }

    return "";
  }

  function readText(value) {
    if (typeof value === "string") {
      return value;
    }
    if (value && typeof value.text === "string") {
      return value.text;
    }
    return "";
  }

  function calculateScore(headline, targetArea) {
    const headlineText = normalizeForMatch(headline);
    const targetText = normalizeForMatch(targetArea);

    if (!headlineText || !targetText) {
      return 0;
    }

    if (headlineText === targetText) {
      return 100;
    }

    const tokens = targetText.split(/[,;/|]/g).map((token) => token.trim()).filter(Boolean);
    if (tokens.length === 0) {
      return headlineText.includes(targetText) ? 100 : 0;
    }

    let maxScore = 0;
    for (const token of tokens) {
      if (headlineText.includes(token)) {
        maxScore = Math.max(maxScore, 100);
        continue;
      }

      const headlineWords = tokenizeWords(headlineText);
      const tokenWords = tokenizeWords(token);
      if (tokenWords.length === 0) {
        continue;
      }

      const overlap = tokenWords.filter((word) => headlineWords.includes(word)).length;
      if (overlap > 0) {
        const partial = Math.min(75, Math.round((overlap / tokenWords.length) * 75));
        maxScore = Math.max(maxScore, partial);
      }
    }

    return maxScore;
  }

  function scoreClass(score) {
    if (score >= 90) {
      return "lns-score-high";
    }
    if (score >= 60) {
      return "lns-score-medium";
    }
    return "lns-score-low";
  }

  function updateStatus(message, options = {}) {
    state.lastStatus = message;
    if (refs.status) {
      refs.status.textContent = message;
    }
    // Leitor de tela ouve marcos, não cada perfil: durante a
    // varredura só anuncia quando options.announce vem ligado.
    const announce = options.announce !== undefined ? options.announce : !state.loading;
    if (announce && refs.liveStatus) {
      refs.liveStatus.textContent = message;
    }
  }

  function announceProgressMilestone() {
    const should = Shared
      ? Shared.shouldAnnounceScanProgress(state.lastAnnouncedScanned, state.scanned, state.matches.length)
      : state.lastAnnouncedScanned === 0 && state.scanned > 0;
    if (should) {
      state.lastAnnouncedScanned = state.scanned;
    }
    return should;
  }

  function updateProgressStatus(message) {
    updateStatus(message, { announce: announceProgressMilestone() });
  }

  // Contadores ao vivo na hora; a lista renderiza em lotes com
  // throttle, só acrescentando linhas novas (ver renderResults).
  function publishProgress() {
    updateSummary();
    const now = Date.now();
    const due = Shared
      ? Shared.shouldRenderProgressBatch(state.lastProgressRenderAt, now, { minIntervalMs: 600 })
      : true;
    if (due) {
      state.lastProgressRenderAt = now;
      renderResults({ incremental: true });
      return;
    }
    if (!state.progressRenderTimer) {
      state.progressRenderTimer = window.setTimeout(() => {
        state.progressRenderTimer = null;
        state.lastProgressRenderAt = Date.now();
        if (state.loading) {
          renderResults({ incremental: true });
        }
      }, 650);
    }
  }

  function syncScanControls() {
    if (refs.stopButton) {
      refs.stopButton.hidden = !state.loading;
      refs.stopButton.disabled = state.stopRequested;
      refs.stopButton.textContent = state.stopRequested
        ? t("Parando...", "Stopping...")
        : t("Parar", "Stop");
    }
    if (refs.searchButton) {
      refs.searchButton.textContent = state.loading
        ? getUiLabels().searchBusy
        : getUiLabels().searchIdle;
      refs.searchButton.disabled = state.loading
        || getCurrentPageKind() === "other"
        || currentCooldownState().active;
    }
  }

  // Parar mantém tudo que já foi lido como resultado parcial válido.
  function requestStopScan() {
    if (!state.loading || state.stopRequested) {
      return;
    }
    state.stopRequested = true;
    try {
      state.scanAbortController?.abort();
    } catch (_) {
      // Consulta em voo termina sozinha; os loops checam a flag.
    }
    syncScanControls();
    updateStatus(
      t("Parando a leitura... o que já foi lido fica como resultado.", "Stopping the reading... what was already read stays as your result."),
      { announce: true }
    );
  }

  function updateProgress(pagesRead, totalPages, label = "", unitLabel = "") {
    const safePagesRead = Math.max(0, Number(pagesRead) || 0);
    const safeTotalPages = Math.max(0, Number(totalPages) || 0);
    const percent = safeTotalPages > 0
      ? Math.max(0, Math.min(100, Math.round((safePagesRead / safeTotalPages) * 100)))
      : 0;

    state.progress.pagesRead = safePagesRead;
    state.progress.totalPages = safeTotalPages;
    state.progress.percent = percent;
    state.progress.label = normalizeText(label || state.progress.label || "");

    if (refs.progressFill) {
      refs.progressFill.style.width = `${percent}%`;
    }
    if (refs.progressText) {
      const unit = unitLabel || t("Páginas lidas", "Pages read");
      const pagesText = safeTotalPages > 0
        ? `${unit}: ${safePagesRead}/${safeTotalPages}`
        : `${unit}: ${safePagesRead}`;
      const profilesText = `${t("Perfis processados", "Profiles processed")}: ${state.scanned}`;
      const labelText = state.progress.label ? ` | ${state.progress.label}` : "";
      refs.progressText.textContent = `${pagesText} | ${profilesText}${labelText}`;
    }
  }

  function getScanModeLabel() {
    if (state.sourceMode === "market") {
      return t("Modo: Mercado", "Mode: Market");
    }
    return t("Modo: Rede · leitura da página", "Mode: Network · reading the page");
  }

  function updateScanModeIndicator() {
    if (!refs.mode) {
      return;
    }
    refs.mode.textContent = getScanModeLabel();
    refs.mode.classList.toggle("is-dom", state.sourceMode !== "market");
    refs.mode.classList.toggle("is-voyager", state.sourceMode === "market");
  }

  function getCurrentPageKind() {
    const path = String(window.location.pathname || "").replace(/\/+$/, "");
    if (path === "/mynetwork/network-manager/people-follow/followers") {
      return "network";
    }
    if (path === "/search/results/people") {
      return "market";
    }
    return "other";
  }

  function syncPageContextUi() {
    const pageKind = getCurrentPageKind();
    if (refs.searchButton) {
      const blockedByPage = pageKind === "other";
      refs.searchButton.disabled = state.loading || blockedByPage || currentCooldownState().active;
    }

    if (refs.goNetworkButton) {
      refs.goNetworkButton.classList.toggle("is-active", pageKind === "network");
    }
    if (refs.goMarketButton) {
      refs.goMarketButton.classList.toggle("is-active", pageKind === "market");
    }
  }

  function lockPageScroll() {
    if (scrollLockState.locked) {
      return;
    }

    const html = document.documentElement;
    const body = document.body;
    if (!html || !body) {
      return;
    }

    const scrollbarWidth = Math.max(0, window.innerWidth - html.clientWidth);
    scrollLockState.htmlOverflow = html.style.overflow || "";
    scrollLockState.bodyOverflow = body.style.overflow || "";
    scrollLockState.htmlPaddingRight = html.style.paddingRight || "";
    scrollLockState.bodyPaddingRight = body.style.paddingRight || "";

    html.classList.add("lns-page-scroll-locked");
    body.classList.add("lns-page-scroll-locked");

    if (scrollbarWidth > 0) {
      html.style.paddingRight = `${scrollbarWidth}px`;
      body.style.paddingRight = `${scrollbarWidth}px`;
    }

    scrollLockState.locked = true;
  }

  function unlockPageScroll() {
    if (!scrollLockState.locked) {
      return;
    }

    const html = document.documentElement;
    const body = document.body;
    if (!html || !body) {
      return;
    }

    html.classList.remove("lns-page-scroll-locked");
    body.classList.remove("lns-page-scroll-locked");

    html.style.overflow = scrollLockState.htmlOverflow;
    body.style.overflow = scrollLockState.bodyOverflow;
    html.style.paddingRight = scrollLockState.htmlPaddingRight;
    body.style.paddingRight = scrollLockState.bodyPaddingRight;

    scrollLockState.locked = false;
  }

  function closeOverlay() {
    requestStopScan();
    stopHunterObserver();
    unlockPageScroll();
    refs.overlay?.remove();
  }

  function resetRefs() {
    Object.keys(refs).forEach((key) => {
      delete refs[key];
    });
  }

  function reopenOverlay() {
    stopHunterObserver();
    unlockPageScroll();
    refs.overlay?.remove();
    resetRefs();
    createOverlay();
  }

  function openNoteDialog(initialValue, options = {}) {
    return new Promise((resolve) => {
      const host = refs.overlay || document.body;
      const backdrop = document.createElement("div");
      backdrop.className = "lns-note-backdrop";
      backdrop.innerHTML = `
        <div class="lns-note-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(options.title || t("Nota para este contato", "Note for this contact"))}">
          <h3 class="lns-note-title">${escapeHtml(options.title || t("Nota para este contato", "Note for this contact"))}</h3>
          <p class="lns-note-subtitle">${escapeHtml(options.subtitle || t("Deixe vazio para remover a nota", "Leave empty to remove the note"))}</p>
          <input class="lns-note-input" type="${options.inputType === "date" ? "date" : "text"}" />
          <div class="lns-note-actions">
            <button class="lns-btn" type="button" data-note-cancel>${t("Cancelar", "Cancel")}</button>
            <button class="lns-btn lns-btn-primary" type="button" data-note-save>${t("Salvar", "Save")}</button>
          </div>
        </div>
      `;

      host.appendChild(backdrop);

      const input = backdrop.querySelector(".lns-note-input");
      const cancelButton = backdrop.querySelector("[data-note-cancel]");
      const saveButton = backdrop.querySelector("[data-note-save]");

      if (!(input instanceof HTMLInputElement) || !(cancelButton instanceof HTMLElement) || !(saveButton instanceof HTMLElement)) {
        backdrop.remove();
        resolve(null);
        return;
      }

      input.value = normalizeText(initialValue || "");

      const finish = (value) => {
        window.removeEventListener("keydown", onKeyDown, true);
        backdrop.remove();
        resolve(value);
      };

      const onKeyDown = (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          finish(null);
          return;
        }
        if (event.key === "Enter") {
          event.preventDefault();
          finish(normalizeText(input.value));
        }
      };

      backdrop.addEventListener("click", (event) => {
        if (event.target === backdrop) {
          finish(null);
        }
      });

      cancelButton.addEventListener("click", () => finish(null));
      saveButton.addEventListener("click", () => finish(normalizeText(input.value)));
      window.addEventListener("keydown", onKeyDown, true);

      requestAnimationFrame(() => {
        input.focus();
        input.select();
      });
    });
  }

  function formatDurationMs(ms) {
    if (!Number.isFinite(ms) || ms <= 0) {
      return "0s";
    }
    const seconds = Math.round(ms / 1000);
    if (seconds < 60) {
      return `${seconds}s`;
    }
    const min = Math.floor(seconds / 60);
    const sec = seconds % 60;
    return `${min}m ${sec}s`;
  }

  function getFilteredMatches() {
    let rows = state.matches;
    if (state.viewFilter === "high") {
      rows = rows.filter((item) => item.affinity >= 90);
    } else if (state.viewFilter === "medium") {
      rows = rows.filter((item) => item.affinity >= 60 && item.affinity < 90);
    }
    if (state.tagFilter && Shared?.metaHasTag) {
      rows = rows.filter((item) => Shared.metaHasTag(getMetaForRow(item), state.tagFilter));
    }
    return rows;
  }

  function getSortedMatches(items) {
    if (Shared) {
      // Durante a varredura: ordem de chegada, novos no fim, nada
      // do que já está na tela se move. No fim/parada: ordenação
      // escolhida (afinidade/nome).
      return Shared.orderMatchesForDisplay(items, {
        scanning: state.loading,
        sortBy: state.sortBy,
        sortDir: state.sortDir,
      });
    }
    const sorted = [...items];
    if (state.sortBy === "name") {
      sorted.sort((a, b) => {
        const nameA = normalizeText(a.name || "");
        const nameB = normalizeText(b.name || "");
        const cmp = nameA.localeCompare(nameB, "pt-BR", { sensitivity: "base" });
        return state.sortDir === "asc" ? cmp : -cmp;
      });
      return sorted;
    }

    sorted.sort((a, b) => {
      const diff = Number(b.affinity || 0) - Number(a.affinity || 0);
      return state.sortDir === "asc" ? -diff : diff;
    });
    return sorted;
  }

  function updateTabsUi() {
    if (!refs.tabs) {
      return;
    }
    refs.tabs.forEach((tab) => {
      const active = tab.getAttribute("data-filter") === state.viewFilter;
      tab.classList.toggle("is-active", active);
    });
  }

  function updateSortUi() {
    if (!refs.sortAffinity || !refs.sortName) {
      return;
    }
    const affinityArrow = state.sortBy === "affinity" ? (state.sortDir === "asc" ? "↑" : "↓") : "";
    const nameArrow = state.sortBy === "name" ? (state.sortDir === "asc" ? "↑" : "↓") : "";

    refs.sortAffinity.textContent = `${t("Afinidade", "Affinity")} ${affinityArrow}`.trim();
    refs.sortName.textContent = `${t("Nome", "Name")} ${nameArrow}`.trim();
    refs.sortAffinity.classList.toggle("is-active", state.sortBy === "affinity");
    refs.sortName.classList.toggle("is-active", state.sortBy === "name");
  }

  function hasMixedStylizedScripts(name) {
    const text = normalizeText(name);
    if (!text) {
      return false;
    }
    const hasLatin = /[A-Za-z]/.test(text);
    const hasCyrillic = /[\u0400-\u04FF]/.test(text);
    const hasGreek = /[\u0370-\u03FF]/.test(text);
    return hasLatin && (hasCyrillic || hasGreek);
  }

  function isOpaqueDisplayToken(name) {
    const normalized = normalizePublicIdentifier(name);
    if (!normalized) {
      return false;
    }
    if (isOpaquePublicIdentifier(normalized)) {
      return true;
    }
    if (/\s/.test(String(name || ""))) {
      return false;
    }
    // Long single-token ids (internal/opaque) should not be used as display names.
    return normalized.length >= 22 && /[0-9]/.test(normalized);
  }

  function getNameFromProfileUrl(profileUrl) {
    const direct = getDirectLinkedinProfileUrl(profileUrl);
    if (!direct) {
      return "";
    }
    try {
      const parsed = new URL(direct);
      const match = parsed.pathname.match(/^\/in\/([^/]+)/i);
      const slug = normalizePublicIdentifier(match?.[1] || "");
      if (!isLikelyPublicIdentifier(slug)) {
        return "";
      }
      return formatIdentifierAsName(slug);
    } catch (_) {
      return "";
    }
  }

  function extractNameFromResolvedUrl(resolvedUrl) {
    const direct = getDirectLinkedinProfileUrl(resolvedUrl);
    if (!direct) {
      return "";
    }
    try {
      const parsed = new URL(direct);
      const slug = normalizePublicIdentifier((parsed.pathname.match(/^\/in\/([^/]+)/i) || [])[1] || "");
      if (!slug || isOpaquePublicIdentifier(slug)) {
        return "";
      }
      const slugName = formatIdentifierAsName(slug);
      return isLikelyPersonName(slugName) ? slugName : "";
    } catch (_) {
      return "";
    }
  }

  function decodeHtmlEntities(value) {
    const text = String(value || "");
    if (!text) {
      return "";
    }
    return text
      .replace(/&amp;/gi, "&")
      .replace(/&quot;/gi, "\"")
      .replace(/&#39;/gi, "'")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">");
  }

  function stripHtmlTags(value) {
    return String(value || "").replace(/<[^>]+>/g, " ");
  }

  function extractCanonicalProfileUrlFromHtml(html) {
    const text = String(html || "");
    if (!text) {
      return "";
    }
    try {
      const doc = new DOMParser().parseFromString(text, "text/html");
      const domHref = normalizeText(doc.querySelector("link[rel='canonical']")?.getAttribute("href") || "");
      const domUrl = getDirectLinkedinProfileUrl(decodeHtmlEntities(domHref));
      if (domUrl) {
        return domUrl;
      }
    } catch (_) {
      // ignore parser failures and fallback to regex
    }

    const linkTagMatch = text.match(/<link[^>]*rel=["']canonical["'][^>]*>/i);
    if (!linkTagMatch) {
      return "";
    }
    const tag = linkTagMatch[0];
    const hrefMatch = tag.match(/href=["']([^"']+)["']/i);
    const href = decodeHtmlEntities(normalizeText(hrefMatch?.[1] || ""));
    return getDirectLinkedinProfileUrl(href);
  }

  function extractPublicIdentifierFromHtml(html) {
    const text = String(html || "");
    if (!text) {
      return "";
    }

    const canonicalUrl = extractCanonicalProfileUrlFromHtml(text);
    const fromCanonical = normalizePublicIdentifier(
      (new URL(canonicalUrl || "https://www.linkedin.com").pathname.match(/^\/in\/([^/]+)/i) || [])[1] || ""
    );
    if (isLikelyPublicIdentifier(fromCanonical)) {
      return fromCanonical;
    }

    const patterns = [
      /"publicIdentifier":"([^"]+)"/g,
      /\\"publicIdentifier\\":\\"([^\\"]+)\\"/g,
      /publicIdentifier=([A-Za-z0-9._-]+)/g,
    ];
    for (const regex of patterns) {
      let match = null;
      while ((match = regex.exec(text)) !== null) {
        const candidate = normalizePublicIdentifier(match[1] || "");
        if (isLikelyPublicIdentifier(candidate)) {
          return candidate;
        }
      }
    }
    return "";
  }

  function getDisplayNameForQueue(row) {
    const rowKey = buildProfileKey(row);
    const cached = normalizeText(state.queueNameCache[rowKey] || "");
    if (cached) {
      return cached;
    }
    const retryAt = Number(state.queueNameRetryAt[rowKey] || 0);
    const now = Date.now();
    if (retryAt > now) {
      const rawRetry = normalizeText(row?.name || "");
      const slugRetry = getNameFromProfileUrl(row?.profileUrl || "");
      if (rawRetry && !hasMixedStylizedScripts(rawRetry) && !isOpaqueDisplayToken(rawRetry)) {
        return rawRetry;
      }
      if (slugRetry) {
        return slugRetry;
      }
      return t("Contato sem nome", "Unnamed contact");
    }
    if (state.queueNamePending[rowKey]) {
      const startedAt = Number(state.queueNamePendingSince[rowKey] || 0);
      const age = startedAt > 0 ? (Date.now() - startedAt) : 0;
      if (age <= 5000) {
        return t("Resolvendo nome...", "Resolving name...");
      }
      delete state.queueNamePending[rowKey];
      delete state.queueNamePendingSince[rowKey];
    }
    const raw = normalizeText(row?.name || "");
    const slugName = getNameFromProfileUrl(row?.profileUrl || "");
    if (raw && !hasMixedStylizedScripts(raw) && !isOpaqueDisplayToken(raw)) {
      return raw;
    }
    if (slugName) {
      return slugName;
    }
    if (raw && !isOpaqueDisplayToken(raw)) {
      return raw;
    }
    return t("Contato sem nome", "Unnamed contact");
  }

  function getDisplayNameForRow(row) {
    const rowKey = buildProfileKey(row);
    const cached = normalizeText(state.queueNameCache[rowKey] || "");
    if (cached) {
      return cached;
    }
    const retryAt = Number(state.queueNameRetryAt[rowKey] || 0);
    const now = Date.now();
    if (retryAt > now) {
      const rawRetry = normalizeText(row?.name || "");
      if (rawRetry && !(Shared && Shared.isPresenceStatusText(rawRetry)) && !hasMixedStylizedScripts(rawRetry) && !isOpaqueDisplayToken(rawRetry)) {
        return rawRetry;
      }
      const fromSlugRetry = getNameFromProfileUrl(row?.profileUrl || "");
      if (fromSlugRetry) {
        return fromSlugRetry;
      }
      return t("Contato sem nome", "Unnamed contact");
    }
    if (state.queueNamePending[rowKey]) {
      const startedAt = Number(state.queueNamePendingSince[rowKey] || 0);
      const age = startedAt > 0 ? (Date.now() - startedAt) : 0;
      if (age <= 5000) {
        return t("Resolvendo nome...", "Resolving name...");
      }
      delete state.queueNamePending[rowKey];
      delete state.queueNamePendingSince[rowKey];
    }
    const raw = normalizeText(row?.name || "");
    if (raw && Shared && (Shared.isPresenceStatusText(raw) || Shared.isSlugLikeName(raw, row?.publicIdentifier || row?.sourceIdentifier || ""))) {
      return Shared.pickDisplayName([], row?.publicIdentifier || row?.sourceIdentifier || raw);
    }
    if (raw && !hasMixedStylizedScripts(raw) && !isOpaqueDisplayToken(raw)) {
      return raw;
    }
    const fromSlug = getNameFromProfileUrl(row?.profileUrl || "");
    if (fromSlug) {
      return fromSlug;
    }
    if (raw && !isOpaqueDisplayToken(raw)) {
      return raw;
    }
    return t("Contato sem nome", "Unnamed contact");
  }

  function isUnknownQueueName(name) {
    const normalized = normalizeForMatch(name);
    return normalized === normalizeForMatch(t("Contato sem nome", "Unnamed contact"));
  }

  function buildNameEnrichCandidates(rows) {
    if (!Array.isArray(rows) || rows.length === 0) {
      return [];
    }
    return rows
      .map((row) => ({
        key: buildProfileKey(row),
        profileUrl: getSafeProfilePath(row),
        name: getDisplayNameForRow(row),
      }))
      .filter((item) => normalizeIdentifier(item.key))
      .filter((item) => isUnknownQueueName(item.name))
      .filter((item) => {
        const retryAt = Number(state.queueNameRetryAt[normalizeIdentifier(item.key)] || 0);
        return retryAt <= Date.now();
      })
      .filter((item) => normalizeText(item.profileUrl || "").includes("/in/"));
  }

  function extractNameFromProfileHtml(html) {
    const text = String(html || "");
    if (!text) {
      return "";
    }

    const fromPublicId = formatIdentifierAsName(extractPublicIdentifierFromHtml(text));
    if (isLikelyPersonName(fromPublicId)) {
      return fromPublicId;
    }

    const firstNameMatch = text.match(/"firstName":"([^"]+)"/);
    const lastNameMatch = text.match(/"lastName":"([^"]+)"/);
    const firstName = normalizeText(decodeUriComponentSafe(firstNameMatch?.[1] || ""));
    const lastName = normalizeText(decodeUriComponentSafe(lastNameMatch?.[1] || ""));
    const fullName = normalizeText(`${firstName} ${lastName}`);
    if (isLikelyPersonName(fullName) && !hasMixedStylizedScripts(fullName) && !isOpaqueDisplayToken(fullName)) {
      return fullName;
    }

    const ogTitleMatch = text.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
    const ogTitle = normalizeText(ogTitleMatch?.[1] || "");
    if (ogTitle) {
      const clean = normalizeText(ogTitle.replace(/\s*\|\s*LinkedIn.*$/i, ""));
      if (isLikelyPersonName(clean) && !hasMixedStylizedScripts(clean) && !isOpaqueDisplayToken(clean)) {
        return clean;
      }
    }

    const titleMatch = text.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = normalizeText(titleMatch?.[1] || "");
    if (!title) {
      return "";
    }
    const cleanTitle = normalizeText(title.replace(/\s*\|\s*LinkedIn.*$/i, "").replace(/\s*-\s*LinkedIn.*$/i, ""));
    if (isLikelyPersonName(cleanTitle) && !hasMixedStylizedScripts(cleanTitle) && !isOpaqueDisplayToken(cleanTitle)) {
      return cleanTitle;
    }

    const headingMatch = text.match(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/i);
    const headingText = normalizeText(decodeHtmlEntities(stripHtmlTags(headingMatch?.[1] || "")));
    if (isLikelyPersonName(headingText) && !isOpaqueDisplayToken(headingText)) {
      return headingText;
    }
    return "";
  }

  async function enrichQueueNamesIfNeeded(queue) {
    if (state.queueNameEnriching) {
      return false;
    }

    const unknownItems = queue
      .filter((item) => isUnknownQueueName(item.name))
      .filter((item) => normalizeText(item.profileUrl || "").includes("/in/"))
      .slice(0, 2);

    if (unknownItems.length === 0) {
      return false;
    }

    state.queueNameEnriching = true;
    let changed = false;
    let stateUpdated = false;
    try {
      for (const item of unknownItems) {
        const key = normalizeIdentifier(item.key || "");
        if (!key) {
          continue;
        }
        if (normalizeText(state.queueNameCache[key] || "")) {
          continue;
        }
        const retryAt = Number(state.queueNameRetryAt[key] || 0);
        if (retryAt > Date.now()) {
          continue;
        }
        const url = normalizeText(item.profileUrl || "");
        if (!url) {
          continue;
        }

        state.queueNamePending[key] = true;
        state.queueNamePendingSince[key] = Date.now();
        stateUpdated = true;

        try {
          await throttleRequest();
          const controller = new AbortController();
          const timeoutId = window.setTimeout(() => controller.abort(), 4500);
          const response = await fetch(url, {
            method: "GET",
            credentials: "include",
            headers: {
              accept: "text/html,application/xhtml+xml",
            },
            signal: controller.signal,
          });
          window.clearTimeout(timeoutId);
          if (!response.ok) {
            delete state.queueNamePending[key];
            delete state.queueNamePendingSince[key];
            state.queueNameRetryAt[key] = Date.now() + 90_000;
            stateUpdated = true;
            continue;
          }
          const resolvedFromUrl = extractNameFromResolvedUrl(response.url || "");
          if (resolvedFromUrl) {
            state.queueNameCache[key] = resolvedFromUrl;
            delete state.queueNamePending[key];
            delete state.queueNamePendingSince[key];
            delete state.queueNameRetryAt[key];
            changed = true;
            stateUpdated = true;
            continue;
          }
          const html = await response.text();
          const realName = extractNameFromProfileHtml(html);
          if (!realName) {
            delete state.queueNamePending[key];
            delete state.queueNamePendingSince[key];
            state.queueNameRetryAt[key] = Date.now() + 90_000;
            stateUpdated = true;
            continue;
          }
          state.queueNameCache[key] = realName;
          delete state.queueNamePending[key];
          delete state.queueNamePendingSince[key];
          delete state.queueNameRetryAt[key];
          changed = true;
          stateUpdated = true;
        } catch (_) {
          delete state.queueNamePending[key];
          delete state.queueNamePendingSince[key];
          state.queueNameRetryAt[key] = Date.now() + 90_000;
          stateUpdated = true;
          // ignore single failure and keep flow
        }
      }
    } finally {
      state.queueNameEnriching = false;
      if (stateUpdated || changed) {
        renderActionQueue();
      }
    }
    return changed || stateUpdated;
  }

  async function enrichVisibleNamesIfNeeded(rows) {
    if (state.queueNameEnriching) {
      return;
    }
    const candidates = buildNameEnrichCandidates(rows).slice(0, 2);
    if (candidates.length === 0) {
      return;
    }

    const queueLike = candidates.map((item) => ({
      key: item.key,
      profileUrl: item.profileUrl,
      name: item.name,
    }));
    const changed = await enrichQueueNamesIfNeeded(queueLike);
    if (changed) {
      renderResults();
    }
  }

  function buildActionQueue() {
    const entries = [];
    const seen = new Set();
    for (const row of state.matches) {
      const meta = getMetaForRow(row);
      seen.add(meta.key);
      entries.push({
        ...meta,
        name: getDisplayNameForQueue(row),
        profileUrl: getSafeProfilePath(row),
        affinity: row.affinity,
      });
    }
    // Contatos importados/organizados fora da varredura atual também
    // entram na fila se tiverem lembrete ou follow-up pendente.
    for (const [key, rawMeta] of Object.entries(state.contactMeta || {})) {
      if (seen.has(key)) continue;
      const meta = Shared?.normalizeContactMeta ? Shared.normalizeContactMeta(rawMeta) : rawMeta;
      entries.push({ ...meta, key, affinity: 0 });
    }
    const items = Shared?.buildActionQueueItems
      ? Shared.buildActionQueueItems(entries, todayIsoLocal(), 12)
      : [];
    return items.map((item) => ({
      ...item,
      label: item.reason === "reminder-overdue"
        ? formatReminderLabel(item.reminder)
        : item.reason === "reminder-today"
          ? t("Follow-up de hoje", "Follow-up due today")
          : item.reason === "followup"
            ? (item.note ? t("Executar follow-up", "Execute follow-up") : t("Follow-up sem nota", "Follow-up without note"))
            : item.reason === "next-step"
              ? t("Registrar próximo passo", "Register next step")
              : t("Primeiro contato", "First outreach"),
    }));
  }

  function renderActionQueue() {
    if (!refs.actionQueueList) {
      return;
    }
    state.actionQueue = buildActionQueue();
    if (refs.actionQueueCount) {
      refs.actionQueueCount.textContent = String(state.actionQueue.length);
    }

    if (state.actionQueue.length === 0) {
      refs.actionQueueList.innerHTML = `<div class="lns-action-empty">${t("Sem ações pendentes hoje.", "No pending actions for today.")}</div>`;
      return;
    }

    refs.actionQueueList.innerHTML = state.actionQueue.map((item) => `
      <button class="lns-action-item" type="button" data-open-action="${escapeHtml(item.profileUrl || "")}">
        <span class="lns-action-name">${escapeHtml(item.name || t("Contato", "Contact"))}</span>
        <span class="lns-action-label">${escapeHtml(item.label)}</span>
      </button>
    `).join("");

    enrichQueueNamesIfNeeded(state.actionQueue).catch(() => {});
  }

  function updateSessionDashboard() {
    if (!refs.sessionNew) {
      return;
    }
    refs.sessionNew.textContent = String(state.sessionStats.newLeads);
    refs.sessionRepeated.textContent = String(state.sessionStats.repeatedLeads);
    refs.sessionAvg.textContent = formatDurationMs(state.runStats.avgMs || 0);
    refs.sessionRate.textContent = `${state.runStats.rate || 0}%`;
  }

  function updateSummary() {
    if (!refs.summaryMatches) {
      return;
    }
    const total = state.matches.length;
    const filtered = getFilteredMatches().length;
    const rate = state.scanned > 0 ? Math.round((total / state.scanned) * 100) : 0;
    const elapsed = formatDurationMs((state.scanEndedAt || Date.now()) - (state.scanStartedAt || Date.now()));

    refs.summaryMatches.textContent = String(total);
    refs.summaryScanned.textContent = String(state.scanned);
    refs.summaryRate.textContent = `${rate}%`;
    refs.summaryTime.textContent = elapsed;
    refs.summaryFiltered.textContent = String(filtered);
    updateSessionDashboard();
    renderActionQueue();
    updateTabsUi();
    updateSortUi();
  }

  function toCsvValue(value) {
    const text = String(value ?? "");
    return `"${text.replaceAll('"', '""')}"`;
  }

  function downloadTextFile(filename, text, mimeType) {
    const blob = new Blob([text], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  function exportVisibleCsv(rowsInput) {
    const rows = Array.isArray(rowsInput) ? rowsInput : getVisibleRows();
    const header = ["name", "headline", "affinity", "source", "status", "note", "tags", "reminder", "connectedOn", "profileUrl"];
    const lines = [header.map(toCsvValue).join(",")];

    rows.forEach((row) => {
      const meta = getMetaForRow(row);
      lines.push([
        toCsvValue(row.name),
        toCsvValue(row.headline),
        toCsvValue(row.affinity),
        toCsvValue(row.source || "Rede"),
        toCsvValue(meta.status),
        toCsvValue(meta.note),
        toCsvValue((meta.tags || []).join("; ")),
        toCsvValue(meta.reminder || ""),
        toCsvValue(meta.connectedOn || ""),
        toCsvValue(getSafeProfilePath(row)),
      ].join(","));
    });

    const stamp = new Date().toISOString().replaceAll(":", "-");
    downloadTextFile(`linkedin-networking-${stamp}.csv`, lines.join("\n"), "text/csv;charset=utf-8");
  }

  function exportVisibleJson(rowsInput) {
    const rows = (Array.isArray(rowsInput) ? rowsInput : getVisibleRows()).map((row) => {
      const meta = getMetaForRow(row);
      return {
        name: row.name,
        headline: row.headline,
        affinity: row.affinity,
        source: row.source || "Rede",
        status: meta.status,
        note: meta.note,
        tags: meta.tags || [],
        reminder: meta.reminder || "",
        connectedOn: meta.connectedOn || "",
        profileUrl: getSafeProfilePath(row),
        publicIdentifier: row.publicIdentifier || "",
      };
    });

    const stamp = new Date().toISOString().replaceAll(":", "-");
    downloadTextFile(
      `linkedin-networking-${stamp}.json`,
      JSON.stringify(rows, null, 2),
      "application/json;charset=utf-8"
    );
  }

  function getConnectionNodes(data) {
    const included = Array.isArray(data?.included) ? data.included : [];

    return included.filter((item) => {
      const type = String(item?.$type ?? "");
      return type.includes("identity.profile.Profile") || type.includes("identity.shared.MiniProfile");
    });
  }

  function buildConnectionEndpointList(start, count) {
    const dashBase = "https://www.linkedin.com/voyager/api/relationships/dash/connections";

    const endpoints = [
      { key: "dash-basic", url: `${dashBase}?count=${count}&start=${start}` },
      { key: "dash-viewer", url: `${dashBase}?q=viewer&count=${count}&start=${start}` },
    ];

    const memberIdentity = getMemberIdentity();
    if (memberIdentity) {
      endpoints.push({
        key: "dash-member-identity",
        url: `${dashBase}?q=memberIdentity&memberIdentity=${encodeURIComponent(memberIdentity)}&count=${count}&start=${start}`,
      });
    }

    return endpoints;
  }

  function extractAvatarFromVoyagerNode(node) {
    if (!node || typeof node !== "object") {
      return "";
    }
    const candidates = [];
    const vector = node.profilePicture?.displayImageReference?.vectorImage
      || node.picture?.displayImageReference?.vectorImage
      || node.profilePicture?.vectorImage
      || null;
    const rootUrl = readText(vector?.rootUrl);
    const artifacts = Array.isArray(vector?.artifacts) ? vector.artifacts : [];
    artifacts.forEach((artifact) => {
      const segment = readText(artifact?.fileIdentifyingUrlPathSegment);
      if (rootUrl && segment) {
        candidates.push(`${rootUrl}${segment}`);
      }
    });
    try {
      const serialized = JSON.stringify(node).replace(/\\\//g, "/");
      const direct = serialized.match(/https:\/\/[^"'\\\s]*licdn\.com\/[^"'\\\s]*/g) || [];
      candidates.push(...direct);
    } catch (_) {
      // nó não serializável: sem foto, inicial assume
    }
    return Shared ? Shared.pickAvatarUrl(candidates) : "";
  }

  function buildProfileRecord(node, targetArea) {
    const firstName = readText(node?.firstName);
    const lastName = readText(node?.lastName);
    const candidateIdentifierEarly = normalizePublicIdentifier(readText(node?.publicIdentifier));
    const fullName = Shared
      ? Shared.pickDisplayName([normalizeText(`${firstName} ${lastName}`)], candidateIdentifierEarly)
      : (normalizeText(`${firstName} ${lastName}`) || "Sem nome");
    const headline = readText(node?.headline);
    const candidateIdentifier = normalizePublicIdentifier(readText(node?.publicIdentifier));
    const publicIdentifier = isLikelyPublicIdentifier(candidateIdentifier) ? candidateIdentifier : "";
    const affinity = calculateScore(headline, targetArea);

    return {
      name: fullName,
      headline: normalizeText(headline) || "Sem headline",
      publicIdentifier,
      sourceIdentifier: candidateIdentifier,
      profileUrl: publicIdentifier ? `https://www.linkedin.com/in/${encodeURIComponent(publicIdentifier)}/` : "",
      avatarUrl: extractAvatarFromVoyagerNode(node),
      source: "Rede",
      affinity,
    };
  }

  function mergeSourceLabel(current, next) {
    const raw = [current, next]
      .map((value) => normalizeText(value))
      .filter(Boolean)
      .join("|");
    const hasNetwork = /rede/i.test(raw);
    const hasMarket = /mercado/i.test(raw);
    if (hasNetwork && hasMarket) {
      return "Ambos";
    }
    if (hasMarket) {
      return "Mercado";
    }
    return "Rede";
  }

  function upsertMatchRow(row) {
    if (isOwnerKeyOrRow(row)) {
      return;
    }
    const key = normalizeIdentifier(row.publicIdentifier || row.sourceIdentifier || row.profileUrl || row.name);
    if (!key) {
      return;
    }
    const current = state.matchIndex.get(key);
    if (!current) {
      if (state.sessionStats.seenKeys.has(key)) {
        state.runStats.repeatedLeads += 1;
      } else {
        state.runStats.newLeads += 1;
        state.sessionStats.seenKeys.add(key);
      }
      state.arrivalSeq += 1;
      state.matchIndex.set(key, { ...row, _seq: state.arrivalSeq });
      return;
    }

    const preferred = row.affinity >= current.affinity ? row : current;
    const merged = {
      ...current,
      ...preferred,
      _seq: Number(current._seq) || 0,
      source: mergeSourceLabel(current.source, row.source),
      degree: normalizeText(current.degree || row.degree || ""),
      affinity: Math.max(Number(current.affinity || 0), Number(row.affinity || 0)),
      name: Shared
        ? Shared.pickDisplayName([preferred.name, current.name, row.name], preferred.publicIdentifier || current.publicIdentifier || row.publicIdentifier || preferred.sourceIdentifier || "")
        : normalizeText(preferred.name || current.name || row.name || ""),
      headline: normalizeText(preferred.headline || current.headline || row.headline || ""),
      publicIdentifier: normalizeText(preferred.publicIdentifier || current.publicIdentifier || row.publicIdentifier || ""),
      sourceIdentifier: normalizeText(preferred.sourceIdentifier || current.sourceIdentifier || row.sourceIdentifier || ""),
      profileUrl: normalizeText(preferred.profileUrl || current.profileUrl || row.profileUrl || ""),
      avatarUrl: Shared
        ? Shared.pickAvatarUrl([preferred.avatarUrl, current.avatarUrl, row.avatarUrl])
        : normalizeText(preferred.avatarUrl || current.avatarUrl || row.avatarUrl || ""),
    };
    state.matchIndex.set(key, merged);
  }

  function processNetworkingData(data) {
    const profiles = getConnectionNodes(data);
    const records = profiles.map((profile) => buildProfileRecord(profile, state.targetArea));
    noteScannedProfiles(records.map((record) => (
      record.publicIdentifier || record.sourceIdentifier || record.name
    )));
    records
      .filter((profile) => profile.affinity > 0)
      .forEach(upsertMatchRow);
    state.matches = [...state.matchIndex.values()];
    return profiles.length;
  }

  /**
   * Consulta direta interna (acelerador opcional, nunca caminho
   * principal): UMA tentativa por página, sem repetir variantes.
   * Nunca lança erro para o usuário: devolve { ok:false, status } e
   * quem chama segue com a leitura da página. 401/403/429 param as
   * consultas diretas na sessão inteira.
   */
  async function fetchLinkedinNetworking(start = 0, count = 50) {
    if (state.voyagerBlocked) {
      return { ok: false, status: 0, skipped: true };
    }
    const csrfToken = getCsrfToken();
    if (!csrfToken) {
      recordLastError("direct-lookup: sem confirmacao de login na pagina");
      return { ok: false, status: 0 };
    }

    const endpoints = buildConnectionEndpointList(start, count);
    const preferred = state.connectionStrategyKey
      ? endpoints.find((entry) => entry.key === state.connectionStrategyKey)
      : null;
    // Variante mais específica primeiro quando ela existe; uma só.
    const endpoint = preferred
      || endpoints.find((entry) => entry.key === "dash-member-identity")
      || endpoints[0];

    let response = null;
    try {
      await throttleRequest();
      response = await fetch(endpoint.url, {
        method: "GET",
        credentials: "include",
        signal: state.scanAbortController?.signal,
        headers: {
          "csrf-token": csrfToken,
          "x-restli-protocol-version": "2.0.0",
          accept: "application/vnd.linkedin.normalized+json+2.1",
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      recordLastError(`direct-lookup ${endpoint.key} start=${start}: rede ${message}`);
      return { ok: false, status: 0 };
    }

    if (response.ok) {
      let data = null;
      try {
        data = await response.json();
      } catch (_) {
        recordLastError(`direct-lookup ${endpoint.key} start=${start}: resposta ilegivel`);
        return { ok: false, status: response.status };
      }
      state.connectionStrategyKey = endpoint.key;
      return { ok: true, status: response.status, data };
    }

    let detail = "";
    try {
      detail = (await response.text()).slice(0, 180);
    } catch (_) {
      detail = "";
    }
    recordLastError(
      `direct-lookup ${endpoint.key} start=${start} count=${count}: HTTP ${response.status}${detail ? ` ${detail}` : ""}`
    );
    const decision = Shared
      ? Shared.decideDirectLookupFailure(response.status)
      : { stopDirectLookupForSession: [401, 403, 429].includes(response.status) };
    if (decision.stopDirectLookupForSession) {
      state.voyagerBlocked = true;
      if (response.status === 429 || response.status === 403) {
        state.limitSignal = true;
      }
    }
    return { ok: false, status: response.status };
  }

  /**
   * Complemento opcional: só quando a leitura da página rendeu pouco.
   * Pagina com jitter e teto, deduplica com o que a página já deu e
   * para em silêncio na primeira falha. Falha aqui nunca vira banner
   * nem status de erro: a varredura conclui com a leitura da página.
   */
  async function tryDirectLookupComplement() {
    const pageSeen = state.scannedProfileKeys.size;
    const shouldTry = Shared
      ? Shared.shouldTryDirectLookupComplement(pageSeen, DIRECT_LOOKUP_COMPLEMENT_THRESHOLD)
      : pageSeen < DIRECT_LOOKUP_COMPLEMENT_THRESHOLD;
    if (!shouldTry || state.voyagerBlocked) {
      return;
    }
    const pageSize = 50;
    const maxPages = Math.ceil(MAX_NETWORK_PROFILES / pageSize);
    for (let page = 0; page < maxPages; page += 1) {
      if (state.stopRequested) {
        break;
      }
      if (state.scannedProfileKeys.size >= MAX_NETWORK_PROFILES) {
        state.truncationNotice = t(
          `Li os primeiros ${MAX_NETWORK_PROFILES} perfis e parei por segurança. Se sua rede é maior, parte dela ficou de fora desta varredura.`,
          `I read the first ${MAX_NETWORK_PROFILES} profiles and stopped for safety. If your network is larger, part of it was left out of this scan.`
        );
        break;
      }
      const result = await fetchLinkedinNetworking(page * pageSize, pageSize);
      if (!result.ok) {
        break;
      }
      state.directLookupUsed = true;
      const fetchedCount = processNetworkingData(result.data);
      if (fetchedCount === 0 && page === 0) {
        recordLastError("direct-lookup: resposta sem perfis reconhecidos");
      }
      publishProgress();
      updateProgress(
        Math.min(state.scanned, MAX_NETWORK_PROFILES),
        MAX_NETWORK_PROFILES,
        t("Completando a leitura", "Completing the reading"),
        t("Perfis lidos", "Profiles read")
      );
      updateProgressStatus(
        `${t("Lendo perfis", "Reading profiles")}... ${state.scanned} ${t("escaneados", "scanned")}, ${matchesLabel(state.matches.length)} ${t("até agora", "so far")}.`
      );
      if (fetchedCount < pageSize) {
        break;
      }
      await jitterSleep(1200, 1000);
    }
  }

  // Painel pode abrir antes de a lista renderizar (injeção precoce):
  // espera limitada pelos primeiros cards, sem travar se não vierem.
  async function waitForProfileCards(timeoutMs = 9000) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
      if (state.stopRequested) {
        return false;
      }
      if (countDomProfileIdentifiers() > 0) {
        return true;
      }
      await sleep(400);
    }
    return countDomProfileIdentifiers() > 0;
  }

  async function runNetworkScanner() {
    // Painel já está aberto; a página pode ainda estar carregando.
    // Os primeiros perfis são os cards já na tela, antes de rolar.
    updateProgressStatus(
      countDomProfileIdentifiers() > 0
        ? `${t("Lendo perfis", "Reading profiles")}... ${t("resultados aparecem conforme leio", "results appear as I read")}.`
        : t("Carregando a página e lendo perfis... resultados aparecem conforme leio.", "Loading the page and reading profiles... results appear as I read.")
    );
    updateScanModeIndicator();
    await waitForProfileCards();
    // Caminho principal: leitura da página, com rolagem educada.
    const domResult = await runDomScanner("Rede");
    // Acelerador opcional, só se a página rendeu pouco. Invisível.
    if (!state.stopRequested) {
      await tryDirectLookupComplement();
    }
    if (state.scanned === 0 && !state.stopRequested) {
      throw new Error(t(
        "Não consegui ler perfis nesta página. Recarregue o LinkedIn, confira se a lista de seguidores/conexões carregou e tente de novo; se continuar, use o botão de diagnóstico nas Ações rápidas.",
        "I could not read any profiles on this page. Reload LinkedIn, check the followers/connections list loaded, and try again; if it keeps happening, use the diagnostics button in Quick actions."
      ));
    }
    return domResult;
  }

  function extractConnectionDegreeFromCard(card) {
    if (!card) {
      return "";
    }
    const selectors = [
      ".dist-value",
      ".entity-result__badge-text",
      ".presence-entity__badge",
      ".search-result__social-proof",
    ];
    for (const selector of selectors) {
      const text = normalizeText(card.querySelector(selector)?.textContent || "");
      if (!text) {
        continue;
      }
      if (/(1|2|3)(?:st|nd|rd|º|o)|out of network|fora da rede/i.test(text)) {
        return text;
      }
    }
    return "";
  }

  function collectProfilesFromRoot(root, options = {}) {
    const source = normalizeText(options.source || "Rede");
    const excludeOverlay = options.excludeOverlay !== false;
    const trackSeen = options.trackSeen instanceof Set ? options.trackSeen : null;
    const anchors = [...root.querySelectorAll('a[href*="/in/"]')]
      .filter((anchor) => (!excludeOverlay || !anchor.closest("#lns-overlay")) && !isInPageChrome(anchor));
    const results = [];
    const seen = new Set();

    for (const anchor of anchors) {
      const identifier = extractIdentifierFromHref(anchor.getAttribute("href") || anchor.href || "");
      if (!identifier || seen.has(identifier)) {
        continue;
      }
      // Já lido nesta varredura: não reextrai o card inteiro a cada
      // passe (a lista virtualizada repete a janela renderizada).
      if (trackSeen && trackSeen.has(normalizeIdentifier(identifier))) {
        continue;
      }

      let card = anchor.closest(
        [
          "li.mn-connection-card",
          "li.reusable-search__result-container",
          "div.entity-result",
          "li.discover-person-card",
          "div.mn-pymk-list__card-container",
          "li.search-result",
          "article",
        ].join(",")
      );

      if (!card) {
        let current = anchor.parentElement;
        let hops = 0;
        while (current && hops < 7) {
          if (current.matches("li, article, div")) {
            const text = normalizeText(current.textContent || "");
            if (text.length >= 40) {
              card = current;
              break;
            }
          }
          current = current.parentElement;
          hops += 1;
        }
      }

      if (!card) {
        continue;
      }

      const profileAnchor = getBestProfileAnchor(card, anchor);
      const canonicalCard = profileAnchor?.closest(
        [
          "li.reusable-search__result-container",
          "div.entity-result",
          "li.search-result",
          "article",
          "li.mn-connection-card",
          "li.discover-person-card",
        ].join(",")
      ) || card;
      const rawName = extractNameFromCard(canonicalCard, profileAnchor, identifier);
      const provisionalName = resolveSafeDisplayName(rawName, "", identifier);
      const headlineFromSelectors = extractHeadlineFromCard(canonicalCard, profileAnchor);
      const headlineFromText = extractHeadlineFromCardText(canonicalCard, provisionalName);
      const headline = normalizeText(headlineFromSelectors) === "Sem headline"
        ? (headlineFromText || "Sem headline")
        : headlineFromSelectors;
      const avatarUrl = extractAvatarFromCard(canonicalCard, profileAnchor);
      const degree = extractConnectionDegreeFromCard(canonicalCard);
      const baseAffinity = calculateScore(headline, state.targetArea);
      const fullCardText = source === "Mercado"
        ? normalizeText((canonicalCard?.textContent || "").replace(/\s+/g, " ").slice(0, 420))
        : "";
      const fallbackAffinity = source === "Mercado" ? calculateScore(fullCardText, state.targetArea) : 0;
      const affinity = Math.max(baseAffinity, fallbackAffinity);
      if (trackSeen) {
        trackSeen.add(normalizeIdentifier(identifier));
      }
      if (affinity <= 0) {
        continue;
      }

      const anchorHref = profileAnchor?.getAttribute("href") || profileAnchor?.href || "";
      const directProfileUrl = getBestProfileUrlFromCard(canonicalCard, profileAnchor)
        || getDirectLinkedinProfileUrl(anchorHref);
      const normalizedProfileUrl = normalizeProfileUrl(anchorHref);
      const candidateIdentifier = extractPublicIdentifierFromUrl(directProfileUrl || normalizedProfileUrl || anchorHref);
      const fallbackIdentifier = normalizePublicIdentifier(identifier);
      const publicIdentifier = isLikelyPublicIdentifier(candidateIdentifier)
        ? candidateIdentifier
        : (isLikelyPublicIdentifier(fallbackIdentifier) ? fallbackIdentifier : "");
      const name = resolveSafeDisplayName(provisionalName, publicIdentifier, identifier);
      const fallbackKeywords = normalizeSearchKeywords(name || fallbackIdentifier || "LinkedIn");
      const profileUrl = directProfileUrl || (publicIdentifier
        ? (normalizedProfileUrl || `https://www.linkedin.com/in/${encodeURIComponent(publicIdentifier)}/`)
        : `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(fallbackKeywords)}`);

      seen.add(identifier);
      results.push({
        name,
        headline,
        publicIdentifier,
        sourceIdentifier: identifier,
        profileUrl,
        avatarUrl,
        degree,
        source,
        affinity,
      });
    }

    return results;
  }

  function buildMarketSearchUrl(query, page = 1) {
    const url = new URL("https://www.linkedin.com/search/results/people/");
    url.searchParams.set("origin", "FACETED_SEARCH");
    url.searchParams.set("network", JSON.stringify(["S", "O"]));
    url.searchParams.set("page", String(page));
    // So a parte positiva vai para o LinkedIn; exclusoes (-termo) sao locais.
    const marketQuery = Shared
      ? Shared.buildMarketQuery(query)
      : { keywords: normalizeText(query), title: normalizeText(query) };
    if (marketQuery.keywords) {
      url.searchParams.set("keywords", marketQuery.keywords);
      if (marketQuery.title) {
        url.searchParams.set("title", `"${marketQuery.title}"`);
      }
    }
    return url.toString();
  }

  async function fetchMarketSearchPage(query, page = 1) {
    const url = buildMarketSearchUrl(query, page);
    await throttleRequest();
    const response = await fetch(url, {
      method: "GET",
      credentials: "include",
      signal: state.scanAbortController?.signal,
      headers: {
        accept: "text/html,application/xhtml+xml",
      },
    });

    if (!response.ok) {
      recordLastError(`market HTTP ${response.status}`);
      const httpError = new Error(t(
        "A busca no Mercado não respondeu agora. Aguarde um pouco, recarregue a página e tente de novo.",
        "The Market search did not answer right now. Wait a bit, reload the page, and try again."
      ));
      httpError.httpStatus = response.status;
      throw httpError;
    }

    const html = await response.text();
    const parser = new DOMParser();
    return {
      doc: parser.parseFromString(html, "text/html"),
      html,
      url,
    };
  }

  function decodeEscapedText(value) {
    const text = normalizeText(value).replace(/\\\//g, "/");
    if (!text) {
      return "";
    }
    try {
      return JSON.parse(`"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`);
    } catch (_) {
      return text
        .replace(/\\u([\dA-Fa-f]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/\\"/g, '"')
        .replace(/\\n/g, " ")
        .replace(/\\\\/g, "\\");
    }
  }

  function collectProfilesFromEmbeddedJson(htmlText, source = "Mercado") {
    const html = normalizeText(htmlText);
    if (!html) {
      return [];
    }

    // Valor do campo mais próximo da posição do publicIdentifier:
    // a janela pode conter campos do perfil vizinho.
    const closestField = (windowText, field, center) => {
      const pattern = new RegExp(`"${field}":"([^"]*)"`, "g");
      let best = "";
      let bestDistance = Infinity;
      let fieldMatch = null;
      while ((fieldMatch = pattern.exec(windowText)) !== null) {
        const distance = Math.abs(fieldMatch.index - center);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = fieldMatch[1];
        }
      }
      return decodeEscapedText(best);
    };

    const rows = [];
    const seen = new Set();
    const profileRegex = /"publicIdentifier":"([^"]+)"/g;
    let match = null;
    while ((match = profileRegex.exec(html)) !== null) {
      const publicIdentifier = normalizeIdentifier(decodeEscapedText(match[1]));
      if (!isLikelyPublicIdentifier(publicIdentifier) || seen.has(publicIdentifier)) {
        continue;
      }

      const start = Math.max(0, match.index - 1600);
      const end = Math.min(html.length, match.index + 3200);
      const windowText = html.slice(start, end);
      const center = match.index - start;

      const firstName = closestField(windowText, "firstName", center);
      const lastName = closestField(windowText, "lastName", center);
      const headline = closestField(windowText, "headline", center);
      const imageUrl = closestField(windowText, "rootUrl", center);
      const artifactPath = closestField(windowText, "fileIdentifyingUrlPathSegment", center);
      const fullName = Shared
        ? Shared.pickDisplayName([normalizeText(`${firstName} ${lastName}`)], publicIdentifier)
        : (normalizeText(`${firstName} ${lastName}`) || formatIdentifierAsName(publicIdentifier) || "Perfil do LinkedIn");
      const normalizedHeadline = normalizeText(headline);
      const affinity = calculateScore(normalizedHeadline, state.targetArea);
      if (affinity <= 0) {
        continue;
      }

      const directPhotos = (windowText.replace(/\\\//g, "/")
        .match(/https:\/\/[^"'\\\s]*licdn\.com\/[^"'\\\s]*/g) || [])
        .filter((url) => /profile|displayphoto|shrink/i.test(url));
      const avatarUrl = Shared
        ? Shared.pickAvatarUrl([
          imageUrl && artifactPath ? `${imageUrl}${artifactPath}` : "",
          ...directPhotos,
          imageUrl,
        ])
        : "";

      seen.add(publicIdentifier);
      rows.push({
        name: fullName,
        headline: normalizedHeadline || "Sem headline",
        publicIdentifier,
        sourceIdentifier: publicIdentifier,
        profileUrl: `https://www.linkedin.com/in/${encodeURIComponent(publicIdentifier)}/`,
        avatarUrl,
        degree: "",
        source,
        affinity,
      });
    }

    return rows;
  }

  async function runMarketScanner() {
    const currentPath = String(window.location.pathname || "").replace(/\/+$/, "");
    const onPeopleSearchPage = currentPath === "/search/results/people";
    const maxPages = onPeopleSearchPage ? 14 : 12;
    let noGrowth = 0;
    let previousCount = state.matches.length;
    let fetchFailed = false;

    // Primeiro o que já está na tela: falha de rede depois não zera isto.
    if (onPeopleSearchPage) {
      const seenNow = new Set();
      const rowsFromCurrentPage = collectProfilesFromRoot(document, {
        excludeOverlay: true,
        source: "Mercado",
        trackSeen: seenNow,
      });
      noteScannedProfiles([...seenNow]);
      rowsFromCurrentPage.forEach(upsertMatchRow);
      state.matches = [...state.matchIndex.values()];
      publishProgress();
      updateProgress(0, maxPages, t("Mercado", "Market"));
      updateProgressStatus(
        `${t("Lendo perfis", "Reading profiles")}... ${state.scanned} ${t("escaneados", "scanned")}, ${matchesLabel(state.matches.length)} ${t("até agora", "so far")}.`
      );
    }

    for (let page = 1; page <= maxPages; page += 1) {
      if (state.stopRequested || checkVerificationChallenge()) {
        break;
      }
      let payload = null;
      try {
        payload = await fetchMarketSearchPage(state.targetArea, page);
      } catch (error) {
        if (state.stopRequested) {
          break;
        }
        fetchFailed = true;
        state.scanMeta.endReason = "fetch-failed";
        recordLastError(`market page=${page}: ${error instanceof Error ? error.message : String(error)}`);
        // Sinal de limite/bloqueio da plataforma: para a varredura
        // sem repetir a consulta e preserva o parcial já lido.
        if (error?.httpStatus === 429 || error?.httpStatus === 403) {
          state.limitSignal = true;
          state.truncationNotice = t(
            "O LinkedIn pediu uma pausa, então parei a busca aqui para proteger sua conta. O que já foi lido ficou salvo nesta lista; tente de novo mais tarde.",
            "LinkedIn asked for a pause, so I stopped the search here to protect your account. What was already read stays in this list; try again later."
          );
          updateNotice();
        }
        break;
      }

      const challengeClone = payload.doc?.body?.cloneNode(true);
      challengeClone?.querySelectorAll("script, style, noscript").forEach((node) => node.remove());
      if (checkVerificationChallenge(String(challengeClone?.textContent || "").slice(0, 200000))) {
        break;
      }
      const seenPage = new Set();
      const rowsFromPage = collectProfilesFromRoot(payload.doc, {
        excludeOverlay: false,
        source: "Mercado",
        trackSeen: seenPage,
      });
      const rowsFromEmbedded = collectProfilesFromEmbeddedJson(payload.html);
      const rows = Shared
        ? Shared.mergeProfileRows(rowsFromPage, rowsFromEmbedded)
        : [...rowsFromPage, ...rowsFromEmbedded];

      noteScannedProfiles([
        ...seenPage,
        ...rows.map((row) => row.publicIdentifier || row.sourceIdentifier || row.name),
      ]);
      rows.forEach(upsertMatchRow);
      state.matches = [...state.matchIndex.values()];
      publishProgress();
      updateProgress(page, maxPages, t("Mercado", "Market"));

      const grown = state.matches.length > previousCount;
      previousCount = state.matches.length;
      noGrowth = grown ? 0 : (noGrowth + 1);

      updateProgressStatus(
        `${t("Lendo perfis", "Reading profiles")}... ${state.scanned} ${t("escaneados", "scanned")}, ${matchesLabel(state.matches.length)} ${t("até agora", "so far")} `
        + `(${t("página", "page")} ${page}/${maxPages}).`
      );

      if (rows.length === 0 || noGrowth >= 4) {
        state.scanMeta.endReason = "pages-exhausted";
        break;
      }
      if (page === maxPages) {
        state.scanMeta.endReason = "page-cap";
        state.truncationNotice = t(
          `Li ${maxPages} páginas de resultados e parei por segurança. Pode haver mais perfis além daqui; refine o nicho para ver os mais relevantes.`,
          `I read ${maxPages} pages of results and stopped for safety. There may be more profiles beyond this; narrow the niche to see the most relevant ones.`
        );
      }

      await jitterSleep(900, 700);
    }

    if (fetchFailed && state.scanned === 0 && onPeopleSearchPage && !state.stopRequested) {
      // Rede falhou e nada foi lido: lê a página atual rolando.
      await runDomScanner("Mercado");
    }
    if (state.scanned === 0 && !state.stopRequested) {
      throw new Error(t(
        "A busca no Mercado não respondeu agora e não consegui ler perfis nesta página. Aguarde um pouco, recarregue a página e tente de novo.",
        "The Market search did not answer right now and I could not read profiles on this page. Wait a bit, reload the page, and try again."
      ));
    }
    if (fetchFailed && !state.stopRequested) {
      updateStatus(
        `${t("Mercado", "Market")}: ${t("a busca parou de responder, mas mantive o que já tinha lido", "the search stopped answering, but I kept what I had already read")}. `
        + `${profilesReadLabel(state.scanned)}. Matches: ${matchesLabel(state.matches.length)}.`
      );
    }
  }

  async function runScanner() {
    const input = refs.areaInput?.value ?? "";
    state.targetArea = input.trim();
    saveUiPrefs().catch(() => {});

    const pageKind = getCurrentPageKind();
    if (pageKind === "other") {
      updateStatus(t("Nesta página a busca não roda. Use Ir para Rede ou Ir para Mercado aqui em cima.", "The search does not run on this page. Use Go to Network or Go to Market above."));
      syncPageContextUi();
      return;
    }
    state.sourceMode = pageKind;
    updateScanModeIndicator();

    if (!state.targetArea) {
      updateStatus(t("Digite um nicho para começar (ex.: devops, sre -junior).", "Type a niche to start (e.g., devops, sre -junior)."));
      return;
    }

    if (state.loading) {
      return;
    }

    // Cooldown anti-ban: relê do storage a cada tentativa, então
    // fechar painel, navegar ou trocar de modo não contorna.
    const cooldown = await loadCooldown();
    if (cooldown.active) {
      updateStatus(cooldownStatusMessage(cooldown), { announce: true });
      syncCooldownUi();
      return;
    }

    state.loading = true;
    state.scanRan = true;
    state.limitSignal = false;
    state.verificationDetected = false;
    state.stopRequested = false;
    state.arrivalSeq = 0;
    state.renderedRowKeys = new Set();
    state.lastProgressRenderAt = 0;
    state.lastAnnouncedScanned = 0;
    state.scanAbortController = typeof AbortController !== "undefined" ? new AbortController() : null;
    state.matches = [];
    state.matchIndex = new Map();
    state.highlightedCount = 0;
    state.connectionStrategyKey = "";
    state.connectionHeaderVariant = 0;
    state.scanned = 0;
    state.scannedProfileKeys = new Set();
    state.directLookupUsed = false;
    state.runStats.newLeads = 0;
    state.runStats.repeatedLeads = 0;
    state.runStats.avgMs = 0;
    state.runStats.rate = 0;
    updateProgress(0, 1, t("Lendo perfis...", "Reading profiles..."));
    state.scanStartedAt = Date.now();
    state.scanEndedAt = 0;
    refs.searchButton.disabled = true;
    refs.highlightButton.disabled = true;
    syncScanControls();
    renderResults();
    // Tempo/contadores vivos mesmo entre um lote e outro.
    if (state.liveCounterTimer) {
      window.clearInterval(state.liveCounterTimer);
    }
    state.liveCounterTimer = window.setInterval(() => {
      if (state.loading) {
        updateSummary();
      }
    }, 1000);

    state.truncationNotice = "";
    state.lastError = "";
    state.scanMeta = {
      knownTotal: 0, knownTotalIsFloor: false, endReason: "", completeness: null,
      ownerIdentified: false, ownerSource: "", ownerConflict: false,
      ownerMeAttempted: false, ownerMeStatus: 0, ownerMeFinalPath: "",
      ownerMeBodyRead: false, ownerMeBodyBytes: 0, ownerMeBodyCapHit: false,
      ownerMeHasCanonical: false, ownerMeHasOg: false, ownerMeHasViewer: false,
      ownerMeConflict: false,
      ownerVoyagerMeAttempted: false, ownerVoyagerMeStatus: 0,
      ownerVoyagerMeSkipReason: "", ownerVoyagerMeHasPublicIdentifier: false,
      ownerVoyagerMeJsonOk: "", ownerVoyagerMeBodyBytes: 0,
      ownerVoyagerMeBodyCapHit: false, ownerVoyagerMeConflict: false,
    };
    if (state.sourceMode === "network") {
      const known = readKnownListTotal();
      if (known) {
        state.scanMeta.knownTotal = known.total;
        state.scanMeta.knownTotalIsFloor = known.isFloor;
      }
    }
    persistDiagnostic().catch(() => {});
    updateNotice();
    try {
      const mode = state.sourceMode;
      updateStatus(
        `${t("Lendo perfis", "Reading profiles")} (${mode === "market" ? t("Mercado", "Market") : t("Rede", "Network")}) ${t("para", "for")}: ${state.targetArea}. `
        + t("Resultados aparecem conforme leio; você pode parar quando quiser.", "Results appear as I read; you can stop whenever you like."),
        { announce: true }
      );
      // Verificação já na tela: nem começa a coletar.
      checkVerificationChallenge();
      // Dono resolvido antes de qualquer coleta (inclusive a
      // colheita embutida): ele não é lead em nenhum dos modos.
      if (!state.stopRequested) {
        await resolveOwnerIdentifierForScan();
      }
      persistDiagnostic().catch(() => {});
      if (!state.stopRequested) {
        if (mode === "network") {
          await runNetworkScanner();
        } else {
          await runMarketScanner();
        }
      }

      state.scanEndedAt = Date.now();
      // Completude honesta: incompleto não se apresenta como completo.
      const completeness = Shared?.assessScanCompleteness
        ? Shared.assessScanCompleteness({
          scanned: state.scanned,
          maxProfiles: MAX_NETWORK_PROFILES,
          knownTotal: state.scanMeta.knownTotal,
          knownTotalIsFloor: state.scanMeta.knownTotalIsFloor,
          endReason: state.scanMeta.endReason,
          stopped: state.stopRequested,
        })
        : null;
      state.scanMeta.completeness = completeness;
      const outcome = Shared
        ? Shared.scanOutcome({
          stopped: state.stopRequested,
          scanned: state.scanned,
          matches: state.matches.length,
          completeness,
        })
        : { stopped: state.stopRequested, partial: state.stopRequested, completed: !state.stopRequested && state.scanned > 0, shouldPromptReview: !state.stopRequested && state.matches.length > 0 };
      state.hasScanned = outcome.hasResult || state.hasScanned;
      if (outcome.completed && state.matches.length > 0) {
        state.completedScans += 1;
        if (!state.onboardingDismissed) {
          state.onboardingDismissed = true;
          updateOnboarding();
        }
        saveUiPrefs().catch(() => {});
      }

      const snapshotText = state.verificationDetected
        ? ""
        : await updateSnapshotAfterScan(mode).catch(() => "");
      const noticeSuffix = (state.truncationNotice ? ` ${state.truncationNotice}` : "")
        + (snapshotText ? ` ${snapshotText}` : "");
      if (state.verificationDetected) {
        updateStatus(
          `${t("Parcial", "Partial")} (${mode === "market" ? t("Mercado", "Market") : t("Rede", "Network")}). `
          + `${matchesLabel(state.matches.length)} ${t("em", "in")} ${profilesLabel(state.scanned)}. `
          + t("Parei porque o LinkedIn mostrou verificação/limite; resultado parcial, já pode usar. Não varro de novo hoje.", "I stopped because LinkedIn showed a verification/limit; partial result, ready to use. I will not scan again today."),
          { announce: true }
        );
      } else if (outcome.stopped) {
        updateStatus(
          `${t("Parado por você", "Stopped by you")}: ${profilesReadLabel(state.scanned)}, ${matchesLabel(state.matches.length)} — `
          + t("resultado parcial, já pode usar, organizar e exportar.", "partial result, ready to use, organize, and export."),
          { announce: true }
        );
      } else if (outcome.partial) {
        const knownTotal = state.scanMeta.knownTotal || 0;
        const endKind = Shared?.scanEndReasonKind
          ? Shared.scanEndReasonKind(state.scanMeta.endReason)
          : "";
        const partialDetail = endKind === "cap"
          ? t("Parei no limite de segurança desta varredura; pode haver mais perfis além do que foi lido.", "I stopped at this scan's safety limit; there may be more profiles beyond what was read.")
          : endKind === "fetch-failed"
          ? t("A busca parou de responder; mantive o que já tinha lido e não repeti a consulta.", "The search stopped answering; I kept what I had already read and did not repeat the query.")
          : mode === "market"
          ? t("Pode haver mais perfis além do que foi lido.", "There may be more profiles beyond what was read.")
          : knownTotal > state.scanned
          ? t(
            `Li ${formatCount(state.scanned)} de cerca de ${formatCount(knownTotal)} perfis — a lista parou de carregar, então o resultado é parcial.`,
            `I read ${formatCount(state.scanned)} of about ${formatCount(knownTotal)} profiles — the list stopped loading, so this result is partial.`
          )
          : t(
            `A lista parou de entregar perfis em ${formatCount(state.scanned)} lidos, então o resultado pode ser parcial.`,
            `The list stopped delivering profiles at ${formatCount(state.scanned)} read, so this result may be partial.`
          );
        updateStatus(
          `${t("Parcial", "Partial")} (${mode === "market" ? t("Mercado", "Market") : t("Rede", "Network")}). `
          + `${matchesLabel(state.matches.length)} ${t("em", "in")} ${profilesLabel(state.scanned)}. ${partialDetail}`
          + (endKind === "cap" ? "" : noticeSuffix),
          { announce: true }
        );
      } else if (state.matches.length === 0) {
        updateStatus(
          `${t("Nenhum match encontrado para", "No matches found for")} "${state.targetArea}". `
          + t("Tente um termo mais amplo ou tire alguma exclusão (-termo).", "Try a broader term or remove an exclusion (-term).")
          + noticeSuffix
        );
      } else {
        updateStatus(
          `${t("Concluído", "Completed")} (${mode === "market" ? t("Mercado", "Market") : t("Rede", "Network")}). ${matchesLabel(state.matches.length)} ${t("em", "in")} ${profilesLabel(state.scanned)}.`
          + noticeSuffix
        );
      }
      updateNotice();
      if (outcome.shouldPromptReview) {
        maybeShowReviewPrompt();
      }
      updateProgress(
        1,
        1,
        outcome.stopped
          ? t("Parado por você", "Stopped by you")
          : outcome.partial
            ? t("Parcial", "Partial")
            : t("Concluído", "Completed")
      );
      persistDiagnostic().catch(() => {});
    } catch (error) {
      const message = error instanceof Error ? error.message : t("Algo deu errado na busca. Recarregue a página e tente de novo.", "Something went wrong with the search. Reload the page and try again.");
      if (!state.lastError) {
        recordLastError(message);
      } else {
        persistDiagnostic().catch(() => {});
      }
      updateStatus(message);
      updateProgress(1, 1, t("Não concluído", "Not finished"));
      updateNotice();
    } finally {
      await applyCooldownAfterScan().catch(() => {});
      state.scanRan = false;
      state.loading = false;
      state.scanAbortController = null;
      if (state.liveCounterTimer) {
        window.clearInterval(state.liveCounterTimer);
        state.liveCounterTimer = null;
      }
      if (state.progressRenderTimer) {
        window.clearTimeout(state.progressRenderTimer);
        state.progressRenderTimer = null;
      }
      state.scanEndedAt = state.scanEndedAt || Date.now();
      const elapsedMs = Math.max(0, state.scanEndedAt - (state.scanStartedAt || state.scanEndedAt));
      state.sessionStats.runs += 1;
      state.sessionStats.totalMs += elapsedMs;
      state.sessionStats.totalScanned += Math.max(0, Number(state.scanned) || 0);
      state.sessionStats.totalMatches += Math.max(0, Number(state.matches.length) || 0);
      state.sessionStats.newLeads += Math.max(0, Number(state.runStats.newLeads) || 0);
      state.sessionStats.repeatedLeads += Math.max(0, Number(state.runStats.repeatedLeads) || 0);
      state.runStats.avgMs = state.sessionStats.runs > 0
        ? Math.round(state.sessionStats.totalMs / state.sessionStats.runs)
        : 0;
      state.runStats.rate = state.sessionStats.totalScanned > 0
        ? Math.round((state.sessionStats.totalMatches / state.sessionStats.totalScanned) * 100)
        : 0;
      if (refs.searchButton) {
        refs.searchButton.disabled = currentCooldownState().active;
      }
      syncCooldownUi();
      if (refs.highlightButton) {
        refs.highlightButton.disabled = true;
      }
      syncScanControls();
      syncPageContextUi();
      // Fim ou parada: ordenação final por afinidade/nome.
      renderResults();
      // Troca de modo pedida durante a varredura dispara agora.
      maybeAutoScan();
    }
  }

  function extractIdentifierFromHref(rawHref) {
    if (!rawHref || typeof rawHref !== "string") {
      return "";
    }

    try {
      const parsed = new URL(rawHref, window.location.origin);
      const match = parsed.pathname.match(/^\/in\/([^/]+)/i);
      return normalizeIdentifier(match ? match[1] : "");
    } catch (_) {
      const fallback = rawHref.match(/\/in\/([^/?#]+)/i);
      return normalizeIdentifier(fallback ? fallback[1] : "");
    }
  }

  function getCandidateCards() {
    const links = [...document.querySelectorAll('a[href*="/in/"]')];
    const seenCards = new WeakSet();
    return links
      .map((anchor) => {
        if (anchor.closest("#lns-overlay")) {
          return null;
        }
        const identifier = extractIdentifierFromHref(anchor.getAttribute("href"));
        if (!identifier) {
          return null;
        }
        const card = anchor.closest(
          [
            "li.discover-person-card",
            "div.discover-person-card",
            "li.reusable-search__result-container",
            "div.entity-result",
            "li.mn-person-card",
            "div.mn-pymk-list__card-container",
            "div.scaffold-layout__list-item",
          ].join(",")
        );
        if (!card || card.closest("#lns-overlay")) {
          return null;
        }
        if (seenCards.has(card)) {
          return null;
        }
        seenCards.add(card);
        return { card, identifier };
      })
      .filter(Boolean);
  }

  function applyHighlightToCard(card, affinity) {
    if (state.scannerOnlyMode) {
      return;
    }
    const rect = card.getBoundingClientRect();
    if (rect.width < 24 || rect.height < 24) {
      return;
    }
    const layer = getHighlightLayer();
    if (!layer) {
      return;
    }

    const node = document.createElement("div");
    node.className = "lns-floating-highlight";
    node.style.left = `${Math.max(0, rect.left)}px`;
    node.style.top = `${Math.max(0, rect.top)}px`;
    node.style.width = `${rect.width}px`;
    node.style.height = `${rect.height}px`;

    const badge = document.createElement("span");
    badge.className = "lns-floating-badge";
    badge.textContent = `ALINHADO ${affinity}%`;
    node.appendChild(badge);
    layer.appendChild(node);
  }

  function clearNativeHighlights() {
    if (state.highlightLayer) {
      state.highlightLayer.remove();
      state.highlightLayer = null;
    }
  }

  function getHighlightLayer() {
    if (state.scannerOnlyMode) {
      return null;
    }
    if (state.highlightLayer && refs.overlay && refs.overlay.contains(state.highlightLayer)) {
      return state.highlightLayer;
    }
    if (!refs.overlay) {
      return null;
    }
    const layer = document.createElement("div");
    layer.id = "lns-highlight-layer";
    layer.className = "lns-highlight-layer";
    refs.overlay.appendChild(layer);
    state.highlightLayer = layer;
    return layer;
  }

  function highlightNativeMatches() {
    if (state.scannerOnlyMode) {
      return 0;
    }
    clearNativeHighlights();

    if (state.matches.length === 0) {
      state.highlightedCount = 0;
      return 0;
    }

    let count = 0;
    const cards = getCandidateCards();
    for (const entry of cards) {
      const normalizedEntryId = normalizeIdentifier(entry.identifier);
      const match = state.matches.find((item) => (
        normalizeIdentifier(item.publicIdentifier) === normalizedEntryId
        || normalizeIdentifier(item.sourceIdentifier) === normalizedEntryId
      ));
      if (!match || match.affinity <= 0) {
        continue;
      }
      applyHighlightToCard(entry.card, match.affinity);
      count += 1;
    }
    state.highlightedCount = count;
    return count;
  }

  function startHunterObserver() {
    // Scanner-only: highlight automatico desativado.
  }

  function stopHunterObserver() {
    if (state.hunterObserver) {
      state.hunterObserver.disconnect();
      state.hunterObserver = null;
    }
    if (state.hunterScrollHandler) {
      window.removeEventListener("scroll", state.hunterScrollHandler);
      window.removeEventListener("resize", state.hunterScrollHandler);
      state.hunterScrollHandler = null;
    }
    clearNativeHighlights();
  }

  function sleep(ms) {
    // Durante a varredura, dorme em fatias para o Parar responder
    // na hora em vez de esperar a pausa inteira acabar.
    if (!state.loading) {
      return new Promise((resolve) => window.setTimeout(resolve, ms));
    }
    return new Promise((resolve) => {
      const startedAt = Date.now();
      const tick = () => {
        if (state.stopRequested || Date.now() - startedAt >= ms) {
          resolve();
          return;
        }
        window.setTimeout(tick, Math.min(100, ms));
      };
      tick();
    });
  }

  function jitterSleep(baseMs, spreadMs) {
    const delay = Shared
      ? Shared.jitterDelay(baseMs, spreadMs, Math.random())
      : baseMs + Math.floor(Math.random() * spreadMs);
    return sleep(delay);
  }

  // Teto de requisicoes por minuto, valendo para todas as consultas
  // (Rede, Mercado, enriquecimento de nomes e o /in/me do dono)
  // para nao virar rajada.
  async function throttleRequest() {
    if (Shared) {
      const delay = Shared.nextRateLimitDelay(
        state.requestTimestamps,
        Date.now(),
        MAX_REQUESTS_PER_MINUTE,
        60000
      );
      if (delay > 0) {
        updateStatus(t(
          "Pausa curta para não sobrecarregar o LinkedIn. Continuando já já...",
          "Short pause so we do not overload LinkedIn. Continuing in a moment..."
        ));
        await sleep(delay);
      }
    }
    const cutoff = Date.now() - 60000;
    state.requestTimestamps = state.requestTimestamps.filter((value) => value > cutoff);
    state.requestTimestamps.push(Date.now());
  }

  function isLikelyLocationLine(value) {
    const normalized = normalizeForMatch(value);
    if (!normalized) {
      return false;
    }
    if (/(brasil|brazil|estado|state|cidade|city|remote|remoto)/.test(normalized)) {
      return true;
    }
    if (/,\s*[a-z]{2,}(\s*,\s*[a-z]{2,})?$/.test(normalized)) {
      return true;
    }
    return false;
  }

  function isLikelyDegreeLine(value) {
    const normalized = normalizeForMatch(value);
    if (!normalized) {
      return false;
    }
    return /(^|\s)(1|2|3)(?:st|nd|rd|º|o)(\s|$)|\u2022\s*(1|2|3)(?:st|nd|rd|º|o)/.test(normalized);
  }

  function isLikelyHeadlineCandidate(value, nameText = "") {
    const text = normalizeText(value);
    const normalized = normalizeForMatch(text);
    const normalizedName = normalizeForMatch(nameText);
    if (!text || text.length < 8 || text.length > 200) {
      return false;
    }
    if (!/[a-z]/i.test(text)) {
      return false;
    }
    if (normalizedName && normalized === normalizedName) {
      return false;
    }
    if (isLikelyLocationLine(text) || isLikelyDegreeLine(text)) {
      return false;
    }
    if (/conex(ao|oes).*(comum|common)|seguidores|followers|connect|conectar|mensagem|message/.test(normalized)) {
      return false;
    }
    return true;
  }

  function extractHeadlineFromCard(card, anchor) {
    const selectors = [
      ".mn-connection-card__occupation",
      ".entity-result__primary-subtitle",
      ".entity-result__secondary-subtitle",
      ".t-14.t-black--light.t-normal",
      ".t-14.t-normal",
      ".entity-result__summary",
      ".discover-person-card__occupation",
      ".artdeco-entity-lockup__subtitle",
      '[data-view-name*="headline"]',
    ];

    for (const selector of selectors) {
      const element = card.querySelector(selector);
      const value = normalizeText(element?.textContent || "");
      if (value) {
        return value;
      }
    }

    // New LinkedIn search lockup layout:
    // title row <p><a data-view-name="search-result-lockup-title">Name</a> ... </p>
    // next sibling block usually contains headline in <div><p>...</p></div>.
    const lockupAnchor = card.querySelector('a[data-view-name="search-result-lockup-title"][href*="/in/"]')
      || anchor?.closest('a[data-view-name="search-result-lockup-title"]')
      || anchor;
    const titleRow = lockupAnchor?.closest("p");
    const nameText = normalizeText(lockupAnchor?.textContent || "");
    if (titleRow?.parentElement) {
      const siblingBlocks = [];
      let cursor = titleRow.nextElementSibling;
      let hops = 0;
      while (cursor && hops < 4) {
        siblingBlocks.push(cursor);
        cursor = cursor.nextElementSibling;
        hops += 1;
      }
      for (const block of siblingBlocks) {
        const candidateTexts = [normalizeText(block.textContent || "")]
          .concat([...block.querySelectorAll("p, span, div")].map((el) => normalizeText(el.textContent || "")))
          .filter(Boolean);
        const candidate = candidateTexts.find((text) => isLikelyHeadlineCandidate(text, nameText));
        if (candidate) {
          return candidate;
        }
      }
    }

    const lockupRoot = lockupAnchor?.closest("div");
    if (lockupRoot) {
      const paragraphs = [...lockupRoot.querySelectorAll("div p")]
        .map((el) => normalizeText(el.textContent || ""))
        .filter(Boolean);
      const candidate = paragraphs.find((text) => {
        return isLikelyHeadlineCandidate(text, nameText);
      });
      if (candidate) {
        return candidate;
      }
    }

    // Extra fallback for obfuscated list layouts:
    // inspect a few ancestors around the main profile anchor and pick the first
    // text line that looks like a role/headline (and not location/meta).
    if (anchor) {
      let node = anchor.parentElement;
      let hops = 0;
      const seen = new Set();
      while (node && hops < 7) {
        const snippets = [...node.querySelectorAll("p, span, div")]
          .map((el) => normalizeText(el.textContent || ""))
          .filter(Boolean)
          .filter((text) => text.length >= 8 && text.length <= 180)
          .filter((text) => !seen.has(text));
        snippets.forEach((text) => seen.add(text));

        const candidate = snippets.find((text) => {
          if (!isLikelyHeadlineCandidate(text, normalizeText(anchor?.textContent || ""))) {
            return false;
          }
          const normalized = normalizeForMatch(text);
          if (/conex(ao|oes).*(comum|common)|seguidores|followers|connect|conectar|mensagem|message/.test(normalized)) {
            return false;
          }
          return /\||analyst|engineer|recruit|manager|developer|specialist|coorden|talent|hr|acquisition|security|designer|product|sales|marketing/i.test(normalized);
        });
        if (candidate) {
          return candidate;
        }

        node = node.parentElement;
        hops += 1;
      }
    }

    const rawText = normalizeText(card?.textContent || "");
    const cleaned = rawText
      .split("\n")
      .map((part) => part.trim())
      .filter(Boolean)
      .filter((part) => !/^(o status.*disponivel|connect|conectar|mensagem|message)$/i.test(normalizeForMatch(part)))
      .filter((part) => !isLikelyDegreeLine(part))
      .slice(1, 3)
      .join(" | ");
    const fallback = normalizeText(cleaned);
    return fallback || "Sem headline";
  }

  function extractHeadlineFromCardText(card, name) {
    const rawText = normalizeText(card?.textContent || "");
    if (!rawText) {
      return "";
    }

    const normalizedName = normalizeForMatch(name);
    const lines = rawText
      .split("\n")
      .map((part) => normalizeText(part))
      .filter(Boolean)
      .filter((part) => {
        const normalized = normalizeForMatch(part);
        if (!normalized) {
          return false;
        }
        if (normalizedName && normalized === normalizedName) {
          return false;
        }
        if (/^(conectar|connect|mensagem|message|seguir|follow)$/.test(normalized)) {
          return false;
        }
        if (/conex(ao|oes).*(comum|common)|followers|seguidores/.test(normalized)) {
          return false;
        }
        if (isLikelyLocationLine(part)) {
          return false;
        }
        if (isLikelyDegreeLine(part)) {
          return false;
        }
        return true;
      });

    const candidate = lines.find((line) => {
      const normalized = normalizeForMatch(line);
      if (line.length < 8 || line.length > 180) {
        return false;
      }
      if (!/[a-z]/i.test(line)) {
        return false;
      }
      return /\||analyst|engineer|recruit|manager|developer|specialist|coorden|talent|hr|acquisition/i.test(normalized);
    });

    return normalizeText(candidate || "");
  }

  function isLikelyPersonName(value) {
    const text = normalizeText(value);
    const normalized = normalizeForMatch(text);
    if (!text || text.length < 3 || text.length > 80) {
      return false;
    }
    if (text.includes("|")) {
      return false;
    }
    if (
      /status|off-?line|on-?line|disponivel|disponivel|mensagem|message|conectar|connect|seguir|seguindo|follow|invite|convite/.test(normalized)
    ) {
      return false;
    }
    if (Shared ? Shared.isSlugLikeName(text, "") : /^[a-z0-9]+(?:[-_.][a-z0-9]+)+$/.test(text)) {
      return false;
    }
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length < 1 || words.length > 5) {
      return false;
    }
    // Accept names written in non-Latin scripts too.
    return /[\p{L}]/u.test(text);
  }

  function extractNameFromAriaLabel(value) {
    const ariaLabel = normalizeText(value || "");
    if (!ariaLabel) {
      return "";
    }
    const patterns = [
      /(?:view|see|open|abrir|ver|veja)\s+(.+?)(?:'s|’s)?\s+(?:profile|perfil)/i,
      /^(.+?)(?:'s|’s)?\s+(?:profile|perfil)/i,
    ];
    for (const pattern of patterns) {
      const match = ariaLabel.match(pattern);
      const candidate = normalizeText(match?.[1] || "");
      if (isLikelyPersonName(candidate)) {
        return candidate;
      }
    }
    return "";
  }

  function getBestProfileAnchor(card, fallbackAnchor) {
    const candidates = [...card.querySelectorAll('a[href*="/in/"]')];
    if (fallbackAnchor && !candidates.includes(fallbackAnchor)) {
      candidates.push(fallbackAnchor);
    }
    if (candidates.length === 0) {
      return fallbackAnchor;
    }

    const scored = candidates
      .map((anchor) => {
        const href = String(anchor.getAttribute("href") || anchor.href || "");
        const text = normalizeText(anchor.textContent || "");
        const ariaLabel = normalizeText(anchor.getAttribute("aria-label") || "");
        let score = 0;
        if (href.includes("/in/")) {
          score += 4;
        }
        if (!href.includes("?")) {
          score += 2;
        }
        if (isLikelyPersonName(text)) {
          score += 5;
        }
        if (/profile|perfil/i.test(ariaLabel)) {
          score += 3;
        }
        if (anchor.querySelector("img")) {
          score += 1;
        }
        return { anchor, score };
      })
      .sort((a, b) => b.score - a.score);

    return scored[0]?.anchor || fallbackAnchor;
  }

  function getBestProfileUrlFromCard(card, fallbackAnchor) {
    const candidates = [...card.querySelectorAll('a[href*="/in/"]')];
    if (fallbackAnchor && !candidates.includes(fallbackAnchor)) {
      candidates.push(fallbackAnchor);
    }
    if (candidates.length === 0) {
      return "";
    }

    let bestUrl = "";
    let bestScore = -1;
    candidates.forEach((anchor) => {
      const href = anchor.getAttribute("href") || anchor.href || "";
      const direct = getDirectLinkedinProfileUrl(href);
      if (!direct) {
        return;
      }

      let score = 1;
      try {
        const parsed = new URL(direct);
        const slug = normalizePublicIdentifier((parsed.pathname.match(/^\/in\/([^/]+)/i) || [])[1] || "");
        const hasQuery = Boolean(parsed.search);
        if (!hasQuery) {
          score += 2;
        }
        if (isLikelyPublicIdentifier(slug)) {
          score += 8;
        }
        if (isOpaquePublicIdentifier(slug)) {
          score -= 6;
        }
      } catch (_) {
        // keep base score
      }

      if (score > bestScore) {
        bestScore = score;
        bestUrl = direct;
      }
    });

    return bestUrl;
  }

  function extractNameFromCard(card, anchor, identifier) {
    const selectors = [
      ".mn-connection-card__name",
      ".entity-result__title-text span[aria-hidden='true']",
      ".entity-result__title-text a span",
      "a[href*='/in/'] .entity-result__title-text span[aria-hidden='true']",
      "a[href*='/in/'] span[aria-hidden='true']",
      ".discover-person-card__name",
      ".mn-connection-card__link span",
    ];
    const candidates = [
      normalizeText(anchor?.querySelector("span[aria-hidden='true']")?.textContent || ""),
      normalizeText(anchor?.textContent || ""),
      extractNameFromAriaLabel(anchor?.getAttribute("aria-label") || ""),
      normalizeText(anchor?.getAttribute("title") || ""),
      extractNameFromAriaLabel(card?.getAttribute?.("aria-label") || ""),
    ];
    // Foto do card costuma trazer o nome real no alt; outros links do
    // mesmo card também. Slug nunca vence nome real (pickDisplayName).
    card?.querySelectorAll?.("img[alt]").forEach((image) => {
      candidates.push(normalizeText(image.getAttribute("alt") || ""));
    });
    card?.querySelectorAll?.('a[href*="/in/"]').forEach((link) => {
      candidates.push(extractNameFromAriaLabel(link.getAttribute("aria-label") || ""));
      candidates.push(normalizeText(link.querySelector("span[aria-hidden='true']")?.textContent || ""));
      candidates.push(normalizeText(link.textContent || ""));
    });
    for (const selector of selectors) {
      candidates.push(normalizeText(card?.querySelector?.(selector)?.textContent || ""));
    }
    const usable = candidates.filter((candidate) => isLikelyPersonName(candidate));
    if (Shared) {
      return Shared.pickDisplayName(usable, identifier);
    }
    return usable[0] || identifier;
  }

  function extractAvatarFromCard(card, anchor) {
    // No HTML buscado (Mercado) a foto vem em data-delayed-url/srcset e
    // o src é placeholder; na página viva vem em src/currentSrc.
    const images = [];
    const seenImages = new Set();
    const pushImage = (image) => {
      if (image && !seenImages.has(image)) {
        seenImages.add(image);
        images.push(image);
      }
    };
    [
      ".mn-connection-card__picture img",
      ".presence-entity__image",
      ".ivm-view-attr__img--centered",
      "img.EntityPhoto-circle-3",
      "img.EntityPhoto-circle-4",
      "img",
    ].forEach((selector) => pushImage(card?.querySelector?.(selector)));
    card?.querySelectorAll?.("img").forEach(pushImage);
    pushImage(anchor?.querySelector?.("img"));

    const candidates = [];
    images.forEach((image) => {
      candidates.push(
        image.getAttribute?.("data-delayed-url") || "",
        image.getAttribute?.("data-src") || "",
        image.getAttribute?.("srcset") || "",
        image.getAttribute?.("data-srcset") || "",
        image.currentSrc || "",
        image.getAttribute?.("src") || "",
        image.src || ""
      );
    });
    if (Shared) {
      return Shared.pickAvatarUrl(candidates);
    }
    return candidates.find((url) => /^https:\/\/[^/]*licdn\.com\//.test(url)) || "";
  }

  function getInitials(name) {
    const text = normalizeText(name);
    if (!text) {
      return "NA";
    }
    const parts = text.split(/\s+/).filter(Boolean);
    const first = parts[0]?.[0] || "";
    const second = parts[1]?.[0] || "";
    const out = `${first}${second || ""}`.toUpperCase();
    return out || "NA";
  }

  function domProfileIdentifierSet() {
    const ids = new Set();
    const anchors = document.querySelectorAll('a[href*="/in/"]');
    anchors.forEach((anchor) => {
      if (anchor.closest("#lns-overlay") || isInPageChrome(anchor)) {
        return;
      }
      const id = extractIdentifierFromHref(anchor.getAttribute("href") || anchor.href || "");
      if (id) {
        ids.add(id);
      }
    });
    return ids;
  }

  function countDomProfileIdentifiers() {
    return domProfileIdentifierSet().size;
  }

  function getBestScrollContainer() {
    const selectorCandidates = [
      "main",
      ".scaffold-layout__main",
      ".scaffold-finite-scroll",
      ".scaffold-finite-scroll__content",
      ".application-outlet",
      "body",
      "html",
    ];

    const seen = new Set();
    const candidates = [];
    selectorCandidates.forEach((selector) => {
      document.querySelectorAll(selector).forEach((node) => {
        if (!(node instanceof HTMLElement)) {
          return;
        }
        if (seen.has(node)) {
          return;
        }
        seen.add(node);
        candidates.push(node);
      });
    });

    let bestNode = null;
    let bestScore = -1;
    candidates.forEach((node) => {
      const scrollable = node.scrollHeight - node.clientHeight;
      if (scrollable < 120) {
        return;
      }
      const links = node.querySelectorAll('a[href*="/in/"]').length;
      const area = node.clientWidth * node.clientHeight;
      const score = (links * 20) + Math.min(scrollable, 8000) + Math.min(area / 5000, 500);
      if (score > bestScore) {
        bestScore = score;
        bestNode = node;
      }
    });

    return bestNode || document.scrollingElement || document.documentElement;
  }

  async function scrollOneStep(container) {
    const target = container || document.scrollingElement || document.documentElement;
    const usingWindow = target === document.documentElement || target === document.body || target === document.scrollingElement;
    const currentTop = usingWindow ? window.scrollY : target.scrollTop;
    const clientHeight = usingWindow ? window.innerHeight : target.clientHeight;
    const scrollHeight = usingWindow
      ? Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)
      : target.scrollHeight;

    if (scrollHeight - (currentTop + clientHeight) <= 24) {
      return false;
    }

    const step = Shared ? Shared.scrollStepPx(clientHeight) : Math.max(320, Math.floor(clientHeight * 1.2));
    const nextTop = Math.min(currentTop + step, Math.max(0, scrollHeight - clientHeight));
    if (nextTop <= currentTop + 2) {
      return false;
    }

    if (usingWindow) {
      window.scrollTo({ top: nextTop, behavior: "auto" });
    } else {
      target.scrollTo({ top: nextTop, behavior: "auto" });
    }

    // Contêiner que não se mexe não é quem rola a lista: dizer que
    // não moveu para quem chama tentar o outro contêiner, em vez de
    // fingir progresso e encerrar a varredura no meio da rede.
    const afterTop = usingWindow ? window.scrollY : target.scrollTop;
    return afterTop > currentTop + 2;
  }

  function isWindowScroller(container) {
    return !container
      || container === document.documentElement
      || container === document.body
      || container === document.scrollingElement;
  }

  /**
   * O outro candidato a rolar a lista: se estávamos na janela, o
   * melhor contêiner interno; se estávamos num contêiner, a janela.
   * A lista do LinkedIn já trocou de dono de rolagem entre layouts;
   * insistir no contêiner errado encerra a leitura cedo demais.
   */
  function alternateScrollContainer(current) {
    if (isWindowScroller(current)) {
      const best = getBestScrollContainer();
      return isWindowScroller(best) ? current : best;
    }
    return document.scrollingElement || document.documentElement;
  }

  /** Sobe um pouco e desce de novo, como quem relê, para a lista
   * perceber que chegou ao fim do lote e entregar o próximo. */
  async function nudgeScrollContainer(container) {
    const usingWindow = isWindowScroller(container);
    const clientHeight = usingWindow ? window.innerHeight : container.clientHeight;
    const currentTop = usingWindow ? window.scrollY : container.scrollTop;
    const upTop = Math.max(0, currentTop - Math.floor(clientHeight * 0.35));
    if (usingWindow) {
      window.scrollTo({ top: upTop, behavior: "auto" });
    } else {
      container.scrollTo({ top: upTop, behavior: "auto" });
    }
    await jitterSleep(900, 400);
    if (!state.stopRequested) {
      await scrollOneStep(container);
    }
  }

  /**
   * Espera orientada a evento após rolar: observa a página e só
   * libera o próximo passe quando cards novos apareceram E o piso
   * de ritmo humano foi cumprido (800–1.200 ms, com backoff se os
   * passes vierem vazios). Sem cards novos até o teto, libera para
   * o passe contar como vazio. Parar interrompe na hora.
   * Uma rolagem por vez, sem paralelismo: é leitura da página que
   * o próprio usuário abriu, em ritmo de leitura rápida plausível.
   */
  function waitForNewCards(knownIdentifiers, noGrowthStreak) {
    const plan = Shared
      ? Shared.scrollWaitPlan(noGrowthStreak, Math.random())
      : { floorMs: 1000, capMs: 2800, pollMs: 120 };
    const startedAt = Date.now();
    return new Promise((resolve) => {
      let observer = null;
      let timer = null;
      let finished = false;
      const finish = () => {
        if (finished) {
          return;
        }
        finished = true;
        if (observer) {
          observer.disconnect();
        }
        if (timer) {
          window.clearInterval(timer);
        }
        resolve();
      };
      let lastCheckAt = 0;
      const check = () => {
        // MutationObserver dispara muito na página do LinkedIn:
        // conferir ids no máximo a cada pollMs, nunca em rajada.
        if (Date.now() - lastCheckAt < plan.pollMs && !state.stopRequested) {
          return;
        }
        lastCheckAt = Date.now();
        const elapsedMs = Date.now() - startedAt;
        const newCards = [...domProfileIdentifierSet()].some((id) => !knownIdentifiers.has(id));
        const done = Shared
          ? Shared.shouldFinishScrollWait({ elapsedMs, newCards, plan, stopRequested: state.stopRequested })
          : state.stopRequested || elapsedMs >= plan.capMs || (newCards && elapsedMs >= plan.floorMs);
        if (done) {
          finish();
        }
      };
      if (typeof MutationObserver !== "undefined" && document.body) {
        observer = new MutationObserver(check);
        observer.observe(document.body, { childList: true, subtree: true });
      }
      timer = window.setInterval(check, plan.pollMs);
      check();
    });
  }

  function formatIdentifierAsName(identifier) {
    if (Shared) {
      return Shared.formatIdentifierAsName(identifier);
    }
    const raw = normalizeIdentifier(identifier);
    if (!raw) {
      return "";
    }
    return raw.split(/[-_.]+/g).filter(Boolean)
      .map((token) => token.charAt(0).toUpperCase() + token.slice(1)).join(" ");
  }

  function resolveSafeDisplayName(name, publicIdentifier, sourceIdentifier) {
    if (Shared) {
      return Shared.pickDisplayName([name], publicIdentifier || sourceIdentifier);
    }
    const candidate = normalizeText(name);
    if (isLikelyPersonName(candidate)) {
      return candidate;
    }
    return formatIdentifierAsName(publicIdentifier || sourceIdentifier) || "Perfil do LinkedIn";
  }

  function collectProfilesFromDom(source = "Rede", trackSeen = null) {
    return collectProfilesFromRoot(document, {
      excludeOverlay: true,
      source,
      trackSeen,
    });
  }

  /**
   * Caminho principal da Rede (e reserva do Mercado): lê os cards da
   * página ancorando em links de perfil, rolando com ritmo humano.
   * Para quando não surgem perfis novos, no teto de perfis ou no teto
   * de rolagens (com aviso de truncamento). Destrava a rolagem da
   * página durante a leitura e restaura a posição ao final.
   */
  async function runDomScanner(source = "Rede") {
    // 500 perfis podem pedir mais de 80 passes; o teto de perfis
    // e a regra de passes vazios continuam mandando no fim.
    const maxScrollPasses = 160;
    const maxNoGrowthPasses = 6;
    const scrollContainer = getBestScrollContainer();
    let activeContainer = scrollContainer;
    const usingWindow = isWindowScroller(scrollContainer);
    const initialScrollTop = usingWindow ? window.scrollY : scrollContainer.scrollTop;
    const initialWindowScrollTop = window.scrollY;
    const seenThisRun = new Set();
    let prevSeenCount = 0;
    let noGrowth = 0;
    let bottomRetries = 0;
    let longRetries = 0;
    let passesDone = 0;
    let stillGrowing = false;
    let endReason = "";

    // Paciência antes de declarar fim: espera longa crescente,
    // troca de contêiner uma vez e empurrãozinho de releitura.
    // Sem rajada: esperas de segundos, piso humano intacto.
    const tryLongRetry = async () => {
      const knownTotal = state.scanMeta.knownTotal || 0;
      const maxLongRetries = knownTotal > state.scanned ? 3 : 2;
      if (state.stopRequested || longRetries >= maxLongRetries
        || state.scanned >= MAX_NETWORK_PROFILES) {
        return false;
      }
      longRetries += 1;
      updateProgressStatus(t(
        "A lista demorou a entregar mais perfis; esperando um pouco antes de decidir que acabou...",
        "The list is taking a while to deliver more profiles; waiting a bit before deciding it ended..."
      ));
      await jitterSleep(3500 + longRetries * 2500, 1500);
      if (state.stopRequested) {
        return false;
      }
      if (longRetries === 1) {
        activeContainer = alternateScrollContainer(activeContainer);
      }
      await nudgeScrollContainer(activeContainer);
      noGrowth = 0;
      bottomRetries = 0;
      return true;
    };

    unlockPageScroll();
    try {
      // Começar do topo: a cobertura não depende de onde a página
      // estava rolada. Uma rolagem só, espera em ritmo humano, e a
      // posição original volta no finally (fim ou Parar).
      if (source === "Rede" && !state.stopRequested) {
        const topPlan = Shared?.returnToTopPlan
          ? Shared.returnToTopPlan(initialScrollTop, initialWindowScrollTop)
          : { shouldReturn: Math.max(initialScrollTop, initialWindowScrollTop) > 24, waitBaseMs: 900, waitJitterMs: 400 };
        if (topPlan.shouldReturn) {
          updateProgressStatus(t(
            "Voltando ao topo da lista para ler desde o começo...",
            "Returning to the top of the list to read from the beginning..."
          ));
          try {
            window.scrollTo({ top: 0, behavior: "auto" });
            if (!usingWindow && scrollContainer) {
              scrollContainer.scrollTo({ top: 0, behavior: "auto" });
            }
          } catch (_) {
            // Se não der para voltar, a leitura segue de onde está
            // e a completude declara o que foi lido.
          }
          await jitterSleep(topPlan.waitBaseMs, topPlan.waitJitterMs);
        }
      }
      // Colheita inicial sem rolar: perfis já presentes no HTML/JSON
      // embutido da página que o usuário abriu, deduplicados com o
      // que a leitura dos cards vai trazer nos passes seguintes.
      if (!state.stopRequested) {
        try {
          const pageHtml = document.documentElement?.innerHTML || "";
          const fromHtml = Shared?.extractProfilesFromHtml
            ? Shared.extractProfilesFromHtml(pageHtml, state.targetArea, source).rows
            : [];
          const fromEmbedded = collectProfilesFromEmbeddedJson(pageHtml, source);
          const initialRows = Shared
            ? Shared.mergeProfileRows(fromHtml, fromEmbedded)
            : [...fromHtml, ...fromEmbedded];
          initialRows.forEach(upsertMatchRow);
          state.matches = [...state.matchIndex.values()];
          noteScannedProfiles(initialRows.map((row) => row.publicIdentifier || row.sourceIdentifier));
          if (initialRows.length > 0) {
            publishProgress();
          }
        } catch (_) {
          // Colheita inicial é bônus: falha aqui não muda a leitura.
        }
      }

      for (let i = 0; i < maxScrollPasses; i += 1) {
        if (state.stopRequested || checkVerificationChallenge()) {
          break;
        }
        passesDone = i + 1;
        const rows = collectProfilesFromDom(source, seenThisRun);
        rows.forEach(upsertMatchRow);
        state.matches = [...state.matchIndex.values()];
        noteScannedProfiles([...seenThisRun]);
        publishProgress();
        updateProgress(
          Math.min(state.scanned, MAX_NETWORK_PROFILES),
          MAX_NETWORK_PROFILES,
          t("Leitura da página", "Reading the page"),
          t("Perfis lidos", "Profiles read")
        );

        stillGrowing = seenThisRun.size > prevSeenCount;
        prevSeenCount = seenThisRun.size;
        noGrowth = stillGrowing ? 0 : (noGrowth + 1);

        updateProgressStatus(
          `${t("Lendo perfis", "Reading profiles")}... ${state.scanned} ${t("escaneados", "scanned")}, ${matchesLabel(state.matches.length)} ${t("até agora", "so far")}.`
        );

        if (state.scanned >= MAX_NETWORK_PROFILES) {
          endReason = "profile-cap";
          break;
        }
        if (noGrowth >= maxNoGrowthPasses) {
          if (await tryLongRetry()) {
            continue;
          }
          endReason = "no-growth";
          break;
        }

        const knownIdentifiers = domProfileIdentifierSet();
        const moved = await scrollOneStep(activeContainer);
        if (!moved) {
          if (bottomRetries < 2) {
            bottomRetries += 1;
            await jitterSleep(1200, 600);
            continue;
          }
          if (await tryLongRetry()) {
            continue;
          }
          endReason = "bottom";
          break;
        }
        bottomRetries = 0;
        await waitForNewCards(knownIdentifiers, noGrowth);
      }
      if (!endReason) {
        endReason = state.verificationDetected
          ? "verification"
          : state.stopRequested
          ? "stopped"
          : passesDone >= maxScrollPasses
            ? "scroll-cap"
            : "no-growth";
      }
      state.scanMeta.endReason = endReason;

      // Reserva: documento vivo rendeu zero, tenta o HTML da página.
      if (seenThisRun.size === 0 && !state.stopRequested && Shared?.extractProfilesFromHtml) {
        try {
          const fromHtml = Shared.extractProfilesFromHtml(
            document.documentElement?.innerHTML || "",
            state.targetArea,
            source
          );
          fromHtml.rows.forEach(upsertMatchRow);
          state.matches = [...state.matchIndex.values()];
          noteScannedProfiles(fromHtml.rows.map((row) => row.publicIdentifier || row.sourceIdentifier));
          publishProgress();
        } catch (_) {
          // Reserva opcional: falha aqui não muda o resultado.
        }
      }
    } finally {
      try {
        // Restaura os dois possíveis donos da rolagem: a re-tentativa
        // longa pode ter trocado de contêiner no meio da leitura.
        window.scrollTo({ top: initialWindowScrollTop, behavior: "auto" });
        if (!usingWindow && scrollContainer) {
          scrollContainer.scrollTo({ top: initialScrollTop, behavior: "auto" });
        }
        if (activeContainer && activeContainer !== scrollContainer && !isWindowScroller(activeContainer)) {
          activeContainer.scrollTo({ top: 0, behavior: "auto" });
        }
      } catch (_) {
        // Restaurar posição é cortesia, não requisito.
      }
      if (document.getElementById("lns-overlay")) {
        lockPageScroll();
      }
    }

    const truncation = Shared
      ? Shared.pageReadingTruncation({
        profilesSeen: state.scanned,
        maxProfiles: MAX_NETWORK_PROFILES,
        scrollPasses: passesDone,
        maxScrollPasses,
        stillGrowing,
      })
      : { truncated: state.scanned >= MAX_NETWORK_PROFILES };
    if (truncation.truncated && !state.stopRequested && !state.truncationNotice) {
      state.truncationNotice = t(
        `Li ${state.scanned} perfis e parei por segurança. Se a lista é maior, parte dela ficou de fora desta varredura.`,
        `I read ${state.scanned} profiles and stopped for safety. If the list is larger, part of it was left out of this scan.`
      );
      updateNotice();
    }
    return { profilesSeen: seenThisRun.size, truncated: truncation.truncated, endReason };
  }

  function buildRowHtml(row) {

    const profilePath = getSafeProfilePath(row);
    const displayName = getDisplayNameForRow(row);
    const identifierLabel = Shared ? Shared.identifierLabelForRow(row) : "";
    const sourceLabel = row.source === "Mercado"
      ? t("Mercado", "Market")
      : row.source === "Ambos"
        ? t("Ambos", "Both")
        : t("Rede", "Network");
    const degreeLabel = normalizeText(row.degree || "");
    const meta = getMetaForRow(row);
    const statusLabel = getStatusLabel(meta.status);
    const noteLabel = meta.note ? t("Editar nota", "Edit note") : t("Nota", "Note");
    const tagPills = (meta.tags || []).map((tag) => `<span class="lns-tag-pill" style="--lns-tag:${escapeHtml(Shared?.tagColor ? Shared.tagColor(tag) : "#4d5b6a")}">${escapeHtml(tag)}</span>`).join("");
    const reminderLabel = meta.reminder ? formatReminderLabel(meta.reminder) : "";
    const snapshotBadge = state.snapshotBadges[meta.key] === "new"
      ? `<span class="lns-snapshot-pill">${t("Novo desde a última", "New since last scan")}</span>`
      : state.snapshotBadges[meta.key] === "changed"
        ? `<span class="lns-snapshot-pill">${t("Mudou de headline", "Headline changed")}</span>`
        : "";
    const selected = state.selectedKeys.has(meta.key);
    return `
      <article class="lns-row">
        <div class="lns-row-top">
          <label class="lns-select-wrap" title="${t("Selecionar para ação em lote", "Select for bulk action")}">
            <input type="checkbox" data-select-row="${escapeHtml(meta.key)}" ${selected ? "checked" : ""} aria-label="${t("Selecionar", "Select")} ${escapeHtml(displayName)}" />
          </label>
          <div class="lns-avatar-wrap">
            <div class="lns-avatar-fallback" aria-hidden="true">${escapeHtml(getInitials(displayName))}</div>
            ${row.avatarUrl && (!Shared || Shared.isSafeAvatarUrl(row.avatarUrl))
              ? `<img class="lns-avatar" src="${escapeHtml(row.avatarUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer" />`
              : ""}
          </div>
          <div class="lns-main">
            <a class="lns-name" href="${profilePath}" target="_blank" rel="noopener noreferrer">${escapeHtml(displayName)}</a>
            <div class="lns-headline">${escapeHtml(row.headline)}</div>
          </div>
          <div class="lns-score ${scoreClass(row.affinity)}">${t("Afinidade", "Affinity")} ${row.affinity}%</div>
        </div>
        <div class="lns-row-bottom">
          <div class="lns-identifier">
            ${identifierLabel ? escapeHtml(identifierLabel) : ""}
            <span class="lns-source-pill">${escapeHtml(sourceLabel)}</span>
            ${degreeLabel ? `<span class="lns-source-pill">${escapeHtml(degreeLabel)}</span>` : ""}
            <span class="lns-status-pill" data-status="${escapeHtml(meta.status)}">${escapeHtml(statusLabel)}</span>
            ${snapshotBadge}
            ${reminderLabel ? `<span class="lns-reminder-pill">${escapeHtml(reminderLabel)}</span>` : ""}
            ${tagPills}
          </div>
          <div class="lns-actions">
            <a class="lns-btn lns-btn-row" href="${profilePath}" target="_blank" rel="noopener noreferrer"><svg class="lns-btn-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14L21 3"/><path d="M21 3h-7"/><path d="M21 3v7"/><path d="M14 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/></svg><span>${t("Perfil", "Profile")}</span></a>
            <button class="lns-btn lns-btn-row" type="button" data-cycle-status="${escapeHtml(meta.key)}"><svg class="lns-btn-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15.5-6.4"/><path d="M21 4v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.4"/><path d="M3 20v-5h5"/></svg><span>${t("Status", "Status")}</span></button>
            <button class="lns-btn lns-btn-row" type="button" data-edit-note="${escapeHtml(meta.key)}"><svg class="lns-btn-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg><span>${noteLabel}</span></button>
            <button class="lns-btn lns-btn-row" type="button" data-edit-tags="${escapeHtml(meta.key)}"><span>${t("Tags", "Tags")}</span></button>
            <button class="lns-btn lns-btn-row" type="button" data-edit-reminder="${escapeHtml(meta.key)}"><span>${meta.reminder ? t("Lembrete ✓", "Reminder ✓") : t("Lembrete", "Reminder")}</span></button>
            <button class="lns-btn lns-btn-row" type="button" data-copy-link="${escapeHtml(profilePath)}"><svg class="lns-btn-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span>${t("Copiar", "Copy")}</span></button>
          </div>
        </div>
        ${meta.note ? `<div class="lns-note">${escapeHtml(meta.note)}</div>` : ""}
      </article>
    `;
  }

  /**
   * Renderização: durante a varredura é incremental — só acrescenta
   * linhas novas no fim, sem tocar nas já exibidas (rolagem da
   * lista, foco e interação com status/nota ficam intactos; nota
   * aberta é diálogo fora da lista e o mini-CRM salva na hora).
   * Fora da varredura (fim, parada, filtro, ordenação) é completa,
   * preservando rolagem e foco, já na ordenação final.
   */
  function renderResults(options = {}) {
    if (!refs.list) {
      return;
    }
    const sorted = getSortedMatches(getFilteredMatches());
    updateSummary();

    if (options.incremental && state.loading) {
      const fresh = sorted.filter((row) => !state.renderedRowKeys.has(buildProfileKey(row)));
      if (fresh.length === 0) {
        return;
      }
      refs.list.querySelector(".lns-empty")?.remove();
      fresh.forEach((row) => state.renderedRowKeys.add(buildProfileKey(row)));
      refs.list.insertAdjacentHTML("beforeend", fresh.map(buildRowHtml).join(""));
      enrichVisibleNamesIfNeeded(fresh).catch(() => {});
      return;
    }

    const previousScrollTop = refs.list.scrollTop;
    const active = document.activeElement;
    const focusAction = active && refs.list.contains(active)
      ? ["data-cycle-status", "data-edit-note", "data-copy-link"]
        .map((attr) => [attr, active.getAttribute?.(attr)])
        .find(([, value]) => value)
      : null;

    if (sorted.length === 0) {
      state.renderedRowKeys = new Set();
      const emptySubtitle = state.loading
        ? t("Lendo perfis... os primeiros resultados aparecem aqui conforme leio. Você pode parar quando quiser.", "Reading profiles... the first results appear here as I read. You can stop whenever you like.")
        : state.hasScanned
          ? t("Nada bateu com esse nicho. Tente um termo mais amplo, outra alternativa com vírgula ou tire alguma exclusão.", "Nothing matched this niche. Try a broader term, another comma alternative, or remove an exclusion.")
          : t("Digite um nicho aqui em cima e clique em Buscar. Ex.: devops, sre -junior", "Type a niche above and click Search. E.g., devops, sre -junior");
      refs.list.innerHTML = `
        <div class="lns-empty">
          <svg class="lns-empty-ico" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7"></circle>
            <path d="M21 21l-4.3-4.3"></path>
            <path d="M8.5 11h5"></path>
          </svg>
          <div class="lns-empty-title">${state.loading ? t("Lendo perfis...", "Reading profiles...") : t("Sem resultados no momento", "No results right now")}</div>
          <div class="lns-empty-subtitle">${emptySubtitle}</div>
        </div>
      `;
      return;
    }

    state.renderedRowKeys = new Set(sorted.map((row) => buildProfileKey(row)));
    refs.list.innerHTML = sorted.map(buildRowHtml).join("");
    refs.list.scrollTop = previousScrollTop;
    if (focusAction) {
      const [attr, value] = focusAction;
      const restored = [...refs.list.querySelectorAll(`[${attr}]`)]
        .find((el) => el.getAttribute(attr) === value);
      restored?.focus({ preventScroll: true });
    }
    enrichVisibleNamesIfNeeded(sorted).catch(() => {});
  }

  function updateNotice() {
    if (!refs.noticeBanner) {
      return;
    }
    const text = normalizeText(state.truncationNotice || "");
    refs.noticeBanner.hidden = !text;
    if (refs.noticeText) {
      refs.noticeText.textContent = text;
    }
  }

  function updateOnboarding() {
    if (refs.onboardingBanner) {
      refs.onboardingBanner.hidden = state.onboardingDismissed;
    }
  }

  // Pedido de avaliacao: uma unica vez, apos a primeira varredura
  // concluida com resultado. Mostrou, nao mostra de novo.
  function maybeShowReviewPrompt() {
    if (!refs.reviewBanner || state.reviewDismissed || state.matches.length === 0) {
      return;
    }
    refs.reviewBanner.hidden = false;
    state.reviewDismissed = true;
    saveUiPrefs().catch(() => {});
  }

  function exportContactBackup() {
    const backup = Shared
      ? Shared.buildContactBackup(state.contactMeta, undefined, state.savedSearches)
      : { type: "lns-contact-backup", version: 1, exportedAt: new Date().toISOString(), contactMeta: state.contactMeta };
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `linkedin-networking-backup-${stamp}.json`,
      JSON.stringify(backup, null, 2),
      "application/json;charset=utf-8"
    );
    updateStatus(t(
      "Backup exportado (status, notas, tags, lembretes e buscas salvas). Guarde o arquivo: é ele que restaura seu mini-CRM.",
      "Backup exported (statuses, notes, tags, reminders, and saved searches). Keep the file: it is what restores your mini-CRM."
    ));
  }

  async function importContactBackupFile(file) {
    if (!file) {
      return;
    }
    let parsed = null;
    try {
      parsed = JSON.parse(await file.text());
    } catch (_) {
      updateStatus(t(
        "Esse arquivo não é um backup válido. Escolha o JSON exportado por esta extensão.",
        "That file is not a valid backup. Choose the JSON exported by this extension."
      ));
      return;
    }
    const result = Shared
      ? Shared.validateContactBackup(parsed)
      : { ok: false, count: 0, contactMeta: {} };
    if (!result.ok) {
      updateStatus(t(
        "Não achei status nem notas nesse arquivo. Confira se é o backup certo e tente de novo.",
        "I found no statuses or notes in that file. Check it is the right backup and try again."
      ));
      return;
    }
    state.contactMeta = { ...state.contactMeta, ...result.contactMeta };
    if (Array.isArray(result.savedSearches) && result.savedSearches.length && Shared?.upsertSavedSearch) {
      result.savedSearches.forEach((entry) => {
        state.savedSearches = Shared.upsertSavedSearch(state.savedSearches, entry);
      });
      await saveSavedSearches();
      renderSavedSearches();
    }
    await saveContactMeta();
    renderResults();
    updateStatus(
      `${result.count} ${t("contato(s) restaurados do backup.", "contact(s) restored from the backup.")}`
    );
  }

  async function copyDiagnosticReport() {
    const lines = [
      "LinkedIn Networking Search - diagnostico",
      `versao: ${APP_VERSION || "?"}`,
      `modo: ${state.sourceMode} (leitura da pagina${state.directLookupUsed ? " + complemento" : ""})`,
      `pagina: ${getCurrentPageKind()}`,
      `idioma: ${isEnglishUi() ? "en" : "pt"}`,
      `escaneados: ${state.scanned}`,
      `matches: ${state.matches.length}`,
      `visiveis: ${getVisibleRows().length}`,
      `contatos com status/nota: ${Object.keys(state.contactMeta || {}).length}`,
      `total conhecido: ${state.scanMeta.knownTotal || "(desconhecido)"}${state.scanMeta.knownTotalIsFloor ? "+" : ""}`,
      `motivo do fim: ${state.scanMeta.endReason || "(nenhum)"}`,
      `completude: ${state.scanMeta.completeness?.reason || "(nenhuma)"}`,
      `dono identificado: ${state.scanMeta.ownerIdentified ? "sim" : "nao"}${state.scanMeta.ownerSource ? ` (fonte: ${state.scanMeta.ownerSource})` : ""}`,
      `consulta /in/me: ${state.scanMeta.ownerMeAttempted ? `tentada (HTTP ${state.scanMeta.ownerMeStatus || "sem resposta"}${state.scanMeta.ownerMeFinalPath ? `, caminho final ${state.scanMeta.ownerMeFinalPath}` : ""})` : "nao tentada"}`,
      `corpo /in/me: ${state.scanMeta.ownerMeBodyRead ? `${state.scanMeta.ownerMeBodyBytes} bytes lidos, teto atingido ${state.scanMeta.ownerMeBodyCapHit ? "sim" : "nao"}, canonical ${state.scanMeta.ownerMeHasCanonical ? "sim" : "nao"}, og ${state.scanMeta.ownerMeHasOg ? "sim" : "nao"}, viewer ${state.scanMeta.ownerMeHasViewer ? "sim" : "nao"}, conflito ${state.scanMeta.ownerMeConflict ? "sim" : "nao"}` : "nao lido"}`,
      `consulta voyager/api/me: ${state.scanMeta.ownerVoyagerMeAttempted ? `tentada (HTTP ${state.scanMeta.ownerVoyagerMeStatus || "sem resposta"}, publicIdentifier presente ${state.scanMeta.ownerVoyagerMeHasPublicIdentifier ? "sim" : "nao"}, json legivel ${state.scanMeta.ownerVoyagerMeJsonOk || "nao avaliado"}, corpo ${state.scanMeta.ownerVoyagerMeBodyBytes} bytes, teto atingido ${state.scanMeta.ownerVoyagerMeBodyCapHit ? "sim" : "nao"}, conflito ${state.scanMeta.ownerVoyagerMeConflict ? "sim" : "nao"})` : `nao tentada${state.scanMeta.ownerVoyagerMeSkipReason ? ` (${state.scanMeta.ownerVoyagerMeSkipReason})` : ""}`}`,
      `dono conflito: ${state.scanMeta.ownerConflict ? "sim" : "nao"}`,
      `cooldown: ${currentCooldownState().active ? `ativo (motivo: ${currentCooldownState().reason}, restam ${cooldownRemainingLabel(currentCooldownState().remainingMs)})` : "inativo"}`,
      `verificacao detectada: ${state.verificationDetected ? "sim" : "nao"}`,
      `ultimo erro: ${(Shared ? Shared.sanitizeDiagnosticText(state.lastError) : state.lastError) || "(nenhum)"}`,
      `aviso: ${state.truncationNotice || "(nenhum)"}`,
      `navegador: ${navigator.userAgent}`,
      `quando: ${new Date().toISOString()}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      updateStatus(t(
        "Diagnóstico copiado, sem nenhum dado de contato. Cole onde for pedir ajuda.",
        "Diagnostics copied, with no contact data. Paste it wherever you ask for help."
      ));
    } catch (_) {
      updateStatus(t(
        "Não consegui copiar o diagnóstico. Tente de novo.",
        "I could not copy the diagnostics. Try again."
      ));
    }
  }

  function renderSavedSearches() {
    if (!refs.savedSearchSelect) return;
    const current = refs.savedSearchSelect.value;
    refs.savedSearchSelect.innerHTML = `<option value="">${t("Buscas salvas...", "Saved searches...")}</option>`
      + state.savedSearches.map((entry, index) => `<option value="${index}">${escapeHtml(entry.name)} (${entry.mode === "market" ? t("Mercado", "Market") : t("Rede", "Network")})</option>`).join("");
    refs.savedSearchSelect.value = current;
  }

  function renderTagFilter() {
    if (!refs.tagFilterSelect) return;
    const tags = Shared?.allTags ? Shared.allTags(state.contactMeta) : [];
    if (state.tagFilter && !tags.some((tag) => tag.toLowerCase() === state.tagFilter.toLowerCase())) {
      state.tagFilter = "";
    }
    refs.tagFilterSelect.innerHTML = `<option value="">${t("Todas as tags", "All tags")}</option>`
      + tags.map((tag) => `<option value="${escapeHtml(tag)}" ${tag === state.tagFilter ? "selected" : ""}>${escapeHtml(tag)}</option>`).join("");
  }

  function renderBulkBar() {
    if (!refs.bulkBar) return;
    const count = state.selectedKeys.size;
    refs.bulkBar.hidden = count === 0;
    if (refs.bulkCount) {
      refs.bulkCount.textContent = `${count} ${t("selecionado(s)", "selected")}`;
    }
  }

  function selectedRows() {
    return state.matches.filter((row) => state.selectedKeys.has(buildProfileKey(row)));
  }

  async function importConnectionsCsvFile(file) {
    if (!file || !Shared?.parseConnectionsCsv) return;
    let parsed = null;
    try {
      parsed = Shared.parseConnectionsCsv(await file.text());
    } catch (_) {
      parsed = null;
    }
    if (!parsed?.ok) {
      updateStatus(t(
        "Não reconheci esse arquivo como o Connections.csv do LinkedIn. Baixe em Configurações > Privacidade de dados > Obter uma cópia dos seus dados e tente de novo.",
        "I did not recognize this file as LinkedIn's Connections.csv. Download it under Settings > Data privacy > Get a copy of your data and try again."
      ));
      return;
    }
    const merged = Shared.mergeImportedContacts(state.contactMeta, parsed.contacts);
    state.contactMeta = merged.contactMeta;
    await saveContactMeta();
    renderTagFilter();
    renderResults();
    updateStatus(t(
      `Connections.csv importado: ${merged.added} novo(s), ${merged.updated} atualizado(s) no mini-CRM, sem apagar status/notas/tags. O arquivo oficial não traz e-mail, empresa nem cargo — importei só nome, URL e data de conexão.`,
      `Connections.csv imported: ${merged.added} new, ${merged.updated} updated in the mini-CRM, without erasing statuses/notes/tags. The official file has no email, company, or title — I imported only name, URL, and connection date.`
    ));
  }

  function createOverlay() {
    const overlayLangAtCreate = isEnglishUi() ? "en" : "pt";
    const overlay = document.createElement("div");
    overlay.id = "lns-overlay";
    overlay.innerHTML = `
      <div class="lns-modal" role="dialog" aria-modal="true" aria-label="${t("LinkedIn Networking Search", "LinkedIn Networking Search")}">
        <header class="lns-header">
          <div class="lns-header-main">
            <h1 class="lns-title">${t("LinkedIn Networking Search", "LinkedIn Networking Search")}</h1>
            <p class="lns-subtitle">${t("Scanner de conexões por palavra-chave na headline.", "Keyword headline networking scanner.")} <span class="lns-version-badge">${t("Versão", "Version")} ${APP_VERSION}</span></p>
            <p class="lns-dev-credit">${t("Desenvolvido por perciocastelo", "Developed by perciocastelo")}</p>
            <div class="lns-dev-links">
              <a class="lns-dev-link" href="${PROJECT_LINKS.site}" target="_blank" rel="noopener noreferrer"><svg class="lns-link-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a15 15 0 0 1 0 18"/><path d="M12 3a15 15 0 0 0 0 18"/></svg><span>${t("Site", "Website")}</span></a>
              <a class="lns-dev-link" href="${PROJECT_LINKS.github}" target="_blank" rel="noopener noreferrer"><svg class="lns-link-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 19c-4 1.2-4-2-6-2"/><path d="M15 21v-3.1a2.7 2.7 0 0 0-.8-2.1c2.6-.3 5.3-1.3 5.3-5.9A4.6 4.6 0 0 0 18 6.7A4.3 4.3 0 0 0 17.9 4s-1-.3-3.3 1.3a11.4 11.4 0 0 0-6 0C6.3 3.7 5.3 4 5.3 4A4.3 4.3 0 0 0 5.2 6.7a4.6 4.6 0 0 0-1.2 3.2c0 4.6 2.7 5.6 5.3 5.9a2.7 2.7 0 0 0-.8 2.1V21"/></svg><span>${t("GitHub", "GitHub")}</span></a>
              <a class="lns-dev-link lns-dev-link-support" href="${PROJECT_LINKS.support}" target="_blank" rel="noopener noreferrer"><svg class="lns-link-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-4.4-9.5-8.2A5.6 5.6 0 0 1 12 6a5.6 5.6 0 0 1 9.5 6.8C19 16.6 12 21 12 21z"/></svg><span>${t("Colaborar", "Donate")}</span></a>
            </div>
          </div>
          <button id="lns-close-btn" class="lns-close" type="button" aria-label="${t("Fechar", "Close")}">&times;</button>
        </header>

        <section class="lns-toolbar">
          <div class="lns-mode-nav">
            <button id="lns-go-network" class="lns-btn" type="button">${t("Ir para Rede", "Go to Network")}</button>
            <button id="lns-go-market" class="lns-btn" type="button">${t("Ir para Mercado", "Go to Market")}</button>
            <div class="lns-status-wrap lns-status-inline">
              <span id="lns-mode" class="lns-mode-pill"></span>
              <div id="lns-status" class="lns-status"></div>
              <div id="lns-live-status" class="lns-visually-hidden" role="status" aria-live="polite"></div>
            </div>
            <label class="lns-lang-switch" for="lns-lang-select">
              <span>${t("Idioma", "Language")}</span>
              <select id="lns-lang-select" class="lns-lang-select">
                <option value="pt">PT</option>
                <option value="en">EN</option>
              </select>
            </label>
          </div>
          <div class="lns-search-container">
            <input type="text" id="lns-area-input" placeholder="${t("Ex.: devops, sre -junior", "E.g., devops, sre -junior")}" />
            <button id="lns-search-btn" class="lns-btn lns-btn-primary" type="button">${t("Buscar Network", "Search Network")}</button>
            <button id="lns-stop-btn" class="lns-btn lns-btn-stop" type="button" hidden>${t("Parar", "Stop")}</button>
            <details class="lns-quick-actions">
              <summary class="lns-btn">${t("Ações rápidas", "Quick actions")}</summary>
              <div class="lns-quick-panel">
                <button id="lns-export-csv" class="lns-btn" type="button">${t("Exportar CSV", "Export CSV")}</button>
                <button id="lns-export-json" class="lns-btn" type="button">${t("Exportar JSON", "Export JSON")}</button>
                <button id="lns-copy-visible" class="lns-btn" type="button">${t("Copiar links visíveis", "Copy visible links")}</button>
                <button id="lns-clear-notes-visible" class="lns-btn" type="button">${t("Limpar notas visíveis", "Clear visible notes")}</button>
                <button id="lns-reset-status-visible" class="lns-btn" type="button">${t("Resetar status visíveis", "Reset visible statuses")}</button>
                <button id="lns-backup-export" class="lns-btn" type="button">${t("Exportar backup (status/notas)", "Export backup (status/notes)")}</button>
                <button id="lns-backup-import" class="lns-btn" type="button">${t("Importar backup", "Import backup")}</button>
                <input id="lns-backup-file" type="file" accept="application/json,.json" hidden />
                <button id="lns-connections-import" class="lns-btn" type="button">${t("Importar Connections.csv oficial", "Import official Connections.csv")}</button>
                <input id="lns-connections-file" type="file" accept=".csv,text/csv" hidden />
                <button id="lns-diagnostic" class="lns-btn" type="button">${t("Copiar diagnóstico", "Copy diagnostics")}</button>
                <button id="lns-highlight-btn" class="lns-btn" type="button" disabled>${t("Destaque off", "Highlight off")}</button>
              </div>
            </details>
          </div>
          <p class="lns-query-hint">${t("Vírgula separa alternativas (OU). Use -termo para excluir. Ex.: devops, sre -junior", "Comma separates alternatives (OR). Use -term to exclude. E.g., devops, sre -junior")}</p>
          <div class="lns-saved-row">
            <select id="lns-saved-search" class="lns-lang-select" aria-label="${t("Buscas salvas", "Saved searches")}"></select>
            <button id="lns-saved-run" class="lns-btn" type="button">${t("Executar", "Run")}</button>
            <button id="lns-saved-save" class="lns-btn" type="button">${t("Salvar busca atual", "Save current search")}</button>
            <button id="lns-saved-delete" class="lns-btn" type="button">${t("Excluir", "Delete")}</button>
          </div>
        </section>

        <section class="lns-summary">
          <div id="lns-onboarding" class="lns-banner" hidden>
            <div class="lns-banner-text">
              <strong>${t("Como usar", "How to use")}</strong>
              <span>${t("Escolha Rede ou Mercado, digite o nicho (ex.: devops, sre -junior) e clique em Buscar — os resultados aparecem conforme leio e dá para parar mantendo o parcial. Tudo fica só no seu navegador. Uso responsável: varra de vez em quando, sem emendar; se o LinkedIn mostrar aviso, captcha ou limite, pare e não repita no mesmo dia. Depois de varredura grande, espera de 15 min.", "Pick Network or Market, type the niche (e.g., devops, sre -junior), and click Search — results appear as I read and you can stop keeping the partial. Everything stays in your browser. Responsible use: scan now and then, without chaining; if LinkedIn shows a warning, captcha, or limit, stop and do not repeat that day. After a large scan, a 15 min wait applies.")}</span>
            </div>
            <button id="lns-onboarding-dismiss" class="lns-btn" type="button">${t("Entendi", "Got it")}</button>
          </div>
          <div id="lns-notice" class="lns-banner lns-banner-warn" role="status" hidden>
            <div class="lns-banner-text"><span id="lns-notice-text"></span></div>
            <button id="lns-notice-dismiss" class="lns-btn" type="button">${t("Fechar aviso", "Dismiss")}</button>
          </div>
          <div id="lns-review" class="lns-banner lns-banner-review" hidden>
            <div class="lns-banner-text">
              <strong>${t("Ajudou a achar gente boa?", "Did it help you find good people?")}</strong>
              <span>${t("Uma avaliação rápida na loja ajuda outras pessoas a encontrarem a extensão. Só peço desta vez.", "A quick store review helps other people find the extension. I will only ask this once.")}</span>
            </div>
            <div class="lns-banner-actions">
              <a class="lns-btn lns-btn-primary" href="${STORE_URL}" target="_blank" rel="noopener noreferrer">${t("Avaliar", "Review")}</a>
              <button id="lns-review-dismiss" class="lns-btn" type="button">${t("Agora não", "Not now")}</button>
            </div>
          </div>
          <div class="lns-kpi-row">
          <div class="lns-summary-grid">
            <div class="lns-kpi"><span>${t("Matches", "Matches")}</span><strong id="lns-kpi-matches">0</strong></div>
            <div class="lns-kpi"><span>${t("Escaneados", "Scanned")}</span><strong id="lns-kpi-scanned">0</strong></div>
            <div class="lns-kpi"><span>${t("Taxa", "Rate")}</span><strong id="lns-kpi-rate">0%</strong></div>
            <div class="lns-kpi"><span>${t("Tempo", "Time")}</span><strong id="lns-kpi-time">0s</strong></div>
            <div class="lns-kpi"><span>${t("Visíveis", "Visible")}</span><strong id="lns-kpi-filtered">0</strong></div>
          </div>
          <div class="lns-session-grid">
            <div class="lns-kpi"><span>${t("Novos leads", "New leads")}</span><strong id="lns-kpi-session-new">0</strong></div>
            <div class="lns-kpi"><span>${t("Repetidos", "Repeated")}</span><strong id="lns-kpi-session-repeated">0</strong></div>
            <div class="lns-kpi"><span>${t("Tempo médio", "Avg time")}</span><strong id="lns-kpi-session-avg">0s</strong></div>
            <div class="lns-kpi"><span>${t("Taxa de match", "Match rate")}</span><strong id="lns-kpi-session-rate">0%</strong></div>
          </div>
          </div>
          <div class="lns-progress-row">
          <div class="lns-progress-meta">
            <span id="lns-progress-text">${t("Páginas lidas", "Pages read")}: 0 | ${t("Perfis processados", "Profiles processed")}: 0</span>
          </div>
          <div class="lns-progress-track" aria-hidden="true">
            <div id="lns-progress-fill" class="lns-progress-fill"></div>
          </div>
          </div>
          <div class="lns-list-controls">
          <div class="lns-tabs">
            <div class="lns-tabs-filters">
              <button class="lns-tab is-active" type="button" data-filter="all">${t("Todos", "All")}</button>
              <button class="lns-tab" type="button" data-filter="high">${t("Alta (90+)", "High (90+)")}</button>
              <button class="lns-tab" type="button" data-filter="medium">${t("Média (60-89)", "Medium (60-89)")}</button>
            </div>
            <div class="lns-sort">
              <button id="lns-sort-affinity" class="lns-tab lns-tab-sort is-active" type="button">${t("Afinidade", "Affinity")} ↓</button>
              <button id="lns-sort-name" class="lns-tab lns-tab-sort" type="button">${t("Nome", "Name")}</button>
              <select id="lns-tag-filter" class="lns-lang-select" aria-label="${t("Filtrar por tag", "Filter by tag")}"></select>
            </div>
          </div>
          <div id="lns-bulk-bar" class="lns-bulk-bar" hidden>
            <strong id="lns-bulk-count">0</strong>
            <select id="lns-bulk-status" class="lns-lang-select" aria-label="${t("Status em lote", "Bulk status")}">
              <option value="">${t("Status...", "Status...")}</option>
              <option value="novo">${t("Novo", "New")}</option>
              <option value="contatado">${t("Contatado", "Contacted")}</option>
              <option value="followup">Follow-up</option>
              <option value="qualificado">${t("Qualificado", "Qualified")}</option>
            </select>
            <input id="lns-bulk-tag" type="text" placeholder="${t("Tag para adicionar", "Tag to add")}" />
            <button id="lns-bulk-apply" class="lns-btn" type="button">${t("Aplicar", "Apply")}</button>
            <button id="lns-bulk-export" class="lns-btn" type="button">${t("Exportar selecionados (CSV)", "Export selected (CSV)")}</button>
            <button id="lns-bulk-clear" class="lns-btn" type="button">${t("Limpar seleção", "Clear selection")}</button>
          </div>
          <details class="lns-action-queue">
            <summary class="lns-action-title">${t("Ação hoje", "Today action")} <span id="lns-action-queue-count">0</span></summary>
            <div id="lns-action-queue-list" class="lns-action-list"></div>
          </details>
          </div>
        </section>

        <section id="lns-list" class="lns-list"></section>
      </div>
    `;

    document.body.appendChild(overlay);
    lockPageScroll();

    refs.overlay = overlay;
    refs.areaInput = overlay.querySelector("#lns-area-input");
    refs.searchButton = overlay.querySelector("#lns-search-btn");
    refs.stopButton = overlay.querySelector("#lns-stop-btn");
    refs.goNetworkButton = overlay.querySelector("#lns-go-network");
    refs.goMarketButton = overlay.querySelector("#lns-go-market");
    refs.langSelect = overlay.querySelector("#lns-lang-select");
    refs.highlightButton = overlay.querySelector("#lns-highlight-btn");
    refs.closeButton = overlay.querySelector("#lns-close-btn");
    refs.mode = overlay.querySelector("#lns-mode");
    refs.status = overlay.querySelector("#lns-status");
    refs.liveStatus = overlay.querySelector("#lns-live-status");
    refs.list = overlay.querySelector("#lns-list");
    refs.summaryMatches = overlay.querySelector("#lns-kpi-matches");
    refs.summaryScanned = overlay.querySelector("#lns-kpi-scanned");
    refs.summaryRate = overlay.querySelector("#lns-kpi-rate");
    refs.summaryTime = overlay.querySelector("#lns-kpi-time");
    refs.summaryFiltered = overlay.querySelector("#lns-kpi-filtered");
    refs.sessionNew = overlay.querySelector("#lns-kpi-session-new");
    refs.sessionRepeated = overlay.querySelector("#lns-kpi-session-repeated");
    refs.sessionAvg = overlay.querySelector("#lns-kpi-session-avg");
    refs.sessionRate = overlay.querySelector("#lns-kpi-session-rate");
    refs.progressText = overlay.querySelector("#lns-progress-text");
    refs.progressFill = overlay.querySelector("#lns-progress-fill");
    refs.actionQueueCount = overlay.querySelector("#lns-action-queue-count");
    refs.actionQueueList = overlay.querySelector("#lns-action-queue-list");
    refs.tabs = [...overlay.querySelectorAll(".lns-tab")];
    refs.sortAffinity = overlay.querySelector("#lns-sort-affinity");
    refs.sortName = overlay.querySelector("#lns-sort-name");
    refs.exportCsvButton = overlay.querySelector("#lns-export-csv");
    refs.exportJsonButton = overlay.querySelector("#lns-export-json");
    refs.copyVisibleButton = overlay.querySelector("#lns-copy-visible");
    refs.clearVisibleNotesButton = overlay.querySelector("#lns-clear-notes-visible");
    refs.resetVisibleStatusButton = overlay.querySelector("#lns-reset-status-visible");
    refs.backupExportButton = overlay.querySelector("#lns-backup-export");
    refs.backupImportButton = overlay.querySelector("#lns-backup-import");
    refs.backupFileInput = overlay.querySelector("#lns-backup-file");
    refs.diagnosticButton = overlay.querySelector("#lns-diagnostic");
    refs.connectionsImportButton = overlay.querySelector("#lns-connections-import");
    refs.connectionsFileInput = overlay.querySelector("#lns-connections-file");
    refs.savedSearchSelect = overlay.querySelector("#lns-saved-search");
    refs.savedRunButton = overlay.querySelector("#lns-saved-run");
    refs.savedSaveButton = overlay.querySelector("#lns-saved-save");
    refs.savedDeleteButton = overlay.querySelector("#lns-saved-delete");
    refs.tagFilterSelect = overlay.querySelector("#lns-tag-filter");
    refs.bulkBar = overlay.querySelector("#lns-bulk-bar");
    refs.bulkCount = overlay.querySelector("#lns-bulk-count");
    refs.bulkStatus = overlay.querySelector("#lns-bulk-status");
    refs.bulkTag = overlay.querySelector("#lns-bulk-tag");
    refs.bulkApply = overlay.querySelector("#lns-bulk-apply");
    refs.bulkExport = overlay.querySelector("#lns-bulk-export");
    refs.bulkClear = overlay.querySelector("#lns-bulk-clear");
    refs.onboardingBanner = overlay.querySelector("#lns-onboarding");
    refs.onboardingDismiss = overlay.querySelector("#lns-onboarding-dismiss");
    refs.noticeBanner = overlay.querySelector("#lns-notice");
    refs.noticeText = overlay.querySelector("#lns-notice-text");
    refs.noticeDismiss = overlay.querySelector("#lns-notice-dismiss");
    refs.reviewBanner = overlay.querySelector("#lns-review");
    refs.reviewDismiss = overlay.querySelector("#lns-review-dismiss");

    refs.closeButton.addEventListener("click", closeOverlay);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        closeOverlay();
      }
    });

    refs.searchButton.addEventListener("click", runScanner);
    refs.stopButton?.addEventListener("click", requestStopScan);
    refs.highlightButton.addEventListener("click", () => {
      updateStatus(t("O destaque direto nos cards está desligado para não quebrar a página do LinkedIn. Use a lista aqui do painel.", "Highlighting cards directly is off so the LinkedIn page does not break. Use the list in this panel."));
    });
    refs.areaInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        runScanner();
      }
    });
    async function navigateKeepingPanel(mode, targetUrl) {
      requestStopScan();
      state.sourceMode = mode;
      const typedNiche = normalizeText(refs.areaInput?.value || "");
      if (typedNiche) {
        state.targetArea = typedNiche;
      }
      updateScanModeIndicator();
      if (window.location.href === targetUrl) {
        syncPageContextUi();
        // Já está na página do modo pedido: varre com o nicho atual.
        state.pendingAutoScan = { mode, targetArea: state.targetArea, autoScan: true, at: Date.now() };
        maybeAutoScan();
        return;
      }
      // Flag de uso único: o background reinjeta o painel ao chegar,
      // já no modo certo. Sem flag, navegação manual não injeta nada.
      try {
        const storage = getStorageApi();
        if (storage) {
          await Promise.race([
            new Promise((resolve) => {
              storage.set({
                [PENDING_REOPEN_STORAGE_KEY]: {
                  mode,
                  targetArea: state.targetArea,
                  autoScan: true,
                  at: Date.now(),
                },
              }, () => resolve());
            }),
            sleep(800),
          ]);
        }
        await saveUiPrefs();
      } catch (_) {
        // Se gravar falhar, navega mesmo assim; o ícone reabre o painel.
      }
      window.location.href = targetUrl;
    }
    if (refs.goNetworkButton) {
      refs.goNetworkButton.addEventListener("click", () => {
        navigateKeepingPanel("network", TARGET_NETWORK_URL).catch(() => {});
      });
    }
    if (refs.goMarketButton) {
      refs.goMarketButton.addEventListener("click", () => {
        navigateKeepingPanel("market", TARGET_MARKET_URL).catch(() => {});
      });
    }
    if (refs.langSelect) {
      refs.langSelect.addEventListener("change", () => {
        if (state.loading) {
          refs.langSelect.value = isEnglishUi() ? "en" : "pt";
          return;
        }
        state.lang = refs.langSelect.value === "en" ? "en" : "pt";
        saveUiPrefs().finally(() => {
          reopenOverlay();
        });
      });
    }
    refs.tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        if (!tab.hasAttribute("data-filter")) {
          return;
        }
        state.viewFilter = tab.getAttribute("data-filter") || "all";
        renderResults();
      });
    });
    refs.sortAffinity.addEventListener("click", () => {
      if (state.sortBy === "affinity") {
        state.sortDir = state.sortDir === "desc" ? "asc" : "desc";
      } else {
        state.sortBy = "affinity";
        state.sortDir = "desc";
      }
      renderResults();
    });
    refs.sortName.addEventListener("click", () => {
      if (state.sortBy === "name") {
        state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
      } else {
        state.sortBy = "name";
        state.sortDir = "asc";
      }
      renderResults();
    });
    refs.exportCsvButton.addEventListener("click", () => {
      exportVisibleCsv();
      updateStatus(t("CSV exportado com sucesso.", "CSV exported successfully."));
    });
    refs.exportJsonButton.addEventListener("click", () => {
      exportVisibleJson();
      updateStatus(t("JSON exportado com sucesso.", "JSON exported successfully."));
    });
    refs.copyVisibleButton.addEventListener("click", async () => {
      const links = getVisibleRows()
        .map((row) => normalizeText(getSafeProfilePath(row)))
        .filter((url) => isSafeLinkedInNavigableUrl(url))
        .filter(Boolean);
      if (links.length === 0) {
        updateStatus(t("Nenhum link visível para copiar.", "No visible links to copy."));
        return;
      }
      try {
        await navigator.clipboard.writeText(links.join("\n"));
        updateStatus(`${links.length} ${t("link(s) visíveis copiados.", "visible link(s) copied.")}`);
      } catch (_) {
        updateStatus(t("Não foi possível copiar os links visíveis.", "Could not copy visible links."));
      }
    });
    refs.clearVisibleNotesButton.addEventListener("click", async () => {
      let changed = 0;
      getVisibleRows().forEach((row) => {
        const key = buildProfileKey(row);
        if (!key || !state.contactMeta[key]) {
          return;
        }
        if (!state.contactMeta[key].note) {
          return;
        }
        state.contactMeta[key].note = "";
        changed += 1;
      });
      if (changed === 0) {
        updateStatus(t("Nenhuma nota visível para limpar.", "No visible notes to clear."));
        return;
      }
      await saveContactMeta();
      renderResults();
      updateStatus(`${t("Notas limpas", "Notes cleared")}: ${changed}.`);
    });
    refs.resetVisibleStatusButton.addEventListener("click", async () => {
      let changed = 0;
      getVisibleRows().forEach((row) => {
        const key = buildProfileKey(row);
        if (!key || !state.contactMeta[key]) {
          return;
        }
        if (state.contactMeta[key].status === "novo") {
          return;
        }
        state.contactMeta[key].status = "novo";
        changed += 1;
      });
      if (changed === 0) {
        updateStatus(t("Nenhum status visível para resetar.", "No visible statuses to reset."));
        return;
      }
      await saveContactMeta();
      renderResults();
      updateStatus(`${t("Status resetados", "Statuses reset")}: ${changed}.`);
    });
    refs.backupExportButton?.addEventListener("click", exportContactBackup);
    refs.backupImportButton?.addEventListener("click", () => refs.backupFileInput?.click());
    refs.backupFileInput?.addEventListener("change", async () => {
      const file = refs.backupFileInput.files?.[0];
      refs.backupFileInput.value = "";
      await importContactBackupFile(file);
    });
    refs.diagnosticButton?.addEventListener("click", copyDiagnosticReport);
    refs.connectionsImportButton?.addEventListener("click", () => refs.connectionsFileInput?.click());
    refs.connectionsFileInput?.addEventListener("change", async () => {
      const file = refs.connectionsFileInput.files?.[0];
      refs.connectionsFileInput.value = "";
      await importConnectionsCsvFile(file);
    });
    refs.savedSaveButton?.addEventListener("click", async () => {
      const query = normalizeText(refs.areaInput?.value || "");
      if (!query) {
        updateStatus(t("Digite um nicho antes de salvar a busca.", "Type a niche before saving the search."));
        return;
      }
      const name = await openNoteDialog(query, {
        title: t("Nome da busca salva", "Saved search name"),
        subtitle: t("Ex.: DevOps BR, cPanel. Executar continua manual, sem agendamento.", "E.g., DevOps BR, cPanel. Running stays manual, never scheduled."),
      });
      if (!name) return;
      state.savedSearches = Shared.upsertSavedSearch(state.savedSearches, {
        name, query, mode: state.sourceMode,
      });
      await saveSavedSearches();
      renderSavedSearches();
      updateStatus(`${t("Busca salva", "Search saved")}: ${name}.`);
    });
    refs.savedDeleteButton?.addEventListener("click", async () => {
      const entry = state.savedSearches[Number(refs.savedSearchSelect?.value)];
      if (!entry) return;
      state.savedSearches = Shared.removeSavedSearch(state.savedSearches, entry.name);
      await saveSavedSearches();
      renderSavedSearches();
      updateStatus(`${t("Busca excluída", "Search deleted")}: ${entry.name}.`);
    });
    refs.savedRunButton?.addEventListener("click", () => {
      const entry = state.savedSearches[Number(refs.savedSearchSelect?.value)];
      if (!entry) {
        updateStatus(t("Escolha uma busca salva para executar.", "Pick a saved search to run."));
        return;
      }
      if (refs.areaInput) refs.areaInput.value = entry.query;
      state.targetArea = entry.query;
      if (entry.mode !== getCurrentPageKind()) {
        navigateKeepingPanel(entry.mode, entry.mode === "market" ? TARGET_MARKET_URL : TARGET_NETWORK_URL).catch(() => {});
        return;
      }
      runScanner().catch(() => {});
    });
    refs.tagFilterSelect?.addEventListener("change", () => {
      state.tagFilter = normalizeText(refs.tagFilterSelect.value || "");
      renderResults();
    });
    refs.bulkApply?.addEventListener("click", async () => {
      const status = normalizeText(refs.bulkStatus?.value || "");
      const tag = normalizeText(refs.bulkTag?.value || "");
      if (!status && !tag) {
        updateStatus(t("Escolha um status ou digite uma tag para aplicar em lote.", "Pick a status or type a tag to apply in bulk."));
        return;
      }
      const result = Shared.applyBulkToMeta(state.contactMeta, [...state.selectedKeys], {
        status, addTags: tag ? [tag] : [],
      });
      state.contactMeta = result.contactMeta;
      await saveContactMeta();
      renderTagFilter();
      renderResults();
      updateStatus(`${result.changed} ${t("contato(s) atualizados em lote (só organização local, nada foi feito na sua conta).", "contact(s) updated in bulk (local organization only, nothing was done on your account).")}`);
    });
    refs.bulkExport?.addEventListener("click", () => {
      const rows = selectedRows();
      if (rows.length === 0) return;
      exportVisibleCsv(rows);
      updateStatus(`${rows.length} ${t("selecionado(s) exportados em CSV.", "selected exported as CSV.")}`);
    });
    refs.bulkClear?.addEventListener("click", () => {
      state.selectedKeys.clear();
      renderBulkBar();
      renderResults();
    });
    refs.onboardingDismiss?.addEventListener("click", () => {
      state.onboardingDismissed = true;
      updateOnboarding();
      saveUiPrefs().catch(() => {});
    });
    refs.noticeDismiss?.addEventListener("click", () => {
      state.truncationNotice = "";
      updateNotice();
    });
    refs.reviewDismiss?.addEventListener("click", () => {
      if (refs.reviewBanner) {
        refs.reviewBanner.hidden = true;
      }
    });
    refs.list.addEventListener("error", (event) => {
      const target = event.target;
      if (target instanceof HTMLImageElement && target.classList.contains("lns-avatar")) {
        target.remove();
      }
    }, true);
    refs.list.addEventListener("change", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement) || !target.hasAttribute("data-select-row")) return;
      const key = normalizeIdentifier(target.getAttribute("data-select-row") || "");
      if (!key) return;
      if (target.checked) state.selectedKeys.add(key);
      else state.selectedKeys.delete(key);
      renderBulkBar();
    });
    refs.list.addEventListener("click", async (event) => {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }

      const statusButton = target.closest("[data-cycle-status]");
      if (statusButton) {
        const key = normalizeIdentifier(statusButton.getAttribute("data-cycle-status") || "");
        if (!key) {
          return;
        }
        const current = state.contactMeta[key] || {};
        const nextStatus = getNextStatus(current.status || "novo");
        state.contactMeta[key] = {
          ...Shared.normalizeContactMeta(current),
          status: nextStatus,
        };
        await saveContactMeta();
        renderResults();
        updateStatus(`${t("Status atualizado para", "Status updated to")}: ${getStatusLabel(nextStatus)}.`);
        return;
      }

      const noteButton = target.closest("[data-edit-note]");
      if (noteButton) {
        const key = normalizeIdentifier(noteButton.getAttribute("data-edit-note") || "");
        if (!key) {
          return;
        }
        const current = state.contactMeta[key] || {};
        const currentNote = normalizeText(current.note || "");
        const entered = await openNoteDialog(currentNote);
        if (entered === null) {
          return;
        }
        state.contactMeta[key] = {
          ...Shared.normalizeContactMeta(current),
          note: normalizeText(entered),
        };
        await saveContactMeta();
        renderResults();
        updateStatus(t("Nota atualizada.", "Note updated."));
        return;
      }

      const tagsButton = target.closest("[data-edit-tags]");
      if (tagsButton) {
        const key = normalizeIdentifier(tagsButton.getAttribute("data-edit-tags") || "");
        if (!key) return;
        const current = Shared.normalizeContactMeta(state.contactMeta[key]);
        const entered = await openNoteDialog(current.tags.join(", "), {
          title: t("Tags deste contato", "Tags for this contact"),
          subtitle: t("Separe por vírgula. Ex.: cliente, devops, vip. Vazio remove todas.", "Comma-separated. E.g., client, devops, vip. Empty removes all."),
        });
        if (entered === null) return;
        state.contactMeta[key] = { ...current, tags: Shared.normalizeTags(entered) };
        await saveContactMeta();
        renderTagFilter();
        renderResults();
        updateStatus(t("Tags atualizadas.", "Tags updated."));
        return;
      }

      const reminderButton = target.closest("[data-edit-reminder]");
      if (reminderButton) {
        const key = normalizeIdentifier(reminderButton.getAttribute("data-edit-reminder") || "");
        if (!key) return;
        const current = Shared.normalizeContactMeta(state.contactMeta[key]);
        const entered = await openNoteDialog(current.reminder, {
          title: t("Lembrete de follow-up", "Follow-up reminder"),
          subtitle: t("Data em que este contato entra na fila Ação hoje. Vazio remove. Sem notificação externa.", "Date this contact enters the Today action queue. Empty removes it. No external notification."),
          inputType: "date",
        });
        if (entered === null) return;
        state.contactMeta[key] = { ...current, reminder: Shared.normalizeReminderDate(entered) };
        await saveContactMeta();
        renderResults();
        updateStatus(state.contactMeta[key].reminder
          ? `${t("Lembrete marcado para", "Reminder set for")} ${state.contactMeta[key].reminder}.`
          : t("Lembrete removido.", "Reminder removed."));
        return;
      }

      const button = target.closest("[data-copy-link]");
      if (!button) {
        return;
      }
      const link = button.getAttribute("data-copy-link") || "";
      if (!link) {
        return;
      }
      if (!isSafeLinkedInNavigableUrl(link)) {
        updateStatus(t("Link inválido bloqueado por segurança.", "Unsafe link blocked."));
        return;
      }
      try {
        await navigator.clipboard.writeText(link);
        const copyButton = button instanceof HTMLElement ? button : null;
        if (copyButton) {
          const label = copyButton.querySelector("span");
          if (label) {
            const originalText = label.textContent || t("Copiar", "Copy");
            label.textContent = t("Copiado!", "Copied!");
            copyButton.classList.add("is-copied");
            window.setTimeout(() => {
              label.textContent = originalText;
              copyButton.classList.remove("is-copied");
            }, 1300);
          }
        }
        updateStatus(t("Link copiado para a área de transferência.", "Link copied to clipboard."));
      } catch (_) {
        updateStatus(t("Não foi possível copiar o link.", "Could not copy the link."));
      }
    });
    if (refs.actionQueueList) {
      refs.actionQueueList.addEventListener("click", (event) => {
        const target = event.target;
        if (!(target instanceof Element)) {
          return;
        }
        const actionButton = target.closest("[data-open-action]");
        if (!actionButton) {
          return;
        }
        const href = normalizeText(actionButton.getAttribute("data-open-action") || "");
        if (!href) {
          return;
        }
        if (!isSafeLinkedInNavigableUrl(href)) {
          updateStatus(t("Link inválido bloqueado por segurança.", "Unsafe link blocked."));
          return;
        }
        window.open(href, "_blank", "noopener,noreferrer");
      });
    }

    refs.status.textContent = document.readyState !== "complete" && !state.loading
      ? t("Carregando a página... o painel já está pronto para usar.", "Loading the page... the panel is ready to use.")
      : state.lastStatus;
    syncScanControls();
    updateScanModeIndicator();
    updateProgress(0, 1, t("Aguardando execução...", "Waiting to run..."));
    Promise.all([
      loadContactMeta().catch(() => {
        state.contactMeta = {};
      }),
      loadUiPrefs().catch(() => {}),
      loadPersistedDiagnostic().catch(() => {}),
      loadCooldown().catch(() => {}),
      loadSavedSearches().catch(() => {}),
    ]).finally(() => {
        const effectiveLang = isEnglishUi() ? "en" : "pt";
        if (effectiveLang !== overlayLangAtCreate) {
          reopenOverlay();
          return;
        }
        const pageKind = getCurrentPageKind();
        state.sourceMode = pageKind === "market" ? "market" : "network";
        updateScanModeIndicator();
        if (refs.langSelect) {
          refs.langSelect.value = isEnglishUi() ? "en" : "pt";
        }
        if (refs.areaInput && state.targetArea) {
          refs.areaInput.value = state.targetArea;
        }
        syncPageContextUi();
        syncCooldownUi();
        if (currentCooldownState().active && !state.loading) {
          updateStatus(cooldownStatusMessage(currentCooldownState()));
        }
        renderSavedSearches();
        renderTagFilter();
        renderBulkBar();
        updateSummary();
        updateOnboarding();
        updateNotice();
        renderResults();
        state.overlayReady = true;
        if (!maybeAutoScan()) {
          refs.areaInput.focus();
        }
      });
  }

  /**
   * Troca de modo pelos botões Ir para Rede/Mercado já varre naquele
   * modo com o nicho atual, uma única vez. Abertura manual pelo ícone
   * não recebe esta ordem e nunca varre sozinha.
   */
  function maybeAutoScan() {
    const pending = state.pendingAutoScan;
    if (!pending || state.loading || !state.overlayReady) {
      return false;
    }
    const niche = normalizeText(pending.targetArea || refs.areaInput?.value || state.targetArea || "");
    const pageKind = getCurrentPageKind();
    const allowed = Shared
      ? Shared.shouldAutoScanOnReopen(pending, Date.now(), pageKind, niche)
      : Boolean(niche && pending.mode === pageKind);
    state.pendingAutoScan = null;
    if (!allowed) {
      return false;
    }
    if (refs.areaInput) {
      refs.areaInput.value = niche;
    }
    state.targetArea = niche;
    updateStatus(
      `${t("Trocou de modo: varrendo", "Switched mode: scanning")} `
      + `${pending.mode === "market" ? t("o Mercado", "the Market") : t("a Rede", "the Network")} `
      + `${t("para", "for")}: ${niche}`
    );
    runScanner().catch(() => {});
    return true;
  }

  globalThis.__lnsAutoScanHandler = (message) => {
    state.pendingAutoScan = {
      mode: message?.mode === "market" ? "market" : "network",
      targetArea: normalizeText(message?.targetArea || ""),
      autoScan: true,
      at: Number(message?.at) || Date.now(),
    };
    maybeAutoScan();
  };
  globalThis.__lnsToggleHandler = () => {
    if (document.getElementById("lns-overlay")) {
      closeOverlay();
      return false;
    }
    createOverlay();
    return true;
  };
  if (
    !globalThis.__lnsToggleListenerInstalled
    && typeof chrome !== "undefined"
    && chrome.runtime?.onMessage
  ) {
    globalThis.__lnsToggleListenerInstalled = true;
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === "lns-auto-scan") {
        if (globalThis.__lnsAutoScanHandler) {
          globalThis.__lnsAutoScanHandler(message);
        }
        sendResponse({ ok: true });
        return;
      }
      if (message?.type !== "lns-toggle") {
        return;
      }
      const open = globalThis.__lnsToggleHandler
        ? globalThis.__lnsToggleHandler()
        : false;
      sendResponse({ ok: true, open });
    });
  }

  if (document.body) {
    createOverlay();
  } else {
    document.addEventListener("DOMContentLoaded", () => createOverlay(), { once: true });
  }
})();
