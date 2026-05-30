export const DB_NAME = "JobTrackerDB";
export const DB_VERSION = 1;

export const STATUSES = [
  { id: "applied", label: "Applied" },
  { id: "screening", label: "Screening" },
  { id: "interview", label: "Interview" },
  { id: "offer", label: "Offer" },
  { id: "rejected", label: "Rejected" },
  { id: "ghosted", label: "No response" },
  { id: "withdrawn", label: "Withdrawn" },
];

export const DEFAULT_SETTINGS = {
  followUpDays: 10,
  reminderHour: 10,
  reminderMinute: 0,
  autoTrackEnabled: true,
};

export const ALARM_PREFIX = "followup-";

export const DEDUPE_MS = 120000;
