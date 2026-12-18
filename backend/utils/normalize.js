const TERRITORY_ALIAS_MAP = {
  chennai: "Chennai",
  madras: "Chennai",
  madurai: "Madurai",
  mdu: "Madurai",
  karur: "Karur",
  tirupur: "Tirupur",
  tiruppur: "Tirupur",
  vellore: "Vellore",
  thanjavur: "Thanjavur",
  tanjore: "Thanjavur",
  dindigul: "Dindigul",
  coimbatore: "Coimbatore",
  cbe: "Coimbatore",
  trichy: "Trichy",
  tiruchirappalli: "Trichy",
  tirunelveli: "Tirunelveli",
  nellai: "Tirunelveli",
  erode: "Erode",
  salem: "Salem"
};

const CANONICAL_TERRITORIES = [
  "Chennai",
  "Coimbatore",
  "Dindigul",
  "Erode",
  "Karur",
  "Madurai",
  "Salem",
  "Thanjavur",
  "Tirunelveli",
  "Tirupur",
  "Trichy",
  "Vellore"
];

const FOLLOW_UP_REMARK_PATTERNS = [
  "pending",
  "not available",
  "closed",
  "not as per norms",
  "better margin",
  "next week",
  "complaint",
  "issue",
  "follow"
];

/**
 * Normalizes inconsistent town/territory names from imported CSV records.
 */
function normalizeTerritory(rawTown) {
  const cleaned = String(rawTown || "").trim();
  if (!cleaned) return "Unknown";
  const mapped = TERRITORY_ALIAS_MAP[cleaned.toLowerCase()];
  if (mapped) return mapped;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
}

/**
 * Builds a case-insensitive regex matching all raw Town aliases for a canonical territory.
 */
function buildTerritoryTownQuery(territory) {
  const canonical = normalizeTerritory(territory);
  const aliases = Object.entries(TERRITORY_ALIAS_MAP)
    .filter(([, target]) => target === canonical)
    .map(([alias]) => alias);

  if (aliases.length === 0) {
    return { $regex: new RegExp(`^${escapeRegex(String(territory).trim())}$`, "i") };
  }

  return { $regex: new RegExp(`^(${aliases.map(escapeRegex).join("|")})$`, "i") };
}

/**
 * Normalizes inconsistent outlet status strings (e.g., ACTIVE, active, Active).
 */
function normalizeStatus(rawStatus) {
  const cleaned = String(rawStatus || "").trim().toLowerCase();
  if (!cleaned) return "Unknown";
  if (cleaned === "active") return "Active";
  if (cleaned === "dormant") return "Dormant";
  if (cleaned === "inactive") return "Inactive";
  if (cleaned === "hold") return "Hold";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Normalizes inconsistent visit purpose labels.
 */
function normalizePurpose(rawPurpose) {
  const cleaned = String(rawPurpose || "").trim().toLowerCase();
  if (!cleaned) return "Unspecified";
  if (cleaned === "followup" || cleaned === "follow up" || cleaned === "follow-up") {
    return "Follow up";
  }
  if (cleaned === "routine" || cleaned === "routine visit") {
    return "Routine visit";
  }
  if (cleaned === "stock check") return "Stock check";
  if (cleaned === "new onboarding") return "New onboarding";
  if (cleaned === "collection") return "Collection";
  if (cleaned === "complaint") return "Complaint";
  if (cleaned === "order") return "Order";
  return String(rawPurpose).trim();
}

/**
 * Converts mixed DD/MM/YYYY and YYYY-MM-DD date strings into YYYY-MM-DD for consistent sorting.
 */
function normalizeDate(rawDate) {
  const value = String(rawDate || "").trim();
  if (!value) return "";

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  const ddmmyyyy = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (ddmmyyyy) {
    const [, dd, mm, yyyy] = ddmmyyyy;
    return `${yyyy}-${mm}-${dd}`;
  }

  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }

  return value;
}

/**
 * Parses numeric values safely from CSV string fields.
 */
function toNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

/**
 * Computes visit duration in whole minutes from HH:MM check-in and check-out strings.
 */
function computeDurationMinutes(checkIn, checkOut) {
  const parseMinutes = (hhmm) => {
    const match = String(hhmm || "").trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return null;
    const hours = Number(match[1]);
    const mins = Number(match[2]);
    if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
    return hours * 60 + mins;
  };

  const start = parseMinutes(checkIn);
  const end = parseMinutes(checkOut);
  if (start === null || end === null) return null;
  if (end < start) return null;
  return end - start;
}

/**
 * Evaluates whether a visit requires manager or BDM follow-up based on checklist, purpose, or remarks.
 */
function evaluateFollowUp(visit) {
  const reasons = [];
  const purpose = normalizePurpose(visit.Purpose);
  const remarks = String(visit.Remarks || "").trim();
  const remarksLower = remarks.toLowerCase();

  if (visit.checklist && visit.checklist.followUpRequired === true) {
    reasons.push(visit.checklist.followUpNotes?.trim() || "Checklist flagged follow-up required");
  }
  if (purpose === "Follow up" || purpose === "Complaint" || purpose === "Collection") {
    reasons.push(`Purpose: ${purpose}`);
  }
  if (remarks && FOLLOW_UP_REMARK_PATTERNS.some((p) => remarksLower.includes(p))) {
    reasons.push(`Remark: ${remarks}`);
  }

  return {
    required: reasons.length > 0,
    reasons
  };
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

module.exports = {
  CANONICAL_TERRITORIES,
  normalizeTerritory,
  buildTerritoryTownQuery,
  normalizeStatus,
  normalizePurpose,
  normalizeDate,
  toNumber,
  computeDurationMinutes,
  evaluateFollowUp,
  escapeRegex
};
