/* Shared in content script context — job-extract.js + auto-track.js */
function getPortal() {
  const host = location.hostname.replace(/^www\./, "");
  const map = [
    [/linkedin\.com/i, "LinkedIn"],
    [/indeed\.com/i, "Indeed"],
    [/glassdoor\.com/i, "Glassdoor"],
    [/greenhouse\.io/i, "Greenhouse"],
    [/lever\.co/i, "Lever"],
    [/myworkdayjobs\.com|workday\.com/i, "Workday"],
    [/ashbyhq\.com/i, "Ashby"],
  ];
  for (const [re, label] of map) {
    if (re.test(host)) return { id: label.toLowerCase(), label };
  }
  return { id: host || "other", label: host || "Other" };
}

function extractJobInfo() {
  const og = (prop) =>
    document.querySelector(`meta[property="og:${prop}"]`)?.content ||
    document.querySelector(`meta[name="${prop}"]`)?.content ||
    "";

  const title =
    og("title") ||
    document.querySelector("h1")?.textContent?.trim() ||
    document.title;

  const host = location.hostname;
  let company = og("site_name") || "";
  let role = title;

  if (/linkedin\.com/i.test(host)) {
    const selectors = {
      role: [
        ".job-details-jobs-unified-top-card__job-title",
        ".jobs-unified-top-card__job-title",
        "h1.t-24",
        ".jobs-details-top-card__job-title",
        "h1",
      ],
      company: [
        ".job-details-jobs-unified-top-card__company-name a",
        ".job-details-jobs-unified-top-card__primary-description a",
        ".jobs-unified-top-card__company-name a",
        ".jobs-details-top-card__company-url",
        "a[data-tracking-control-name*='company']",
      ],
    };
    role = pickText(selectors.role) || role;
    company = pickText(selectors.company) || company;

    const modal = document.querySelector(".jobs-easy-apply-modal, .artdeco-modal");
    if (modal) {
      const mRole = modal.querySelector("h2, h3, .jobs-easy-apply-modal__header");
      const mCo = modal.querySelector(".jobs-easy-apply-company-name, .jobs-easy-apply-modal__company-name, span.t-14");
      if (mRole) role = mRole.textContent.trim() || role;
      if (mCo) company = mCo.textContent.trim() || company;
    }
  } else if (/indeed\.com/i.test(host)) {
    role =
      document.querySelector("[data-testid='jobsearch-JobInfoHeader-title']")?.textContent?.trim() ||
      role;
    company =
      document.querySelector("[data-testid='inlineHeader-companyName'], [data-company-name]")?.textContent?.trim() ||
      company;
  } else if (/greenhouse\.io|lever\.co/i.test(host)) {
    company =
      document.querySelector(".company-name, .posting-company, .main-header-text a")?.textContent?.trim() ||
      company;
    role =
      document.querySelector(".app-title, h2, .posting-headline")?.textContent?.trim() ||
      role;
  }

  if (!company && title.includes(" at ")) {
    const parts = title.split(" at ");
    role = parts[0].trim();
    company = parts.slice(1).join(" at ").trim();
  }

  const portal = getPortal();
  return {
    company: (company || "").trim(),
    role: (role || "").trim(),
    url: location.href.split("?")[0],
    portal: portal.id,
    portalLabel: portal.label,
  };
}

function pickText(selectors) {
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    const t = el?.textContent?.trim();
    if (t && t.length < 200) return t;
  }
  return "";
}

function isJobPage() {
  const u = location.href;
  const host = location.hostname;
  if (/linkedin\.com/i.test(host)) {
    return /\/jobs\/view\//i.test(u) || /currentJobId=/i.test(u) || /\/jobs\/collections\//i.test(u);
  }
  if (/indeed\.com/i.test(host)) {
    return /viewjob|jk=/i.test(u);
  }
  if (/greenhouse\.io|lever\.co/i.test(host)) {
    return true;
  }
  return /job|career|apply|posting/i.test(u);
}
