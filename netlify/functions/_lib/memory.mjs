const STORE = "desk-memory";

function emptyMemory(id) {
  return {
    id,
    created: new Date().toISOString(),
    updated: new Date().toISOString(),
    userName: "",
    place: "",
    turns: [],
    learned: [],
    lastTopic: "",
    researched: []
  };
}

async function store() {
  try {
    const { getStore } = await import("@netlify/blobs");
    return getStore(STORE);
  } catch {
    return null;
  }
}

const fallback = globalThis.__deskMem || (globalThis.__deskMem = new Map());

export async function loadMemory(id) {
  const key = String(id || "anon").slice(0, 80);
  const s = await store();
  if (s) {
    try {
      const data = await s.get(key, { type: "json" });
      if (data && typeof data === "object") return data;
    } catch {
      /* use fallback */
    }
  }
  return fallback.get(key) || emptyMemory(key);
}

export async function saveMemory(mem) {
  mem.updated = new Date().toISOString();
  mem.turns = (mem.turns || []).slice(-50);
  mem.learned = (mem.learned || []).slice(-40);
  mem.researched = (mem.researched || []).slice(-20);
  const key = String(mem.id || "anon").slice(0, 80);
  fallback.set(key, mem);
  const s = await store();
  if (s) {
    try {
      await s.setJSON(key, mem);
    } catch {
      /* keep fallback */
    }
  }
  return mem;
}

export function rememberFromUser(mem, text) {
  const t = text.trim();
  const name = t.match(/\b(?:i am|i'm|im|my name is)\s+([A-Za-z][A-Za-z'-]{1,30})/i);
  if (name) {
    mem.userName = name[1];
    mem.learned.push({ at: new Date().toISOString(), fact: "Name is " + name[1] });
  }
  const place = t.match(/\b(?:i(?:'|’)?m in|i live in|based in|from)\s+([A-Za-z][A-Za-z '-]{2,40})/i);
  if (place && !/^(the|a|an)$/i.test(place[1])) {
    mem.place = place[1].trim();
    mem.learned.push({ at: new Date().toISOString(), fact: "Place: " + mem.place });
  }
  return mem;
}

export function memoryPreface(mem) {
  const bits = [];
  if (mem.userName) bits.push("You are talking with " + mem.userName + ".");
  if (mem.place) bits.push("They mentioned being in " + mem.place + ".");
  if (mem.lastTopic) bits.push("Last topic: " + mem.lastTopic + ".");
  const recent = (mem.learned || []).slice(-3).map((l) => l.fact);
  if (recent.length) bits.push("Remembered: " + recent.join("; ") + ".");
  return bits.join(" ");
}
