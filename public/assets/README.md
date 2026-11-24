# 美术插画资产槽位说明（预留目录）

本目录用于后续直接放入手绘插画资源，替换当前界面中的复古单色 SVG 纹章与剪影占位。
在 `src/ui/components/ArtSlot.tsx` 中注册对应的 `ART_ASSET_OVERRIDES` 路径即可无缝切换，缺失文件时自动回退至 SVG 纹章。

## 推荐目录与标准比例

- **角色职业头像** (`aspect-ratio: 1 / 1`, 建议 `256×256` PNG/WebP)
  - `public/assets/portraits/class_squire.webp` — 见习剑士
  - `public/assets/portraits/class_ranger.webp` — 林地游侠
  - `public/assets/portraits/class_arcanist.webp` — 星素学徒
  - `public/assets/portraits/class_vanguard_knight.webp` — 重装破阵骑士
- **灰棘堡设施抬头** (`aspect-ratio: 16 / 4`, 建议 `960×240` WebP)
  - `public/assets/facilities/guild.webp` — 星环公会
  - `public/assets/facilities/blacksmith.webp` — 霍尔格铁匠铺
  - `public/assets/facilities/market.webp` — 金色天平商行
  - `public/assets/facilities/tavern.webp` — 断剑与麦酒酒馆
- **野外区域 / 节点横幅** (`aspect-ratio: 21 / 5`, 建议 `1050×250` WebP)
  - `public/assets/regions/moss_camp.webp` — 青苔林道 · 伐木营地
  - `public/assets/regions/moss_ford.webp` — 青苔林道 · 碎石浅滩
  - `public/assets/regions/moss_hollow.webp` — 青苔林道 · 枯树洞穴
  - `public/assets/regions/gorge_entrance.webp` — 赤铁矿谷 · 旧矿道口
  - `public/assets/regions/gorge_vent.webp` — 赤铁矿谷 · 硫磺蒸汽裂隙
  - `public/assets/regions/gorge_shaft.webp` — 赤铁矿谷 · 崩塌竖井
- **魔物战斗立绘 / 图鉴标本** (`aspect-ratio: 4 / 3` 或 `1 / 1`, 建议 `320×240` WebP)
  - `public/assets/monsters/mon_moss_beetle.webp` — 苔背甲虫
  - `public/assets/monsters/mon_rock_hare.webp` — 长耳岩兔
  - `public/assets/monsters/mon_grey_jackal.webp` — 灰鬃豺狼
  - `public/assets/monsters/mon_thorn_stag.webp` — 棘角古鹿
  - `public/assets/monsters/mon_ore_mole.webp` — 噬矿地鼠
  - `public/assets/monsters/mon_red_claw_lizard.webp` — 赤爪岩蜥
  - `public/assets/monsters/mon_ironclad_bear.webp` — 铁甲岩熊
