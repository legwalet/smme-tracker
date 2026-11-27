# SA SMME Tracker — data only

A register of **real, named** South African small, medium and micro enterprises, including both **succeeding** and **failing** cases.

A static listing page (`index.html`) shows the named sample. There is no framework. Hosting is **Netlify only**, from this GitHub repo (no CLI deploy).

**Ask the desk** (bottom-right on `index.html` and `missing-websites.html`) greets locally from tracker JSON even on a plain file server. On Netlify it also talks to `/.netlify/functions/chat`. It keeps a per-browser memory (localStorage, plus Netlify Blobs on deploy), greets in a conversational tone, and can look up tracker files plus the public web when a question needs it. It still knows the sample, Maps extras, business/market notes, and the maintenance agent. If a 07:00 / 13:00 / 22:00 SAST slot was missed, that function runs a catch-up source ping. The same slots are a Netlify scheduled function (`netlify/functions/maintenance.mjs`). The Mac LaunchAgent still runs `scripts/maintenance_agent.py`; `python3 scripts/maintenance_agent.py --watchdog` reloads it.

## What is in the folders

```
smme-tracker/
  README.md
    index.html                    plain listing of the records
    missing-websites.html         no-website + cell firms within 300 km
    assets/desk.js                tracker desk chatbot
    netlify/functions/            chat + scheduled maintenance
    scripts/maintenance_agent.py  Python agent (LaunchAgent 07:00, 13:00, 22:00)
  .gitignore
  data/
    enterprises/all.json          combined register
    outcomes/succeeding/records.json
    outcomes/failing/records.json
    sources/catalog.json
    sources/government-pull.json
```

Each enterprise record has: name, sector, province, size (micro / small / medium), outcome, and a public source URL.

**Ready to buy** is flagged only for firms in a formal liquidation or winding-up (liquidator / Master). Owner-announced closures without a sale listing are not flagged. **Price** is taken from the catalogued source; if none was published the field is `Not published` — do not treat that as a quote. Circle Seven’s s79 report names an estate *deficit* (~R3.66 million), which is recorded in the price note, not as an asking price.

The listing page map uses Leaflet + OpenStreetMap. Pins use `lat` / `lng` derived from the published town or suburb (`geo_label`, `geo_precision`). They are not surveyed street coordinates unless an address was in the source. **Show my location** uses the browser Geolocation API and ranks the three closest pins by straight-line kilometres.

Size uses the National Small Enterprise Act employee bands where a headcount is published. Where it is not, size is **inferred** and the basis is written on the record. Do not treat inferred size as a census.

## Limits

- This is a **sample of named firms** from news, awards, liquidator reports and Gazette indexes. It is not a national SMME census.
- Informal micro-enterprises almost never appear in liquidation statistics.
- “Succeeding” here means recent public evidence of growth, awards, or continued trading — not a credit rating.
- “Failing” means closure, liquidation, or the owner saying the business could not continue.

Recorded: 27 November 2026.
