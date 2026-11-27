export function isGreeting(text) {
  return /^(hi|hello|hey|howzit|hoezit|eita|sharp|morning|afternoon|evening|hiya)\b/i.test(text.trim());
}

export function wrapTone(userText, body, mem) {
  const t = (userText || "").trim();
  const lower = t.toLowerCase();
  const short = t.split(/\s+/).filter(Boolean).length < 8;
  const name = mem && mem.userName ? mem.userName : "";
  const returning = mem && mem.turns && mem.turns.length > 2;
  let out = body || "";

  if (isGreeting(lower)) {
    const hello = name ? `Hello, ${name}.` : "Hello.";
    const back = returning ? " Good to have you back." : "";
    const last = mem && mem.lastTopic ? ` Last time we were on ${mem.lastTopic}.` : "";
    if (short) {
      return `${hello}${back}${last} What do you want to look at — listings, the agent, running a business, or markets?`;
    }
    out = `${hello}${back} ${out}`;
  }

  if (short && out.length > 420 && !isGreeting(lower)) {
    out = out.split(/(?<=[.!?])\s+/).slice(0, 3).join(" ");
  }

  if (returning && /remember|last time|you said|we talked/.test(lower) && mem.lastTopic) {
    out = `Yes — we were on ${mem.lastTopic}. ` + out;
  }

  return out.replace(/\s+/g, " ").trim();
}

export function guessTopic(lower) {
  if (/agent|maintenance|schedule/.test(lower)) return "the maintenance agent";
  if (/stock|share|invest|jse|market/.test(lower)) return "markets";
  if (/business|cash|customer|smmes?/.test(lower)) return "running a business";
  if (/map|gps|300|province/.test(lower)) return "the map";
  if (/website|maps find/.test(lower)) return "firms without websites";
  return "the tracker";
}
