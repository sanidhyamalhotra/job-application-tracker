import { DEFAULT_SETTINGS } from "./constants.js";

export async function getSettings() {
  const { settings } = await chrome.storage.sync.get("settings");
  return { ...DEFAULT_SETTINGS, ...settings };
}

export async function saveSettings(partial) {
  const current = await getSettings();
  const settings = { ...current, ...partial };
  await chrome.storage.sync.set({ settings });
  return settings;
}
