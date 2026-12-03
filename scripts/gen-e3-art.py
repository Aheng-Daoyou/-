import base64
import os
import concurrent.futures
import json
import subprocess
import time
import urllib.request
from pathlib import Path

API_URL = "https://foxbeeai.com/v1/images/generations"
API_KEY = os.environ.get("IMAGE_API_KEY", "")  # 严禁硬编码：见 .env / .env.example
MODEL = "gpt-image-2.6-sunburst"

ROOT = Path(r"d:\西幻冒险")
SCENES_DIR = ROOT / "src" / "ui" / "art" / "scenes"
ARENAS_DIR = ROOT / "src" / "ui" / "art" / "arenas"
BATTLES_DIR = ROOT / "src" / "ui" / "art" / "battles"
PLATES_DIR = ROOT / "src" / "ui" / "art" / "plates"
ICONS_DIR = ROOT / "src" / "ui" / "art" / "icons"
TMP_DIR = ROOT / "output" / "v18_e3_raw"

SCENE_STYLE = (
    "Wide 16:9 high-fantasy Japanese RPG background environment CG illustration in the exact official art style of "
    "Fire Emblem: Three Houses, Unicorn Overlord, and Octopath Traveler / Granblue Fantasy. "
    "Silky-smooth digital semi-painterly illustration, delicate atmospheric perspective, zero film grain, zero canvas texture, "
    "zero noise, NO characters, NO UI, NO text, NO borders."
)

MONSTER_STYLE = (
    "High-end Japanese fantasy RPG monster artwork in the exact official art style of "
    "Granblue Fantasy, Unicorn Overlord, and Fire Emblem. "
    "Silky-smooth digital semi-painterly rendering with crisp fine linework, rich metallic/crystalline shading, "
    "zero film grain, zero noise, full-body creature isolated cleanly against a pure solid white #FFFFFF background, "
    "no ground shadow box, NO UI, NO text."
)

ICON_STYLE = (
    "Square 1:1 hand-painted high-fantasy RPG item icon artwork in the exact official art style of "
    "Granblue Fantasy and Unicorn Overlord. Silky-smooth digital semi-painterly finish, zero film grain, zero noise, "
    "centered cleanly against a deep midnight-sapphire obsidian backdrop. NO border, NO frame, NO text, NO watermark."
)

ASSETS = [
    ("arena_frost", f"{SCENE_STYLE} Open wide crystalline ice-canyon battle stage at twilight with glowing astral-blue leyline veins frozen beneath ancient stone flagstones and distant snowy ruins, clear open flat midground floor for RPG battle stances.", "1536x1024", ARENAS_DIR / "arena_frost.webp", (1920, 1080), "cover"),
    ("frost_ridge", f"{SCENE_STYLE} Cold northern alpine snow ridge overlooking frozen pine valleys, weathered ancient Astral Dynasty milestone obelisks coated in rime frost, soft pale azure dawn sky with drifting snow.", "1536x1024", SCENES_DIR / "frost_ridge.webp", (1920, 1080), "cover"),
    ("frost_glacier", f"{SCENE_STYLE} Breathtaking frozen glacier corridor with towering translucent sapphire ice waterfalls humming with glowing violet-cyan leyline crystal veins.", "1536x1024", SCENES_DIR / "frost_glacier.webp", (1920, 1080), "cover"),
    ("frost_sanctum", f"{SCENE_STYLE} Ancient ruined Astral Ring marble temple dome half-buried in crystalline northern glacier, shattered golden astrolabe arches glowing with deep icy blue dragon-leyline energy.", "1536x1024", SCENES_DIR / "frost_sanctum.webp", (1920, 1080), "cover"),
    ("mon_frost_moth", f"{MONSTER_STYLE} Frostscale Nocturne Moth, a graceful luminous fantasy glacial moth with translucent pale-cyan and silver feathered wings dusted with glowing frost crystals.", "1024x1024", BATTLES_DIR / "mon_frost_moth.webp", (960, 960), "cutout"),
    ("mon_rime_wolf", f"{MONSTER_STYLE} Rimeblade Timber Wolf, a fierce agile northern fantasy wolf with silver-blue fur, jagged translucent ice-crystal spikes along its spine and sharp frost-clad claws.", "1024x1024", BATTLES_DIR / "mon_rime_wolf.webp", (960, 960), "cutout"),
    ("mon_crystal_golem", f"{MONSTER_STYLE} Glacier Crystal Golem, a heavy towering ancient stone-and-sapphire crystalline guardian construct with floating rune rings and glowing blue ice core.", "1024x1024", BATTLES_DIR / "mon_crystal_golem.webp", (960, 960), "cutout"),
    ("mon_froststar_warden", f"{MONSTER_STYLE} Froststar Sanctum Warden, a monumental regal ancient astral-iron colossus boss wearing ornate gold-trimmed glacial armor plates, an astrolabe halo behind its shoulders, wielding a giant frost-crystal halberd.", "1024x1024", BATTLES_DIR / "mon_froststar_warden.webp", (1024, 1024), "cutout"),
    ("mat_frost_silk", f"{ICON_STYLE} Spool of shimmering pale-cyan glacial frost-moth silk threads glowing softly with ice sparkles.", "1024x1024", ICONS_DIR / "mat_frost_silk.webp", (256, 256), "cover"),
    ("mat_rime_fang", f"{ICON_STYLE} A sharp translucent ice-crystal wolf fang gleaming with cold azure frost.", "1024x1024", ICONS_DIR / "mat_rime_fang.webp", (256, 256), "cover"),
    ("mat_froststar_shard", f"{ICON_STYLE} A cluster of radiant sapphire-blue and violet froststar crystal shards.", "1024x1024", ICONS_DIR / "mat_froststar_shard.webp", (256, 256), "cover"),
    ("mat_glacier_core", f"{ICON_STYLE} A hovering multifaceted luminous glacier crystal core encased in delicate antique-gold rings.", "1024x1024", ICONS_DIR / "mat_glacier_core.webp", (256, 256), "cover"),
    ("mat_warden_astrolabe", f"{ICON_STYLE} An ancient golden astrolabe relic core holding a brilliant icy-blue star gem.", "1024x1024", ICONS_DIR / "mat_warden_astrolabe.webp", (256, 256), "cover"),
    ("equip_frost_silk_cloak", f"{ICON_STYLE} A noble winter midnight-blue and ice-silver silk hooded cloak clasped with a frost brooch.", "1024x1024", ICONS_DIR / "equip_frost_silk_cloak.webp", (256, 256), "cover"),
    ("equip_rime_edge_halberd", f"{ICON_STYLE} A silver fantasy ice-blade spear weapon decorated with pale blue frost crystal filigree.", "1024x1024", ICONS_DIR / "equip_rime_edge_halberd.webp", (256, 256), "cover"),
    ("equip_glacier_star_bow", f"{ICON_STYLE} A sleek crystalline glacier-blue and antique-gold astral longbow with glowing starlight string.", "1024x1024", ICONS_DIR / "equip_glacier_star_bow.webp", (256, 256), "cover"),
    ("equip_froststar_astrolabe_amulet", f"{ICON_STYLE} An ornate antique-gold brass astrolabe charm pendant set with a glowing sapphire blue crystal.", "1024x1024", ICONS_DIR / "equip_froststar_astrolabe_amulet.webp", (256, 256), "cover"),
]


def generate_asset(name: str, prompt: str, size: str, dst_path: Path, wh: tuple[int, int], mode: str) -> str:
    t0 = time.time()
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    raw_png = TMP_DIR / f"{name}.png"

    plate_dst = PLATES_DIR / f"{name}.webp" if mode == "cutout" else None
    if dst_path.exists() and dst_path.stat().st_size > 4_000 and (plate_dst is None or plate_dst.exists()):
        return f"[SKIP] {name} already ready"

    payload = json.dumps({"model": MODEL, "prompt": prompt, "size": size, "n": 1}).encode("utf-8")
    last_err = None
    for attempt in range(6):
        try:
            req = urllib.request.Request(
                API_URL,
                data=payload,
                headers={
                    "Authorization": f"Bearer {API_KEY}",
                    "Content-Type": "application/json",
                    "User-Agent": "curl/8.0",
                },
            )
            with urllib.request.urlopen(req, timeout=180) as r:
                res = json.loads(r.read().decode("utf-8"))
                item = res["data"][0]
                raw = (
                    base64.b64decode(item["b64_json"])
                    if item.get("b64_json")
                    else urllib.request.urlopen(item["url"], timeout=90).read()
                )
            raw_png.write_bytes(raw)
            w, h = wh
            if mode == "cutout":
                subprocess.run(
                    ["node", "scripts/cutout-webp.mjs", str(raw_png), str(dst_path), str(w), str(h)],
                    check=True,
                    cwd=str(ROOT),
                )
                if plate_dst is not None:
                    plate_dst.parent.mkdir(parents=True, exist_ok=True)
                    plate_dst.write_bytes(dst_path.read_bytes())
            else:
                node_code = (
                    f"const sharp=require('sharp');"
                    f"sharp({json.dumps(str(raw_png))})"
                    f".resize({w},{h},{{fit:'cover',position:'centre',kernel:'lanczos3'}})"
                    f".webp({{quality:92,effort:5}})"
                    f".toFile({json.dumps(str(dst_path))})"
                    f".then(()=>process.exit(0));"
                )
                subprocess.run(["node", "-e", node_code], check=True, cwd=str(ROOT))
            kb = dst_path.stat().st_size // 1024
            return f"[OK] {name} -> {dst_path.name} ({kb} KB, {time.time() - t0:.1f}s)"
        except Exception as e:
            last_err = e
            wait_s = 6 * (attempt + 1)
            print(f"[RETRY {attempt+1}/6] {name}: {e} (wait {wait_s}s)", flush=True)
            time.sleep(wait_s)
    raise RuntimeError(f"Failed {name}: {last_err}")


def main() -> None:
    print(f"=== E3 FROSTSTAR V18 CLOUD ART GENERATION ({len(ASSETS)} assets, max_workers=2) ===", flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        futs = [pool.submit(generate_asset, *t) for t in ASSETS]
        for fut in concurrent.futures.as_completed(futs):
            print(fut.result(), flush=True)
    print("=== ALL E3 ASSETS COMPLETE ===", flush=True)


if __name__ == "__main__":
    main()
