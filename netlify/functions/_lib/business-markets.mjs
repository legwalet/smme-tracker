/** Educational desk knowledge — not personal financial advice. */

export const DISCLAIMER =
  "This is general education, not personal financial advice and not a recommendation to buy or sell any named share.";

export const BUSINESS = {
  important: [
    "Customers who pay: a business exists to solve a problem people will pay for, repeatedly.",
    "Cash: profit on paper with empty bank is a trap. Watch cash in, cash out, and how long money sits in stock or unpaid invoices.",
    "Unit economics: after the cost of delivering one job or one product, is there margin left for rent, tax, and your time?",
    "One offer you can explain in a sentence, then deliver consistently.",
    "Books you can trust: separate business and personal money; VAT, PAYE and CIPC filings on time in South Africa.",
    "A real channel to customers (WhatsApp, walk-in, a buyer, a retailer) — not only a logo.",
    "Enough working capital to survive slow months; many SMMEs fail from cash timing, not from a bad idea."
  ],
  notImportant: [
    "A fancy website before you have paying customers (this tracker’s no-website list is full of real operators who trade on phone).",
    "A perfect logo, office, or business-plan theatre.",
    "Vanity metrics (followers, awards) unless they convert to cash.",
    "Diversifying into five products before one of them works.",
    "Copying a large corporate’s org chart."
  ],
  howToRun: [
    "Start with a tight offer and a named customer (a street, a mine, a clinic, a suburb).",
    "Price from cost-plus and from what the customer already pays — then collect deposits where you can.",
    "Keep a simple weekly scoreboard: quotes sent, jobs done, money in, money owed.",
    "Hire only when the work is already overflowing; skills and reliability beat headcount.",
    "Write down who owns what. Family-run firms in this sample often have unpublished share splits — that becomes a fight later.",
    "If you buy a distressed firm from a liquidator (the tracker’s ready-to-buy flags), you are buying an estate process, not a turnkey shop. Verify licences, leases, and what assets actually transfer."
  ]
};

export const MARKETS = {
  howTheyWork: [
    "A share is a slice of a company. The price is what the next buyer will pay today, not a guaranteed value.",
    "Over years, prices tend to follow earnings and cash the business can produce. Over days, they follow news, rates, and mood.",
    "You get paid as an owner through dividends and/or a higher price later. Both are uncertain.",
    "Risk and return travel together. Higher promised return usually means higher chance of loss.",
    "Inflation, interest rates, and the rand move South African prices. A strong US market does not automatically lift every JSE name.",
    "Indexes (JSE Top 40, S&P 500) are baskets. Buying the basket is owning the market’s average, not picking a winner.",
    "Liquidity matters: a share you cannot sell when you need cash is more dangerous than a boring, traded one."
  ],
  consider: [
    "A low-cost, diversified fund (for example a JSE Top 40 or global equity ETF) if you do not want to pick names.",
    "Businesses you can explain: how they make money, who pays them, what could kill them.",
    "Profitable or clearly capitalised firms with accounts you can read (JSE integrated reports, not a Telegram tip).",
    "A long horizon and money you will not need for living costs or an SMME’s working capital.",
    "Position size you can survive being wrong on — one share should not be the whole plan."
  ],
  avoid: [
    "Unsolicited ‘guaranteed’ tips, WhatsApp groups, and penny stocks with no real business.",
    "Companies that only tell a story (no revenue, no licence, perpetual ‘next month’).",
    "Borrowing to buy shares, or putting rent/payroll money into the market.",
    "Chasing a price that already ran because it is trending on social media.",
    "Complex products you cannot explain (some CFDs, naked options, crypto leverage).",
    "Confusing this tracker’s ‘ready to buy’ SMMEs (liquidation estates) with listed shares — those are different markets."
  ]
};

function bullets(items) {
  return items.map((s) => "• " + s).join(" ");
}

export function businessReply(lower) {
  const wantHow = /how (do i |to )?run|start a business|cash flow|customers|vat|cipc|working capital/.test(lower);
  const wantNot = /not important|don't need|waste|vanity/.test(lower);
  if (wantNot) {
    return `What usually does not matter first: ${bullets(BUSINESS.notImportant)} What does: customers who pay, cash, and books. ${DISCLAIMER}`;
  }
  if (wantHow || /business|smmes?|entrepren|run a shop|margin/.test(lower)) {
    return [
      "How to run a small business, in order: " + BUSINESS.howToRun.join(" "),
      "Protect: " + BUSINESS.important.slice(0, 4).join(" "),
      "Skip early: " + BUSINESS.notImportant.slice(0, 3).join(" "),
      "This sample’s succeeding firms mostly show a tight offer plus a channel (awards, a buyer, a town). Failing ones often ran out of cash or hit a formal winding-up — not a branding problem.",
      DISCLAIMER
    ].join(" ");
  }
  return null;
}

export function marketsReply(lower) {
  if (!/stock|share|jse|invest|etf|dividend|equit|portfolio|ticker|bull|bear|market|should i buy|what to buy/.test(lower)) {
    return null;
  }
  const wantAvoid = /avoid|don't buy|scam|penny|tip/.test(lower);
  const wantBuy = /what to buy|which stock|consider buying|should i buy/.test(lower);
  if (wantAvoid) {
    return `Treat as high-risk or skip: ${bullets(MARKETS.avoid)} How the market works in one line: price is a vote today; cash the company earns is the weight over years. ${DISCLAIMER}`;
  }
  if (wantBuy) {
    return [
      "I do not pick a personal buy list. A sane default is a diversified, low-cost index fund rather than a single name.",
      "If you still pick shares, consider only: " + MARKETS.consider.join(" "),
      "Avoid: " + MARKETS.avoid.slice(0, 4).join(" "),
      DISCLAIMER
    ].join(" ");
  }
  return [
    "How markets work: " + MARKETS.howTheyWork.join(" "),
    "Worth considering as a process: " + MARKETS.consider.join(" "),
    "Usually avoid: " + MARKETS.avoid.slice(0, 4).join(" "),
    DISCLAIMER
  ].join(" ");
}
