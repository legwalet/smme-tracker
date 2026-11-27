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

  var DISCLAIMER = "This is general education, not personal financial advice and not a recommendation to buy or sell any named share.";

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

  function emptyMem() {
    return { learned: [], userName: "", place: "", lastTopic: "", turns: 0 };
  }

  function loadLocalMem() {
    try {
      return Object.assign(emptyMem(), JSON.parse(localStorage.getItem("smme-desk-mem") || "null") || {});
    } catch {
      return emptyMem();
    }
  }

  function saveLocalMem(mem) {
    if (!mem) return;
    localStorage.setItem("smme-desk-mem", JSON.stringify({
      learned: (mem.learned || []).slice(-40),
      userName: mem.userName || "",
      place: mem.place || "",
      lastTopic: mem.lastTopic || "",
      turns: mem.turns || 0
    }));
  }

  function rememberFromUser(mem, text) {
    var name = text.match(/\b(?:i am|i'm|im|my name is)\s+([A-Za-z][A-Za-z'-]{1,30})/i);
    if (name) {
      mem.userName = name[1];
      mem.learned.push({ at: new Date().toISOString(), fact: "Name is " + name[1] });
    }
    var place = text.match(/\b(?:i(?:'|’)?m in|i live in|based in|from)\s+([A-Za-z][A-Za-z '-]{2,40})/i);
    if (place && !/^(the|a|an)$/i.test(place[1])) {
      mem.place = place[1].trim();
      mem.learned.push({ at: new Date().toISOString(), fact: "Place: " + mem.place });
    }
  }

  function guessTopic(lower) {
    if (/agent|maintenance|schedule/.test(lower)) return "the maintenance agent";
    if (/stock|share|invest|jse|market/.test(lower)) return "markets";
    if (/business|cash|customer|smmes?/.test(lower)) return "running a business";
    if (/map|gps|300|province/.test(lower)) return "the map";
    if (/website|maps find/.test(lower)) return "firms without websites";
    return "the tracker";
  }

  function isGreeting(text) {
    return /^(hi|hello|hey|howzit|hoezit|eita|sharp|morning|afternoon|evening|hiya)\b/i.test((text || "").trim());
  }

  function wrapTone(userText, body, mem) {
    var t = (userText || "").trim();
    var lower = t.toLowerCase();
    var short = t.split(/\s+/).filter(Boolean).length < 8;
    var name = mem && mem.userName ? mem.userName : "";
    var returning = mem && mem.turns > 2;
    var out = body || "";
    if (isGreeting(lower)) {
      var hello = name ? "Hello, " + name + "." : "Hello.";
      var back = returning ? " Good to have you back." : "";
      var last = mem && mem.lastTopic ? " Last time we were on " + mem.lastTopic + "." : "";
      if (short) {
        return (hello + back + last + " What do you want to look at — listings, the agent, running a business, or markets?").replace(/\s+/g, " ").trim();
      }
      out = hello + back + " " + out;
    }
    if (short && out.length > 420 && !isGreeting(lower)) {
      out = out.split(/(?<=[.!?])\s+/).slice(0, 3).join(" ");
    }
    return out.replace(/\s+/g, " ").trim();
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
  var mem = loadLocalMem();
  var cache = { firms: [], maps: [], log: {} };

  function add(who, text) {
    var p = document.createElement("p");
    p.className = who;
    p.textContent = (who === "you" ? "You: " : "Desk: ") + text;
    logEl.appendChild(p);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function helloLine() {
    if (mem.userName) {
      return "Hello, " + mem.userName + "." + (mem.lastTopic ? " We were on " + mem.lastTopic + "." : "") + " What next?";
    }
    return "Hello. Ask about listings, the agent, running a business, or markets — or just say hi.";
  }
  add("desk", helloLine());

  toggle.addEventListener("click", function () {
    var open = root.classList.toggle("open");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  });

  function loadData() {
    var stamp = Date.now();
    return Promise.all([
      fetch("data/enterprises/all.json?t=" + stamp, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }),
      fetch("data/maps-nearby.json?t=" + stamp, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }),
      fetch("data/maintenance-log.json?t=" + stamp, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })
    ]).then(function (parts) {
      cache.firms = Array.isArray(parts[0]) ? parts[0] : (parts[0] && parts[0].firms) || [];
      cache.maps = Array.isArray(parts[1]) ? parts[1] : (parts[1] && parts[1].listings) || [];
      cache.log = parts[2] || {};
    });
  }

  loadData();

  function firmLabel(f) {
    return f.trading_as || f.name;
  }

  function knowledge(q) {
    var lower = q.toLowerCase();
    var firms = cache.firms;
    var maps = cache.maps;
    var last = cache.log.last_run;
    var noSite = firms.filter(function (f) {
      return !String(f.website || "").trim() && f.phone_kind === "cell";
    });
    var succeeding = firms.filter(function (f) { return f.outcome === "succeeding"; }).length;
    var failing = firms.filter(function (f) { return f.outcome === "failing"; }).length;
    var buy = firms.filter(function (f) { return f.buy_ready; }).length;

    if (/stock|share|jse|invest|etf|dividend|equit|portfolio|ticker|bull|bear|market|should i buy|what to buy/.test(lower)) {
      if (/what to buy|which stock|should i buy/.test(lower)) {
        return "I do not pick a personal buy list. A sane default is a diversified, low-cost index fund rather than a single name. Avoid guaranteed WhatsApp tips and money you need for rent. " + DISCLAIMER;
      }
      return "A share is a slice of a company; today’s price is a vote, not a guarantee. Over years, cash the business earns matters more than a day’s mood. Prefer a low-cost index fund if you are not picking names. " + DISCLAIMER;
    }
    if (/business|run a|cash flow|customer|smmes?|entrepren|vat|cipc|working capital/.test(lower)) {
      return "What matters: paying customers, cash, a tight offer, and books you can trust. A fancy website can wait. Keep a weekly scoreboard of quotes, jobs, money in, and money owed.";
    }
    if (/agent|maintenance|launch|cron|schedule|watchdog|restart|running/.test(lower)) {
      return last
        ? "The maintenance agent is scripts/maintenance_agent.py. Schedule: 07:00, 13:00 and 22:00 SAST (LaunchAgent plus Netlify UTC 05:00, 11:00, 20:00). Last full Python run: " + last.ran_at + ". Firms " + last.firm_count + ", maps added " + ((last.added || []).length) + ", sources OK " + last.sources_ok + ", stale " + last.sources_stale_count + "."
        : "The maintenance agent is scripts/maintenance_agent.py on 07:00, 13:00 and 22:00 SAST. No run is in the log yet.";
    }
    if (/map pin|leaflet|province|gps|location|300/.test(lower)) {
      return "The listings map is a South Africa silhouette with nine clickable provinces. missing-websites.html filters no-website firms with a cell to 300 km of your GPS, live tracker firms first, then Google Maps finds.";
    }
    if (/website|missing|maps find|google maps|cell/.test(lower)) {
      var names = maps.slice(0, 12).map(firmLabel).join("; ");
      var thin = noSite.map(firmLabel).join("; ");
      return "Tracker firms with no website plus a cell: " + noSite.length + " (" + thin + "). Extra Maps listings: " + maps.length + ". " + names + ". They show on missing-websites.html inside 300 km.";
    }
    if (/buy|liquidat|failing|succeed/.test(lower)) {
      return "Sample: " + firms.length + " firms — " + succeeding + " succeeding, " + failing + " failing, " + buy + " ready to buy (formal liquidation only). Prices stay unpublished unless a source quoted rands.";
    }
    var named = firms.find(function (f) {
      var label = (f.trading_as || "").toLowerCase();
      return label.length > 3 && lower.includes(label);
    });
    if (named) {
      return firmLabel(named) + " is " + named.outcome + " in " + named.province + ". " + (named.about || named.description || named.sector || "") + " Phone: " + (named.phone || "not listed") + ". Website in data: " + (named.website || "none") + ".";
    }
    if (/how many|count|listing|firm|compan/.test(lower)) {
      return "The tracker sample has " + firms.length + " named firms (" + succeeding + " succeeding, " + failing + " failing). Home: index.html. No-website + cell nearby: missing-websites.html.";
    }
    return "";
  }

  function wikiQuery(q) {
    return q.replace(/^(look up|search for|what is|who is|explain)\s+/i, "").slice(0, 80);
  }

  function needsWeb(q) {
    var lower = q.toLowerCase();
    if (isGreeting(q) && q.split(/\s+/).length < 5) return false;
    return /look up|search|find out|what is|who is|news|today|current|happened|wikipedia|google|price of|when did|explain/.test(lower)
      || q.split(/\s+/).length > 8;
  }

  function research(q) {
    var lower = q.toLowerCase();
    var words = lower.split(/\s+/).filter(function (w) { return w.length > 3; });
    var files = [];
    cache.firms.forEach(function (f) {
      var blob = (f.name + " " + f.trading_as + " " + f.province + " " + f.sector + " " + (f.about || "")).toLowerCase();
      if (words.some(function (w) { return blob.indexOf(w) !== -1; })) {
        files.push(firmLabel(f) + " (" + f.province + ", " + f.outcome + ")");
      }
    });
    cache.maps.forEach(function (m) {
      var blob = (m.name + " " + m.trading_as + " " + (m.about || "")).toLowerCase();
      if (words.some(function (w) { return blob.indexOf(w) !== -1; })) {
        files.push(firmLabel(m) + " — Maps extra, " + m.province);
      }
    });
    var fileBit = files.slice(0, 6).length
      ? "From the tracker files: " + files.slice(0, 6).join("; ") + "."
      : "";
    var noun = wikiQuery(q);
    return fetch("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(noun), {
      headers: { Accept: "application/json" }
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var extract = data && data.extract ? String(data.extract).slice(0, 500) : "";
        var bits = [];
        if (fileBit) bits.push(fileBit);
        if (extract) bits.push("From a public lookup: " + extract);
        return bits.join(" ");
      })
      .catch(function () { return fileBit; });
  }

  function localReply(q) {
    rememberFromUser(mem, q);
    return loadData().then(function () {
      var body = knowledge(q);
      var look = !body || needsWeb(q);
      if (look && !isGreeting(q)) {
        return research(q).then(function (extra) {
          if (extra) {
            body = body ? body + " " + extra : extra;
            mem.learned.push({ at: new Date().toISOString(), fact: "Looked up: " + q.slice(0, 80) });
          }
          return finish(q, body);
        });
      }
      return finish(q, body);
    });
  }

  function finish(q, body) {
    if (!body) {
      body = "I have the sample, Maps extras, the 300 km filter, and the agent. Ask a firmer question or tell me to look it up.";
    }
    var reply = wrapTone(q, body, mem);
    mem.lastTopic = guessTopic(q.toLowerCase());
    mem.turns = (mem.turns || 0) + 1;
    saveLocalMem(mem);
    return reply;
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var input = form.q;
    var q = (input.value || "").trim();
    if (!q) return;
    input.value = "";
    add("you", q);
    var localHost = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    function showLocal() {
      localReply(q).then(function (text) { add("desk", text); });
    }
    if (localHost) {
      showLocal();
      return;
    }
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 4000);
    fetch("/.netlify/functions/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: q, deskId: deskId(), memory: loadLocalMem() }),
      signal: ctrl.signal
    })
      .then(function (res) {
        clearTimeout(timer);
        if (!res.ok) throw new Error("function");
        return res.json();
      })
      .then(function (data) {
        add("desk", data.reply || "No reply.");
        if (data.memory) {
          mem = Object.assign(mem, data.memory);
          saveLocalMem(mem);
        }
      })
      .catch(function () {
        clearTimeout(timer);
        showLocal();
      });
  });
})();
