# SA SMME Tracker — data only

A register of **real, named** South African small, medium and micro enterprises, including both **succeeding** and **failing** cases.

A static listing page (`index.html`) shows the named sample. There is no framework.

## What is in the folders

```
smme-tracker/
  README.md
  index.html                    plain listing of the records
  .gitignore
  data/
    enterprises/all.json          combined register
    outcomes/succeeding/records.json
    outcomes/failing/records.json
    sources/catalog.json
    sources/government-pull.json
```

Each enterprise record has: name, sector, province, size (micro / small / medium), outcome, and a public source URL.

Size uses the National Small Enterprise Act employee bands where a headcount is published. Where it is not, size is **inferred** and the basis is written on the record. Do not treat inferred size as a census.

## Limits

- This is a **sample of named firms** from news, awards, liquidator reports and Gazette indexes. It is not a national SMME census.
- Informal micro-enterprises almost never appear in liquidation statistics.
- “Succeeding” here means recent public evidence of growth, awards, or continued trading — not a credit rating.
- “Failing” means closure, liquidation, or the owner saying the business could not continue.

Recorded: 27 November 2026.
