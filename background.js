const TARGET_NETWORK_URL = "https://www.linkedin.com/mynetwork/network-manager/people-follow/followers/";
const TARGET_MARKET_URL = "https://www.linkedin.com/search/results/people/?origin=FACETED_SEARCH&network=%5B%22S%22%2C%22O%22%5D";
const TARGET_PATH = "/mynetwork/network-manager/people-follow/followers";
const SEARCH_PEOPLE_PATH = "/search/results/people";
const SOURCE_MODE_STORAGE_KEY = "lns_ui_prefs_v1";
const PENDING_REOPEN_STORAGE_KEY = "lns_pending_reopen_v1";
const PENDING_REOPEN_MAX_AGE_MS = 120000;
const DEFAULT_TITLE = "LinkedIn Networking Search";
const ERROR_TITLE = "LinkedIn Networking Search: não consegui abrir aqui. Recarregue a página do LinkedIn e clique de novo.";

async function setActionFeedback(tabId, failed) {
  if (typeof tabId !== "number" || !chrome.action) {
    return;
  }
  try {
    await chrome.action.setBadgeText({ tabId, text: failed ? "!" : "" });
    if (failed && chrome.action.setBadgeBackgroundColor) {
      await chrome.action.setBadgeBackgroundColor({ tabId, color: "#b42318" });
    }
    await chrome.action.setTitle({ tabId, title: failed ? ERROR_TITLE : DEFAULT_TITLE });
  } catch (_) {
    // Feedback visual é opcional; nunca quebra o fluxo principal.
  }
}

async function injectIntoTab(tabId) {
  await chrome.scripting.insertCSS({
    files: ["contentScript.css"],
    target: { tabId },
  });
  await chrome.scripting.executeScript({
    files: ["shared.js", "contentScript.js"],
    target: { tabId },
  });
}

/**
 * Se o content script já está na aba, o clique alterna o painel
 * (abre/fecha) em vez de injetar de novo.
 * Retorna true quando o toggle respondeu.
 */
async function tryToggleInTab(tabId) {
  if (!chrome.tabs?.sendMessage) {
    return false;
  }
  try {
    const response = await chrome.tabs.sendMessage(tabId, { type: "lns-toggle" });
    return Boolean(response && response.ok);
  } catch (_) {
    return false;
  }
}

async function openInTab(tabId) {
  if (await tryToggleInTab(tabId)) {
    await setActionFeedback(tabId, false);
    return;
  }
  await injectIntoTab(tabId);
  await setActionFeedback(tabId, false);
}

function isLinkedInUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" && (
      parsed.hostname === "linkedin.com" || parsed.hostname === "www.linkedin.com"
    );
  } catch (_) {
    return false;
  }
}

function isTargetLinkedInPage(rawUrl) {
  if (!isLinkedInUrl(rawUrl)) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    const path = parsed.pathname.replace(/\/+$/, "");
    return path === TARGET_PATH || path === SEARCH_PEOPLE_PATH;
  } catch (_) {
    return false;
  }
}

function getPreferredModeFromStorage() {
  return new Promise((resolve) => {
    if (!chrome.storage?.local) {
      resolve("network");
      return;
    }
    chrome.storage.local.get([SOURCE_MODE_STORAGE_KEY], (result) => {
      const prefs = result?.[SOURCE_MODE_STORAGE_KEY];
      const mode = typeof prefs?.sourceMode === "string" ? prefs.sourceMode : "network";
      resolve(mode === "market" ? "market" : "network");
    });
  });
}

function getTargetUrlForMode(mode) {
  return mode === "market" ? TARGET_MARKET_URL : TARGET_NETWORK_URL;
}

function waitForTargetPageLoad(tabId, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    let timeoutId = null;
    let settled = false;

    const cleanup = () => {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
    };

    const finishResolve = () => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve();
    };

    const finishReject = (error) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(error);
    };

    const onRemoved = (removedTabId) => {
      if (removedTabId !== tabId) {
        return;
      }
      finishReject(new Error("Tab closed before target page finished loading."));
    };

    const onUpdated = (updatedTabId, changeInfo, tab) => {
      if (updatedTabId !== tabId) {
        return;
      }
      // Chegou na página alvo: injeta já, sem esperar o load completo
      // (anúncios/telemetria do LinkedIn demoram e travavam a abertura).
      // O content script espera o body se ainda não existir.
      if (!isTargetLinkedInPage(changeInfo.url || tab?.url)) {
        return;
      }
      finishResolve();
    };

    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);

    chrome.tabs.get(tabId, (tab) => {
      if (chrome.runtime.lastError || !tab) {
        return;
      }
      if (isTargetLinkedInPage(tab.url)) {
        finishResolve();
      }
    });

    timeoutId = setTimeout(() => {
      finishReject(new Error("Timed out waiting for supported LinkedIn page."));
    }, timeoutMs);
  });
}


function pageKindForUrl(rawUrl) {
  if (!isLinkedInUrl(rawUrl)) {
    return "";
  }
  try {
    const path = new URL(rawUrl).pathname.replace(/\/+$/, "");
    if (path === TARGET_PATH) {
      return "network";
    }
    if (path === SEARCH_PEOPLE_PATH) {
      return "market";
    }
  } catch (_) {
    return "";
  }
  return "";
}

function storageGet(keys) {
  return new Promise((resolve) => {
    if (!chrome.storage?.local) {
      resolve({});
      return;
    }
    chrome.storage.local.get(keys, (result) => resolve(result || {}));
  });
}

function storageRemove(keys) {
  return new Promise((resolve) => {
    if (!chrome.storage?.local) {
      resolve();
      return;
    }
    chrome.storage.local.remove(keys, () => resolve());
  });
}

/**
 * Reabre o painel depois de navegar pelos botões Ir para Rede/Mercado
 * do próprio painel. A flag é de uso único, expira em 2 minutos e só
 * vale na página do modo pedido: navegação manual do usuário, sem
 * flag, nunca recebe injeção.
 */
const reopenInFlight = new Set();

async function maybeReopenPanel(tabId, tabUrl) {
  const pageKind = pageKindForUrl(tabUrl);
  if (!pageKind || reopenInFlight.has(tabId)) {
    return;
  }
  const payload = await storageGet([PENDING_REOPEN_STORAGE_KEY]);
  const flag = payload?.[PENDING_REOPEN_STORAGE_KEY];
  if (!flag || typeof flag !== "object") {
    return;
  }
  const mode = flag.mode === "market" ? "market" : flag.mode === "network" ? "network" : "";
  const at = Number(flag.at) || 0;
  const fresh = at > 0 && Date.now() >= at && Date.now() - at <= PENDING_REOPEN_MAX_AGE_MS;
  if (!mode || mode !== pageKind || !fresh) {
    if (!fresh) {
      await storageRemove([PENDING_REOPEN_STORAGE_KEY]);
    }
    return;
  }
  reopenInFlight.add(tabId);
  try {
    await injectIntoTab(tabId);
    // Consome a flag só depois de injetar: se a injeção precoce falhar,
    // o próximo evento da aba tenta de novo dentro da validade.
    await storageRemove([PENDING_REOPEN_STORAGE_KEY]);
    await setActionFeedback(tabId, false);
    // Troca de modo já varre com o nicho atual (uma vez). Sem nicho,
    // o painel só abre. Abertura manual pelo ícone não passa por aqui.
    if (flag.autoScan && typeof flag.targetArea === "string" && flag.targetArea.trim()) {
      try {
        await chrome.tabs.sendMessage(tabId, {
          type: "lns-auto-scan",
          mode,
          targetArea: flag.targetArea,
          at,
        });
      } catch (_) {
        // Painel abriu; a pessoa clica em Buscar se a ordem se perder.
      }
    }
  } catch (_) {
    await setActionFeedback(tabId, true);
  } finally {
    reopenInFlight.delete(tabId);
  }
}

if (chrome.tabs?.onUpdated) {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    // Ao chegar na URL alvo (loading) já tenta; complete é a rede de
    // segurança se a tentativa precoce falhar. Sem flag, nada injeta.
    if (!changeInfo.url && changeInfo.status !== "complete") {
      return;
    }
    maybeReopenPanel(tabId, changeInfo.url || tab?.url || "").catch(() => {});
  });
}

chrome.action.onClicked.addListener(async (tab) => {
  const tabId = tab?.id;
  const tabUrl = tab?.url;

  try {
    // Já está numa página suportada: abre/alterna o painel aqui mesmo.
    if (typeof tabId === "number" && isTargetLinkedInPage(tabUrl)) {
      await openInTab(tabId);
      return;
    }

    // Qualquer outro lugar (inclusive outra página do LinkedIn):
    // abre uma aba nova, sem tirar a pessoa de onde ela estava.
    const preferredMode = await getPreferredModeFromStorage();
    const created = await chrome.tabs.create({ url: getTargetUrlForMode(preferredMode) });
    if (!created?.id) {
      if (typeof tabId === "number") {
        await setActionFeedback(tabId, true);
      }
      return;
    }
    await waitForTargetPageLoad(created.id);
    await openInTab(created.id);
  } catch (_) {
    if (typeof tabId === "number") {
      await setActionFeedback(tabId, true);
    }
  }
});
