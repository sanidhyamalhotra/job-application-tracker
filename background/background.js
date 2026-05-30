import {
  getAllApplications,
  getApplication,
  saveApplication,
  deleteApplication,
  getAllResumes,
  getResume,
  saveResume,
  deleteResume,
  uuid,
} from "../lib/db.js";
import { getSettings, saveSettings } from "../lib/settings.js";
import {
  scheduleFollowUp,
  clearFollowUp,
  computeFollowUpDate,
} from "../lib/reminders.js";
import { ALARM_PREFIX, DEDUPE_MS } from "../lib/constants.js";
import { getPortalFromUrl } from "../lib/portals.js";

const DASHBOARD_URL = chrome.runtime.getURL("dashboard/dashboard.html");

chrome.runtime.onInstalled.addListener(async () => {
  const settings = await getSettings();
  await chrome.storage.sync.set({ settings });
});

chrome.action.onClicked.addListener(() => openDashboard());

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm.name.startsWith(ALARM_PREFIX)) return;
  const appId = alarm.name.slice(ALARM_PREFIX.length);
  const app = await getApplication(appId);
  if (!app) return;

  await chrome.notifications.create(`followup-${appId}`, {
    type: "basic",
    iconUrl: chrome.runtime.getURL("icons/icon128.png"),
    title: "Follow up on your application",
    message: `${app.role} at ${app.company} — check in and update your status in the dashboard.`,
    priority: 1,
  });
});

chrome.notifications.onClicked.addListener(() => openDashboard());

function openDashboard() {
  chrome.tabs.query({ url: DASHBOARD_URL }, (tabs) => {
    if (tabs.length > 0) {
      chrome.tabs.update(tabs[0].id, { active: true });
      chrome.windows.update(tabs[0].windowId, { focused: true });
    } else {
      chrome.tabs.create({ url: DASHBOARD_URL });
    }
  });
}

function isDuplicate(apps, payload) {
  const now = Date.now();
  return apps.some((a) => {
    const sameJob =
      a.company.toLowerCase() === payload.company.toLowerCase() &&
      a.role.toLowerCase() === payload.role.toLowerCase();
    const sameUrl = payload.url && a.url && a.url.split("?")[0] === payload.url.split("?")[0];
    const recent = now - new Date(a.appliedAt).getTime() < DEDUPE_MS;
    return recent && (sameJob || sameUrl);
  });
}

async function buildApplication(payload) {
  const settings = await getSettings();
  const now = new Date().toISOString();
  const appliedAt = payload.appliedAt || now;
  const id = payload.id || uuid();
  const portal =
    payload.portal ||
    (payload.url ? getPortalFromUrl(payload.url).id : "other");
  const portalLabel =
    payload.portalLabel ||
    (payload.url ? getPortalFromUrl(payload.url).label : "Other");

  return {
    id,
    company: (payload.company || "").trim(),
    role: (payload.role || "").trim(),
    url: payload.url || "",
    portal,
    portalLabel,
    appliedAt,
    followUpAt:
      payload.followUpAt ||
      computeFollowUpDate(appliedAt, settings.followUpDays),
    status: payload.status || "applied",
    notes: payload.notes || "",
    resumeId: payload.resumeId || null,
    autoTracked: Boolean(payload.auto),
    createdAt: payload.createdAt || now,
    updatedAt: now,
  };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      switch (msg.type) {
        case "GET_SETTINGS":
          return sendResponse({ ok: true, data: await getSettings() });
        case "SAVE_SETTINGS":
          return sendResponse({ ok: true, data: await saveSettings(msg.payload) });
        case "LIST_APPLICATIONS":
          return sendResponse({ ok: true, data: await getAllApplications() });
        case "GET_APPLICATION":
          return sendResponse({ ok: true, data: await getApplication(msg.id) });
        case "AUTO_SAVE_APPLICATION": {
          const settings = await getSettings();
          if (settings.autoTrackEnabled === false) {
            return sendResponse({ ok: false, error: "Auto-track is disabled in settings." });
          }
          const apps = await getAllApplications();
          if (isDuplicate(apps, msg.payload)) {
            return sendResponse({ ok: false, duplicate: true });
          }
          let resumeId = null;
          if (msg.payload.resumeFile) {
            const rf = msg.payload.resumeFile;
            const resume = {
              id: uuid(),
              name: rf.name,
              mimeType: rf.mimeType,
              data: rf.data,
              label: rf.label || rf.name,
              uploadedAt: new Date().toISOString(),
            };
            await saveResume(resume);
            resumeId = resume.id;
          }
          const app = await buildApplication({
            ...msg.payload,
            resumeId,
            auto: true,
          });
          if (!app.company || !app.role) {
            return sendResponse({ ok: false, error: "Could not detect company and role." });
          }
          await saveApplication(app);
          await scheduleFollowUp(app);
          return sendResponse({ ok: true, data: app });
        }
        case "SAVE_APPLICATION": {
          const app = await buildApplication(msg.payload);
          if (!app.company || !app.role) {
            return sendResponse({ ok: false, error: "Company and role are required." });
          }
          await saveApplication(app);
          await scheduleFollowUp(app);
          return sendResponse({ ok: true, data: app });
        }
        case "UPDATE_APPLICATION": {
          const existing = await getApplication(msg.payload.id);
          if (!existing) {
            return sendResponse({ ok: false, error: "Application not found." });
          }
          const app = await buildApplication({ ...existing, ...msg.payload });
          await saveApplication(app);
          await clearFollowUp(app.id);
          await scheduleFollowUp(app);
          return sendResponse({ ok: true, data: app });
        }
        case "DELETE_APPLICATION": {
          await clearFollowUp(msg.id);
          await deleteApplication(msg.id);
          return sendResponse({ ok: true });
        }
        case "LIST_RESUMES":
          return sendResponse({ ok: true, data: await getAllResumes() });
        case "SAVE_RESUME": {
          const resume = {
            id: msg.payload.id || uuid(),
            name: msg.payload.name,
            mimeType: msg.payload.mimeType,
            data: msg.payload.data,
            label: msg.payload.label || msg.payload.name,
            uploadedAt: new Date().toISOString(),
          };
          await saveResume(resume);
          return sendResponse({
            ok: true,
            data: {
              id: resume.id,
              name: resume.name,
              label: resume.label,
              uploadedAt: resume.uploadedAt,
              mimeType: resume.mimeType,
            },
          });
        }
        case "GET_RESUME":
          return sendResponse({ ok: true, data: await getResume(msg.id) });
        case "DELETE_RESUME":
          await deleteResume(msg.id);
          return sendResponse({ ok: true });
        case "EXTRACT_PAGE": {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (!tab?.id) return sendResponse({ ok: false, error: "No active tab." });
          const [{ result }] = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: extractJobInfoInPage,
          });
          return sendResponse({ ok: true, data: result });
        }
        case "OPEN_DASHBOARD":
          openDashboard();
          return sendResponse({ ok: true });
        default:
          return sendResponse({ ok: false, error: "Unknown message type." });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err.message });
    }
  })();
  return true;
});

function extractJobInfoInPage() {
  const host = location.hostname.replace(/^www\./, "");
  const portals = [
    [/linkedin\.com/i, "LinkedIn"],
    [/indeed\.com/i, "Indeed"],
    [/greenhouse\.io/i, "Greenhouse"],
    [/lever\.co/i, "Lever"],
  ];
  let portalLabel = host;
  for (const [re, label] of portals) {
    if (re.test(host)) {
      portalLabel = label;
      break;
    }
  }

  const og = (prop) =>
    document.querySelector(`meta[property="og:${prop}"]`)?.content || "";
  const title = og("title") || document.querySelector("h1")?.textContent?.trim() || document.title;
  let company = "";
  let role = title;

  if (/linkedin\.com/i.test(host)) {
    role =
      document.querySelector(".job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title, h1")?.textContent?.trim() ||
      role;
    company =
      document.querySelector(".job-details-jobs-unified-top-card__company-name a, .jobs-unified-top-card__company-name a")?.textContent?.trim() ||
      "";
  }

  return {
    company: company.trim(),
    role: role.trim(),
    url: location.href,
    portal: portalLabel.toLowerCase(),
    portalLabel,
  };
}
