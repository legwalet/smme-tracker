(function () {
  var CSS = [
    "#desk-root{position:fixed;right:1.1rem;bottom:1.1rem;z-index:4000;font-family:'Source Sans 3',sans-serif;}",
    "#desk-toggle{border:0;border-radius:999px;background:#c45c26;color:#fffaf3;font:inherit;font-weight:600;padding:.7rem 1.1rem;box-shadow:0 10px 28px rgba(80,48,20,.18);cursor:pointer;}",
    "#desk-panel{display:none;width:min(22rem,calc(100vw - 2rem));height:26rem;margin-bottom:.6rem;background:#fffaf3;border:1px solid rgba(43,36,28,.08);border-radius:1.1rem;box-shadow:0 10px 28px rgba(80,48,20,.12);flex-direction:column;overflow:hidden;}",
    "#desk-root.open #desk-panel{display:flex;}",
    "#desk-panel header{padding:.85rem 1rem .7rem;background:#f3e7d6;font-family:Fraunces,Georgia,serif;font-weight:600;}",
    "#desk-log{flex:1;overflow:auto;padding:.85rem 1rem;font-size:.92rem;}",
    "#desk-log p{margin:0 0 .65rem;}",
    "#desk-log .you{color:#6b5e50;}",
    "#desk-form{display:flex;gap:.35rem;padding:.65rem;border-top:1px solid rgba(43,36,28,.08);}",
    "#desk-form input{flex:1;font:inherit;border:1px solid #e2d4c2;border-radius:.7rem;padding:.5rem .65rem;background:#fff;}",
    "#desk-form button{font:inherit;font-weight:600;border:0;border-radius:.7rem;padding:.5rem .8rem;background:#2b241c;color:#fffaf3;cursor:pointer;}"
  ].join("");

  var style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);

  function deskId() {
    var k = "smme-desk-id";
    var id = localStorage.getItem(k);
    if (!id) {
      id = "d-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem(k, id);
    }
    return id;
  }

  function loadLocalMem() {
    try {
      return JSON.parse(localStorage.getItem("smme-desk-mem") || "null") || { learned: [], userName: "", place: "", lastTopic: "" };
    } catch {
      return { learned: [], userName: "", place: "", lastTopic: "" };
    }
  }

  function saveLocalMem(mem) {
    if (!mem) return;
    localStorage.setItem("smme-desk-mem", JSON.stringify({
      learned: mem.learned || [],
      userName: mem.userName || "",
      place: mem.place || "",
      lastTopic: mem.lastTopic || ""
    }));
  }

  var root = document.createElement("div");
  root.id = "desk-root";
  root.innerHTML =
    '<div id="desk-panel" role="dialog" aria-label="Tracker desk">' +
      "<header>Tracker desk</header>" +
      '<div id="desk-log"></div>' +
      '<form id="desk-form">' +
        '<input name="q" autocomplete="off" placeholder="Say hello, or ask anything">' +
        "<button type=\"submit\">Send</button>" +
      "</form>" +
    "</div>" +
    '<button type="button" id="desk-toggle" aria-expanded="false">Ask the desk</button>';
  document.body.appendChild(root);

  var logEl = document.getElementById("desk-log");
  var toggle = document.getElementById("desk-toggle");
  var form = document.getElementById("desk-form");
  var localMem = loadLocalMem();

  function add(who, text) {
    var p = document.createElement("p");
    p.className = who;
    p.textContent = (who === "you" ? "You: " : "Desk: ") + text;
    logEl.appendChild(p);
    logEl.scrollTop = logEl.scrollHeight;
  }

  var hello = localMem.userName
    ? "Hello, " + localMem.userName + "." + (localMem.lastTopic ? " We were on " + localMem.lastTopic + "." : "")
    : "Hello. Ask about listings, the agent, running a business, or markets — or just say hi.";
  add("desk", hello);

  toggle.addEventListener("click", function () {
    var open = root.classList.toggle("open");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  });

  function localFallback(q) {
    var lower = q.toLowerCase();
    if (/^(hi|hello|hey|howzit)\b/.test(lower)) {
      return localMem.userName ? "Hello, " + localMem.userName + "." : "Hello. What do you want to look at?";
    }
    return fetch("data/maintenance-log.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (log) {
        var last = log && log.last_run;
        if (/stock|share|jse|invest|etf/.test(lower)) {
          return "General market notes only — not personal advice. Prefer a diversified low-cost index fund over a single tip. Avoid guaranteed WhatsApp picks and money you need for rent.";
        }
        if (/business|run a|cash flow|customer|smmes?/.test(lower)) {
          return "What matters: paying customers, cash, a tight offer, and books you can trust. A fancy website can wait.";
        }
        if (/agent|maintenance|schedule/.test(lower)) {
          return last
            ? "Last Python maintenance run " + last.ran_at + ". Schedule is 07:00, 13:00 and 22:00 SAST."
            : "No maintenance run recorded.";
        }
        return "This local page cannot reach Netlify functions, so I cannot look up the live web or save cloud memory. After Git deploys to Netlify, say hello again and I will remember.";
      });
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var input = form.q;
    var q = (input.value || "").trim();
    if (!q) return;
    input.value = "";
    add("you", q);
    fetch("/.netlify/functions/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: q, deskId: deskId(), memory: loadLocalMem() })
    })
      .then(function (res) {
        if (!res.ok) throw new Error("function");
        return res.json();
      })
      .then(function (data) {
        add("desk", data.reply || "No reply.");
        if (data.memory) saveLocalMem(data.memory);
      })
      .catch(function () {
        localFallback(q).then(function (text) { add("desk", text); });
      });
  });
})();
