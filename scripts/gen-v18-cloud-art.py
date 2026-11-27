"""
《卡莱恩编年史》V18 全作画风 100% 统一云端并行生成脚本（AGENTS.md §6 默认配置）
严格避免油画颗粒/噪点/粗黑赛璐璐描边：全部锁死「火焰纹章：风花雪月 + 圣兽之王 + 碧蓝幻想」
平滑细腻低饱和古典半厚涂日系西幻插画风格（Zero Film Grain / Zero Canvas Texture）。
并发生成：
- 4 张 16:9 城镇设施 CG（src/ui/art/scenes/{guild,blacksmith,market,tavern}.webp）
- 13 枚 1:1 手绘彩绘技能原画图标（src/ui/art/icons/skill_*.webp）
"""
import base64
import concurrent.futures
import json
import subprocess
import time
import urllib.request
from pathlib import Path

API_URL = "https://foxbeeai.com/v1/images/generations"
API_KEY = "sk-3d05627581a244adebd895b77e850e6abab567c8bc57d689ce464e36182af69f"
MODEL = "gpt-image-2.6-sunburst"

ROOT = Path(r"d:\西幻冒险")
SCENES_DIR = ROOT / "src" / "ui" / "art" / "scenes"
ICONS_DIR = ROOT / "src" / "ui" / "art" / "icons"
TMP_DIR = ROOT / "output" / "v18_cloud_raw"

FACILITY_STYLE = (
    "High-end Japanese fantasy RPG visual-novel interior CG illustration in the exact unified art style of "
    "Fire Emblem: Three Houses, Unicorn Overlord, and Granblue Fantasy official artbooks. "
    "Ultra-clean, silky-smooth digital semi-painterly anime illustration with delicate soft-blended shading, "
    "fine subtle warm linework (NO thick black cartoon outlines, NO flat TV cel-shading), "
    "harmonious muted classical European fantasy colors, soft luminous natural window light. "
    "CRITICAL TECHNICAL REQUIREMENT: spotless digital smooth finish, ABSOLUTELY ZERO film grain, "
    "ZERO canvas texture, ZERO noise, ZERO speckle, ZERO muddy brown grime, ZERO UI, ZERO text or letters. "
    "COMPOSITION: Character stands naturally behind a wooden counter or workbench on the LEFT ONE-THIRD of the frame "
    "facing the viewer warmly in seamless perspective and lighting with the room; the RIGHT TWO-THIRDS opens into "
    "a spacious, clean, softly recessed classical fantasy interior."
)

FACILITIES = [
    (
        "guild",
        f"{FACILITY_STYLE} Interior of the Astral Ring Adventurers' Guild hall in Greythorn Keep. "
        "On the left third, 'Erin', a refined young aristocratic guild receptionist with soft pale honey-blonde "
        "braided twin-tail hair and gentle serene sapphire-blue eyes, smiles gracefully behind an ornate dark walnut "
        "desk inlaid with a brass astrolabe emblem. She wears a muted royal navy-blue and ivory embroidered guild "
        "uniform with antique champagne-gold trim and a deep crimson ribbon bow, holding a white feather quill over "
        "a parchment ledger. Warm northern morning sunlight streams through tall Gothic stained-glass arches on the "
        "right two-thirds, revealing stone colonnades, deep burgundy star banners, tidy parchment quest boards, and oak bookshelves.",
    ),
    (
        "blacksmith",
        f"{FACILITY_STYLE} Interior of Holger's Forge workshop in Greythorn Keep. "
        "On the left third, 'Holger', a noble, warm-hearted seasoned master blacksmith drawn in the EXACT same refined "
        "Fire Emblem / Unicorn Overlord semi-painterly anime character style (handsome mature bearded medieval knight-smith "
        "proportions, NOT western cartoon, NOT thick black outlines), with neatly trimmed chestnut beard and steady amber eyes, "
        "wearing a rolled-sleeve ivory linen tunic under a dark wine-leather craftsman apron clasped with a brass eight-point "
        "star pin, resting one capable hand on his forging hammer atop a cast-iron anvil. Behind him a stone hearth glows with "
        "clean warm amber firelight balanced by cool morning daylight from a tall workshop window. On the right two-thirds: "
        "neatly racked steel longswords, refined iron ingots, knight tower shields, and clean timber-and-stone shelves.",
    ),
    (
        "market",
        f"{FACILITY_STYLE} Interior of the Golden Scale Trading House in Greythorn Keep. "
        "On the left third, 'Liana', an elegant composed young silver-haired merchant mistress with braided silver-white "
        "waves and serene amber-gold eyes, smiles gently behind a polished walnut trading counter. She wears a classical "
        "muted forest-emerald velvet and ivory lace gown with delicate antique-gold embroidery, resting one slender hand "
        "beside an intricate gleaming brass balance scale and an open ledger on the counter. Soft golden daylight pours "
        "through tall arched stone windows across the right two-thirds, illuminating oak display cabinets lined with "
        "luminous pastel star-moss crystal vials, celadon salve jars, fine furs, and draped silk tapestries.",
    ),
    (
        "tavern",
        f"{FACILITY_STYLE} Interior of the Broken Sword & Ale Tavern in Greythorn Keep. "
        "On the left third, 'Mira', a warm graceful young tavern hostess with soft auburn-chestnut wavy hair and clear "
        "pine-green eyes, smiles kindly behind a gleaming oak bar counter. She wears a refined ivory puffed-sleeve linen "
        "blouse with a muted crimson-burgundy laced medieval corset apron, sliding a sparkling glass tankard of golden "
        "amber ale topped with crisp white foam across the counter. Soft warm hearth glow blends with gentle morning "
        "window light across the right two-thirds, showing timber ceiling beams, a tidy stone fireplace with a crossed "
        "bronze broken-sword crest above the mantle, oak ale barrels, and inviting wooden tables.",
    ),
]

SKILL_STYLE = (
    "Square 1:1 hand-painted high-fantasy RPG skill icon artwork in the exact official art style of "
    "Granblue Fantasy, Unicorn Overlord, and Fire Emblem: Three Houses. "
    "Silky-smooth digital semi-painterly brushwork, zero film grain, zero canvas noise, rich luminous metallic "
    "and elemental glow centered cleanly against a deep midnight-sapphire obsidian magical vignette backdrop. "
    "Bold iconic silhouette, crystal-clear readability at small size. "
    "CRITICAL: NO border, NO frame, NO square rim, NO UI button, NO text, NO numbers, NO watermark, full-bleed artwork."
)

SKILLS = [
    ("skill_diagonal_slash", f"{SKILL_STYLE} A gleaming medieval steel knight longsword executing a swift diagonal slash, trailing a razor-sharp crescent arc of silvery-white and champagne-gold blade aura with delicate golden sparks."),
    ("skill_shield_breaker", f"{SKILL_STYLE} A heavy red-iron gilded greatsword crashing downward in a mighty overhead strike, shattering a cracked stone-and-iron shield into blazing amber-gold fissure lines and flying rock shards."),
    ("skill_counter_stance", f"{SKILL_STYLE} An ornate antique-silver kite shield engraved with an eight-point star crossed with a poised steel longsword, radiating crisp emerald-teal and pale gold parrying shockwave rings."),
    ("skill_acid_blade", f"{SKILL_STYLE} A polished knight's steel sword blade coated in glowing translucent emerald-green alchemical mineral acid droplets and curling virulent green enchantment mist."),
    ("skill_gale_volley", f"{SKILL_STYLE} Twin carved birchwood fletched arrows flying swiftly side by side in diagonal motion, wreathed in swirling luminous celadon-silver wind currents and two drifting pine needles."),
    ("skill_gap_snipe", f"{SKILL_STYLE} A single armor-piercing steel sniper arrow blazing with incandescent gold-crimson tip light, puncturing straight through a dark rock-armor plate seam with a bright piercing flare."),
    ("skill_acid_arrow", f"{SKILL_STYLE} A drawn steel ranger arrow whose arrowhead is drenched in glowing bright emerald corrosive venom droplets and trailing alchemical jade vapor."),
    ("skill_greythorn_snare", f"{SKILL_STYLE} Spiraling silver-grey barbed thorn vines forming a mystical circular wilderness snare sigil on dark ground, shimmering with cool star-cyan and violet arcane trap runes."),
    ("skill_ether_bolt", f"{SKILL_STYLE} A radiant sapphire-blue and starlight-violet arcane energy bolt streaking diagonally like a crystal comet with trailing stardust motes and mana sparkles."),
    ("skill_leyline_converge", f"{SKILL_STYLE} A grand intricate concentric golden-and-sapphire astrological magic summoning circle erupting with a concentrated skyward pillar of shimmering violet-blue leyline starlight and floating crystals."),
    ("skill_starlight_aegis", f"{SKILL_STYLE} A luminous crystalline dome barrier of starlight woven with delicate antique-gold astrolabe rings and gentle azure-violet protective magic aura."),
    ("skill_starmoss_infusion", f"{SKILL_STYLE} The ornate antique-brass star-ring headpiece of a mage's oak staff entwined with glowing lavender-violet and cyan star-moss blossoms releasing gentle restorative mana motes."),
    ("skill_ironwall_charge", f"{SKILL_STYLE} A massive red-iron and gold knight's fortress tower shield emblazoned with a radiant eight-point star surging forward in a blazing crimson-and-gold shockwave charge."),
]


def generate_image(name: str, prompt: str, size: str, dst_path: Path, resize_wh: tuple[int, int]) -> str:
    t0 = time.time()
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    raw_png = TMP_DIR / f"{name}.png"
    if raw_png.exists() and raw_png.stat().st_size > 10_000 and dst_path.exists():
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
    tasks = []
    for name, prompt in FACILITIES:
        tasks.append((name, prompt, "1536x1024", SCENES_DIR / f"{name}.webp", (1920, 1080)))
    for name, prompt in SKILLS:
        tasks.append((name, prompt, "1024x1024", ICONS_DIR / f"{name}.webp", (256, 256)))

    print(f"=== V18 CLOUD GENTLE GENERATION: {len(FACILITIES)} facilities + {len(SKILLS)} skill icons ===")
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        futs = [pool.submit(generate_image, *t) for t in tasks]
        for fut in concurrent.futures.as_completed(futs):
            print(fut.result(), flush=True)
    print("=== ALL 17 V18 ASSETS COMPLETE ===")


if __name__ == "__main__":
    main()
