import { loadContext, missedSchedule, liteSourceCheck } from "./_lib/context.mjs";

export const config = {
  schedule: "0 5,11,20 * * *"
};

async function runWatchdog() {
  const ctx = loadContext();
  const miss = missedSchedule(ctx.log.last_run && ctx.log.last_run.ran_at);
  let catchUp = null;
  if (miss.missed) {
    catchUp = await liteSourceCheck(ctx.catalog);
  }
  return {
    ok: true,
    watchdog: miss.missed ? "catch-up" : "on-schedule",
    missed: miss.missed,
    reason: miss.reason,
    last_run: ctx.log.last_run || null,
    counts: ctx.counts,
    catch_up: catchUp,
    schedule: "07:00, 13:00, 22:00 Africa/Johannesburg (cron 0 5,11,20 * * * UTC)",
    launchagent: "com.smme-tracker.maintenance — local Mac; Netlify cron keeps the same slots if the Mac agent is down",
    script: "scripts/maintenance_agent.py"
  };
}

export async function handler(event) {
  const body = await runWatchdog();
  if (event && event.source === "schedule") {
    return { statusCode: 200, body: JSON.stringify(body) };
  }
  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
    body: JSON.stringify(body)
  };
}

export default async () => handler({ source: "schedule" });
