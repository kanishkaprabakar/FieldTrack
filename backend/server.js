const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config();

const {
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
} = require("./utils/normalize");

const app = express();

const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("CORS policy: Origin not allowed"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
  })
);
app.use(express.json());

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/fieldtrack";
const PORT = Number(process.env.PORT) || 5000;

mongoose
  .connect(MONGODB_URI)
  .then(() => console.log("MongoDB Connected Successfully!"))
  .catch((err) => console.error("MongoDB Error:", err));

const db = () => mongoose.connection.db;

/**
 * Ensures MongoDB is connected before executing queries.
 */
function requireDb(req, res, next) {
  if (mongoose.connection.readyState !== 1 || !db()) {
    return res.status(503).json({ error: "Database connection is not ready." });
  }
  return next();
}

/**
 * Formats an outlet document with normalized display/filter fields while preserving original keys.
 */
function formatOutlet(outlet) {
  const lat = outlet.Latitude !== undefined && outlet.Latitude !== "" ? Number(outlet.Latitude) : null;
  const lng = outlet.Longitude !== undefined && outlet.Longitude !== "" ? Number(outlet.Longitude) : null;
  return {
    ...outlet,
    normalizedTown: normalizeTerritory(outlet.Town),
    normalizedStatus: normalizeStatus(outlet.Status),
    normalizedOnboarded: normalizeDate(outlet.Onboarded),
    latitudeNum: Number.isFinite(lat) ? lat : null,
    longitudeNum: Number.isFinite(lng) ? lng : null
  };
}

/**
 * Builds shared analytics maps across BDMs, outlets, billing, and visits.
 */
async function loadAnalyticsSnapshot() {
  const database = db();
  const [bdms, outlets, visits, billing] = await Promise.all([
    database.collection("bdms").find({}).toArray(),
    database.collection("outlets").find({}).toArray(),
    database.collection("visits").find({}).toArray(),
    database.collection("billing").find({}).toArray()
  ]);

  const outletByCode = new Map();
  const territoryOutletCounts = new Map();
  const territoryActiveCounts = new Map();
  const statusBreakdown = { Active: 0, Dormant: 0, Hold: 0, Inactive: 0, Unknown: 0 };

  for (const outlet of outlets) {
    const code = outlet["Outlet Code"];
    const territory = normalizeTerritory(outlet.Town);
    const status = normalizeStatus(outlet.Status);
    outletByCode.set(code, { ...outlet, normalizedTown: territory, normalizedStatus: status });

    territoryOutletCounts.set(territory, (territoryOutletCounts.get(territory) || 0) + 1);
    if (status === "Active") {
      territoryActiveCounts.set(territory, (territoryActiveCounts.get(territory) || 0) + 1);
    }
    statusBreakdown[status] = (statusBreakdown[status] || 0) + 1;
  }

  const billingByOutlet = new Map();
  const billingByTerritory = new Map();
  let totalBilling = 0;
  let totalUnits = 0;

  for (const row of billing) {
    const value = toNumber(row.Value, 0);
    const units = toNumber(row.Units, 0);
    totalBilling += value;
    totalUnits += units;

    const code = row["Outlet Code"];
    const current = billingByOutlet.get(code) || { totalValue: 0, totalUnits: 0 };
    current.totalValue += value;
    current.totalUnits += units;
    billingByOutlet.set(code, current);

    const outlet = outletByCode.get(code);
    const territory = outlet ? outlet.normalizedTown : "Unknown";
    billingByTerritory.set(territory, (billingByTerritory.get(territory) || 0) + value);
  }

  const bdmTerritoryMap = new Map(
    bdms.map((b) => [b["BDM Code"], normalizeTerritory(b.Territory)])
  );
  const visitsByBdm = new Map();
  const visitsByTerritory = new Map();
  const visitedOutletsGlobal = new Set();
  const latestVisitByOutlet = new Map();

  for (const visit of visits) {
    const bdmCode = visit["BDM Code"];
    const outletCode = visit["Outlet Code"];
    const duration = toNumber(visit["Duration (mins)"], NaN);
    const normDate = normalizeDate(visit["Visit Date"]);
    const followUp = evaluateFollowUp(visit);

    if (outletCode) visitedOutletsGlobal.add(outletCode);

    const outlet = outletByCode.get(outletCode);
    const territory = outlet ? outlet.normalizedTown : "Unknown";
    visitsByTerritory.set(territory, (visitsByTerritory.get(territory) || 0) + 1);

    if (!visitsByBdm.has(bdmCode)) {
      visitsByBdm.set(bdmCode, {
        visitsCompleted: 0,
        outletsSet: new Set(),
        inTerritorySet: new Set(),
        durationSum: 0,
        durationCount: 0,
        followUpsLogged: 0,
        checklistsCompleted: 0,
        lastVisitDate: ""
      });
    }
    const stat = visitsByBdm.get(bdmCode);
    stat.visitsCompleted += 1;
    if (outletCode) {
      stat.outletsSet.add(outletCode);
      if (territory === bdmTerritoryMap.get(bdmCode)) {
        stat.inTerritorySet.add(outletCode);
      }
    }
    if (Number.isFinite(duration) && duration >= 0) {
      stat.durationSum += duration;
      stat.durationCount += 1;
    }
    if (followUp.required) stat.followUpsLogged += 1;
    if (visit.checklist && Object.keys(visit.checklist).length > 0) {
      stat.checklistsCompleted += 1;
    }
    if (normDate && normDate > stat.lastVisitDate) {
      stat.lastVisitDate = normDate;
    }

    if (outletCode) {
      const currentLatest = latestVisitByOutlet.get(outletCode);
      const visitKey = `${normDate}_${String(visit["Visit ID"] || "")}`;
      if (!currentLatest || visitKey > currentLatest.visitKey) {
        latestVisitByOutlet.set(outletCode, { visitKey, normDate, visit, outlet, territory, followUp });
      }
    }
  }

  const followUpOutlets = [];
  for (const [outletCode, entry] of latestVisitByOutlet.entries()) {
    if (entry.followUp.required) {
      followUpOutlets.push({
        outletCode,
        outletName: entry.outlet?.["Outlet Name"] || entry.visit["Outlet Name"] || outletCode,
        territory: entry.territory,
        status: entry.outlet?.normalizedStatus || "Unknown",
        bdmCode: entry.visit["BDM Code"],
        bdmName: entry.visit["BDM Name"] || "",
        lastVisitDate: entry.normDate || entry.visit["Visit Date"] || "",
        purpose: normalizePurpose(entry.visit.Purpose),
        reasons: entry.followUp.reasons,
        hasChecklist: Boolean(entry.visit.checklist && Object.keys(entry.visit.checklist).length > 0)
      });
    }
  }

  const bdmPerformance = bdms.map((bdm) => {
    const code = bdm["BDM Code"];
    const territory = normalizeTerritory(bdm.Territory);
    const stat = visitsByBdm.get(code) || {
      visitsCompleted: 0,
      outletsSet: new Set(),
      inTerritorySet: new Set(),
      durationSum: 0,
      durationCount: 0,
      followUpsLogged: 0,
      checklistsCompleted: 0,
      lastVisitDate: ""
    };

    const territoryOutlets = territoryOutletCounts.get(territory) || 0;
    const outletsCovered = stat.outletsSet.size;
    const inTerritoryCovered = stat.inTerritorySet.size;
    const coveragePct =
      territoryOutlets > 0 ? Math.min(100, Math.round((inTerritoryCovered / territoryOutlets) * 100)) : 0;

    return {
      ...bdm,
      bdmCode: code,
      normalizedTerritory: territory,
      visitsCompleted: stat.visitsCompleted,
      outletsCovered,
      inTerritoryCovered,
      territoryOutlets,
      coveragePct,
      totalBilling: billingByTerritory.get(territory) || 0,
      avgDurationMins: stat.durationCount > 0 ? Math.round(stat.durationSum / stat.durationCount) : 0,
      followUpsLogged: stat.followUpsLogged,
      checklistsCompleted: stat.checklistsCompleted,
      lastVisitDate: stat.lastVisitDate
    };
  });

  const territoryCoverage = CANONICAL_TERRITORIES.map((territory) => ({
    territory,
    outlets: territoryOutletCounts.get(territory) || 0,
    activeOutlets: territoryActiveCounts.get(territory) || 0,
    visits: visitsByTerritory.get(territory) || 0,
    billing: billingByTerritory.get(territory) || 0
  }));

  return {
    bdms,
    outlets,
    visits,
    billing,
    outletByCode,
    billingByOutlet,
    statusBreakdown,
    totalBilling,
    totalUnits,
    bdmPerformance,
    territoryCoverage,
    visitedOutletsCount: visitedOutletsGlobal.size,
    followUpOutlets: followUpOutlets.sort((a, b) =>
      b.lastVisitDate.localeCompare(a.lastVisitDate)
    )
  };
}

app.get("/", (req, res) => {
  res.send("FieldTrack Backend is running!");
});

app.get("/api/health", (req, res) => {
  const readyState = mongoose.connection.readyState;
  res.json({
    status: readyState === 1 ? "ok" : "degraded",
    database: readyState === 1 ? "connected" : "disconnected",
    timestamp: new Date().toISOString()
  });
});

// Manager dashboard statistics + business insights
app.get("/api/dashboard", requireDb, async (req, res) => {
  try {
    const snapshot = await loadAnalyticsSnapshot();
    const activeOutlets = snapshot.statusBreakdown.Active || 0;

    const topTerritory = [...snapshot.territoryCoverage].sort((a, b) => b.billing - a.billing)[0];
    const topBdm = [...snapshot.bdmPerformance].sort((a, b) => b.visitsCompleted - a.visitsCompleted)[0];
    const lowCoverageBdm = [...snapshot.bdmPerformance].sort((a, b) => a.coveragePct - b.coveragePct)[0];
    const unvisitedOutlets = Math.max(0, snapshot.outlets.length - snapshot.visitedOutletsCount);
    const activeRatePct = snapshot.outlets.length > 0
      ? Math.round((activeOutlets / snapshot.outlets.length) * 100)
      : 0;

    const insights = [
      topTerritory
        ? {
            title: "Top Revenue Territory",
            detail: `${topTerritory.territory} leads with ₹${(topTerritory.billing / 10000000).toFixed(2)} Cr across ${topTerritory.outlets} outlets.`
          }
        : null,
      topBdm
        ? {
            title: "Highest Field Activity",
            detail: `${topBdm.Name} (${topBdm.normalizedTerritory}) completed ${topBdm.visitsCompleted} visits covering ${topBdm.outletsCovered} outlets.`
          }
        : null,
      {
        title: "Outlet Activation & Follow-ups",
        detail: `${activeRatePct}% of outlets (${activeOutlets}/${snapshot.outlets.length}) are active; ${snapshot.followUpOutlets.length} outlets have follow-up flags.`
      },
      lowCoverageBdm
        ? {
            title: "Territory Coverage Watch",
            detail: `${lowCoverageBdm.normalizedTerritory} (${lowCoverageBdm.Name}) has ${unvisitedOutlets} unvisited outlets network-wide and ${lowCoverageBdm.outletsCovered} covered in-territory.`
          }
        : null
    ].filter(Boolean);

    res.json({
      totalOutlets: snapshot.outlets.length,
      activeOutlets,
      totalBDMs: snapshot.bdms.length,
      totalVisits: snapshot.visits.length,
      totalBilling: snapshot.totalBilling,
      totalUnits: snapshot.totalUnits,
      statusBreakdown: snapshot.statusBreakdown,
      bdmPerformance: snapshot.bdmPerformance,
      territoryCoverage: snapshot.territoryCoverage,
      followUpCount: snapshot.followUpOutlets.length,
      visitedOutletsCount: snapshot.visitedOutletsCount,
      insights
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get outlets with optional pagination, search, territory, status, type, and coordinate filters
app.get("/api/outlets", requireDb, async (req, res) => {
  try {
    const {
      search = "",
      territory = "",
      status = "",
      type = "",
      hasCoords = "",
      page,
      limit,
      paginated
    } = req.query;

    const conditions = [];
    const trimmedSearch = String(search).trim();
    if (trimmedSearch) {
      const regex = new RegExp(escapeRegex(trimmedSearch), "i");
      conditions.push({
        $or: [
          { "Outlet Code": regex },
          { "Outlet Name": regex },
          { Town: regex },
          { "Owner Name": regex },
          { Type: regex },
          { Phone: regex }
        ]
      });
    }

    if (territory && territory !== "All") {
      conditions.push({ Town: buildTerritoryTownQuery(String(territory)) });
    }

    if (status && status !== "All") {
      if (String(status).toLowerCase() === "unknown") {
        conditions.push({ $or: [{ Status: "" }, { Status: { $exists: false } }] });
      } else {
        conditions.push({ Status: new RegExp(`^${escapeRegex(String(status).trim())}$`, "i") });
      }
    }

    if (type && type !== "All") {
      conditions.push({ Type: String(type).trim() });
    }

    if (hasCoords === "true") {
      conditions.push({
        Latitude: { $nin: [null, ""] },
        Longitude: { $nin: [null, ""] }
      });
    }

    const query = conditions.length > 0 ? { $and: conditions } : {};
    const wantsPagination = paginated === "true" || page !== undefined;

    if (!wantsPagination) {
      const numericLimit = limit === "all" ? 0 : Math.min(Number(limit) || 100, 2000);
      const cursor = db().collection("outlets").find(query).sort({ "Outlet Code": 1 });
      if (numericLimit > 0) cursor.limit(numericLimit);
      const outlets = await cursor.toArray();
      return res.json(outlets.map(formatOutlet));
    }

    const currentPage = Math.max(1, Number(page) || 1);
    const pageLimit = Math.min(Math.max(1, Number(limit) || 25), 1000);
    const skip = (currentPage - 1) * pageLimit;

    const [total, rawItems, rawTypes] = await Promise.all([
      db().collection("outlets").countDocuments(query),
      db()
        .collection("outlets")
        .find(query)
        .sort({ "Outlet Code": 1 })
        .skip(skip)
        .limit(pageLimit)
        .toArray(),
      db().collection("outlets").distinct("Type")
    ]);

    res.json({
      items: rawItems.map(formatOutlet),
      total,
      page: currentPage,
      limit: pageLimit,
      totalPages: Math.max(1, Math.ceil(total / pageLimit)),
      filters: {
        territories: CANONICAL_TERRITORIES,
        statuses: ["Active", "Dormant", "Hold", "Inactive", "Unknown"],
        types: rawTypes.filter(Boolean).sort()
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single outlet detail with billing history, recent visits, and territory BDM
app.get("/api/outlets/:code", requireDb, async (req, res) => {
  try {
    const code = String(req.params.code || "").trim();
    const outlet = await db().collection("outlets").findOne({ "Outlet Code": code });
    if (!outlet) {
      return res.status(404).json({ error: `Outlet ${code} not found.` });
    }

    const territory = normalizeTerritory(outlet.Town);
    const [billingRows, recentVisitsRaw, bdms] = await Promise.all([
      db().collection("billing").find({ "Outlet Code": code }).sort({ Month: 1 }).toArray(),
      db().collection("visits").find({ "Outlet Code": code }).sort({ _id: -1 }).limit(25).toArray(),
      db().collection("bdms").find({}).toArray()
    ]);

    const assignedBdm = bdms.find((b) => normalizeTerritory(b.Territory) === territory) || null;
    const totalBillingValue = billingRows.reduce((sum, r) => sum + toNumber(r.Value, 0), 0);
    const totalUnits = billingRows.reduce((sum, r) => sum + toNumber(r.Units, 0), 0);

    const recentVisits = recentVisitsRaw.map((v) => ({
      ...v,
      normalizedDate: normalizeDate(v["Visit Date"]),
      normalizedPurpose: normalizePurpose(v.Purpose),
      followUp: evaluateFollowUp(v)
    }));

    res.json({
      outlet: formatOutlet(outlet),
      bdm: assignedBdm,
      billingSummary: {
        totalValue: totalBillingValue,
        totalUnits,
        monthsCount: billingRows.length
      },
      billingHistory: billingRows.map((b) => ({
        month: b.Month,
        units: toNumber(b.Units, 0),
        value: toNumber(b.Value, 0)
      })),
      recentVisits
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get BDMs with performance metrics
app.get("/api/bdms", requireDb, async (req, res) => {
  try {
    const snapshot = await loadAnalyticsSnapshot();
    res.json(snapshot.bdmPerformance);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get individual BDM detail profile
app.get("/api/bdms/:code", requireDb, async (req, res) => {
  try {
    const code = String(req.params.code || "").trim();
    const snapshot = await loadAnalyticsSnapshot();
    const bdm = snapshot.bdmPerformance.find((b) => b["BDM Code"] === code);
    if (!bdm) {
      return res.status(404).json({ error: `BDM ${code} not found.` });
    }

    const bdmVisits = snapshot.visits
      .filter((v) => v["BDM Code"] === code)
      .map((v) => ({
        ...v,
        normalizedDate: normalizeDate(v["Visit Date"]),
        normalizedPurpose: normalizePurpose(v.Purpose),
        followUp: evaluateFollowUp(v)
      }))
      .sort((a, b) => b.normalizedDate.localeCompare(a.normalizedDate));

    const purposeCounts = {};
    for (const v of bdmVisits) {
      purposeCounts[v.normalizedPurpose] = (purposeCounts[v.normalizedPurpose] || 0) + 1;
    }

    const territoryOutlets = snapshot.outlets
      .filter((o) => normalizeTerritory(o.Town) === bdm.normalizedTerritory)
      .slice(0, 50)
      .map(formatOutlet);

    res.json({
      bdm,
      purposeBreakdown: Object.entries(purposeCounts).map(([purpose, count]) => ({ purpose, count })),
      recentVisits: bdmVisits.slice(0, 20),
      territoryOutlets
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// List, search, filter, and paginate visits
app.get("/api/visits", requireDb, async (req, res) => {
  try {
    const {
      search = "",
      bdmCode = "",
      outletCode = "",
      purpose = "",
      territory = "",
      dateFrom = "",
      dateTo = "",
      hasChecklist = "",
      followUpOnly = "",
      page = "1",
      limit = "25"
    } = req.query;

    const [rawVisits, outlets] = await Promise.all([
      db().collection("visits").find({}).toArray(),
      db().collection("outlets").find({}, { projection: { "Outlet Code": 1, Town: 1, "Outlet Name": 1 } }).toArray()
    ]);

    const outletMap = new Map(outlets.map((o) => [o["Outlet Code"], o]));
    const searchTerm = String(search).trim().toLowerCase();
    const normTerritoryFilter = territory && territory !== "All" ? normalizeTerritory(String(territory)) : "";
    const normPurposeFilter = purpose && purpose !== "All" ? normalizePurpose(String(purpose)) : "";

    const enriched = rawVisits.map((v) => {
      const outlet = outletMap.get(v["Outlet Code"]);
      const normalizedDate = normalizeDate(v["Visit Date"]);
      const normalizedPurpose = normalizePurpose(v.Purpose);
      const outletTerritory = outlet ? normalizeTerritory(outlet.Town) : "Unknown";
      const followUp = evaluateFollowUp(v);
      const durationNum = toNumber(v["Duration (mins)"], NaN);
      const checklistDone = Boolean(v.checklist && Object.keys(v.checklist).length > 0);
      const gpsCaptured = Boolean(v.gps && Number.isFinite(Number(v.gps.latitude)) && Number.isFinite(Number(v.gps.longitude)));

      return {
        ...v,
        "Outlet Name": v["Outlet Name"] || outlet?.["Outlet Name"] || "",
        normalizedDate,
        normalizedPurpose,
        territory: outletTerritory,
        followUp,
        checklistDone,
        gpsCaptured,
        durationNum: Number.isFinite(durationNum) ? durationNum : null
      };
    });

    const filtered = enriched.filter((v) => {
      if (bdmCode && bdmCode !== "All" && v["BDM Code"] !== bdmCode) return false;
      if (outletCode && v["Outlet Code"] !== outletCode) return false;
      if (normPurposeFilter && v.normalizedPurpose !== normPurposeFilter) return false;
      if (normTerritoryFilter && v.territory !== normTerritoryFilter) return false;
      if (dateFrom && v.normalizedDate < String(dateFrom)) return false;
      if (dateTo && v.normalizedDate > String(dateTo)) return false;
      if (hasChecklist === "true" && !v.checklistDone) return false;
      if (followUpOnly === "true" && !v.followUp.required) return false;
      if (searchTerm) {
        const hay = [
          v["Visit ID"],
          v["BDM Code"],
          v["BDM Name"],
          v["Outlet Code"],
          v["Outlet Name"],
          v.Remarks,
          v.normalizedPurpose,
          v.territory
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(searchTerm)) return false;
      }
      return true;
    });

    // Sort newest dates and newly created visits first
    filtered.sort((a, b) => {
      const dateCmp = (b.normalizedDate || "").localeCompare(a.normalizedDate || "");
      if (dateCmp !== 0) return dateCmp;
      return String(b["Visit ID"] || "").localeCompare(String(a["Visit ID"] || ""));
    });

    const currentPage = Math.max(1, Number(page) || 1);
    const pageLimit = Math.min(Math.max(1, Number(limit) || 25), 200);
    const start = (currentPage - 1) * pageLimit;
    const items = filtered.slice(start, start + pageLimit);

    let durSum = 0;
    let durCount = 0;
    let withChecklist = 0;
    let withGps = 0;
    let followUpFlagged = 0;

    for (const v of filtered) {
      if (v.durationNum !== null && v.durationNum >= 0) {
        durSum += v.durationNum;
        durCount += 1;
      }
      if (v.checklistDone) withChecklist += 1;
      if (v.gpsCaptured) withGps += 1;
      if (v.followUp.required) followUpFlagged += 1;
    }

    res.json({
      items,
      total: filtered.length,
      page: currentPage,
      limit: pageLimit,
      totalPages: Math.max(1, Math.ceil(filtered.length / pageLimit)),
      summary: {
        totalMatching: filtered.length,
        withChecklist,
        withGps,
        followUpFlagged,
        avgDurationMins: durCount > 0 ? Math.round(durSum / durCount) : 0
      },
      filters: {
        purposes: [
          "Collection",
          "Complaint",
          "Follow up",
          "New onboarding",
          "Order",
          "Routine visit",
          "Stock check"
        ],
        territories: CANONICAL_TERRITORIES
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create / Check-in a new visit (validates BDM, Outlet, timestamps, GPS, and checklist)
app.post("/api/visits", requireDb, async (req, res) => {
  try {
    const {
      bdmCode,
      outletCode,
      visitDate,
      checkIn,
      checkOut,
      durationMins,
      purpose,
      remarks = "",
      gps = null,
      checklist = null
    } = req.body || {};

    if (!bdmCode || !outletCode || !visitDate || !purpose) {
      return res.status(400).json({
        error: "Missing required fields: bdmCode, outletCode, visitDate, and purpose are required."
      });
    }

    const normalizedDate = normalizeDate(visitDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(normalizedDate)) {
      return res.status(400).json({ error: "Invalid visitDate format. Expected YYYY-MM-DD." });
    }

    const [bdm, outlet] = await Promise.all([
      db().collection("bdms").findOne({ "BDM Code": String(bdmCode).trim() }),
      db().collection("outlets").findOne({ "Outlet Code": String(outletCode).trim() })
    ]);

    if (!bdm) {
      return res.status(400).json({ error: `Invalid BDM Code: ${bdmCode}` });
    }
    if (!outlet) {
      return res.status(400).json({ error: `Invalid Outlet Code: ${outletCode}` });
    }

    const now = new Date();
    const defaultTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const checkInTime = String(checkIn || defaultTime).trim();
    if (!/^\d{1,2}:\d{2}$/.test(checkInTime)) {
      return res.status(400).json({ error: "Invalid checkIn time format. Expected HH:MM." });
    }

    let finalDuration = "";
    const checkOutTime = checkOut ? String(checkOut).trim() : "";
    if (checkOutTime) {
      const computed = computeDurationMinutes(checkInTime, checkOutTime);
      if (computed === null) {
        return res.status(400).json({
          error: "Invalid checkOut time: must be HH:MM and not earlier than checkIn."
        });
      }
      finalDuration = String(computed);
    } else if (durationMins !== undefined && durationMins !== null && durationMins !== "") {
      const parsedDur = Number(durationMins);
      if (!Number.isFinite(parsedDur) || parsedDur < 0) {
        return res.status(400).json({ error: "durationMins must be a non-negative number." });
      }
      finalDuration = String(Math.round(parsedDur));
    }

    let sanitizedGps = null;
    if (gps && typeof gps === "object") {
      const lat = gps.latitude !== undefined && gps.latitude !== null ? Number(gps.latitude) : null;
      const lng = gps.longitude !== undefined && gps.longitude !== null ? Number(gps.longitude) : null;
      if (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) {
        return res.status(400).json({ error: "Invalid GPS latitude." });
      }
      if (lng !== null && (!Number.isFinite(lng) || lng < -180 || lng > 180)) {
        return res.status(400).json({ error: "Invalid GPS longitude." });
      }
      sanitizedGps = {
        latitude: lat,
        longitude: lng,
        accuracy: gps.accuracy !== undefined && gps.accuracy !== null ? Number(gps.accuracy) : null,
        status: String(gps.status || (lat !== null && lng !== null ? "granted" : "unavailable")),
        capturedAt: gps.capturedAt || new Date().toISOString()
      };
    }

    let sanitizedChecklist = null;
    if (checklist && typeof checklist === "object") {
      sanitizedChecklist = {
        productAvailability: String(checklist.productAvailability || "Not Checked"),
        stockCondition: String(checklist.stockCondition || "Not Checked"),
        displayMerchandising: String(checklist.displayMerchandising || "Not Checked"),
        customerFeedback: String(checklist.customerFeedback || "").trim(),
        followUpRequired: Boolean(checklist.followUpRequired),
        followUpNotes: String(checklist.followUpNotes || "").trim(),
        completedAt: new Date().toISOString()
      };
    }

    // Generate next unique Visit ID safely from existing records
    const existingIds = await db()
      .collection("visits")
      .find({}, { projection: { "Visit ID": 1 } })
      .toArray();

    let maxNum = 0;
    for (const row of existingIds) {
      const match = String(row["Visit ID"] || "").match(/^V(\d+)$/i);
      if (match) {
        const num = Number(match[1]);
        if (num > maxNum) maxNum = num;
      }
    }
    const visitId = `V${String(maxNum + 1).padStart(5, "0")}`;

    const newVisit = {
      "Visit ID": visitId,
      "BDM Code": bdm["BDM Code"],
      "BDM Name": bdm.Name,
      "Outlet Code": outlet["Outlet Code"],
      "Outlet Name": outlet["Outlet Name"],
      "Visit Date": normalizedDate,
      "Check In": checkInTime,
      ...(checkOutTime ? { "Check Out": checkOutTime } : {}),
      "Duration (mins)": finalDuration,
      Purpose: normalizePurpose(purpose),
      Remarks: String(remarks || "").trim(),
      ...(sanitizedGps ? { gps: sanitizedGps } : {}),
      ...(sanitizedChecklist ? { checklist: sanitizedChecklist } : {}),
      createdAt: new Date().toISOString()
    };

    const insertResult = await db().collection("visits").insertOne(newVisit);
    res.status(201).json({ ...newVisit, _id: insertResult.insertedId });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Check-out / update checklist or remarks on an existing visit
app.patch("/api/visits/:id", requireDb, async (req, res) => {
  try {
    const idParam = String(req.params.id || "").trim();
    const query = mongoose.Types.ObjectId.isValid(idParam)
      ? { $or: [{ _id: new mongoose.Types.ObjectId(idParam) }, { "Visit ID": idParam }] }
      : { "Visit ID": idParam };

    const existing = await db().collection("visits").findOne(query);
    if (!existing) {
      return res.status(404).json({ error: `Visit ${idParam} not found.` });
    }

    const { checkOut, remarks, checklist, gpsCheckOut } = req.body || {};
    const updates = { updatedAt: new Date().toISOString() };

    if (checkOut !== undefined && checkOut !== "") {
      const checkOutTime = String(checkOut).trim();
      const computed = computeDurationMinutes(existing["Check In"], checkOutTime);
      if (computed === null) {
        return res.status(400).json({
          error: `Invalid checkOut time (${checkOutTime}) relative to Check In (${existing["Check In"]}).`
        });
      }
      updates["Check Out"] = checkOutTime;
      updates["Duration (mins)"] = String(computed);
    }

    if (remarks !== undefined) {
      updates.Remarks = String(remarks).trim();
    }

    if (checklist && typeof checklist === "object") {
      updates.checklist = {
        productAvailability: String(checklist.productAvailability || "Not Checked"),
        stockCondition: String(checklist.stockCondition || "Not Checked"),
        displayMerchandising: String(checklist.displayMerchandising || "Not Checked"),
        customerFeedback: String(checklist.customerFeedback || "").trim(),
        followUpRequired: Boolean(checklist.followUpRequired),
        followUpNotes: String(checklist.followUpNotes || "").trim(),
        completedAt: new Date().toISOString()
      };
    }

    if (gpsCheckOut && typeof gpsCheckOut === "object") {
      updates.gpsCheckOut = {
        latitude: gpsCheckOut.latitude !== null ? Number(gpsCheckOut.latitude) : null,
        longitude: gpsCheckOut.longitude !== null ? Number(gpsCheckOut.longitude) : null,
        status: String(gpsCheckOut.status || "unavailable"),
        capturedAt: new Date().toISOString()
      };
    }

    await db().collection("visits").updateOne({ _id: existing._id }, { $set: updates });
    const updated = await db().collection("visits").findOne({ _id: existing._id });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Monthly billing analytics (preserves existing Dashboard shape)
app.get("/api/billing/monthly", requireDb, async (req, res) => {
  try {
    const monthlyData = await db()
      .collection("billing")
      .aggregate([
        {
          $group: {
            _id: "$Month",
            totalValue: {
              $sum: {
                $convert: {
                  input: "$Value",
                  to: "double",
                  onError: 0,
                  onNull: 0
                }
              }
            },
            totalUnits: {
              $sum: {
                $convert: {
                  input: "$Units",
                  to: "double",
                  onError: 0,
                  onNull: 0
                }
              }
            }
          }
        },
        { $sort: { _id: 1 } },
        {
          $project: {
            _id: 0,
            month: "$_id",
            totalValue: 1,
            totalUnits: 1
          }
        }
      ])
      .toArray();

    res.json(monthlyData);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Outlet-wise billing aggregation
app.get("/api/billing/outlets", requireDb, async (req, res) => {
  try {
    const {
      search = "",
      territory = "",
      month = "",
      sort = "value_desc",
      page = "1",
      limit = "25"
    } = req.query;

    const [billingRows, outlets] = await Promise.all([
      db().collection("billing").find(month && month !== "All" ? { Month: String(month) } : {}).toArray(),
      db().collection("outlets").find({}).toArray()
    ]);

    const outletMap = new Map(outlets.map((o) => [o["Outlet Code"], formatOutlet(o)]));
    const aggMap = new Map();

    for (const row of billingRows) {
      const code = row["Outlet Code"];
      const outlet = outletMap.get(code);
      if (!aggMap.has(code)) {
        aggMap.set(code, {
          outletCode: code,
          outletName: outlet?.["Outlet Name"] || code,
          type: outlet?.Type || "Unknown",
          territory: outlet?.normalizedTown || "Unknown",
          status: outlet?.normalizedStatus || "Unknown",
          totalUnits: 0,
          totalValue: 0,
          months: new Set()
        });
      }
      const entry = aggMap.get(code);
      entry.totalUnits += toNumber(row.Units, 0);
      entry.totalValue += toNumber(row.Value, 0);
      if (row.Month) entry.months.add(row.Month);
    }

    const term = String(search).trim().toLowerCase();
    const territoryFilter = territory && territory !== "All" ? normalizeTerritory(String(territory)) : "";

    let items = Array.from(aggMap.values()).map((e) => ({
      outletCode: e.outletCode,
      outletName: e.outletName,
      type: e.type,
      territory: e.territory,
      status: e.status,
      totalUnits: e.totalUnits,
      totalValue: e.totalValue,
      monthsActive: e.months.size,
      avgMonthlyValue: e.months.size > 0 ? Math.round(e.totalValue / e.months.size) : 0
    }));

    items = items.filter((item) => {
      if (territoryFilter && item.territory !== territoryFilter) return false;
      if (term) {
        const hay = `${item.outletCode} ${item.outletName} ${item.territory} ${item.type}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });

    if (sort === "units_desc") items.sort((a, b) => b.totalUnits - a.totalUnits);
    else if (sort === "value_asc") items.sort((a, b) => a.totalValue - b.totalValue);
    else items.sort((a, b) => b.totalValue - a.totalValue);

    const currentPage = Math.max(1, Number(page) || 1);
    const pageLimit = Math.min(Math.max(1, Number(limit) || 25), 200);
    const start = (currentPage - 1) * pageLimit;

    res.json({
      items: items.slice(start, start + pageLimit),
      total: items.length,
      page: currentPage,
      limit: pageLimit,
      totalPages: Math.max(1, Math.ceil(items.length / pageLimit))
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get billing records (supports both legacy array and paginated/filtered responses)
app.get("/api/billing", requireDb, async (req, res) => {
  try {
    const {
      search = "",
      month = "",
      territory = "",
      outletCode = "",
      page,
      limit,
      paginated
    } = req.query;

    const wantsPagination = paginated === "true" || page !== undefined;
    if (!wantsPagination) {
      const billing = await db().collection("billing").find({}).limit(100).toArray();
      return res.json(billing);
    }

    const [billingRows, outlets, months] = await Promise.all([
      db().collection("billing").find({}).toArray(),
      db().collection("outlets").find({}).toArray(),
      db().collection("billing").distinct("Month")
    ]);

    const outletMap = new Map(outlets.map((o) => [o["Outlet Code"], formatOutlet(o)]));
    const term = String(search).trim().toLowerCase();
    const territoryFilter = territory && territory !== "All" ? normalizeTerritory(String(territory)) : "";

    const enriched = billingRows
      .map((row) => {
        const outlet = outletMap.get(row["Outlet Code"]);
        return {
          ...row,
          outletName: outlet?.["Outlet Name"] || row["Outlet Code"],
          territory: outlet?.normalizedTown || "Unknown",
          outletType: outlet?.Type || "Unknown",
          unitsNum: toNumber(row.Units, 0),
          valueNum: toNumber(row.Value, 0)
        };
      })
      .filter((row) => {
        if (month && month !== "All" && row.Month !== month) return false;
        if (outletCode && row["Outlet Code"] !== outletCode) return false;
        if (territoryFilter && row.territory !== territoryFilter) return false;
        if (term) {
          const hay = `${row["Outlet Code"]} ${row.outletName} ${row.territory} ${row.Month}`.toLowerCase();
          if (!hay.includes(term)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const mCmp = String(b.Month || "").localeCompare(String(a.Month || ""));
        if (mCmp !== 0) return mCmp;
        return b.valueNum - a.valueNum;
      });

    let totalValue = 0;
    let totalUnits = 0;
    const uniqueOutlets = new Set();
    for (const r of enriched) {
      totalValue += r.valueNum;
      totalUnits += r.unitsNum;
      uniqueOutlets.add(r["Outlet Code"]);
    }

    const currentPage = Math.max(1, Number(page) || 1);
    const pageLimit = Math.min(Math.max(1, Number(limit) || 25), 200);
    const start = (currentPage - 1) * pageLimit;

    res.json({
      items: enriched.slice(start, start + pageLimit),
      total: enriched.length,
      page: currentPage,
      limit: pageLimit,
      totalPages: Math.max(1, Math.ceil(enriched.length / pageLimit)),
      summary: {
        totalValue,
        totalUnits,
        uniqueOutlets: uniqueOutlets.size
      },
      filters: {
        months: months.filter(Boolean).sort(),
        territories: CANONICAL_TERRITORIES
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Manager Monitoring: BDM comparison, coverage, follow-up outlets, and checklist reviews
app.get("/api/monitoring", requireDb, async (req, res) => {
  try {
    const snapshot = await loadAnalyticsSnapshot();

    const checklistVisits = snapshot.visits
      .filter((v) => v.checklist && Object.keys(v.checklist).length > 0)
      .map((v) => ({
        ...v,
        normalizedDate: normalizeDate(v["Visit Date"]),
        normalizedPurpose: normalizePurpose(v.Purpose),
        followUp: evaluateFollowUp(v)
      }))
      .sort((a, b) => (b.normalizedDate || "").localeCompare(a.normalizedDate || ""))
      .slice(0, 50);

    const avgCoveragePct =
      snapshot.bdmPerformance.length > 0
        ? Math.round(
            snapshot.bdmPerformance.reduce((sum, b) => sum + b.coveragePct, 0) /
              snapshot.bdmPerformance.length
          )
        : 0;

    res.json({
      summary: {
        totalBdms: snapshot.bdms.length,
        avgCoveragePct,
        visitedOutletsCount: snapshot.visitedOutletsCount,
        unvisitedOutletsCount: Math.max(0, snapshot.outlets.length - snapshot.visitedOutletsCount),
        outletsRequiringFollowUp: snapshot.followUpOutlets.length,
        checklistReviewsCount: checklistVisits.length
      },
      bdmComparison: [...snapshot.bdmPerformance].sort((a, b) => b.visitsCompleted - a.visitsCompleted),
      followUpOutlets: snapshot.followUpOutlets,
      checklistVisits
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Global error handler
app.use((err, req, res, next) => {
  if (err && err.message && err.message.startsWith("CORS policy")) {
    return res.status(403).json({ error: err.message });
  }
  return res.status(500).json({ error: err?.message || "Internal Server Error" });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
