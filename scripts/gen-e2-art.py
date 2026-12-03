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
PLATES_DIR = ROOT / "src" / "ui" / "art" / "plates"
ICONS_DIR = ROOT / "src" / "ui" / "art" / "icons"
TMP_DIR = ROOT / "output" / "v18_e2_raw"

PLATE_STYLE = (
    "High-end Japanese fantasy RPG character portrait standing figure in the exact unified official art style of "
    "Fire Emblem: Three Houses, Unicorn Overlord, and Granblue Fantasy. "
    "Ultra-clean silky-smooth digital semi-painterly anime illustration, delicate fine linework (NO thick black outlines), "
    "spotless finish, ZERO film grain, ZERO noise, ZERO canvas texture, ZERO text, ZERO UI. "
    "Centered three-quarter body character portrait isolated cleanly against a pure solid white #FFFFFF background."
)

SKILL_STYLE = (
    "Square 1:1 hand-painted high-fantasy RPG skill icon artwork in the exact official art style of "
    "Granblue Fantasy, Unicorn Overlord, and Fire Emblem: Three Houses. "
    "Silky-smooth digital semi-painterly brushwork, zero film grain, zero canvas noise, rich luminous metallic "
    "and elemental glow centered cleanly against a deep midnight-sapphire obsidian magical vignette backdrop. "
    "Bold iconic silhouette, crystal-clear readability at small size. "
    "CRITICAL: NO border, NO frame, NO square rim, NO UI button, NO text, NO numbers, NO watermark, full-bleed artwork."
)

EQUIP_STYLE = (
    "Square 1:1 hand-painted high-fantasy RPG equipment item icon in the exact official art style of "
    "Granblue Fantasy and Unicorn Overlord. Silky-smooth digital semi-painterly finish, zero film grain, zero noise, "
    "delicate antique champagne-gold metalwork and ethereal astral glow centered cleanly on a deep midnight obsidian backdrop. "
    "NO border, NO frame, NO text, NO numbers, NO watermark."
)

ASSETS = [
    (
        "class_star_stalker",
        f"{PLATE_STYLE} 'Star Stalker', an elite Tier-2 FEMALE astral fantasy ranger heroine — the evolved promoted form of a young golden-blonde woodland archer woman. "
        "Beautiful young woman with long flowing warm honey-blonde hair tied in a high ponytail, gentle bright emerald-green eyes, soft delicate feminine anime features matching the exact silky-smooth painterly shading of the base Woodland Ranger portrait. "
        "She wears an ornate dark midnight-indigo and deep forest-emerald embroidered hooded mantle (hood resting loosely behind her shoulders so her blonde ponytail is fully visible) clasped with an antique champagne-gold eight-point star brooch, tailored warm brown leather and silver-trimmed brigandine, a leather quiver of silver-fletched arrows on her back, and holds a slender ornate star-iron and antique-gold composite recurve bow glowing softly with pale violet-silver starlight. "
        "Poised confident graceful archer expression, facing slightly right.",
        "1024x1024",
        PLATES_DIR / "class_star_stalker.webp",
        (960, 1024),
    ),
    (
        "class_leyline_artificer",
        f"{PLATE_STYLE} 'Leyline Artificer', an elite Tier-2 FEMALE astral fantasy archmage-engineer heroine — the evolved promoted form of a young silver-haired arcanist woman. "
        "Graceful young woman with long flowing silky silver-white hair cascading past her shoulders, serene soft lavender-violet eyes, delicate feminine anime features matching the exact soft painterly shading of the base Starlight Arcanist portrait. "
        "She wears an ornate royal navy-blue and ivory-white ceremonial archmage robe richly embroidered with fine antique champagne-gold filigree and delicate brass astrolabe shoulder ornaments, holding a grand antique-gold astrolabe conduit staff crowned with a glowing prismatic star-crystal in her right hand, while a small hovering brass-and-sapphire geometric arcane astrolabe construct floats gracefully above her raised left palm. "
        "Serene intelligent gentle expression, facing slightly right.",
        "1024x1024",
        PLATES_DIR / "class_leyline_artificer.webp",
        (960, 1024),
    ),
    (
        "skill_starfall_salvo",
        f"{SKILL_STYLE} Three radiant silver-violet and pale champagne-gold starlight hunting arrows streaking in diagonal formation, "
        "leaving luminous constellation trails and shattering sparks.",
        "1024x1024",
        ICONS_DIR / "skill_starfall_salvo.webp",
        (256, 256),
    ),
    (
        "skill_leyline_turret",
        f"{SKILL_STYLE} An ornate antique-brass and floating sapphire-crystal arcane turret construct hovering above concentric "
        "golden leyline runes, firing a focused beam of cerulean starlight.",
        "1024x1024",
        ICONS_DIR / "skill_leyline_turret.webp",
        (256, 256),
    ),
    (
        "equip_starfall_recurve",
        f"{EQUIP_STYLE} A masterwork dark-ash and silver-inlaid recurve bow accented with pale purple star-iron tips and a luminous bowstring.",
        "1024x1024",
        ICONS_DIR / "equip_starfall_recurve.webp",
        (256, 256),
    ),
    (
        "equip_leyline_conduit_staff",
        f"{EQUIP_STYLE} An ornate brass-and-walnut archmage conduit staff cradling a glowing crimson-and-sapphire star-iron crystal core inside astrolabe rings.",
        "1024x1024",
        ICONS_DIR / "equip_leyline_conduit_staff.webp",
        (256, 256),
    ),
    (
        "equip_vanguard_starsteel_greatsword",
        f"{EQUIP_STYLE} A monumental knightly starsteel greatsword forged with red-iron fuller, champagne-gold eight-point star crossguard, and glowing crystal pommel.",
        "1024x1024",
        ICONS_DIR / "equip_vanguard_starsteel_greatsword.webp",
        (256, 256),
    ),
]


def generate_image(name: str, prompt: str, size: str, dst_path: Path, resize_wh: tuple[int, int]) -> str:
    t0 = time.time()
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    raw_png = TMP_DIR / f"{name}.png"
    if dst_path.exists() and dst_path.stat().st_size > 4_000:
        kb = dst_path.stat().st_size // 1024
        return f"[SKIP] {name} -> {dst_path.name} ({kb} KB already ready)"

    payload = json.dumps({
        "model": MODEL,
        "prompt": prompt,
        "size": size,
        "n": 1,
    }).encode("utf-8")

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
            w, h = resize_wh
            if dst_path.parent.name == "plates":
                subprocess.run(
                    ["node", "scripts/cutout-webp.mjs", str(raw_png), str(dst_path), str(w), str(h)],
                    check=True,
                    cwd=str(ROOT),
                )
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
    print(f"=== E2 V18 CLOUD ART GENERATION ({len(ASSETS)} assets, max_workers=2) ===", flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        futs = [pool.submit(generate_image, *t) for t in ASSETS]
        for fut in concurrent.futures.as_completed(futs):
            print(fut.result(), flush=True)
    print("=== ALL E2 ASSETS COMPLETE ===", flush=True)


if __name__ == "__main__":
    main()
