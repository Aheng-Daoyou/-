"""
《卡莱恩编年史》V17 流畅自然原声中文配音脚本（零机械变调、零切音拼接、零人工混响、零一字一顿）
使用原生未畸变中文神经声线整句一次性合成（pitch=+0Hz, rate=+0%）：
- 艾琳 · 星徽（星环公会首席接待小姐）：zh-CN-XiaoyiNeural
- 莉亚娜 · 银秤（金色天平商行知性御姐掌柜）：zh-CN-XiaoxiaoNeural
- 米拉 · 琥珀杯（断剑与麦酒酒馆老板娘）：zh-TW-HsiaoChenNeural
- 霍尔格 · 赤锤（霍尔格铁匠铺铁匠大叔）：zh-CN-YunjianNeural
"""
import asyncio
from pathlib import Path
import edge_tts

OUT_DIR = Path(r"d:\西幻冒险\src\ui\audio\voices")

VOICE_LINES = [
    # === 星环冒险者公会 · 艾琳 · 星徽 ===
    ("guild_greet_1", "zh-CN-XiaoyiNeural",
     "欢迎来到星环冒险者公会！今天想接哪一份悬赏委托呢？我都按危级帮您整理好啦。"),
    ("guild_greet_2", "zh-CN-XiaoyiNeural",
     "呀，您回来啦！我刚才正整理北境的生态简报呢，快来看看有没有合心意的新委托吧。"),
    ("guild_greet_3", "zh-CN-XiaoyiNeural",
     "辛苦啦，开拓者！不管是交讨伐凭证，还是打听二转考核，艾琳都可以帮您办理哦。"),
    ("guild_accept", "zh-CN-XiaoyiNeural",
     "好嘞，已经帮您盖上星环火漆啦！外头魔物可不好对付，请一定要平安回来哦。"),
    ("guild_complete", "zh-CN-XiaoyiNeural",
     "哇，您真的办到了！赏金和公会声望我都登记好啦，您真是越来越可靠了呢！"),
    ("guild_promote", "zh-CN-XiaoyiNeural",
     "恭喜您正式通过二转考核！以星环公会之名，为您授予高阶开拓者纹章！"),
    ("guild_chat_1", "zh-CN-XiaoyiNeural",
     "悄悄跟您说哦，每次有人急着去打铁甲岩熊，却忘了带止血草膏，最后都得麻烦救援队抬回来呢。"),
    ("guild_chat_2", "zh-CN-XiaoyiNeural",
     "青苔林道和赤铁矿谷的生态每天都在悄悄变化呢，要是商路被掠食者封住了，公会也会马上贴出清剿悬赏的。"),
    ("guild_chat_3", "zh-CN-XiaoyiNeural",
     "只要攒够公会声望，再集齐考核凭证，就能来我这儿申请二转晋升哦，我可期待那一天啦！"),

    # === 金色天平商行 · 莉亚娜 · 银秤 ===
    ("market_greet_1", "zh-CN-XiaoxiaoNeural",
     "欢迎光临金色天平商行，今天北境各地的行市报价我都誊在账簿上了，您请随意过目。"),
    ("market_greet_2", "zh-CN-XiaoxiaoNeural",
     "哟，稀客呢。看您行囊沉甸甸的，是带回了矿谷的新鲜矿石，还是想补几瓶趁手的药剂？"),
    ("market_greet_3", "zh-CN-XiaoxiaoNeural",
     "别拘束，金色天平向来童叟无欺，只要看准行情，在这里赚第一桶金可一点不难。"),
    ("market_buy", "zh-CN-XiaoxiaoNeural",
     "好眼光呢，东西已经替您包好了，祝您这趟满载而归。"),
    ("market_sell", "zh-CN-XiaoxiaoNeural",
     "嗯，成色很不错嘛。铜币都按今天的行市点清了，下次有了稀有素材记得先拿来给我瞧瞧哦。"),
    ("market_board", "zh-CN-XiaoxiaoNeural",
     "生态潮汐牵动着每一份物价，丰饶期低价收些精料，等商路紧俏时再出手，这才是行商的门道呢。"),
    ("market_chat_1", "zh-CN-XiaoxiaoNeural",
     "可别小看我手里这架黄金天平，哪块矿石掺了杂质、哪瓶星苔纯度最高，一掂便知。"),
    ("market_chat_2", "zh-CN-XiaoxiaoNeural",
     "赤铁矿谷的商路一旦封锁，精炼铁锭马上就会断货涨价，精明的冒险者总会提前备上几块。"),
    ("market_chat_3", "zh-CN-XiaoxiaoNeural",
     "要是手头宽裕了，不妨多带两瓶星苔微光瓶在身上，关键时刻多放一次破甲，往往就能反败为胜呢。"),

    # === 断剑与麦酒酒馆 · 米拉 · 琥珀杯 ===
    ("tavern_greet_1", "zh-TW-HsiaoChenNeural",
     "欢迎回来呀，快坐下烤烤炉火吧！刚出桶的琥珀麦酒还冒着泡呢，今天是先歇歇脚，还是听听边疆传闻？"),
    ("tavern_greet_2", "zh-TW-HsiaoChenNeural",
     "外头北风这么冷，快进来暖暖身子吧！炉子上正炖着热腾腾的岩兔肉汤呢。"),
    ("tavern_greet_3", "zh-TW-HsiaoChenNeural",
     "哎呀，这不是灰棘堡最勤快的开拓者嘛！累了就上楼好好睡一觉，明天又是精神满满的一天。"),
    ("tavern_rest", "zh-TW-HsiaoChenNeural",
     "客房已经铺好暖烘烘的毛毯啦，安心睡个好觉吧，明早我会把热早餐准备好的。"),
    ("tavern_gossip", "zh-TW-HsiaoChenNeural",
     "嘻嘻，凑近一点！刚才那桌跑商的佣兵喝多了，把矿谷和林道里的新鲜事全抖出来了呢。"),
    ("tavern_chat_1", "zh-TW-HsiaoChenNeural",
     "别看我这小酒馆地方不大，灰棘堡一半的风声都是从酒杯里流出来的，比公会的文书还灵通呢。"),
    ("tavern_chat_2", "zh-TW-HsiaoChenNeural",
     "老佣兵们总说，遇到披着重岩甲的魔物可千万别硬砍，先用破甲招式敲碎它的硬壳才痛快！"),
    ("tavern_chat_3", "zh-TW-HsiaoChenNeural",
     "不管在外面受了多重的伤，只要回到断剑与麦酒，这盏炉火和这杯热麦酒永远替你留着。"),
    ("tavern_chat_4", "zh-TW-HsiaoChenNeural",
     "听说青苔林道深处的枯树洞穴里藏着发光的星素泉眼，有机会真想听你讲讲里面的风景呢。"),

    # === 霍尔格铁匠铺 · 霍尔格 · 赤锤 ===
    ("blacksmith_greet_1", "zh-CN-YunjianNeural",
     "哈哈，来得正好！炉火正旺着呢，带够赤铁粗矿和铜币了吗？想打什么家伙尽管开口！"),
    ("blacksmith_greet_2", "zh-CN-YunjianNeural",
     "瞧你这一身风尘，刚从荒野回来吧？把好矿石拿出来，老霍尔格替你锻把称手的兵刃！"),
    ("blacksmith_greet_3", "zh-CN-YunjianNeural",
     "铁砧可不等人，矿石进了高炉就得趁热打铁。先挑蓝图吧，每一件都是我的得意手艺。"),
    ("blacksmith_craft", "zh-CN-YunjianNeural",
     "听听这清脆的钢鸣！成色绝佳，快收进包里装上，包你劈开铁甲岩熊的硬壳！"),
    ("blacksmith_smelt", "zh-CN-YunjianNeural",
     "高炉火候拿捏得刚刚好，精炼铁锭出炉啦！拿稳点，可别烫着手！"),
    ("blacksmith_chat_1", "zh-CN-YunjianNeural",
     "好铁得配好汉！缺什么原料就看蓝图底下标着的产地，赤铁矿谷的岩壁上多着呢。"),
    ("blacksmith_chat_2", "zh-CN-YunjianNeural",
     "我这把赤锤敲了二十年星钢，告诉你个秘诀，赤铁长剑配破甲招式，打重甲怪就像切黄油一样痛快！"),
    ("blacksmith_chat_3", "zh-CN-YunjianNeural",
     "要是哪天你从崩塌竖井里挖出古代锻炉残片，一定拿来给我瞧瞧，那可是星辉王朝留下的宝贝。"),
    ("blacksmith_chat_4", "zh-CN-YunjianNeural",
     "别光顾着打武器忘了护甲！苔壳皮甲轻便耐打，攒够岩熊皮，我还能给你锻一身重甲呢。"),
]


async def synth_one(key: str, voice: str, text: str) -> None:
    out_path = OUT_DIR / f"{key}.mp3"
    comm = edge_tts.Communicate(text=text, voice=voice, rate="+0%", pitch="+0Hz")
    await comm.save(str(out_path))
    print(f"[VOICE V17 SMOOTH] {key}.mp3 ({out_path.stat().st_size // 1024} KB)")


async def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for old in OUT_DIR.glob("*.mp3"):
        old.unlink()
    sem = asyncio.Semaphore(5)

    async def run_limited(item):
        async with sem:
            await synth_one(*item)

    await asyncio.gather(*(run_limited(item) for item in VOICE_LINES))
    print(f"=== ALL {len(VOICE_LINES)} V17 SMOOTH UNDISTORTED VOICES READY ===")


if __name__ == "__main__":
    asyncio.run(main())
