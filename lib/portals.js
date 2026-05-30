const PORTALS = [
  { match: /linkedin\.com/i, id: "linkedin", label: "LinkedIn" },
  { match: /indeed\.com/i, id: "indeed", label: "Indeed" },
  { match: /glassdoor\.com/i, id: "glassdoor", label: "Glassdoor" },
  { match: /greenhouse\.io/i, id: "greenhouse", label: "Greenhouse" },
  { match: /lever\.co/i, id: "lever", label: "Lever" },
  { match: /workday\.com/i, id: "workday", label: "Workday" },
  { match: /myworkdayjobs\.com/i, id: "workday", label: "Workday" },
  { match: /ashbyhq\.com/i, id: "ashby", label: "Ashby" },
  { match: /jobs\.apple\.com/i, id: "apple", label: "Apple Jobs" },
  { match: /careers\.google\.com/i, id: "google", label: "Google Careers" },
];

export function getPortalFromHost(hostname = "") {
  const host = hostname.replace(/^www\./, "");
  for (const p of PORTALS) {
    if (p.match.test(host)) return { id: p.id, label: p.label };
  }
  return { id: "other", label: host || "Other" };
}

export function getPortalFromUrl(url) {
  try {
    return getPortalFromHost(new URL(url).hostname);
  } catch {
    return { id: "other", label: "Other" };
  }
}
