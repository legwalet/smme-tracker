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

  var root = document.createElement("div");
  root.id = "desk-root";
  root.innerHTML =
    '<div id="desk-panel" role="dialog" aria-label="Tracker desk">' +
      "<header>Tracker desk</header>" +
      '<div id="desk-log"></div>' +
      '<form id="desk-form">' +
        '<input name="q" autocomplete="off" placeholder="Listings, agent, business, or markets">' +
        "<button type=\"submit\">Send</button>" +
      "</form>" +
    "</div>" +
    '<button type="button" id="desk-toggle" aria-expanded="false">Ask the desk</button>';
  document.body.appendChild(root);

  var logEl = document.getElementById("desk-log");
  var toggle = document.getElementById("desk-toggle");
  var form = document.getElementById("desk-form");

  function add(who, text) {
    var p = document.createElement("p");
    p.className = who;
    p.textContent = (who === "you" ? "You: " : "Desk: ") + text;
    logEl.appendChild(p);
    logEl.scrollTop = logEl.scrollHeight;
  }

  add("desk", "Ask about listings, the agent, how to run a business, or how stock markets work. I do not give personal stock picks.");

  toggle.addEventListener("click", function () {
    var open = root.classList.toggle("open");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  });

  function localFallback(q) {
    return fetch("data/maintenance-log.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (log) {
        var last = log && log.last_run;
        var lower = q.toLowerCase();
        if (/stock|share|jse|invest|etf/.test(lower)) {
          return "General market notes only — not personal advice. A share is a slice of a company; the price is what the next buyer will pay. Prefer a diversified low-cost index fund over a single tip. Avoid guaranteed-return WhatsApp picks, penny stocks, and money you need for rent or payroll. Listed shares are not the same as this tracker’s liquidation ‘ready to buy’ firms.";
        }
        if (/business|run a|cash flow|customer|smmes?/.test(lower)) {
          return "What matters in a small business: paying customers, cash in the bank, a tight offer, and books you can trust (VAT/PAYE/CIPC on time). What usually does not: a fancy website, a perfect logo, or five products before one works. Buy a liquidated estate only after you know which assets and licences actually transfer.";
        }
        if (/agent|maintenance|schedule/.test(lower)) {
          return last
            ? "Last Python maintenance run " + last.ran_at + ". Schedule is 07:00, 13:00 and 22:00 SAST. On this local server I cannot call Netlify; use scripts/maintenance-ctl.sh start on the Mac, or deploy so /.netlify/functions/chat can watchdog the job."
            : "No maintenance run recorded. Start the agent with scripts/maintenance-ctl.sh start.";
        }
        return "Local file server has no Netlify functions. After Git/Netlify deploy I can use the full desk. Meanwhile: 30 named firms, missing-websites.html for no-site + cell within 300 km, plus business and market notes above.";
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
      body: JSON.stringify({ message: q })
    })
      .then(function (res) {
        if (!res.ok) throw new Error("function");
        return res.json();
      })
      .then(function (data) {
        add("desk", data.reply || "No reply.");
      })
      .catch(function () {
        localFallback(q).then(function (text) { add("desk", text); });
      });
  });
})();
