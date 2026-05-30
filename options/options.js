import { send } from "../lib/api.js";

const form = document.getElementById("settings-form");
const saved = document.getElementById("saved");

async function load() {
  const s = await send("GET_SETTINGS");
  document.getElementById("autoTrackEnabled").checked = s.autoTrackEnabled !== false;
  document.getElementById("followUpDays").value = s.followUpDays;
  const h = String(s.reminderHour).padStart(2, "0");
  const m = String(s.reminderMinute).padStart(2, "0");
  document.getElementById("reminderTime").value = `${h}:${m}`;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const [hour, minute] = document.getElementById("reminderTime").value.split(":").map(Number);
  await send("SAVE_SETTINGS", {
    payload: {
      autoTrackEnabled: document.getElementById("autoTrackEnabled").checked,
      followUpDays: Number(document.getElementById("followUpDays").value),
      reminderHour: hour,
      reminderMinute: minute,
    },
  });
  saved.classList.remove("hidden");
  setTimeout(() => saved.classList.add("hidden"), 2000);
});

load();
