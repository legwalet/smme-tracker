import { existsSync, readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");

function readJson(rel, fallback) {
  const path = join(ROOT, rel);
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

export const SLOTS_SAST = [
  { label: "07:00", hour: 7 },
  { label: "13:00", hour: 13 },
  { label: "22:00", hour: 22 }
];

export function loadContext() {
  const firms = readJson("data/enterprises/all.json", []);
  const maps = readJson("data/maps-nearby.json", []);
  const log = readJson("data/maintenance-log.json", { runs: [], last_run: null });
  const catalog = readJson("data/sources/catalog.json", []);
  const succeeding = firms.filter((f) => f.outcome === "succeeding").length;
  const failing = firms.filter((f) => f.outcome === "failing").length;
  const buy = firms.filter((f) => f.buy_ready).length;
  const noSite = firms.filter((f) => !String(f.website || "").trim());
  const noSiteCell = noSite.filter((f) => f.phone_kind === "cell");
  return {
    firms,
    maps,
    log,
    catalog,
    counts: {
      firms: firms.length,
      succeeding,
      failing,
      buy,
      noSite: noSite.length,
      noSiteCell: noSiteCell.length,
      maps: maps.length
    }
  };
}

export function sastNow(date = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Johannesburg",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute)
  };
}

export function lastScheduledSlot(now = sastNow()) {
  const minutes = now.hour * 60 + now.minute;
  let slot = SLOTS_SAST[SLOTS_SAST.length - 1];
  for (const s of SLOTS_SAST) {
    if (minutes >= s.hour * 60) slot = s;
  }
  return slot;
}

export function missedSchedule(lastRunIso, now = new Date()) {
  if (!lastRunIso) return { missed: true, reason: "No maintenance run recorded yet." };
  const last = new Date(lastRunIso);
  if (Number.isNaN(last.getTime())) return { missed: true, reason: "Last run timestamp is unreadable." };
  const ageH = (now.getTime() - last.getTime()) / 3600000;
  const slot = lastScheduledSlot(sastNow(now));
  const slotDate = new Date(now);
  const sast = sastNow(now);
  slotDate.setTime(now.getTime() - (sast.hour * 60 + sast.minute) * 60000 + slot.hour * 3600000);
  if (ageH > 14) {
    return {
      missed: true,
      reason: `Last run ${lastRunIso} is ${ageH.toFixed(1)} hours old (next expected after ${slot.label} SAST).`
    };
  }
  if (now > slotDate && last < slotDate && ageH > 2) {
    return {
      missed: true,
      reason: `Missed the ${slot.label} SAST slot. Last run ${lastRunIso}.`
    };
  }
  return { missed: false, reason: `Last run ${lastRunIso} is within the 07:00 / 13:00 / 22:00 SAST window.` };
}

export function pingUrl(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  return fetch(url, { method: "GET", redirect: "follow", signal: ctrl.signal })
    .then((res) => {
      clearTimeout(t);
      return res.status;
    })
    .catch(() => {
      clearTimeout(t);
      return null;
    });
}

export async function liteSourceCheck(catalog) {
  const sample = (catalog || []).filter((s) => s.url).slice(0, 10);
  const results = [];
  for (const src of sample) {
    const status = await pingUrl(src.url);
    results.push({ id: src.id, url: src.url, status, stale: status == null || status >= 400 });
  }
  return {
    checked: results.length,
    ok: results.filter((r) => !r.stale).length,
    stale: results.filter((r) => r.stale)
  };
}
