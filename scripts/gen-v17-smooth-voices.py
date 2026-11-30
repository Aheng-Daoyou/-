"""
《卡莱恩编年史》V21 自然口语化原声中文配音脚本
严格锁定 4 位 NPC 原有音色完全不变（pitch=+0Hz 零畸变），通过口语化气息断句与符合人设的自然语速消除朗读腔：
- 艾琳 · 星徽（星环公会首席接待）：zh-CN-XiaoyiNeural（明快亲和 +5%）
- 莉亚娜 · 银秤（金色天平商行掌柜）：zh-CN-XiaoxiaoNeural（从容知性 +3%）
- 米拉 · 琥珀杯（断剑与麦酒老板娘）：zh-TW-HsiaoChenNeural（温润松弛 +4%）
- 霍尔格 · 赤锤（霍尔格铁匠铺匠师）：zh-CN-YunjianNeural（豪爽干脆 +6%）
"""
import asyncio
from pathlib import Path
import edge_tts

OUT_DIR = Path(r"d:\西幻冒险\src\ui\audio\voices")

VOICE_RATE = {
    "zh-CN-XiaoyiNeural": "+5%",
    "zh-CN-XiaoxiaoNeural": "+3%",
    "zh-TW-HsiaoChenNeural": "+4%",
    "zh-CN-YunjianNeural": "+6%",
}

VOICE_LINES = [
    # === 星环冒险者公会 · 艾琳 · 星徽 ===
    ("guild_greet_1", "zh-CN-XiaoyiNeural",
     "欢迎来到星环公会，今天打算接哪份悬赏呀？我都按危级替你理好了。"),
    ("guild_greet_2", "zh-CN-XiaoyiNeural",
     "呀，你回来啦！我正整理今天的北境生态简报呢，快看看有没有趁手的新委托。"),
    ("guild_greet_3", "zh-CN-XiaoyiNeural",
     "辛苦啦开拓者，不管是交讨伐凭证还是打听二转考核，来找艾琳就行。"),
    ("guild_accept", "zh-CN-XiaoyiNeural",
     "好嘞，星环火漆已经盖好啦，外头魔物凶得很，你可一定要平安回来。"),
    ("guild_complete", "zh-CN-XiaoyiNeural",
     "太棒了，你真的办到了！赏金和声望我都记进名册啦，真是越来越可靠了。"),
    ("guild_promote", "zh-CN-XiaoyiNeural",
     "恭喜你通过二转考核！以星环公会之名，正式为你授予高阶开拓者纹章。"),
    ("guild_chat_1", "zh-CN-XiaoyiNeural",
     "悄悄跟你说，好多人急着冲去打铁甲岩熊却忘了带止血草膏，最后都得麻烦救援队抬回来。"),
    ("guild_chat_2", "zh-CN-XiaoyiNeural",
     "青苔林道和赤铁矿谷的生态每天都在变，要是商路被掠食者封住了，公会就会立刻贴出清剿悬赏。"),
    ("guild_chat_3", "zh-CN-XiaoyiNeural",
     "攒够公会声望再备齐考核凭证，就能来我这儿申请二转晋升，我可一直盼着那天呢。"),

    # === 金色天平商行 · 莉亚娜 · 银秤 ===
    ("market_greet_1", "zh-CN-XiaoxiaoNeural",
     "欢迎光临金色天平，今天北境各地的行情我都誊在账簿上了，随便瞧瞧吧。"),
    ("market_greet_2", "zh-CN-XiaoxiaoNeural",
     "稀客呀，看你行囊沉甸甸的，是带回了矿谷的新矿石，还是想补几瓶趁手药剂？"),
    ("market_greet_3", "zh-CN-XiaoxiaoNeural",
     "别拘束，金色天平向来公道，只要看准行情走势，在这儿攒下第一桶金可不难。"),
    ("market_buy", "zh-CN-XiaoxiaoNeural",
     "好眼光，东西已经替你包妥当了，祝你这趟满载而归。"),
    ("market_sell", "zh-CN-XiaoxiaoNeural",
     "嗯，成色挺不错，铜币都按今天行市点清了，下次有稀有素材记得先拿来给我看看。"),
    ("market_board", "zh-CN-XiaoxiaoNeural",
     "生态潮汐牵动着每一样物价，丰饶期低价收点精料，等商路紧俏时再出手，这才是行商门道。"),
    ("market_chat_1", "zh-CN-XiaoxiaoNeural",
     "别小看我这架黄金天平，哪块矿石掺了杂质、哪瓶星苔纯度最高，一掂量便知。"),
    ("market_chat_2", "zh-CN-XiaoxiaoNeural",
     "赤铁矿谷商路一旦封锁，精炼铁锭立马就得断货涨价，精明的冒险者总会提前备上几块。"),
    ("market_chat_3", "zh-CN-XiaoxiaoNeural",
     "手头宽裕的话多带两瓶星苔微光瓶在身上，关键时刻多打一次破甲，往往就能反败为胜。"),

    # === 断剑与麦酒酒馆 · 米拉 · 琥珀杯 ===
    ("tavern_greet_1", "zh-TW-HsiaoChenNeural",
     "回来啦，快坐下烤烤火吧！刚出桶的琥珀麦酒还冒着泡呢，先歇歇脚还是听听边疆风声？"),
    ("tavern_greet_2", "zh-TW-HsiaoChenNeural",
     "外头北风这么冷，快进来暖暖身子吧，炉子上正炖着热腾腾的岩兔肉汤呢。"),
    ("tavern_greet_3", "zh-TW-HsiaoChenNeural",
     "哟，灰棘堡最勤快的开拓者来了，累了就上楼好好睡一觉，明早又能精神满满出发。"),
    ("tavern_rest", "zh-TW-HsiaoChenNeural",
     "客房已经铺好暖烘烘的毛毯啦，安心睡个好觉，明早我会把热早餐准备好的。"),
    ("tavern_gossip", "zh-TW-HsiaoChenNeural",
     "凑近一点，刚才那桌跑商的佣兵喝多了，把矿谷和林道里的新鲜事全抖出来了。"),
    ("tavern_chat_1", "zh-TW-HsiaoChenNeural",
     "别看我这小酒馆不大，灰棘堡一半的风声都是从酒杯里流出来的，比公会文书还灵通。"),
    ("tavern_chat_2", "zh-TW-HsiaoChenNeural",
     "老佣兵总爱念叨，遇到披着重岩甲的魔物可别硬砍，先用破甲招式敲碎硬壳才痛快。"),
    ("tavern_chat_3", "zh-TW-HsiaoChenNeural",
     "不管在外面受了多重的伤，只要回到断剑与麦酒，这盏炉火和这杯热麦酒永远替你留着。"),
    ("tavern_chat_4", "zh-TW-HsiaoChenNeural",
     "听说青苔林道深处的枯树洞穴里藏着发光的星素泉眼，有机会真想听你讲讲里头的风景。"),

    # === 霍尔格铁匠铺 · 霍尔格 · 赤锤 ===
    ("blacksmith_greet_1", "zh-CN-YunjianNeural",
     "哈哈来得正好！炉火正旺着呢，带够赤铁粗矿和铜币了吗？想打什么家伙尽管开口！"),
    ("blacksmith_greet_2", "zh-CN-YunjianNeural",
     "瞧你这一身风尘，刚从荒野回来吧？把好矿石拿出来，老霍尔格替你锻把称手兵刃！"),
    ("blacksmith_greet_3", "zh-CN-YunjianNeural",
     "铁砧可不等人，矿石进了高炉就得趁热打铁，先挑蓝图吧，每件都是我的得意手艺。"),
    ("blacksmith_craft", "zh-CN-YunjianNeural",
     "听听这清脆钢鸣！成色绝佳，快收进包里装上，包你劈开铁甲岩熊的硬壳！"),
    ("blacksmith_smelt", "zh-CN-YunjianNeural",
     "高炉火候拿捏得刚刚好，精炼铁锭出炉啦，拿稳点可别烫着手！"),
    ("blacksmith_chat_1", "zh-CN-YunjianNeural",
     "好铁得配好汉！缺什么原料看蓝图底下标的产地就行，赤铁矿谷的岩壁上多着呢。"),
    ("blacksmith_chat_2", "zh-CN-YunjianNeural",
     "我这把赤锤敲了二十年星钢，告诉你个秘诀，赤铁长剑配破甲招式，打重甲怪就像切黄油一样痛快！"),
    ("blacksmith_chat_3", "zh-CN-YunjianNeural",
     "哪天要是从崩塌竖井挖出古代锻炉残片，一定拿来给我瞧瞧，那可是星辉王朝留下的宝贝。"),
    ("blacksmith_chat_4", "zh-CN-YunjianNeural",
     "别光顾着打武器忘了护甲，苔壳皮甲轻便耐打，攒够岩熊皮我还能给你锻一身重甲。"),
]


async def synth_one(key: str, voice: str, text: str) -> None:
    out_path = OUT_DIR / f"{key}.mp3"
    rate = VOICE_RATE.get(voice, "+4%")
    comm = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch="+0Hz")
    await comm.save(str(out_path))
    print(f"[VOICE V21 NATURAL] {key}.mp3 ({out_path.stat().st_size // 1024} KB, {rate})")


async def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(5)

    async def run_limited(item):
        async with sem:
            await synth_one(*item)

    await asyncio.gather(*(run_limited(item) for item in VOICE_LINES))
    print(f"=== ALL {len(VOICE_LINES)} V21 NATURAL VOICES READY ===")


if __name__ == "__main__":
    asyncio.run(main())
