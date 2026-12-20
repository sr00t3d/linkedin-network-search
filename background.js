const TARGET_NETWORK_URL = "https://www.linkedin.com/mynetwork/network-manager/people-follow/followers/";
const TARGET_MARKET_URL = "https://www.linkedin.com/search/results/people/?origin=FACETED_SEARCH&network=%5B%22S%22%2C%22O%22%5D";
const TARGET_PATH = "/mynetwork/network-manager/people-follow/followers";
const SEARCH_PEOPLE_PATH = "/search/results/people";
const SOURCE_MODE_STORAGE_KEY = "lns_ui_prefs_v1";

function injectIntoTab(tabId) {
  chrome.scripting.insertCSS({
    files: ["contentScript.css"],
    target: { tabId },
  });

  chrome.scripting.executeScript({
    files: ["contentScript.js"],
    target: { tabId },
  });
}

function safeInjectIntoTab(tabId) {
  if (typeof tabId !== "number") {
    return;
  }
  try {
    injectIntoTab(tabId);
  } catch (_) {
    // Ignore transient injection failures (navigation/race).
  }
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

function isFollowersPage(rawUrl) {
  if (!isLinkedInUrl(rawUrl)) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    const path = parsed.pathname.replace(/\/+$/, "");
    return path === TARGET_PATH;
  } catch (_) {
    return false;
  }
}

function isMarketPage(rawUrl) {
  if (!isLinkedInUrl(rawUrl)) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    const path = parsed.pathname.replace(/\/+$/, "");
    return path === SEARCH_PEOPLE_PATH;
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

function isPageMatchingMode(url, mode) {
  return mode === "market" ? isMarketPage(url) : isFollowersPage(url);
}

function waitForTargetPageLoad(tabId, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    let timeoutId = null;
    let settled = false;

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

    const cleanup = () => {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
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
      if (changeInfo.status !== "complete") {
        return;
      }
      if (!isTargetLinkedInPage(tab?.url)) {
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
      if (tab.status === "complete" && isTargetLinkedInPage(tab.url)) {
        finishResolve();
      }
    });

    timeoutId = setTimeout(() => {
      finishReject(new Error("Timed out waiting for supported LinkedIn page."));
    }, timeoutMs);
  });
}

chrome.action.onClicked.addListener(async (tab) => {
  const tabId = tab?.id;
  const tabUrl = tab?.url;
  const preferredMode = await getPreferredModeFromStorage();
  const preferredTargetUrl = getTargetUrlForMode(preferredMode);

  try {
    if (tabId && isTargetLinkedInPage(tabUrl)) {
      safeInjectIntoTab(tabId);
      return;
    }

    if (tabId && isLinkedInUrl(tabUrl)) {
      await chrome.tabs.update(tabId, { url: preferredTargetUrl });
      await waitForTargetPageLoad(tabId);
      safeInjectIntoTab(tabId);
      return;
    }

    const created = await chrome.tabs.create({ url: preferredTargetUrl });
    if (!created?.id) {
      return;
    }
    await waitForTargetPageLoad(created.id);
    safeInjectIntoTab(created.id);
  } catch (_) {
    // Keep silent for user; retry by clicking extension again.
  }
});
