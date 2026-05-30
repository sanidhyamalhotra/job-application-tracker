import { ALARM_PREFIX } from "./constants.js";
import { getSettings } from "./settings.js";

export function alarmName(appId) {
  return `${ALARM_PREFIX}${appId}`;
}

export function computeFollowUpDate(appliedAt, followUpDays) {
  const d = new Date(appliedAt);
  d.setDate(d.getDate() + followUpDays);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

export async function scheduleFollowUp(app) {
  const settings = await getSettings();
  const when = new Date(app.followUpAt);
  when.setHours(settings.reminderHour, settings.reminderMinute, 0, 0);
  if (when.getTime() <= Date.now()) {
    when.setDate(when.getDate() + 1);
  }
  await chrome.alarms.create(alarmName(app.id), { when: when.getTime() });
}

export async function clearFollowUp(appId) {
  await chrome.alarms.clear(alarmName(appId));
}
