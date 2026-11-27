import { loadContext, missedSchedule, liteSourceCheck, SLOTS_SAST } from "./_lib/context.mjs";
import { businessReply, marketsReply } from "./_lib/business-markets.mjs";
import { handler as maintenanceHandler } from "./maintenance.mjs";
import { loadMemory, saveMemory, rememberFromUser, memoryPreface } from "./_lib/memory.mjs";
import { research, needsWeb } from "./_lib/research.mjs";
import { wrapTone, guessTopic, isGreeting } from "./_lib/tone.mjs";

function firmLines(firms, limit = 12) {
  return firms.slice(0, limit).map((f) => {
    const name = f.trading_as || f.name;
    return `${name} · ${f.province || "?"} · ${f.outcome}${f.buy_ready ? " · ready to buy" : ""}`;
  }).join("\n");
}

function knowledgeAnswer(q, ctx, watchdog) {
  const text = (q || "").trim();
  const lower = text.toLowerCase();
  const last = ctx.log.last_run;
  const counts = ctx.counts;

  if (!text) {
    return "What do you want to look at — listings, the agent, running a business, or markets?";
  }

  const market = marketsReply(lower);
  if (market) return market;
  const biz = businessReply(lower);
  if (biz) return biz;

  if (/agent|maintenance|launch|cron|schedule|watchdog|restart|running/.test(lower)) {
    const slots = SLOTS_SAST.map((s) => s.label).join(", ");
    const catchUp = watchdog.catch_up
      ? ` I ran a catch-up source ping: ${watchdog.catch_up.ok}/${watchdog.catch_up.checked} still OK.`
      : "";
    return [
      `The maintenance agent is scripts/maintenance_agent.py.`,
      `Schedule: ${slots} SAST via LaunchAgent com.smme-tracker.maintenance, and the same times on Netlify (UTC 05:00, 11:00, 20:00).`,
      watchdog.reason,
      watchdog.missed
        ? `A slot was missed, so I triggered a Netlify catch-up. I cannot launchctl on your Mac from here — run scripts/maintenance-ctl.sh start if the LaunchAgent is unloaded.`
        : `Watchdog: on schedule. Netlify will re-run the job if a slot is skipped.`,
      last
        ? `Last full Python run: ${last.ran_at}. Firms ${last.firm_count}, maps added ${(last.added || []).length}, sources OK ${last.sources_ok}, stale ${last.sources_stale_count}, towns searched ${last.towns_searched}.`
        : "No Python run is in data/maintenance-log.json yet.",
      catchUp
    ].filter(Boolean).join(" ");
  }

  if (/map pin|leaflet|province|gps|location|300/.test(lower)) {
    return `The listings map is a South Africa silhouette with nine clickable provinces and pins from each firm’s published town (lat/lng on the record). Show my location uses the browser Geolocation API. missing-websites.html filters no-website firms with a cell to 300 km of your GPS, live tracker firms first, then Google Maps finds. Listings on the home page refresh from all.json every 60 seconds.`;
  }

  if (/website|missing|maps find|google maps|cell/.test(lower)) {
    const names = ctx.maps.map((m) => m.trading_as || m.name).slice(0, 18).join("; ");
    const thin = ctx.firms.filter((f) => !String(f.website || "").trim() && f.phone_kind === "cell")
      .map((f) => f.trading_as || f.name).join("; ");
    return `Tracker firms with no website field plus a cell: ${counts.noSiteCell} (${thin}). Extra Maps listings in data/maps-nearby.json: ${counts.maps}. ${names}. They show on missing-websites.html inside 300 km, tagged Google Maps. The Python agent also searches OpenStreetMap around tracked towns for shops with a phone and no website tag.`;
  }

  if (/buy|liquidat|failing|succeed/.test(lower)) {
    return `Sample: ${counts.firms} firms — ${counts.succeeding} succeeding, ${counts.failing} failing, ${counts.buy} ready to buy (formal liquidation only). Prices stay “not published” unless a source quoted rands.`;
  }

  if (/how many|count|listing|firm|compan/.test(lower)) {
    const qn = lower;
    const hits = ctx.firms.filter((f) => {
      const blob = `${f.name} ${f.trading_as} ${f.province} ${f.sector}`.toLowerCase();
      return qn.split(/\s+/).some((w) => w.length > 3 && blob.includes(w));
    });
    if (hits.length && hits.length < counts.firms) {
      return `Matches in the sample:\n${firmLines(hits, 15)}`;
    }
    return `The tracker sample has ${counts.firms} named firms (${counts.succeeding} succeeding, ${counts.failing} failing). Home page: index.html. No-website + cell nearby list: missing-websites.html.`;
  }

  const named = ctx.firms.find((f) => {
    const label = (f.trading_as || "").toLowerCase();
    return label.length > 3 && lower.includes(label);
  });
  if (named) {
    return `${named.trading_as || named.name} is ${named.outcome} in ${named.province}. ${named.about || named.description || named.sector}. Phone: ${named.phone || "not listed"}. Website in data: ${named.website || "none"}.`;
  }

  return "";
}

function composeResearch(found) {
  const bits = [];
  if (found.files && found.files.length) bits.push("From the tracker files: " + found.files.join("; ") + ".");
  if (found.web) bits.push("From a public lookup: " + found.web);
  if (!bits.length) return "";
  bits.push(found.note);
  return bits.join(" ");
}

export async function handler(event) {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type" } };
  }
  let message = "";
  let deskId = "anon";
  let clientMem = null;
  try {
    const payload = event.body ? JSON.parse(event.body) : {};
    message = payload.message || payload.q || "";
    deskId = payload.deskId || payload.id || "anon";
    clientMem = payload.memory || null;
  } catch {
    message = "";
  }
  const ctx = loadContext();
  let watchdog = {
    missed: false,
    reason: "",
    catch_up: null,
    watchdog: "unknown"
  };
  try {
    const raw = await maintenanceHandler({ source: "chat" });
    watchdog = JSON.parse(raw.body);
  } catch {
    const miss = missedSchedule(ctx.log.last_run && ctx.log.last_run.ran_at);
    watchdog = { ...miss, watchdog: miss.missed ? "catch-up" : "on-schedule" };
    if (miss.missed) {
      try {
        watchdog.catch_up = await liteSourceCheck(ctx.catalog);
      } catch {
        watchdog.catch_up = null;
      }
    }
  }

  let mem = await loadMemory(deskId);
  if (clientMem && Array.isArray(clientMem.learned) && clientMem.learned.length > (mem.learned || []).length) {
    mem.learned = clientMem.learned.slice(-40);
    if (clientMem.userName) mem.userName = clientMem.userName;
    if (clientMem.place) mem.place = clientMem.place;
  }
  rememberFromUser(mem, message);

  let body = knowledgeAnswer(message, ctx, watchdog);
  const shouldLook = !body || needsWeb(message) || /look up|search|find out|research/.test(message.toLowerCase());
  let found = null;
  if (shouldLook && !isGreeting(message)) {
    try {
      found = await research(message);
      const extra = composeResearch(found);
      if (extra) {
        body = body ? body + " " + extra : extra;
        mem.researched.push({ at: new Date().toISOString(), q: message.slice(0, 160), source: found.source });
        mem.learned.push({ at: new Date().toISOString(), fact: "Looked up: " + message.slice(0, 80) });
      }
    } catch {
      found = null;
    }
  }
  if (!body) {
    const preface = memoryPreface(mem);
    body = (preface ? preface + " " : "") +
      `I have the sample (${ctx.counts.firms} firms), Maps extras, the 300 km filter, and the agent. Ask a firmer question or tell me to look it up.`;
  }

  const reply = wrapTone(message, body, mem);
  mem.lastTopic = guessTopic(message.toLowerCase());
  mem.turns.push({ at: new Date().toISOString(), user: message.slice(0, 500), desk: reply.slice(0, 800) });
  await saveMemory(mem);

  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
    body: JSON.stringify({
      reply,
      researched: Boolean(found && (found.web || (found.files && found.files.length))),
      watchdog: { missed: watchdog.missed, reason: watchdog.reason, action: watchdog.watchdog },
      memory: {
        userName: mem.userName,
        place: mem.place,
        lastTopic: mem.lastTopic,
        learned: mem.learned,
        turns: mem.turns.length
      }
    })
  };
}
