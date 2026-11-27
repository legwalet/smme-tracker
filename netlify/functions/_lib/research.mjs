import { loadContext } from "./context.mjs";

function fromFiles(query, ctx) {
  const q = query.toLowerCase();
  const hits = [];
  for (const f of ctx.firms || []) {
    const blob = `${f.name} ${f.trading_as} ${f.province} ${f.sector} ${f.about || ""} ${f.description || ""}`.toLowerCase();
    if (q.split(/\s+/).filter((w) => w.length > 3).some((w) => blob.includes(w))) {
      hits.push(`${f.trading_as || f.name} (${f.province}, ${f.outcome})`);
    }
  }
  for (const m of ctx.maps || []) {
    const blob = `${m.name} ${m.trading_as} ${m.about || ""}`.toLowerCase();
    if (q.split(/\s+/).filter((w) => w.length > 3).some((w) => blob.includes(w))) {
      hits.push(`${m.trading_as || m.name} — Maps extra, ${m.province}`);
    }
  }
  const last = ctx.log && ctx.log.last_run;
  if (/agent|maintenance|stale|source/.test(q) && last) {
    hits.push(`Last agent run ${last.ran_at}; sources OK ${last.sources_ok}; stale ${last.sources_stale_count}.`);
  }
  return hits.slice(0, 8);
}

async function duckduckgo(query) {
  const url = "https://api.duckduckgo.com/?q=" + encodeURIComponent(query) + "&format=json&no_html=1&skip_disambig=1";
  const res = await fetch(url, {
    headers: { "User-Agent": "smme-tracker-desk/1.1 (research)", Accept: "application/json" }
  });
  if (!res.ok) return "";
  const data = await res.json();
  if (data.AbstractText) return data.AbstractText;
  if (data.Answer) return String(data.Answer);
  const rel = data.RelatedTopics && data.RelatedTopics[0];
  if (rel && rel.Text) return rel.Text;
  return "";
}

async function wikipedia(query) {
  const url = "https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(query);
  const res = await fetch(url, {
    headers: { "User-Agent": "smme-tracker-desk/1.1 (research)", Accept: "application/json" }
  });
  if (!res.ok) return "";
  const data = await res.json();
  return (data.extract || "").slice(0, 600);
}

export function needsWeb(query) {
  const q = query.toLowerCase();
  if (/^(hi|hello|hey|howzit|thanks|thank you|ok|okay|cool|sharp)\b/.test(q) && q.split(/\s+/).length < 5) {
    return false;
  }
  return /look up|search|find out|what is|who is|news|today|current|happened|wikipedia|google|price of|when did|explain/.test(q)
    || q.split(/\s+/).length > 8;
}

export async function research(query) {
  const ctx = loadContext();
  const files = fromFiles(query, ctx);
  let web = "";
  let source = "files";
  try {
    web = await duckduckgo(query);
    if (web) source = "duckduckgo";
  } catch {
    web = "";
  }
  if (!web && needsWeb(query)) {
    try {
      const noun = query.replace(/^(look up|search for|what is|who is|explain)\s+/i, "").slice(0, 80);
      web = await wikipedia(noun);
      if (web) source = "wikipedia";
    } catch {
      web = "";
    }
  }
  return {
    files,
    web,
    source,
    note: "Looked in tracker files" + (web ? " and the public web" : "") + ". No Mac terminal from Netlify."
  };
}
