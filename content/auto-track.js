(function initAutoTrack() {
  const SUCCESS_PHRASES = [
    "application sent",
    "application submitted",
    "your application was sent",
    "application was sent",
    "we received your application",
    "application has been submitted",
  ];

  const SUCCESS_SELECTORS = [
    "[data-test-application-sent-success]",
    ".artdeco-inline-feedback--success",
    ".jobs-apply-success",
    ".jpac-modal-header",
  ];

  const SUBMIT_SELECTORS = [
    'button[aria-label*="Submit application"]',
    'button[aria-label*="Submit Application"]',
    'button[data-easy-apply-next-button][aria-label*="Review"]',
    'button[data-easy-apply-next-button][aria-label*="Submit"]',
    'button.jobs-apply-button--top-card',
    'button#indeedApplyButton',
    'input[type="submit"][value*="Apply"]',
    'button[type="submit"]',
    '#submit_app',
    '.application-submit button[type="submit"]',
  ];

  let cachedJob = null;
  let pendingResume = null;
  let saveInFlight = false;
  let lastSaveKey = "";
  let lastSaveTime = 0;

  function refreshCache() {
    if (!isJobPage()) return;
    const info = extractJobInfo();
    if (info.company || info.role) {
      cachedJob = { ...info, capturedAt: Date.now() };
    }
  }

  function isResumeFile(file) {
    if (!file) return false;
    const name = (file.name || "").toLowerCase();
    const type = (file.type || "").toLowerCase();
    return (
      /\.(pdf|doc|docx)$/i.test(name) ||
      type.includes("pdf") ||
      type.includes("msword") ||
      type.includes("document")
    );
  }

  function nodeIndicatesSuccess(node) {
    if (!node) return false;
    const t = (node.textContent || "").toLowerCase();
    if (t.length > 2500 || t.length < 12) return false;
    return SUCCESS_PHRASES.some((p) => t.includes(p));
  }

  function findSuccessNode() {
    for (const sel of SUCCESS_SELECTORS) {
      const el = document.querySelector(sel);
      if (el && nodeIndicatesSuccess(el)) return el;
    }
    const nodes = document.querySelectorAll(
      ".artdeco-modal, .jobs-easy-apply-modal, [role='dialog'], [data-test-modal], .indeed-apply-popup"
    );
    for (const node of nodes) {
      if (nodeIndicatesSuccess(node)) return node;
    }
    return null;
  }

  function saveKey(job) {
    return `${job.portal}|${job.company}|${job.role}|${job.url}`;
  }

  async function fileToPayload(file) {
    const buffer = await file.arrayBuffer();
    return {
      name: file.name,
      mimeType: file.type || "application/octet-stream",
      label: `${file.name} (${new Date().toLocaleDateString()})`,
      data: buffer,
    };
  }

  async function autoSave(trigger) {
    if (saveInFlight) return;
    const job = cachedJob || (isJobPage() ? extractJobInfo() : null);
    if (!job || (!job.company && !job.role)) return;
    if (!job.company || !job.role) {
      refreshCache();
      const retry = cachedJob;
      if (!retry?.company || !retry?.role) return;
    }

    const payload = { ...(cachedJob || extractJobInfo()), auto: true, trigger };
    const key = saveKey(payload);
    const now = Date.now();
    if (key === lastSaveKey && now - lastSaveTime < 120000) return;

    saveInFlight = true;
    lastSaveKey = key;
    lastSaveTime = now;

    const message = {
      type: "AUTO_SAVE_APPLICATION",
      payload: {
        company: payload.company,
        role: payload.role,
        url: location.href,
        portal: payload.portal,
        portalLabel: payload.portalLabel,
        appliedAt: new Date().toISOString(),
      },
    };

    if (pendingResume) {
      try {
        message.payload.resumeFile = await fileToPayload(pendingResume);
      } catch {
        /* skip resume */
      }
      pendingResume = null;
    }

    chrome.runtime.sendMessage(message, (res) => {
      saveInFlight = false;
      if (res?.ok) {
        showToast(
          `Saved: ${res.data.role} at ${res.data.company} (${res.data.portalLabel})`
        );
        cachedJob = null;
      } else if (res?.duplicate) {
        showToast("Already tracked this application.");
      }
    });
  }

  function showToast(text) {
    let el = document.getElementById("jat-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "jat-toast";
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.add("jat-toast-visible");
    clearTimeout(el._hideTimer);
    el._hideTimer = setTimeout(() => el.classList.remove("jat-toast-visible"), 4500);
  }

  function onPossibleSubmit() {
    refreshCache();
    [800, 2000, 4000].forEach((ms) => {
      setTimeout(() => {
        if (findSuccessNode()) autoSave("submit-success");
      }, ms);
    });
  }

  document.addEventListener(
    "click",
    (e) => {
      const btn = e.target.closest("button, a, input[type=submit]");
      if (!btn) return;
      const label = (
        btn.getAttribute("aria-label") ||
        btn.textContent ||
        btn.value ||
        ""
      ).toLowerCase();

      const isApply =
        /easy apply|submit application|submit|apply now|continue applying|send application|complete application/.test(
          label
        ) || SUBMIT_SELECTORS.some((sel) => btn.matches?.(sel) || btn.closest?.(sel));

      if (isApply) {
        refreshCache();
        if (/easy apply/.test(label)) refreshCache();
        if (/submit|send application|done|review your application/.test(label)) {
          onPossibleSubmit(btn);
        }
      }
    },
    true
  );

  document.addEventListener(
    "change",
    (e) => {
      const input = e.target;
      if (input?.type === "file" && input.files?.[0] && isResumeFile(input.files[0])) {
        pendingResume = input.files[0];
        refreshCache();
      }
    },
    true
  );

  let mutationTimer = null;
  const observer = new MutationObserver(() => {
    refreshCache();
    clearTimeout(mutationTimer);
    mutationTimer = setTimeout(() => {
      if (findSuccessNode()) autoSave("mutation-success");
    }, 400);
  });

  function startObserver() {
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startObserver);
  } else {
    startObserver();
  }

  setInterval(refreshCache, 3000);
  refreshCache();

  let lastUrl = location.href;
  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      refreshCache();
    }
  }, 1000);
})();
