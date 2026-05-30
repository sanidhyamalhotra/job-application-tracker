import { send } from "../lib/api.js";
import { STATUSES } from "../lib/constants.js";

let allApps = [];
let allResumes = [];
let statusFilter = "all";

const editDialog = document.getElementById("edit-dialog");
const editStatus = document.getElementById("edit-status");

STATUSES.forEach((s) => {
  const opt = document.createElement("option");
  opt.value = s.id;
  opt.textContent = s.label;
  editStatus.appendChild(opt);
});

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`panel-${btn.dataset.tab}`).classList.add("active");
    if (btn.dataset.tab === "status") renderStatusView();
  });
});

document.getElementById("open-settings").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

document.getElementById("edit-cancel").addEventListener("click", () => editDialog.close());

document.getElementById("edit-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await send("UPDATE_APPLICATION", {
    payload: {
      id: document.getElementById("edit-id").value,
      company: document.getElementById("edit-company").value,
      role: document.getElementById("edit-role").value,
      url: document.getElementById("edit-url").value,
      appliedAt: new Date(document.getElementById("edit-applied").value).toISOString(),
      resumeId: document.getElementById("edit-resume").value || null,
      status: document.getElementById("edit-status").value,
      notes: document.getElementById("edit-notes").value,
    },
  });
  editDialog.close();
  await refresh();
});

document.getElementById("resume-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const file = document.getElementById("resume-file").files[0];
  if (!file) return;
  await send("SAVE_RESUME", {
    payload: {
      name: file.name,
      mimeType: file.type || "application/octet-stream",
      label: document.getElementById("resume-label").value.trim() || file.name,
      data: await file.arrayBuffer(),
    },
  });
  e.target.reset();
  await refresh();
});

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

function escapeHtml(str) {
  const d = document.createElement("div");
  d.textContent = str || "";
  return d.innerHTML;
}

function renderStats() {
  const el = document.getElementById("stats");
  const counts = { total: allApps.length };
  STATUSES.forEach((s) => {
    counts[s.id] = allApps.filter((a) => a.status === s.id).length;
  });
  const due = allApps.filter(
    (a) => a.status === "applied" && new Date(a.followUpAt) <= new Date()
  ).length;

  el.innerHTML = `
    <div class="stat-card"><strong>${counts.total}</strong><span>Total</span></div>
    <div class="stat-card"><strong>${counts.applied}</strong><span>Applied</span></div>
    <div class="stat-card"><strong>${counts.interview}</strong><span>Interview</span></div>
    <div class="stat-card"><strong>${due}</strong><span>Need follow-up</span></div>
  `;
}

function buildStatusFilters() {
  const wrap = document.getElementById("status-filters");
  wrap.innerHTML = "";
  const add = (id, label, count) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `filter-btn${statusFilter === id ? " active" : ""}`;
    btn.textContent = `${label} (${count})`;
    btn.addEventListener("click", () => {
      statusFilter = id;
      buildStatusFilters();
      renderStatusView();
    });
    wrap.appendChild(btn);
  };

  add("all", "All", allApps.length);
  STATUSES.forEach((s) => {
    add(s.id, s.label, allApps.filter((a) => a.status === s.id).length);
  });
}

function renderAppCard(app, listEl) {
  const resume = app.resumeId ? allResumes.find((r) => r.id === app.resumeId) : null;
  const due = app.status === "applied" && new Date(app.followUpAt) <= new Date();
  const li = document.createElement("li");
  li.className = "app-card";
  li.innerHTML = `
    <div class="role">${escapeHtml(app.role)}</div>
    <div class="company">${escapeHtml(app.company)}</div>
    <div class="meta">
      <span class="badge portal">${escapeHtml(app.portalLabel || app.portal || "—")}</span>
      <span class="badge">${escapeHtml(statusLabel(app.status))}</span>
      ${app.autoTracked ? '<span class="badge auto">Auto-saved</span>' : ""}
      ${due ? '<span class="badge due">Follow up now</span>' : ""}
    </div>
    <div class="meta">Applied ${formatDate(app.appliedAt)} · Reminder ${formatDate(app.followUpAt)}</div>
    ${resume ? `<div class="meta">Resume: ${escapeHtml(resume.label || resume.name)}</div>` : ""}
    ${app.notes ? `<div class="meta">${escapeHtml(app.notes)}</div>` : ""}
    <div class="actions"></div>
  `;

  const actions = li.querySelector(".actions");
  if (app.url) {
    const a = document.createElement("a");
    a.href = app.url;
    a.target = "_blank";
    a.className = "btn";
    a.textContent = "Open job";
    actions.appendChild(a);
  }

  const edit = document.createElement("button");
  edit.type = "button";
  edit.className = "btn";
  edit.textContent = "Edit / Update status";
  edit.addEventListener("click", () => openEdit(app));
  actions.appendChild(edit);

  if (resume) {
    const dl = document.createElement("button");
    dl.type = "button";
    dl.className = "btn";
    dl.textContent = "Download resume";
    dl.addEventListener("click", () => downloadResume(app.resumeId));
    actions.appendChild(dl);
  }

  const del = document.createElement("button");
  del.type = "button";
  del.className = "btn danger";
  del.textContent = "Delete";
  del.addEventListener("click", async () => {
    if (!confirm("Delete this application?")) return;
    await send("DELETE_APPLICATION", { id: app.id });
    await refresh();
  });
  actions.appendChild(del);

  listEl.appendChild(li);
}

function renderList(apps, containerId) {
  const list = document.getElementById(containerId);
  list.innerHTML = "";
  if (!apps.length) {
    list.innerHTML =
      '<p class="empty">No applications yet. Apply to jobs on LinkedIn or other sites — they will appear here automatically.</p>';
    return;
  }
  apps.forEach((app) => renderAppCard(app, list));
}

function renderStatusView() {
  const filtered =
    statusFilter === "all"
      ? allApps
      : allApps.filter((a) => a.status === statusFilter);
  renderList(filtered, "app-list-status");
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

function openEdit(app) {
  document.getElementById("edit-id").value = app.id;
  document.getElementById("edit-company").value = app.company;
  document.getElementById("edit-role").value = app.role;
  document.getElementById("edit-portal").value = app.portalLabel || app.portal || "";
  document.getElementById("edit-url").value = app.url || "";
  document.getElementById("edit-applied").value = app.appliedAt.slice(0, 10);
  document.getElementById("edit-status").value = app.status;
  document.getElementById("edit-notes").value = app.notes || "";

  const sel = document.getElementById("edit-resume");
  sel.innerHTML = '<option value="">— None —</option>';
  allResumes.forEach((r) => {
    const opt = document.createElement("option");
    opt.value = r.id;
    opt.textContent = r.label || r.name;
    sel.appendChild(opt);
  });
  sel.value = app.resumeId || "";
  editDialog.showModal();
}

function renderResumes() {
  const list = document.getElementById("resume-list");
  list.innerHTML = "";
  if (!allResumes.length) {
    list.innerHTML = '<p class="empty">Resumes appear here when captured from applications or uploaded manually.</p>';
    return;
  }
  for (const r of allResumes) {
    const li = document.createElement("li");
    li.className = "app-card";
    li.innerHTML = `
      <div class="role">${escapeHtml(r.label || r.name)}</div>
      <div class="meta">${escapeHtml(r.name)} · ${formatDate(r.uploadedAt)}</div>
      <div class="actions"></div>
    `;
    const actions = li.querySelector(".actions");
    const dl = document.createElement("button");
    dl.className = "btn";
    dl.textContent = "Download";
    dl.addEventListener("click", () => downloadResume(r.id));
    actions.appendChild(dl);
    const del = document.createElement("button");
    del.className = "btn danger";
    del.textContent = "Delete";
    del.addEventListener("click", async () => {
      if (!confirm("Delete resume?")) return;
      await send("DELETE_RESUME", { id: r.id });
      await refresh();
    });
    actions.appendChild(del);
    list.appendChild(li);
  }
}

async function refresh() {
  allApps = await send("LIST_APPLICATIONS");
  allResumes = await send("LIST_RESUMES");
  renderStats();
  renderList(allApps, "app-list-all");
  buildStatusFilters();
  renderStatusView();
  renderResumes();
}

refresh();
setInterval(refresh, 8000);
