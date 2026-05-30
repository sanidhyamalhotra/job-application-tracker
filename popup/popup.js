import { send } from "../lib/api.js";
import { STATUSES } from "../lib/constants.js";

const $ = (id) => document.getElementById(id);

const statusSelect = $("app-status");
STATUSES.forEach((s) => {
  const opt = document.createElement("option");
  opt.value = s.id;
  opt.textContent = s.label;
  statusSelect.appendChild(opt);
});

$("app-applied").valueAsDate = new Date();

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    $(`tab-${btn.dataset.tab}`).classList.add("active");
  });
});

$("open-options").addEventListener("click", (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

$("fill-page").addEventListener("click", async () => {
  try {
    const data = await send("EXTRACT_PAGE");
    if (data.company) $("app-company").value = data.company;
    if (data.role) $("app-role").value = data.role;
    if (data.url) $("app-url").value = data.url;
  } catch (err) {
    alert(err.message);
  }
});

$("cancel-edit").addEventListener("click", resetForm);

$("app-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = $("app-id").value;
  const payload = {
    company: $("app-company").value,
    role: $("app-role").value,
    url: $("app-url").value,
    appliedAt: new Date($("app-applied").value).toISOString(),
    resumeId: $("app-resume").value || null,
    status: $("app-status").value,
    notes: $("app-notes").value,
  };
  if (id) payload.id = id;
  try {
    await send(id ? "UPDATE_APPLICATION" : "SAVE_APPLICATION", { payload });
    resetForm();
    await loadApplications();
    await loadResumesIntoSelect();
  } catch (err) {
    alert(err.message);
  }
});

$("resume-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const file = $("resume-file").files[0];
  if (!file) return;
  const buffer = await file.arrayBuffer();
  try {
    await send("SAVE_RESUME", {
      payload: {
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        label: $("resume-label").value.trim() || file.name,
        data: buffer,
      },
    });
    $("resume-form").reset();
    await loadResumes();
    await loadResumesIntoSelect();
  } catch (err) {
    alert(err.message);
  }
});

function resetForm() {
  $("app-form").reset();
  $("app-id").value = "";
  $("app-applied").valueAsDate = new Date();
  $("form-title").textContent = "Add application";
  $("cancel-edit").classList.add("hidden");
}

function statusLabel(id) {
  return STATUSES.find((s) => s.id === id)?.label || id;
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function isFollowUpDue(followUpAt) {
  return new Date(followUpAt) <= new Date();
}

async function loadResumesIntoSelect() {
  const resumes = await send("LIST_RESUMES");
  const select = $("app-resume");
  const current = select.value;
  select.innerHTML = '<option value="">— None —</option>';
  for (const r of resumes) {
    const opt = document.createElement("option");
    opt.value = r.id;
    opt.textContent = r.label || r.name;
    select.appendChild(opt);
  }
  select.value = current;
}

async function loadApplications() {
  const apps = await send("LIST_APPLICATIONS");
  const list = $("app-list");
  list.innerHTML = "";

  if (!apps.length) {
    list.innerHTML = '<p class="empty">No applications yet. Apply to a job and click Track on the page, or add one here.</p>';
    return;
  }

  const resumeMap = Object.fromEntries(
    (await send("LIST_RESUMES")).map((r) => [r.id, r])
  );

  for (const app of apps) {
    const li = document.createElement("li");
    const due = isFollowUpDue(app.followUpAt) && app.status === "applied";
    const resume = app.resumeId ? resumeMap[app.resumeId] : null;

    li.innerHTML = `
      <div class="role">${escapeHtml(app.role)}</div>
      <div class="meta">${escapeHtml(app.company)} · Applied ${formatDate(app.appliedAt)}</div>
      <div class="meta">
        <span class="badge">${escapeHtml(statusLabel(app.status))}</span>
        ${due ? '<span class="badge due">Follow up</span>' : ""}
        · Reminder ${formatDate(app.followUpAt)}
      </div>
      ${resume ? `<div class="meta">Resume: ${escapeHtml(resume.label || resume.name)}</div>` : ""}
      ${app.notes ? `<div class="meta">${escapeHtml(app.notes)}</div>` : ""}
      <div class="actions"></div>
    `;

    const actions = li.querySelector(".actions");

    if (app.url) {
      const link = document.createElement("a");
      link.href = app.url;
      link.target = "_blank";
      link.className = "btn";
      link.textContent = "Open job";
      actions.appendChild(link);
    }

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => startEdit(app));
    actions.appendChild(editBtn);

    if (resume) {
      const dlBtn = document.createElement("button");
      dlBtn.type = "button";
      dlBtn.className = "btn";
      dlBtn.textContent = "Resume";
      dlBtn.addEventListener("click", () => downloadResume(app.resumeId));
      actions.appendChild(dlBtn);
    }

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn danger";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", async () => {
      if (!confirm("Delete this application?")) return;
      await send("DELETE_APPLICATION", { id: app.id });
      await loadApplications();
    });
    actions.appendChild(delBtn);

    list.appendChild(li);
  }
}

function startEdit(app) {
  $("app-id").value = app.id;
  $("app-company").value = app.company;
  $("app-role").value = app.role;
  $("app-url").value = app.url || "";
  $("app-applied").value = app.appliedAt.slice(0, 10);
  $("app-resume").value = app.resumeId || "";
  $("app-status").value = app.status;
  $("app-notes").value = app.notes || "";
  $("form-title").textContent = "Edit application";
  $("cancel-edit").classList.remove("hidden");
  window.scrollTo(0, 0);
}

async function downloadResume(id) {
  const resume = await send("GET_RESUME", { id });
  const blob = new Blob([resume.data], { type: resume.mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = resume.name;
  a.click();
  URL.revokeObjectURL(url);
}

async function loadResumes() {
  const resumes = await send("LIST_RESUMES");
  const list = $("resume-list");
  list.innerHTML = "";

  if (!resumes.length) {
    list.innerHTML = '<p class="empty">Upload PDF or Word resumes to attach them to applications.</p>';
    return;
  }

  for (const r of resumes) {
    const li = document.createElement("li");
    li.innerHTML = `
      <div class="role">${escapeHtml(r.label || r.name)}</div>
      <div class="meta">${escapeHtml(r.name)} · ${formatDate(r.uploadedAt)}</div>
      <div class="actions"></div>
    `;
    const actions = li.querySelector(".actions");

    const dl = document.createElement("button");
    dl.type = "button";
    dl.className = "btn";
    dl.textContent = "Download";
    dl.addEventListener("click", () => downloadResume(r.id));
    actions.appendChild(dl);

    const del = document.createElement("button");
    del.type = "button";
    del.className = "btn danger";
    del.textContent = "Delete";
    del.addEventListener("click", async () => {
      if (!confirm("Delete this resume? Applications will keep the link but download will fail.")) return;
      await send("DELETE_RESUME", { id: r.id });
      await loadResumes();
      await loadResumesIntoSelect();
    });
    actions.appendChild(del);

    list.appendChild(li);
  }
}

function escapeHtml(str) {
  const d = document.createElement("div");
  d.textContent = str;
  return d.innerHTML;
}

loadResumesIntoSelect();
loadApplications();
loadResumes();
