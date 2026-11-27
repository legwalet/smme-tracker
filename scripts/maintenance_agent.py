#!/usr/bin/env python3
"""Maintenance agent for the SA SMME Tracker.

Periodically:
  1. Searches OpenStreetMap (Overpass) around tracked towns for shops with a
     phone and no website, and merges new finds into data/maps-nearby.json.
  2. Rechecks catalogued source URLs and government pages; logs stale links.
     Does not invent new CIPC incorporations (that register is login-only).
  3. Fills missing map pins via Nominatim for the published town, and checks
     existing lat/lng stay inside South Africa.

Logs to data/maintenance-log.json and logs/maintenance.log.

Usage:
  python3 scripts/maintenance_agent.py
  python3 scripts/maintenance_agent.py --loop --hours 24
  # Scheduled times (LaunchAgent): 07:00, 13:00, 22:00 local — see
  # scripts/com.smme-tracker.maintenance.plist and scripts/maintenance-ctl.sh
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ALL_JSON = ROOT / "data" / "enterprises" / "all.json"
MAPS_JSON = ROOT / "data" / "maps-nearby.json"
CATALOG = ROOT / "data" / "sources" / "catalog.json"
GOV_PULL = ROOT / "data" / "sources" / "government-pull.json"
LOG_JSON = ROOT / "data" / "maintenance-log.json"
LOG_TXT = ROOT / "logs" / "maintenance.log"
PID_FILE = ROOT / "logs" / "maintenance.pid"

UA = "smme-tracker-maintenance/1.0 (+https://github.com/legwalet/smme-tracker)"
OVERPASS_URLS = (
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass-api.de/api/interpreter",
)
NOMINATIM = "https://nominatim.openstreetmap.org/search"
SA_BOUNDS = dict(lat_min=-35.0, lat_max=-22.0, lng_min=16.0, lng_max=33.0)


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def log_line(msg: str) -> None:
    LOG_TXT.parent.mkdir(parents=True, exist_ok=True)
    line = f"{now_iso()}  {msg}"
    print(line, flush=True)
    with LOG_TXT.open("a", encoding="utf-8") as fh:
        fh.write(line + "\n")


def http_json(url: str, data: bytes | None = None, timeout: int = 25) -> dict | list | None:
    req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return json.loads(res.read().decode("utf-8", errors="replace"))
    except (urllib.error.URLError, TimeoutError, socket.timeout, json.JSONDecodeError, ValueError, OSError) as exc:
        log_line(f"HTTP JSON fail {url[:80]}: {exc}")
        return None


def http_status(url: str, timeout: int = 12) -> int | None:
    req = urllib.request.Request(url, headers={"User-Agent": UA}, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return int(res.status)
    except urllib.error.HTTPError as exc:
        return int(exc.code)
    except (urllib.error.URLError, TimeoutError, socket.timeout, ValueError, OSError):
        return None


def load_json(path: Path, default):
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def slug(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")
    return s[:60] or "unnamed"


def sa_cell(phone: str) -> str | None:
    digits = re.sub(r"\D", "", phone or "")
    if digits.startswith("27") and len(digits) == 11:
        digits = "0" + digits[2:]
    if len(digits) == 10 and digits[0] == "0" and digits[1] in "678":
        return f"{digits[:3]} {digits[3:6]} {digits[6:]}"
    return None


def in_sa(lat, lng) -> bool:
    try:
        lat_f, lng_f = float(lat), float(lng)
    except (TypeError, ValueError):
        return False
    return SA_BOUNDS["lat_min"] <= lat_f <= SA_BOUNDS["lat_max"] and SA_BOUNDS["lng_min"] <= lng_f <= SA_BOUNDS["lng_max"]


def display_name(firm: dict) -> str:
    return (firm.get("trading_as") or firm.get("name") or "").strip()


def known_names(firms: list[dict], extra: list[dict]) -> set[str]:
    names = set()
    for f in firms + extra:
        for key in ("name", "trading_as"):
            val = (f.get(key) or "").strip().lower()
            if val:
                names.add(val)
    return names


def unique_towns(firms: list[dict]) -> list[dict]:
    seen = set()
    towns = []
    for f in firms:
        lat, lng = f.get("lat"), f.get("lng")
        if not in_sa(lat, lng):
            continue
        key = (f.get("geo_label") or "").strip().lower() or (round(float(lat), 1), round(float(lng), 1))
        if key in seen:
            continue
        seen.add(key)
        towns.append({
            "lat": float(lat),
            "lng": float(lng),
            "label": f.get("geo_label") or f.get("province") or "South Africa",
            "province": f.get("province") or "",
        })
    return towns


def overpass_near(lat: float, lng: float, radius_m: int = 4000) -> list[dict]:
    query = f"""
    [out:json][timeout:22];
    (
      nwr(around:{radius_m},{lat},{lng})[shop][phone][website!~"."];
      nwr(around:{radius_m},{lat},{lng})[craft][phone][website!~"."];
      nwr(around:{radius_m},{lat},{lng})[office][phone][website!~"."];
      nwr(around:{radius_m},{lat},{lng})["contact:phone"][website!~"."][shop];
    );
    out tags center 15;
    """
    payload = urllib.parse.urlencode({"data": query}).encode()
    for url in OVERPASS_URLS:
        data = http_json(url, data=payload, timeout=12)
        if data and isinstance(data, dict):
            return data.get("elements") or []
    return []


def osm_to_maps(el: dict, town: dict) -> dict | None:
    tags = el.get("tags") or {}
    name = (tags.get("name") or "").strip()
    if not name:
        return None
    phone = sa_cell(tags.get("phone") or tags.get("contact:phone") or "")
    if not phone:
        return None
    if tags.get("website") or tags.get("contact:website"):
        return None
    lat = el.get("lat") or (el.get("center") or {}).get("lat")
    lng = el.get("lon") or (el.get("center") or {}).get("lon")
    if not in_sa(lat, lng):
        return None
    shop = tags.get("shop") or tags.get("craft") or tags.get("office") or "small business"
    return {
        "id": "maps-osm-" + slug(name),
        "name": name,
        "trading_as": name,
        "sector": shop.replace("_", " "),
        "about": f"{shop.replace('_', ' ')} listed near {town['label']} on OpenStreetMap (phone, no website tag).",
        "province": town["province"],
        "geo_label": town["label"],
        "phone": phone,
        "phone_kind": "cell",
        "lat": round(float(lat), 5),
        "lng": round(float(lng), 5),
        "website": "",
        "origin": "maps",
        "outcome": "succeeding",
        "maps_source": "OpenStreetMap Overpass (no website tag)",
    }


def refresh_maps(firms: list[dict]) -> dict:
    existing = load_json(MAPS_JSON, [])
    names = known_names(firms, existing)
    added = []
    all_towns = unique_towns(firms)
    start = datetime.now(timezone.utc).timetuple().tm_yday % max(1, len(all_towns))
    towns = (all_towns[start:] + all_towns[:start])[:8]
    log_line(f"Maps search: {len(towns)} of {len(all_towns)} tracked towns this run")
    for i, town in enumerate(towns):
        if i:
            time.sleep(1.6)
        elements = overpass_near(town["lat"], town["lng"])
        log_line(f"  {town['label']}: {len(elements)} OSM nodes/ways")
        for el in elements:
            rec = osm_to_maps(el, town)
            if not rec:
                continue
            key = rec["name"].lower()
            if key in names:
                continue
            names.add(key)
            existing.append(rec)
            added.append(rec["name"])
            if len(added) >= 25:
                break
        if len(added) >= 25:
            break
    if added:
        save_json(MAPS_JSON, existing)
        log_line("Maps added: " + "; ".join(added))
    else:
        log_line("Maps: no new no-website cell listings to add")
    return {"towns_searched": len(towns), "added": added, "maps_total": len(existing)}


def refresh_sources(firms: list[dict]) -> dict:
    catalog = load_json(CATALOG, [])
    stale = []
    ok = 0
    for i, src in enumerate(catalog):
        url = src.get("url")
        if not url:
            continue
        if i:
            time.sleep(0.35)
        status = http_status(url)
        src["last_checked"] = now_iso()
        src["last_status"] = status
        if status is None or status >= 400:
            stale.append({"id": src.get("id"), "url": url, "status": status})
            log_line(f"Stale source {src.get('id')}: {status} {url}")
        else:
            ok += 1
    save_json(CATALOG, catalog)

    gov = load_json(GOV_PULL, {})
    gov_hits = []
    for site in gov.get("sites") or []:
        for url in site.get("urls") or []:
            status = http_status(url)
            gov_hits.append({"agency": site.get("agency"), "url": url, "status": status})
            log_line(f"Gov {site.get('agency')}: {status} {url}")
            time.sleep(0.35)
    gov["last_agent_check"] = now_iso()
    gov["last_agent_hits"] = gov_hits
    save_json(GOV_PULL, gov)

    log_line(
        "Incorporations: CIPC/BizPortal named register is login-only; "
        f"no new firms auto-added. Catalog OK={ok} stale={len(stale)}."
    )
    return {"sources_ok": ok, "sources_stale": stale, "gov_hits": gov_hits}


def refresh_pins(firms: list[dict]) -> dict:
    filled = []
    out_of_range = []
    for firm in firms:
        lat, lng = firm.get("lat"), firm.get("lng")
        if in_sa(lat, lng):
            continue
        if lat is not None and lng is not None:
            out_of_range.append(firm.get("id"))
            continue
        label = firm.get("geo_label") or firm.get("province")
        if not label:
            continue
        q = urllib.parse.urlencode({
            "q": f"{label}, South Africa",
            "format": "json",
            "limit": 1,
            "countrycodes": "za",
        })
        time.sleep(1.1)
        data = http_json(f"{NOMINATIM}?{q}", timeout=15)
        if not data:
            continue
        hit = data[0]
        nlat, nlng = float(hit["lat"]), float(hit["lon"])
        if not in_sa(nlat, nlng):
            continue
        firm["lat"] = round(nlat, 4)
        firm["lng"] = round(nlng, 4)
        firm["geo_precision"] = firm.get("geo_precision") or "city"
        filled.append(firm.get("id"))
        log_line(f"Pin filled {firm.get('id')} -> {nlat},{nlng} ({label})")
    if filled or out_of_range:
        save_json(ALL_JSON, firms)
    if not filled:
        log_line("Pins: all tracked firms already have SA coordinates")
    return {"pins_filled": filled, "pins_out_of_range": out_of_range}


def write_run_log(summary: dict) -> None:
    history = load_json(LOG_JSON, {"runs": []})
    if not isinstance(history, dict):
        history = {"runs": []}
    runs = history.get("runs") or []
    runs.insert(0, summary)
    history["runs"] = runs[:30]
    history["last_run"] = summary
    save_json(LOG_JSON, history)


def run_once() -> dict:
    log_line("=== maintenance run start ===")
    firms = load_json(ALL_JSON, [])
    maps_part = refresh_maps(firms)
    sources_part = refresh_sources(firms)
    pins_part = refresh_pins(firms)
    summary = {
        "ran_at": now_iso(),
        "firm_count": len(firms),
        **maps_part,
        "sources_ok": sources_part["sources_ok"],
        "sources_stale_count": len(sources_part["sources_stale"]),
        "sources_stale": sources_part["sources_stale"][:12],
        **pins_part,
        "note": "New CIPC incorporations are not scraped; BizPortal is login-only.",
    }
    write_run_log(summary)
    log_line("=== maintenance run end ===")
    return summary


def ensure_launchagent() -> bool:
    src = ROOT / "scripts" / "com.smme-tracker.maintenance.plist"
    dest = Path.home() / "Library" / "LaunchAgents" / "com.smme-tracker.maintenance.plist"
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dest)
    subprocess.run(["launchctl", "unload", str(dest)], capture_output=True)
    loaded = subprocess.run(["launchctl", "load", str(dest)], capture_output=True, text=True)
    log_line(f"watchdog launchctl load rc={loaded.returncode}")
    return loaded.returncode == 0


def last_run_age_hours() -> float:
    hist = load_json(LOG_JSON, {})
    last = ((hist.get("last_run") or {}).get("ran_at") if isinstance(hist, dict) else None)
    if not last:
        return 999.0
    try:
        dt = datetime.fromisoformat(str(last).replace("Z", "+00:00"))
        return (datetime.now(timezone.utc) - dt).total_seconds() / 3600.0
    except ValueError:
        return 999.0


def watchdog() -> dict:
    """Reload the 07:00/13:00/22:00 LaunchAgent; run now if the last job is stale."""
    log_line("=== watchdog ===")
    agent_loaded = ensure_launchagent()
    age = last_run_age_hours()
    if age > 8:
        log_line(f"watchdog: last run {age:.1f}h ago — running maintenance now")
        summary = run_once()
        summary["watchdog_reloaded_launchagent"] = agent_loaded
        summary["watchdog_ran"] = True
        return summary
    log_line(f"watchdog: last run {age:.1f}h ago — LaunchAgent reloaded, skip extra run")
    return {"watchdog_reloaded_launchagent": agent_loaded, "watchdog_ran": False, "age_hours": round(age, 2)}


def loop(hours: float) -> None:
    LOG_TXT.parent.mkdir(parents=True, exist_ok=True)
    PID_FILE.write_text(str(os.getpid()), encoding="utf-8")
    log_line(f"loop start pid={os.getpid()} every {hours}h")
    try:
        while True:
            try:
                run_once()
            except Exception as exc:  # noqa: BLE001 — keep the loop alive
                log_line(f"run failed: {exc}")
            time.sleep(max(60.0, hours * 3600))
    finally:
        if PID_FILE.exists():
            PID_FILE.unlink()


def main() -> int:
    parser = argparse.ArgumentParser(description="SMME Tracker maintenance agent")
    parser.add_argument("--loop", action="store_true", help="keep running")
    parser.add_argument("--watchdog", action="store_true", help="reload LaunchAgent; run if last job is stale")
    parser.add_argument("--hours", type=float, default=24.0, help="loop interval in hours (default 24)")
    args = parser.parse_args()
    os.chdir(ROOT)
    if args.loop:
        loop(args.hours)
        return 0
    if args.watchdog:
        summary = watchdog()
        print(json.dumps(summary, indent=2, ensure_ascii=False))
        return 0
    summary = run_once()
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
