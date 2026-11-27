# 《卡莱恩编年史》视觉原画与拆分图层说明

- **卷首多层 2.5D 动态舞台（`src/ui/art/hero/`）**：严格依据《卡莱恩编年史》母图视觉拆解六大法则独立生成（`gpt-image-2.6-sunburst`），绝不直接粘贴母图原画；拆分为「SVG 星环细圆轨层 + 星落棱晶切面簇图层 (`layer_crystal_cluster.webp`) + 北境星环司书主体层 (`layer_envoy_subject.webp`) + Canvas 斜向晶片花瓣粒子层 + 灰棘绯花与黑缎前景流线层 (`layer_crimson_flora.webp`)」。
- **城镇与野外高调留白场景原画（`src/ui/art/scenes/`）**：包含灰棘堡城门广场 (`town.webp`)、四大行会设施室内原画 (`guild.webp`, `blacksmith.webp`, `market.webp`, `tavern.webp`)，以及统一按母图高调纸白留白笔触新绘的青苔林道 (`moss_trail.webp`)、赤铁矿谷 (`iron_gorge.webp`) 与崩塌竖井领主巢穴 (`boss_lair.webp`)。
- **职业与魔物轻量图版（`src/ui/art/plates/`）**：建档页、战斗舞台与已解锁图鉴使用项目自带职业与魔物原画图版；未遭遇物种（`tier === 0`）严格保持几何剪影保护，不提前泄露原画。
