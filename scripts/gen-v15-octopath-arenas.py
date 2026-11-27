"""
《卡莱恩编年史》V15 《八方旅人》HD-2D 专属横版平地战斗舞台背景生成脚本
彻底解决「探索透视走廊图导致怪物/主角悬空踩在屋顶与铁管上」的致命视觉缺陷！
严格使用 AGENTS.md §6 配置：https://foxbeeai.com + gpt-image-2.6-sunburst
产出 3 张严格横版平地战斗舞台（底部 38% 为干净平坦开阔地面，上部 62% 为浅景深虚化西幻远景 + 丁达尔圣光）：
- src/ui/art/arenas/arena_moss.webp  （青苔林道：林间阳光苔石平地空场）
- src/ui/art/arenas/arena_gorge.webp （赤铁矿谷：赤铁峡谷平坦红岩矿场空地）
- src/ui/art/arenas/arena_boss.webp  （崩塌竖井：古星辉熔岩裂隙巨石圆台）
"""
import base64
import concurrent.futures
import json
import subprocess
import urllib.request
from pathlib import Path

API_URL = "https://foxbeeai.com/v1/images/generations"
API_KEY = "sk-3d05627581a244adebd895b77e850e6abab567c8bc57d689ce464e36182af69f"
MODEL = "gpt-image-2.6-sunburst"

ROOT = Path(r"d:\西幻冒险")
OUT_DIR = ROOT / "src" / "ui" / "art" / "arenas"
TMP_DIR = ROOT / "scripts" / "_v15_raw"

STAGE_RULE = (
    "Widescreen 16:9 side-view 2.5D fantasy RPG battle stage background in a lush painterly HD-2D watercolor-and-oil style. "
    "Stage composition: the lower third is a completely flat, wide, level open horizontal ground clearing running smoothly "
    "left to right, clear and unobstructed for side-view characters to stand on. "
    "The upper two-thirds shows a scenic painterly fantasy landscape with gentle shallow-depth-of-field tilt-shift softness, "
    "warm volumetric sunbeams shining down onto the flat clearing, floating golden dust motes, rich cinematic atmosphere. "
    "Empty scenic stage with zero characters, zero animals, zero text, zero UI."
)

JOBS = [
    (
        "arena_moss",
        f"{STAGE_RULE} Northern frontier pine woodland clearing battleground. The flat horizontal floor in the lower 38% is packed "
        "sunlit earth bordered with lush emerald moss patches, small flat pebbles, and dappled sunlight pools. In the softly focused "
        "upper backdrop: towering ancient evergreen pines, mossy cliff ledges, distant snow-capped peaks under a warm morning sky, "
        "and golden volumetric god-rays streaming down onto the center clearing.",
    ),
    (
        "arena_gorge",
        f"{STAGE_RULE} Red-iron canyon plateau battleground. The flat horizontal floor in the lower 38% is wide, level reddish-ochre "
        "packed stone and iron-ore gravel dust with tiny scattered mineral pebbles, totally flat and clear left-to-right. "
        "In the softly focused upper backdrop: dramatic towering terracotta red-iron cliffs veined with subtle crimson ore crystals, "
        "distant timber mine scaffolding far in the background mist, rising gentle wisps of warm canyon steam, golden afternoon sunlight.",
    ),
    (
        "arena_boss",
        f"{STAGE_RULE} Epic subterranean collapsed iron-mine boss chamber arena. The flat horizontal floor in the lower 38% is a wide, "
        "level ancient dark basalt and red-iron stone arena floor with faint glowing amber-lava hairline fissures far along the back edge, "
        "totally clear and flat for an epic duel. In the softly focused upper backdrop: colossal cavern arches, shattered mine bridges "
        "far above, dramatic shafts of pale skylight piercing swirling amber embers and cavern haze.",
    ),
]


def run_one(name: str, prompt: str) -> None:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    raw_png = TMP_DIR / f"{name}.png"
    dst_webp = OUT_DIR / f"{name}.webp"

    payload = json.dumps({
        "model": MODEL,
        "prompt": prompt,
        "size": "1536x1024",
        "n": 1,
    }).encode("utf-8")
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
        raw = base64.b64decode(item["b64_json"]) if item.get("b64_json") else urllib.request.urlopen(item["url"], timeout=90).read()
    raw_png.write_bytes(raw)

    node_code = (
        f"const sharp=require('sharp');"
        f"sharp({json.dumps(str(raw_png))}).webp({{quality:90,effort:5}}).toFile({json.dumps(str(dst_webp))})"
        f".then(()=>console.log('ARENA OK:', {json.dumps(dst_webp.name)}));"
    )
    subprocess.run(["node", "-e", node_code], cwd=str(ROOT), check=True)
    print(f"[V15 ARENA] {dst_webp.name} ({dst_webp.stat().st_size // 1024} KB)", flush=True)


def main() -> None:
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        futs = [pool.submit(run_one, n, p) for n, p in JOBS]
        for f in concurrent.futures.as_completed(futs):
            f.result()
    print("=== ALL 3 V15 OCTOPATH FLAT BATTLE ARENAS READY ===")


if __name__ == "__main__":
    main()
