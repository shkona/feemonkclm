// Turns every column the API returns for a lead into a readable label/value pair,
// so new columns show up on the Lead screen without code changes.

const ACRONYMS = { gst: "GST", url: "URL", id: "ID", roi: "ROI", emi: "EMI", pf: "PF", pan: "PAN", kyc: "KYC", cin: "CIN", mou: "MOU", cibil: "CIBIL" };

const LABELS = {
  business_type: "Entity Type",
  institute_type: "Institute Type",
  org_type: "Organization Type",
  estd_year: "Established Year",
  gst_registered: "GST Registered",
  legal_name: "Legal Name",
};

// Already shown elsewhere on the screen, or purely technical
const HIDDEN = new Set([
  "id", "name", "legal_name", "website", "source", "org_type", "industry",
  "contact_name", "contact_email", "contact_phone", "turnover", "num_students", "state",
  "created_by", "users", "created_at", "updated_at", "next_followup_date", "next_followup_time",
  "notes", "status", "rejection_reason", "rejected_at", "rejected_by",
]);

export function labelFor(key) {
  if (LABELS[key]) return LABELS[key];
  return key.split("_").map(w => ACRONYMS[w] || w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

function isPresent(v) {
  if (v === null || v === undefined || v === "") return false;
  if (typeof v === "number" && v === 0) return false;
  if (typeof v === "object") return false;
  return true;
}

export function formatValue(key, v) {
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return /year/i.test(key) ? String(v) : v.toLocaleString("en-IN");
  if (typeof v === "string" && /(_at|_date|date)$/.test(key) && /^\d{4}-\d{2}-\d{2}/.test(v)) {
    const d = new Date(v);
    if (!isNaN(d)) return d.toLocaleDateString("en-IN");
  }
  return String(v);
}

// hiddenKeys: extra columns the caller already displays (for example the lender status columns)
export function getExtraFields(lead, hiddenKeys = []) {
  const hidden = new Set(hiddenKeys);
  return Object.entries(lead || {})
    .filter(([k, v]) => !HIDDEN.has(k) && !hidden.has(k) && !k.endsWith("_id") && isPresent(v))
    .map(([k, v]) => ({ key: k, label: labelFor(k), value: formatValue(k, v) }));
}

export function websiteHref(url) {
  return /^https?:\/\//i.test(url) ? url : "https://" + url;
}
