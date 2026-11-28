import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  CharacterClassSchema,
  CombatRulesSchema,
  CompanionSchema,
  ConsumableSchema,
  EdgeSchema,
  EquipmentAffixSchema,
  FactionSchema,
  FallbackTemplatesSchema,
  MarketRulesSchema,
  MaterialSchema,
  MonsterSchema,
  NodeSchema,
  NpcProfileSchema,
  QuestSchema,
  RarityRulesSchema,
  RecipeSchema,
  RegionSchema,
  SkillSchema,
  StarterEquipmentSchema,
  StoryChapterSchema,
  WildEventSchema,
  WorldCodexVolumeSchema,
  type RawDataBundle,
  type ValidatedDataBundle,
} from './schemas.ts';

export interface ValidationIssue {
  category:
    | 'JSON_PARSE'
    | 'SCHEMA'
    | 'DUPLICATE_ID'
    | 'DEAD_LINK'
    | 'NO_SOURCE'
    | 'ORPHAN_MATERIAL'
    | 'ANTI_ARBITRAGE'
    | 'ECOLOGY_LOOP'
    | 'BALANCE_PATCH';
  file: string;
  entityId: string;
  line?: number;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  issues: ValidationIssue[];
  bundle?: ValidatedDataBundle;
  summary: {
    regions: number;
    nodes: number;
    edges: number;
    monsters: number;
    skills: number;
    classes: number;
    materials: number;
    consumables: number;
    recipes: number;
    factions: number;
    quests: number;
    npcs: number;
    storyChapters: number;
    wildEvents: number;
    companions: number;
    worldCodex: number;
  };
}

export const DATA_FILE_MAP = {
  regions: 'map/regions.json',
  nodes: 'map/nodes.json',
  edges: 'map/edges.json',
  monsters: 'entities/monsters.json',
  skills: 'entities/skills.json',
  classes: 'entities/classes.json',
  combatRules: 'entities/combat_rules.json',
  materials: 'economy/materials.json',
  consumables: 'economy/consumables.json',
  starterEquipment: 'economy/starter_equipment.json',
  equipmentAffixes: 'economy/affixes.json',
  rarityRules: 'economy/rarity_rules.json',
  recipes: 'economy/recipes.json',
  marketRules: 'economy/market_rules.json',
  factions: 'progression/factions.json',
  quests: 'progression/quests.json',
  fallbackTemplates: 'templates/fallback_templates.json',
  npcs: 'narrative/npcs.json',
  storyChapters: 'narrative/story_chapters.json',
  wildEvents: 'narrative/wild_events.json',
  companions: 'entities/companions.json',
  worldCodex: 'narrative/world_codex.json',
} as const;

type DataKey = keyof typeof DATA_FILE_MAP;

function findLineNumber(rawText: string | undefined, needle: string, fallbackNeedle?: string): number | undefined {
  if (!rawText) return undefined;
  const lines = rawText.split(/\r?\n/);
  const quoted = `"${needle}"`;
  const idx = lines.findIndex((line) => line.includes(quoted));
  if (idx >= 0) return idx + 1;
  if (fallbackNeedle) {
    const quotedFallback = `"${fallbackNeedle}"`;
    const fbIdx = lines.findIndex((line) => line.includes(quotedFallback));
    if (fbIdx >= 0) return fbIdx + 1;
  }
  return undefined;
}

export function loadRawDataFromDir(dataDir: string): {
  rawBundle: RawDataBundle;
  rawTexts: Partial<Record<DataKey, string>>;
  parseIssues: ValidationIssue[];
} {
  const rawTexts: Partial<Record<DataKey, string>> = {};
  const parseIssues: ValidationIssue[] = [];
  const rawBundle: Record<string, unknown> = {};

  for (const [key, relPath] of Object.entries(DATA_FILE_MAP) as [DataKey, string][]) {
    const fullPath = path.join(dataDir, relPath);
    if (!fs.existsSync(fullPath)) {
      parseIssues.push({
        category: 'JSON_PARSE',
        file: `data/${relPath}`,
        entityId: key,
        message: `缺少必需的数据真源文件：data/${relPath}`,
      });
      continue;
    }
    const content = fs.readFileSync(fullPath, 'utf-8');
    rawTexts[key] = content;
    try {
      rawBundle[key] = JSON.parse(content);
    } catch (err) {
      parseIssues.push({
        category: 'JSON_PARSE',
        file: `data/${relPath}`,
        entityId: key,
        message: `JSON 语法解析失败：${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  return {
    rawBundle: rawBundle as unknown as RawDataBundle,
    rawTexts,
    parseIssues,
  };
}

function parseWithSchema<T>(
  schema: z.ZodType<T>,
  value: unknown,
  file: string,
  rawText: string | undefined,
  issues: ValidationIssue[],
): T | undefined {
  const res = schema.safeParse(value);
  if (res.success) {
    return res.data;
  }
  for (const issue of res.error.issues) {
    const pathStr = issue.path.length > 0 ? issue.path.join('.') : '<root>';
    let entityId = pathStr;
    if (Array.isArray(value) && typeof issue.path[0] === 'number') {
      const item = value[issue.path[0]] as { id?: unknown } | undefined;
      if (item && typeof item.id === 'string') {
        entityId = item.id;
      }
    }
    issues.push({
      category: 'SCHEMA',
      file,
      entityId,
      line: findLineNumber(rawText, entityId),
      message: `字段 Schema 校验失败（路径 ${pathStr}）：${issue.message}`,
    });
  }
  return undefined;
}

function checkUniqueIds<T extends { id: string }>(
  items: T[],
  file: string,
  rawText: string | undefined,
  issues: ValidationIssue[],
): Map<string, T> {
  const map = new Map<string, T>();
  for (const item of items) {
    if (map.has(item.id)) {
      issues.push({
        category: 'DUPLICATE_ID',
        file,
        entityId: item.id,
        line: findLineNumber(rawText, item.id),
        message: `存在重复的 ID "${item.id}"`,
      });
    } else {
      map.set(item.id, item);
    }
  }
  return map;
}

export function validateDataBundle(
  rawBundle: RawDataBundle,
  rawTexts: Partial<Record<DataKey, string>> = {},
): ValidationResult {
  const issues: ValidationIssue[] = [];

  const regions = parseWithSchema(
    z.array(RegionSchema).min(1),
    rawBundle.regions,
    `data/${DATA_FILE_MAP.regions}`,
    rawTexts.regions,
    issues,
  );
  const nodes = parseWithSchema(
    z.array(NodeSchema).min(1),
    rawBundle.nodes,
    `data/${DATA_FILE_MAP.nodes}`,
    rawTexts.nodes,
    issues,
  );
  const edges = parseWithSchema(
    z.array(EdgeSchema).min(1),
    rawBundle.edges,
    `data/${DATA_FILE_MAP.edges}`,
    rawTexts.edges,
    issues,
  );
  const monsters = parseWithSchema(
    z.array(MonsterSchema).min(1),
    rawBundle.monsters,
    `data/${DATA_FILE_MAP.monsters}`,
    rawTexts.monsters,
    issues,
  );
  const skills = parseWithSchema(
    z.array(SkillSchema).min(1),
    rawBundle.skills,
    `data/${DATA_FILE_MAP.skills}`,
    rawTexts.skills,
    issues,
  );
  const classes = parseWithSchema(
    z.array(CharacterClassSchema).min(1),
    rawBundle.classes,
    `data/${DATA_FILE_MAP.classes}`,
    rawTexts.classes,
    issues,
  );
  const combatRules = parseWithSchema(
    CombatRulesSchema,
    rawBundle.combatRules,
    `data/${DATA_FILE_MAP.combatRules}`,
    rawTexts.combatRules,
    issues,
  );
  const materials = parseWithSchema(
    z.array(MaterialSchema).min(1),
    rawBundle.materials,
    `data/${DATA_FILE_MAP.materials}`,
    rawTexts.materials,
    issues,
  );
  const consumables = parseWithSchema(
    z.array(ConsumableSchema).min(1),
    rawBundle.consumables,
    `data/${DATA_FILE_MAP.consumables}`,
    rawTexts.consumables,
    issues,
  );
  const starterEquipment = parseWithSchema(
    z.array(StarterEquipmentSchema),
    rawBundle.starterEquipment ?? [],
    `data/${DATA_FILE_MAP.starterEquipment}`,
    rawTexts.starterEquipment,
    issues,
  );
  const equipmentAffixes =
    rawBundle.equipmentAffixes !== undefined
      ? parseWithSchema(
          z.array(EquipmentAffixSchema).min(1),
          rawBundle.equipmentAffixes,
          `data/${DATA_FILE_MAP.equipmentAffixes}`,
          rawTexts.equipmentAffixes,
          issues,
        )
      : [];
  const rarityRules =
    rawBundle.rarityRules !== undefined
      ? parseWithSchema(
          RarityRulesSchema,
          rawBundle.rarityRules,
          `data/${DATA_FILE_MAP.rarityRules}`,
          rawTexts.rarityRules,
          issues,
        )
      : undefined;
  const recipes = parseWithSchema(
    z.array(RecipeSchema).min(1),
    rawBundle.recipes,
    `data/${DATA_FILE_MAP.recipes}`,
    rawTexts.recipes,
    issues,
  );
  const marketRules = parseWithSchema(
    MarketRulesSchema,
    rawBundle.marketRules,
    `data/${DATA_FILE_MAP.marketRules}`,
    rawTexts.marketRules,
    issues,
  );
  const factions = parseWithSchema(
    z.array(FactionSchema).min(1),
    rawBundle.factions,
    `data/${DATA_FILE_MAP.factions}`,
    rawTexts.factions,
    issues,
  );
  const quests = parseWithSchema(
    z.array(QuestSchema).min(1),
    rawBundle.quests,
    `data/${DATA_FILE_MAP.quests}`,
    rawTexts.quests,
    issues,
  );
  const fallbackTemplates = parseWithSchema(
    FallbackTemplatesSchema,
    rawBundle.fallbackTemplates,
    `data/${DATA_FILE_MAP.fallbackTemplates}`,
    rawTexts.fallbackTemplates,
    issues,
  );
  const npcs = parseWithSchema(
    z.array(NpcProfileSchema).min(1),
    rawBundle.npcs,
    `data/${DATA_FILE_MAP.npcs}`,
    rawTexts.npcs,
    issues,
  );
  const storyChapters = parseWithSchema(
    z.array(StoryChapterSchema).min(1),
    rawBundle.storyChapters,
    `data/${DATA_FILE_MAP.storyChapters}`,
    rawTexts.storyChapters,
    issues,
  );
  const wildEvents = parseWithSchema(
    z.array(WildEventSchema).min(1),
    rawBundle.wildEvents,
    `data/${DATA_FILE_MAP.wildEvents}`,
    rawTexts.wildEvents,
    issues,
  );
  const companions = parseWithSchema(
    z.array(CompanionSchema).min(1),
    rawBundle.companions,
    `data/${DATA_FILE_MAP.companions}`,
    rawTexts.companions,
    issues,
  );
  const worldCodex = parseWithSchema(
    z.array(WorldCodexVolumeSchema).min(1),
    rawBundle.worldCodex,
    `data/${DATA_FILE_MAP.worldCodex}`,
    rawTexts.worldCodex,
    issues,
  );

  if (
    !regions ||
    !nodes ||
    !edges ||
    !monsters ||
    !skills ||
    !classes ||
    !combatRules ||
    !materials ||
    !consumables ||
    !starterEquipment ||
    !recipes ||
    !marketRules ||
    !factions ||
    !quests ||
    !fallbackTemplates ||
    !npcs ||
    !storyChapters ||
    !wildEvents ||
    !companions ||
    !worldCodex
  ) {
    return {
      ok: false,
      issues,
      summary: {
        regions: regions?.length ?? 0,
        nodes: nodes?.length ?? 0,
        edges: edges?.length ?? 0,
        monsters: monsters?.length ?? 0,
        skills: skills?.length ?? 0,
        classes: classes?.length ?? 0,
        materials: materials?.length ?? 0,
        consumables: consumables?.length ?? 0,
        recipes: recipes?.length ?? 0,
        factions: factions?.length ?? 0,
        quests: quests?.length ?? 0,
        npcs: npcs?.length ?? 0,
        storyChapters: storyChapters?.length ?? 0,
        wildEvents: wildEvents?.length ?? 0,
        companions: companions?.length ?? 0,
        worldCodex: worldCodex?.length ?? 0,
      },
    };
  }

  checkUniqueIds(worldCodex, `data/${DATA_FILE_MAP.worldCodex}`, rawTexts.worldCodex, issues);

  // Unique ID maps
  const regionMap = checkUniqueIds(regions, `data/${DATA_FILE_MAP.regions}`, rawTexts.regions, issues);
  const nodeMap = checkUniqueIds(nodes, `data/${DATA_FILE_MAP.nodes}`, rawTexts.nodes, issues);
  const edgeMap = checkUniqueIds(edges, `data/${DATA_FILE_MAP.edges}`, rawTexts.edges, issues);
  const monsterMap = checkUniqueIds(monsters, `data/${DATA_FILE_MAP.monsters}`, rawTexts.monsters, issues);
  const skillMap = checkUniqueIds(skills, `data/${DATA_FILE_MAP.skills}`, rawTexts.skills, issues);
  const classMap = checkUniqueIds(classes, `data/${DATA_FILE_MAP.classes}`, rawTexts.classes, issues);
  const materialMap = checkUniqueIds(materials, `data/${DATA_FILE_MAP.materials}`, rawTexts.materials, issues);
  const consumableMap = checkUniqueIds(
    consumables,
    `data/${DATA_FILE_MAP.consumables}`,
    rawTexts.consumables,
    issues,
  );
  checkUniqueIds(recipes, `data/${DATA_FILE_MAP.recipes}`, rawTexts.recipes, issues);
  if (equipmentAffixes && equipmentAffixes.length > 0) {
    checkUniqueIds(
      equipmentAffixes,
      `data/${DATA_FILE_MAP.equipmentAffixes}`,
      rawTexts.equipmentAffixes,
      issues,
    );
    for (const aff of equipmentAffixes) {
      for (const tierKey of ['1', '2', '3'] as const) {
        const [minV, maxV] = aff.tiers[tierKey];
        if (minV > maxV) {
          issues.push({
            category: 'SCHEMA',
            file: `data/${DATA_FILE_MAP.equipmentAffixes}`,
            entityId: aff.id,
            line: findLineNumber(rawTexts.equipmentAffixes, aff.id),
            message: `词条「${aff.name}」(${aff.id}) T${tierKey} 区间非法：min (${minV}) > max (${maxV})`,
          });
        }
      }
    }
  }
  const factionMap = checkUniqueIds(factions, `data/${DATA_FILE_MAP.factions}`, rawTexts.factions, issues);
  checkUniqueIds(quests, `data/${DATA_FILE_MAP.quests}`, rawTexts.quests, issues);
  const npcMap = checkUniqueIds(npcs, `data/${DATA_FILE_MAP.npcs}`, rawTexts.npcs, issues);
  const storyMap = checkUniqueIds(
    storyChapters,
    `data/${DATA_FILE_MAP.storyChapters}`,
    rawTexts.storyChapters,
    issues,
  );
  checkUniqueIds(wildEvents, `data/${DATA_FILE_MAP.wildEvents}`, rawTexts.wildEvents, issues);
  checkUniqueIds(companions, `data/${DATA_FILE_MAP.companions}`, rawTexts.companions, issues);

  // Track material sources & usages for Checks #2 and #3
  const materialSources = new Map<string, string[]>();
  const materialUsages = new Map<string, string[]>();
  const consumableSources = new Map<string, string[]>();

  const addSource = (matId: string, label: string) => {
    const list = materialSources.get(matId) ?? [];
    list.push(label);
    materialSources.set(matId, list);
  };
  const addUsage = (matId: string, label: string) => {
    const list = materialUsages.get(matId) ?? [];
    list.push(label);
    materialUsages.set(matId, list);
  };
  const addConsumableSource = (consId: string, label: string) => {
    const list = consumableSources.get(consId) ?? [];
    list.push(label);
    consumableSources.set(consId, list);
  };

  // =========================================================================
  // Check 1: 引用完整性（零死链）
  // =========================================================================

  // 1a. Regions -> Monsters
  for (const region of regions) {
    const nichePairs: Array<[keyof typeof region.monsterNiches, 'PREY' | 'PREDATOR' | 'APEX' | 'LORD']> = [
      ['prey', 'PREY'],
      ['predator', 'PREDATOR'],
      ['apex', 'APEX'],
      ['lord', 'LORD'],
    ];
    for (const [nicheKey, expectedNiche] of nichePairs) {
      for (const monId of region.monsterNiches[nicheKey]) {
        const mon = monsterMap.get(monId);
        if (!mon) {
          issues.push({
            category: 'DEAD_LINK',
            file: `data/${DATA_FILE_MAP.regions}`,
            entityId: region.id,
            line: findLineNumber(rawTexts.regions, monId, region.id),
            message: `区域「${region.name}」(${region.id}) 的生态位 ${nicheKey} 引用了不存在的魔物 ID "${monId}"`,
          });
        } else {
          if (mon.regionId !== region.id) {
            issues.push({
              category: 'ECOLOGY_LOOP',
              file: `data/${DATA_FILE_MAP.regions}`,
              entityId: region.id,
              line: findLineNumber(rawTexts.regions, monId, region.id),
              message: `区域「${region.name}」引用的魔物 "${monId}" 实际归属区域为 "${mon.regionId}"`,
            });
          }
          if (mon.niche !== expectedNiche) {
            issues.push({
              category: 'ECOLOGY_LOOP',
              file: `data/${DATA_FILE_MAP.regions}`,
              entityId: region.id,
              line: findLineNumber(rawTexts.regions, monId, region.id),
              message: `区域「${region.name}」生态位 ${nicheKey} 引用的魔物 "${monId}" 实际生态位为 "${mon.niche}"`,
            });
          }
        }
      }
    }
  }

  // 1b. Nodes -> Regions, Monsters, Gather Materials
  for (const node of nodes) {
    if (!regionMap.has(node.regionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.nodes}`,
        entityId: node.id,
        line: findLineNumber(rawTexts.nodes, node.regionId, node.id),
        message: `节点「${node.name}」(${node.id}) 引用了不存在的区域 ID "${node.regionId}"`,
      });
    }
    for (const enc of node.encounterPool) {
      if (!monsterMap.has(enc.monsterId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.nodes}`,
          entityId: node.id,
          line: findLineNumber(rawTexts.nodes, enc.monsterId, node.id),
          message: `节点「${node.name}」(${node.id}) 遭遇池引用了不存在的魔物 ID "${enc.monsterId}"`,
        });
      }
    }
    for (const src of node.gatherSources) {
      if (src.minQty > src.maxQty) {
        issues.push({
          category: 'SCHEMA',
          file: `data/${DATA_FILE_MAP.nodes}`,
          entityId: node.id,
          line: findLineNumber(rawTexts.nodes, src.materialId, node.id),
          message: `节点「${node.name}」采集材料 "${src.materialId}" 的 minQty (${src.minQty}) 大于 maxQty (${src.maxQty})`,
        });
      }
      if (!materialMap.has(src.materialId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.nodes}`,
          entityId: node.id,
          line: findLineNumber(rawTexts.nodes, src.materialId, node.id),
          message: `节点「${node.name}」(${node.id}) 采集点引用了不存在的材料 ID "${src.materialId}"`,
        });
      } else {
        addSource(src.materialId, `节点采集:${node.id}`);
      }
    }
  }

  // 1c. Edges -> Nodes & Regions
  for (const edge of edges) {
    if (!nodeMap.has(edge.fromNodeId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.edges}`,
        entityId: edge.id,
        line: findLineNumber(rawTexts.edges, edge.fromNodeId, edge.id),
        message: `道路边 ${edge.id} 的起点 fromNodeId "${edge.fromNodeId}" 不存在`,
      });
    }
    if (!nodeMap.has(edge.toNodeId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.edges}`,
        entityId: edge.id,
        line: findLineNumber(rawTexts.edges, edge.toNodeId, edge.id),
        message: `道路边 ${edge.id} 的终点 toNodeId "${edge.toNodeId}" 不存在`,
      });
    }
    if (edge.fromNodeId === edge.toNodeId) {
      issues.push({
        category: 'SCHEMA',
        file: `data/${DATA_FILE_MAP.edges}`,
        entityId: edge.id,
        line: findLineNumber(rawTexts.edges, edge.id),
        message: `道路边 ${edge.id} 不允许自环连接同一节点 "${edge.fromNodeId}"`,
      });
    }
    if (!regionMap.has(edge.regionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.edges}`,
        entityId: edge.id,
        line: findLineNumber(rawTexts.edges, edge.regionId, edge.id),
        message: `道路边 ${edge.id} 引用了不存在的区域 ID "${edge.regionId}"`,
      });
    }
  }

  // 1d. Monsters -> Regions, Nodes, Loot Materials
  for (const mon of monsters) {
    if (mon.copperReward.min > mon.copperReward.max) {
      issues.push({
        category: 'SCHEMA',
        file: `data/${DATA_FILE_MAP.monsters}`,
        entityId: mon.id,
        line: findLineNumber(rawTexts.monsters, mon.id),
        message: `魔物「${mon.name}」(${mon.id}) 的铜币奖励 min (${mon.copperReward.min}) 大于 max (${mon.copperReward.max})`,
      });
    }
    if (!regionMap.has(mon.regionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.monsters}`,
        entityId: mon.id,
        line: findLineNumber(rawTexts.monsters, mon.regionId, mon.id),
        message: `魔物「${mon.name}」(${mon.id}) 引用了不存在的区域 ID "${mon.regionId}"`,
      });
    }
    for (const nodeId of mon.habitatNodeIds) {
      if (!nodeMap.has(nodeId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.monsters}`,
          entityId: mon.id,
          line: findLineNumber(rawTexts.monsters, nodeId, mon.id),
          message: `魔物「${mon.name}」(${mon.id}) 的栖息节点 "${nodeId}" 不存在`,
        });
      }
    }
    for (const drop of mon.loot.slotA) {
      if (drop.minQty > drop.maxQty) {
        issues.push({
          category: 'SCHEMA',
          file: `data/${DATA_FILE_MAP.monsters}`,
          entityId: mon.id,
          line: findLineNumber(rawTexts.monsters, drop.materialId, mon.id),
          message: `魔物「${mon.name}」Slot A 掉落 "${drop.materialId}" 的 minQty 大于 maxQty`,
        });
      }
      if (!materialMap.has(drop.materialId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.monsters}`,
          entityId: mon.id,
          line: findLineNumber(rawTexts.monsters, drop.materialId, mon.id),
          message: `魔物「${mon.name}」(${mon.id}) Slot A 引用了不存在的材料 ID "${drop.materialId}"`,
        });
      } else {
        addSource(drop.materialId, `魔物掉落(Slot A):${mon.id}`);
      }
    }
    for (const drop of mon.loot.slotB.entries) {
      if (drop.minQty > drop.maxQty) {
        issues.push({
          category: 'SCHEMA',
          file: `data/${DATA_FILE_MAP.monsters}`,
          entityId: mon.id,
          line: findLineNumber(rawTexts.monsters, drop.materialId, mon.id),
          message: `魔物「${mon.name}」Slot B 掉落 "${drop.materialId}" 的 minQty 大于 maxQty`,
        });
      }
      if (!materialMap.has(drop.materialId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.monsters}`,
          entityId: mon.id,
          line: findLineNumber(rawTexts.monsters, drop.materialId, mon.id),
          message: `魔物「${mon.name}」(${mon.id}) Slot B 引用了不存在的材料 ID "${drop.materialId}"`,
        });
      } else {
        addSource(drop.materialId, `魔物掉落(Slot B):${mon.id}`);
      }
    }
    for (const drop of mon.loot.slotC) {
      if (drop.minQty > drop.maxQty) {
        issues.push({
          category: 'SCHEMA',
          file: `data/${DATA_FILE_MAP.monsters}`,
          entityId: mon.id,
          line: findLineNumber(rawTexts.monsters, drop.materialId, mon.id),
          message: `魔物「${mon.name}」Slot C 掉落 "${drop.materialId}" 的 minQty 大于 maxQty`,
        });
      }
      if (!materialMap.has(drop.materialId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.monsters}`,
          entityId: mon.id,
          line: findLineNumber(rawTexts.monsters, drop.materialId, mon.id),
          message: `魔物「${mon.name}」(${mon.id}) Slot C 引用了不存在的材料 ID "${drop.materialId}"`,
        });
      } else {
        addSource(drop.materialId, `魔物掉落(Slot C):${mon.id}`);
      }
    }
  }

  // 1e. Skills -> Classes & Optional Reagents + Balance Patch #4 check
  for (const skill of skills) {
    if (!classMap.has(skill.classId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.skills}`,
        entityId: skill.id,
        line: findLineNumber(rawTexts.skills, skill.classId, skill.id),
        message: `技能「${skill.name}」(${skill.id}) 引用了不存在的职业 ID "${skill.classId}"`,
      });
    }
    if (skill.optionalReagent) {
      if (!materialMap.has(skill.optionalReagent.materialId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.skills}`,
          entityId: skill.id,
          line: findLineNumber(rawTexts.skills, skill.optionalReagent.materialId, skill.id),
          message: `技能「${skill.name}」(${skill.id}) 的可选附魔耗材 "${skill.optionalReagent.materialId}" 不存在`,
        });
      } else {
        addUsage(skill.optionalReagent.materialId, `技能附魔耗材:${skill.id}`);
      }
    }
  }

  // Balance Patch #4: Arcanist skill_leyline_converge must break 2 armor stacks
  const leylineConverge = skillMap.get('skill_leyline_converge');
  if (!leylineConverge || (leylineConverge.armorBreak ?? 0) < 2) {
    issues.push({
      category: 'BALANCE_PATCH',
      file: `data/${DATA_FILE_MAP.skills}`,
      entityId: 'skill_leyline_converge',
      line: findLineNumber(rawTexts.skills, 'skill_leyline_converge'),
      message: `平衡补丁校验失败：星素学徒「地脉聚能」(skill_leyline_converge) 破甲层数必须为 2（当前为 ${leylineConverge?.armorBreak ?? '未配置'}）`,
    });
  }

  // 1f. Classes -> ParentClass, Skills, Promotion Requirements + Patch #3 Lv.1~6 growth table check
  for (const cls of classes) {
    if (cls.parentClassId && !classMap.has(cls.parentClassId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.classes}`,
        entityId: cls.id,
        line: findLineNumber(rawTexts.classes, cls.parentClassId, cls.id),
        message: `职业「${cls.name}」(${cls.id}) 引用了不存在的前置职业 "${cls.parentClassId}"`,
      });
    }
    for (const skId of cls.skillIds) {
      if (!skillMap.has(skId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.classes}`,
          entityId: cls.id,
          line: findLineNumber(rawTexts.classes, skId, cls.id),
          message: `职业「${cls.name}」(${cls.id}) 引用了不存在的技能 ID "${skId}"`,
        });
      }
    }
    if (cls.tier === 1) {
      const levels = cls.levelGrowth.map((g) => g.level);
      const expected = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      const hasAllTen = expected.every((lv) => levels.includes(lv));
      if (!hasAllTen) {
        issues.push({
          category: 'BALANCE_PATCH',
          file: `data/${DATA_FILE_MAP.classes}`,
          entityId: cls.id,
          line: findLineNumber(rawTexts.classes, cls.id),
          message: `基础职业「${cls.name}」(${cls.id}) 缺少完整的 Lv.1 ~ Lv.10 属性成长表`,
        });
      }
    }
    if (cls.promotionRequirements) {
      const req = cls.promotionRequirements;
      if (!factionMap.has(req.factionId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.classes}`,
          entityId: cls.id,
          line: findLineNumber(rawTexts.classes, req.factionId, cls.id),
          message: `二转职业「${cls.name}」(${cls.id}) 引用了不存在的势力 ID "${req.factionId}"`,
        });
      }
      for (const kill of req.requiredKills) {
        if (!monsterMap.has(kill.monsterId)) {
          issues.push({
            category: 'DEAD_LINK',
            file: `data/${DATA_FILE_MAP.classes}`,
            entityId: cls.id,
            line: findLineNumber(rawTexts.classes, kill.monsterId, cls.id),
            message: `二转职业「${cls.name}」(${cls.id}) 转职条件引用了不存在的魔物 ID "${kill.monsterId}"`,
          });
        }
      }
      for (const item of req.requiredMaterials) {
        if (!materialMap.has(item.materialId)) {
          issues.push({
            category: 'DEAD_LINK',
            file: `data/${DATA_FILE_MAP.classes}`,
            entityId: cls.id,
            line: findLineNumber(rawTexts.classes, item.materialId, cls.id),
            message: `二转职业「${cls.name}」(${cls.id}) 转职条件引用了不存在的材料 ID "${item.materialId}"`,
          });
        } else {
          addUsage(item.materialId, `二转考核信物:${cls.id}`);
        }
      }
    }
  }

  // 1g. Combat Rules -> Faction & Return Node
  if (!factionMap.has(combatRules.defeatPenalty.rescueFactionId)) {
    issues.push({
      category: 'DEAD_LINK',
      file: `data/${DATA_FILE_MAP.combatRules}`,
      entityId: 'defeatPenalty.rescueFactionId',
      line: findLineNumber(rawTexts.combatRules, combatRules.defeatPenalty.rescueFactionId),
      message: `战败救援规则引用了不存在的势力 ID "${combatRules.defeatPenalty.rescueFactionId}"`,
    });
  }
  if (!nodeMap.has(combatRules.defeatPenalty.returnNodeId)) {
    issues.push({
      category: 'DEAD_LINK',
      file: `data/${DATA_FILE_MAP.combatRules}`,
      entityId: 'defeatPenalty.returnNodeId',
      line: findLineNumber(rawTexts.combatRules, combatRules.defeatPenalty.returnNodeId),
      message: `战败救援规则引用了不存在的回城节点 ID "${combatRules.defeatPenalty.returnNodeId}"`,
    });
  }

  // 1h. Materials -> Origin Region + Trade/Enchant tags
  for (const mat of materials) {
    if (!regionMap.has(mat.originRegionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.materials}`,
        entityId: mat.id,
        line: findLineNumber(rawTexts.materials, mat.originRegionId, mat.id),
        message: `材料「${mat.name}」(${mat.id}) 引用了不存在的产地 ID "${mat.originRegionId}"`,
      });
    }
    if (mat.tradeGood) {
      addUsage(mat.id, '特产贸易品');
    }
    if (mat.enchantReagent) {
      addUsage(mat.id, '武器/技能附魔介质');
    }
  }

  // 1i. Market Rules -> Shop Stock
  for (const item of marketRules.shopDailyStock.materials) {
    if (!materialMap.has(item.materialId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.marketRules}`,
        entityId: item.materialId,
        line: findLineNumber(rawTexts.marketRules, item.materialId),
        message: `商行每日库存引用了不存在的材料 ID "${item.materialId}"`,
      });
    } else {
      addSource(item.materialId, '灰棘商行每日限量供应');
    }
  }
  for (const item of marketRules.shopDailyStock.consumables) {
    if (!consumableMap.has(item.consumableId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.marketRules}`,
        entityId: item.consumableId,
        line: findLineNumber(rawTexts.marketRules, item.consumableId),
        message: `商行每日库存引用了不存在的消耗品 ID "${item.consumableId}"`,
      });
    } else {
      addConsumableSource(item.consumableId, '灰棘商行每日供应');
    }
  }

  // 1j. Quests -> Factions, Regions, Edges, Objectives
  for (const quest of quests) {
    if (!factionMap.has(quest.factionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.quests}`,
        entityId: quest.id,
        line: findLineNumber(rawTexts.quests, quest.factionId, quest.id),
        message: `委托「${quest.name}」(${quest.id}) 引用了不存在的势力 ID "${quest.factionId}"`,
      });
    }
    if (!regionMap.has(quest.regionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.quests}`,
        entityId: quest.id,
        line: findLineNumber(rawTexts.quests, quest.regionId, quest.id),
        message: `委托「${quest.name}」(${quest.id}) 引用了不存在的区域 ID "${quest.regionId}"`,
      });
    }
    if (quest.triggerCondition && !edgeMap.has(quest.triggerCondition.edgeId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.quests}`,
        entityId: quest.id,
        line: findLineNumber(rawTexts.quests, quest.triggerCondition.edgeId, quest.id),
        message: `委托「${quest.name}」(${quest.id}) 触发条件引用了不存在的道路边 ID "${quest.triggerCondition.edgeId}"`,
      });
    }
    for (const obj of quest.objectives) {
      if (obj.type === 'DELIVER_MATERIAL') {
        if (!materialMap.has(obj.materialId)) {
          issues.push({
            category: 'DEAD_LINK',
            file: `data/${DATA_FILE_MAP.quests}`,
            entityId: quest.id,
            line: findLineNumber(rawTexts.quests, obj.materialId, quest.id),
            message: `委托「${quest.name}」(${quest.id}) 交付目标引用了不存在的材料 ID "${obj.materialId}"`,
          });
        } else {
          addUsage(obj.materialId, `委托交付:${quest.id}`);
        }
      } else if (obj.type === 'KILL_MONSTER') {
        if (!monsterMap.has(obj.monsterId)) {
          issues.push({
            category: 'DEAD_LINK',
            file: `data/${DATA_FILE_MAP.quests}`,
            entityId: quest.id,
            line: findLineNumber(rawTexts.quests, obj.monsterId, quest.id),
            message: `委托「${quest.name}」(${quest.id}) 讨伐目标引用了不存在的魔物 ID "${obj.monsterId}"`,
          });
        }
      }
    }
  }

  // 1k-0. Starter Equipment -> Classes & SellPrice Guard
  const seenEquipIds = new Set<string>();
  for (const eq of starterEquipment) {
    if (seenEquipIds.has(eq.itemId)) {
      issues.push({
        category: 'DUPLICATE_ID',
        file: `data/${DATA_FILE_MAP.starterEquipment}`,
        entityId: eq.itemId,
        line: findLineNumber(rawTexts.starterEquipment, eq.itemId),
        message: `初始装备存在重复的 itemId "${eq.itemId}"`,
      });
    } else {
      seenEquipIds.add(eq.itemId);
    }
    for (const clsId of eq.allowedClasses) {
      if (!classMap.has(clsId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.starterEquipment}`,
          entityId: eq.itemId,
          line: findLineNumber(rawTexts.starterEquipment, clsId, eq.itemId),
          message: `初始装备「${eq.name}」(${eq.itemId}) 引用了不存在的适用职业 ID "${clsId}"`,
        });
      }
    }
    if (eq.sellPrice > eq.basePrice * marketRules.shopSellRatio) {
      issues.push({
        category: 'ANTI_ARBITRAGE',
        file: `data/${DATA_FILE_MAP.starterEquipment}`,
        entityId: eq.itemId,
        line: findLineNumber(rawTexts.starterEquipment, eq.itemId),
        message: `初始装备「${eq.name}」(${eq.itemId}) 回收价 (${eq.sellPrice}) 超过基准价 × 商店收购率`,
      });
    }
  }

  // 1k. Recipes -> Ingredients, Outputs + Check 4: 经济防套利（基准 + 极端市价）
  const {
    shopSellRatio,
    priceMultiplierMin,
    priceMultiplierMax,
    craftSellToBaseIngredientMaxRatio,
  } = marketRules;

  for (const recipe of recipes) {
    let allIngredientsValid = true;
    let ingredientBaseTotal = 0;

    for (const ing of recipe.ingredients) {
      const mat = materialMap.get(ing.materialId);
      if (!mat) {
        allIngredientsValid = false;
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.recipes}`,
          entityId: recipe.id,
          line: findLineNumber(rawTexts.recipes, ing.materialId, recipe.id),
          message: `配方「${recipe.name}」(${recipe.id}) 的原料引用了不存在的材料 ID "${ing.materialId}"`,
        });
      } else {
        ingredientBaseTotal += mat.basePrice * ing.qty;
        addUsage(ing.materialId, `配方原料:${recipe.id}`);
      }
    }

    let outputBasePrice = 0;
    let outputNormalSellPrice = 0;
    let outputValid = true;

    if (recipe.output.kind === 'EQUIPMENT') {
      outputBasePrice = recipe.output.basePrice * recipe.output.qty;
      outputNormalSellPrice = recipe.output.sellPrice * recipe.output.qty;
      for (const clsId of recipe.output.allowedClasses) {
        if (!classMap.has(clsId)) {
          issues.push({
            category: 'DEAD_LINK',
            file: `data/${DATA_FILE_MAP.recipes}`,
            entityId: recipe.id,
            line: findLineNumber(rawTexts.recipes, clsId, recipe.id),
            message: `装备配方「${recipe.name}」(${recipe.id}) 引用了不存在的适用职业 ID "${clsId}"`,
          });
        }
      }
      if (recipe.output.sellPrice > recipe.output.basePrice * shopSellRatio) {
        issues.push({
          category: 'ANTI_ARBITRAGE',
          file: `data/${DATA_FILE_MAP.recipes}`,
          entityId: recipe.id,
          line: findLineNumber(rawTexts.recipes, recipe.id),
          message: `装备「${recipe.output.name}」(${recipe.id}) 回收价 (${recipe.output.sellPrice}) 超过基准价 × 商店收购率 (${(recipe.output.basePrice * shopSellRatio).toFixed(2)})`,
        });
      }
    } else if (recipe.output.kind === 'MATERIAL') {
      const outMat = materialMap.get(recipe.output.materialId);
      if (!outMat) {
        outputValid = false;
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.recipes}`,
          entityId: recipe.id,
          line: findLineNumber(rawTexts.recipes, recipe.output.materialId, recipe.id),
          message: `熔炼/加工配方「${recipe.name}」(${recipe.id}) 产出了不存在的材料 ID "${recipe.output.materialId}"`,
        });
      } else {
        addSource(outMat.id, `配方加工:${recipe.id}`);
        outputBasePrice = outMat.basePrice * recipe.output.qty;
        outputNormalSellPrice = outMat.basePrice * shopSellRatio * recipe.output.qty;
      }
    } else if (recipe.output.kind === 'CONSUMABLE') {
      const outCons = consumableMap.get(recipe.output.consumableId);
      if (!outCons) {
        outputValid = false;
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.recipes}`,
          entityId: recipe.id,
          line: findLineNumber(rawTexts.recipes, recipe.output.consumableId, recipe.id),
          message: `消耗品配方「${recipe.name}」(${recipe.id}) 产出了不存在的消耗品 ID "${recipe.output.consumableId}"`,
        });
      } else {
        addConsumableSource(outCons.id, `配方合成:${recipe.id}`);
        outputBasePrice = outCons.basePrice * recipe.output.qty;
        outputNormalSellPrice = outCons.sellPrice * recipe.output.qty;
      }
    }

    if (allIngredientsValid && outputValid) {
      // Check 4A: 基准价防倒挂 (outputNormalSellPrice <= ingredientBaseTotal * 0.85)
      const maxAllowedBaseSell = ingredientBaseTotal * craftSellToBaseIngredientMaxRatio;
      if (outputNormalSellPrice > maxAllowedBaseSell + 1e-9) {
        issues.push({
          category: 'ANTI_ARBITRAGE',
          file: `data/${DATA_FILE_MAP.recipes}`,
          entityId: recipe.id,
          line: findLineNumber(rawTexts.recipes, recipe.id),
          message: `基准价防倒挂失败：配方「${recipe.name}」(${recipe.id}) 常规卖店价 ${outputNormalSellPrice.toFixed(2)} > 原料基准总价×${craftSellToBaseIngredientMaxRatio} (${maxAllowedBaseSell.toFixed(2)})`,
        });
      }

      // Check 4B: 极端市价防套利 (0.65x 买入原料总成本 + 手工费 > 2.10x * 0.50 最高卖店回收价)
      const lowestBuyTotalCost = ingredientBaseTotal * priceMultiplierMin + recipe.craftFee;
      const highestMarketSellReturn = outputBasePrice * priceMultiplierMax * shopSellRatio;
      if (!(lowestBuyTotalCost > highestMarketSellReturn)) {
        issues.push({
          category: 'ANTI_ARBITRAGE',
          file: `data/${DATA_FILE_MAP.recipes}`,
          entityId: recipe.id,
          line: findLineNumber(rawTexts.recipes, recipe.id),
          message: `极端市价防套利失败：配方「${recipe.name}」(${recipe.id}) 最低市价买入原料(${priceMultiplierMin}x)+手工费 = ${lowestBuyTotalCost.toFixed(2)} 铜，必须严格大于最高市价卖店回收价(${priceMultiplierMax}x×${shopSellRatio}) = ${highestMarketSellReturn.toFixed(2)} 铜，否则存在低买高卖原地刷钱漏洞！`,
        });
      }
    }
  }

  // Check 4C: 神秘装备盲盒防套利（各阶位盲盒定价必须严格大于可抽装备池的最高卖店价）
  if (rarityRules) {
    const T1_IDS = new Set([
      'equip_jackal_fang_talisman',
      'equip_moss_shell_leather',
      'equip_red_iron_longsword',
      'equip_jackal_sinew_shortbow',
      'equip_starmoss_oak_staff',
    ]);
    const inferEqTier = (r: (typeof recipes)[number]): 1 | 2 | 3 => {
      if (r.output.kind !== 'EQUIPMENT') return 1;
      if (T1_IDS.has(r.output.itemId)) return 1;
      if (
        r.ingredients.some((ing) => materialMap.get(ing.materialId)?.originRegionId === 'region_froststar_rift')
      ) {
        return 3;
      }
      return 2;
    };
    const equipRecipes = recipes.filter((r) => r.output.kind === 'EQUIPMENT');
    for (const tier of [1, 2, 3] as const) {
      const boxPrice = rarityRules.shopMysteryBoxPriceByTier[String(tier) as '1' | '2' | '3'];
      const maxSellInPool = equipRecipes
        .filter((r) => inferEqTier(r) <= tier)
        .reduce(
          (max, r) => (r.output.kind === 'EQUIPMENT' ? Math.max(max, r.output.sellPrice) : max),
          0,
        );
      if (boxPrice <= maxSellInPool) {
        issues.push({
          category: 'ANTI_ARBITRAGE',
          file: `data/${DATA_FILE_MAP.rarityRules}`,
          entityId: `shopMysteryBoxPriceByTier.${tier}`,
          line: findLineNumber(rawTexts.rarityRules, 'shopMysteryBoxPriceByTier'),
          message: `T${tier} 盲盒定价 (${boxPrice} 铜) <= 可抽池最高装备卖店价 (${maxSellInPool} 铜)，存在开盒倒卖刷铜币漏洞！`,
        });
      }
    }
  }

  // Check consumables base sell ratio & non-empty source
  for (const cons of consumables) {
    if (cons.sellPrice > cons.basePrice * shopSellRatio) {
      issues.push({
        category: 'ANTI_ARBITRAGE',
        file: `data/${DATA_FILE_MAP.consumables}`,
        entityId: cons.id,
        line: findLineNumber(rawTexts.consumables, cons.id),
        message: `消耗品「${cons.name}」(${cons.id}) 卖店回收价 (${cons.sellPrice}) 超过基准价×收购率 (${(cons.basePrice * shopSellRatio).toFixed(2)})`,
      });
    }
    if ((consumableSources.get(cons.id) ?? []).length === 0) {
      issues.push({
        category: 'NO_SOURCE',
        file: `data/${DATA_FILE_MAP.consumables}`,
        entityId: cons.id,
        line: findLineNumber(rawTexts.consumables, cons.id),
        message: `消耗品「${cons.name}」(${cons.id}) 没有任何合法获取来源（既未上架商行也无合成配方）`,
      });
    }
    if (!cons.usableInCombat && !cons.usableInExploration) {
      issues.push({
        category: 'ORPHAN_MATERIAL',
        file: `data/${DATA_FILE_MAP.consumables}`,
        entityId: cons.id,
        line: findLineNumber(rawTexts.consumables, cons.id),
        message: `消耗品「${cons.name}」(${cons.id}) 既不能在战斗使用也不能在探索使用`,
      });
    }
  }

  // =========================================================================
  // Check 2 & 3: 产出完整性（零无源材料）与 消耗完整性（零孤儿材料）
  // =========================================================================
  for (const mat of materials) {
    if ((materialSources.get(mat.id) ?? []).length === 0) {
      issues.push({
        category: 'NO_SOURCE',
        file: `data/${DATA_FILE_MAP.materials}`,
        entityId: mat.id,
        line: findLineNumber(rawTexts.materials, mat.id),
        message: `无源材料：材料「${mat.name}」(${mat.id}) 没有任何合法产出渠道（怪物掉落、采集点、商店库存或配方加工）`,
      });
    }
    if ((materialUsages.get(mat.id) ?? []).length === 0) {
      issues.push({
        category: 'ORPHAN_MATERIAL',
        file: `data/${DATA_FILE_MAP.materials}`,
        entityId: mat.id,
        line: findLineNumber(rawTexts.materials, mat.id),
        message: `孤儿材料：材料「${mat.name}」(${mat.id}) 没有任何合法用途（装备/熔炼/消耗品配方、附魔介质、委托交付、二转信物或特产贸易）`,
      });
    }
  }

  // =========================================================================
  // Check 5: 生态闭环与地图连通性校验
  // =========================================================================
  for (const region of regions) {
    if (!region.isWilderness) continue;

    if (!region.defaultEcology) {
      issues.push({
        category: 'ECOLOGY_LOOP',
        file: `data/${DATA_FILE_MAP.regions}`,
        entityId: region.id,
        line: findLineNumber(rawTexts.regions, region.id),
        message: `野外区域「${region.name}」(${region.id}) 缺少 defaultEcology 初始生态密度配置`,
      });
    }
    if (region.monsterNiches.prey.length === 0) {
      issues.push({
        category: 'ECOLOGY_LOOP',
        file: `data/${DATA_FILE_MAP.regions}`,
        entityId: region.id,
        line: findLineNumber(rawTexts.regions, region.id),
        message: `野外区域「${region.name}」(${region.id}) 至少需要配置 1 种底层怪 (prey)，避免生态演进公式空转`,
      });
    }
    if (region.monsterNiches.predator.length === 0) {
      issues.push({
        category: 'ECOLOGY_LOOP',
        file: `data/${DATA_FILE_MAP.regions}`,
        entityId: region.id,
        line: findLineNumber(rawTexts.regions, region.id),
        message: `野外区域「${region.name}」(${region.id}) 至少需要配置 1 种中层掠食者 (predator)，避免生态链断裂`,
      });
    }
  }

  // Graph reachability from town_greythorn
  if (nodeMap.has('town_greythorn')) {
    const adjacency = new Map<string, string[]>();
    for (const edge of edges) {
      if (!nodeMap.has(edge.fromNodeId) || !nodeMap.has(edge.toNodeId)) continue;
      const fromList = adjacency.get(edge.fromNodeId) ?? [];
      fromList.push(edge.toNodeId);
      adjacency.set(edge.fromNodeId, fromList);
      if (edge.bidirectional) {
        const toList = adjacency.get(edge.toNodeId) ?? [];
        toList.push(edge.fromNodeId);
        adjacency.set(edge.toNodeId, toList);
      }
    }
    const visited = new Set<string>(['town_greythorn']);
    const queue = ['town_greythorn'];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const next of adjacency.get(curr) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    for (const node of nodes) {
      if (!visited.has(node.id)) {
        issues.push({
          category: 'ECOLOGY_LOOP',
          file: `data/${DATA_FILE_MAP.nodes}`,
          entityId: node.id,
          line: findLineNumber(rawTexts.nodes, node.id),
          message: `孤岛节点：节点「${node.name}」(${node.id}) 无法从灰棘堡 (town_greythorn) 沿道路到达`,
        });
      }
    }
  }

  // 1l. NPCs & Story Chapters -> Factions, NPCs, Monsters, Nodes, Chapters
  for (const npc of npcs) {
    if (!factionMap.has(npc.factionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.npcs}`,
        entityId: npc.id,
        line: findLineNumber(rawTexts.npcs, npc.factionId, npc.id),
        message: `NPC「${npc.name}」(${npc.id}) 引用了不存在的势力 ID "${npc.factionId}"`,
      });
    }
    for (const rel of npc.relations) {
      if (!npcMap.has(rel.targetNpcId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.npcs}`,
          entityId: npc.id,
          line: findLineNumber(rawTexts.npcs, rel.targetNpcId, npc.id),
          message: `NPC「${npc.name}」关系网引用了不存在的目标 NPC "${rel.targetNpcId}"`,
        });
      }
    }
  }

  for (const ch of storyChapters) {
    const cond = ch.unlockCondition;
    if (cond.defeatedMonsterId && !monsterMap.has(cond.defeatedMonsterId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.storyChapters}`,
        entityId: ch.id,
        line: findLineNumber(rawTexts.storyChapters, cond.defeatedMonsterId, ch.id),
        message: `主线章节「${ch.title}」解锁条件引用了不存在的魔物 "${cond.defeatedMonsterId}"`,
      });
    }
    if (cond.visitedNodeId && !nodeMap.has(cond.visitedNodeId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.storyChapters}`,
        entityId: ch.id,
        line: findLineNumber(rawTexts.storyChapters, cond.visitedNodeId, ch.id),
        message: `主线章节「${ch.title}」解锁条件引用了不存在的节点 "${cond.visitedNodeId}"`,
      });
    }
    if (cond.requiredCompletedChapterId && !storyMap.has(cond.requiredCompletedChapterId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.storyChapters}`,
        entityId: ch.id,
        line: findLineNumber(rawTexts.storyChapters, cond.requiredCompletedChapterId, ch.id),
        message: `主线章节「${ch.title}」前置章节 "${cond.requiredCompletedChapterId}" 不存在`,
      });
    }
    for (const choice of ch.choices) {
      if (!factionMap.has(choice.factionId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.storyChapters}`,
          entityId: ch.id,
          line: findLineNumber(rawTexts.storyChapters, choice.factionId, choice.id),
          message: `主线选项「${choice.label}」引用了不存在的势力 "${choice.factionId}"`,
        });
      }
      if (!npcMap.has(choice.npcId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.storyChapters}`,
          entityId: ch.id,
          line: findLineNumber(rawTexts.storyChapters, choice.npcId, choice.id),
          message: `主线选项「${choice.label}」引用了不存在的 NPC "${choice.npcId}"`,
        });
      }
    }
  }

  for (const we of wildEvents) {
    if (we.regionId !== 'ANY' && !regionMap.has(we.regionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.wildEvents}`,
        entityId: we.id,
        line: findLineNumber(rawTexts.wildEvents, we.regionId, we.id),
        message: `野外奇遇「${we.title}」引用了不存在的区域 "${we.regionId}"`,
      });
    }
    for (const c of we.choices) {
      if (c.factionId && !factionMap.has(c.factionId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.wildEvents}`,
          entityId: we.id,
          line: findLineNumber(rawTexts.wildEvents, c.factionId, c.id),
          message: `奇遇选项「${c.label}」引用了不存在的势力 "${c.factionId}"`,
        });
      }
      if (c.npcId && !npcMap.has(c.npcId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.wildEvents}`,
          entityId: we.id,
          line: findLineNumber(rawTexts.wildEvents, c.npcId, c.id),
          message: `奇遇选项「${c.label}」引用了不存在的 NPC "${c.npcId}"`,
        });
      }
      if (c.grantMaterialId && !materialMap.has(c.grantMaterialId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.wildEvents}`,
          entityId: we.id,
          line: findLineNumber(rawTexts.wildEvents, c.grantMaterialId, c.id),
          message: `奇遇选项「${c.label}」引用了不存在的材料 "${c.grantMaterialId}"`,
        });
      }
      if (c.grantEquipmentChest && !regionMap.has(c.grantEquipmentChest.regionId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.wildEvents}`,
          entityId: we.id,
          line: findLineNumber(rawTexts.wildEvents, c.grantEquipmentChest.regionId, c.id),
          message: `奇遇选项「${c.label}」宝箱引用了不存在的区域 "${c.grantEquipmentChest.regionId}"`,
        });
      }
      if (c.triggerCombatMonsterId && !monsterMap.has(c.triggerCombatMonsterId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.wildEvents}`,
          entityId: we.id,
          line: findLineNumber(rawTexts.wildEvents, c.triggerCombatMonsterId, c.id),
          message: `奇遇选项「${c.label}」引用了不存在的魔物 "${c.triggerCombatMonsterId}"`,
        });
      }
    }
  }

  const bundle: ValidatedDataBundle = {
    regions,
    nodes,
    edges,
    monsters,
    skills,
    classes,
    combatRules,
    materials,
    consumables,
    starterEquipment,
    equipmentAffixes,
    rarityRules,
    recipes,
    marketRules,
    factions,
    quests,
    fallbackTemplates,
    npcs,
    storyChapters,
    wildEvents,
    companions,
    worldCodex,
  };

  return {
    ok: issues.length === 0,
    issues,
    bundle,
    summary: {
      regions: regions.length,
      nodes: nodes.length,
      edges: edges.length,
      monsters: monsters.length,
      skills: skills.length,
      classes: classes.length,
      materials: materials.length,
      consumables: consumables.length,
      recipes: recipes.length,
      factions: factions.length,
      quests: quests.length,
      npcs: npcs.length,
      storyChapters: storyChapters.length,
      wildEvents: wildEvents.length,
      companions: companions.length,
      worldCodex: worldCodex.length,
    },
  };
}

export function validateDataDirectory(dataDir: string): ValidationResult {
  const { rawBundle, rawTexts, parseIssues } = loadRawDataFromDir(dataDir);
  if (parseIssues.length > 0) {
    return {
      ok: false,
      issues: parseIssues,
      summary: {
        regions: 0,
        nodes: 0,
        edges: 0,
        monsters: 0,
        skills: 0,
        classes: 0,
        materials: 0,
        consumables: 0,
        recipes: 0,
        factions: 0,
        quests: 0,
        npcs: 0,
        storyChapters: 0,
        wildEvents: 0,
        companions: 0,
        worldCodex: 0,
      },
    };
  }
  return validateDataBundle(rawBundle, rawTexts);
}

export function formatValidationReport(result: ValidationResult): string {
  const lines: string[] = [];
  if (result.ok) {
    const s = result.summary;
    lines.push('✅ [Kalain Data Validator] 全部数据真源校验通过！（零报错）');
    lines.push(
      `   统计：${s.regions} 个区域 | ${s.nodes} 个节点 | ${s.edges} 条道路 | ${s.monsters} 种魔物 | ${s.materials} 种材料 | ${s.consumables} 种消耗品 | ${s.recipes} 条配方 | ${s.classes} 个职业 | ${s.skills} 个技能 | ${s.factions} 个势力 | ${s.quests} 条委托 | ${s.npcs} 名NPC | ${s.storyChapters} 幕主线 | ${s.worldCodex} 卷典籍 | ${s.wildEvents} 个奇遇 | ${s.companions} 位酒馆同伴`,
    );
    lines.push('   已通过检查：Zod Schema 强校验 / 零死链 / 零无源材料 / 零孤儿材料 / 基准+极端市价(0.65x vs 2.10x*0.50)防套利 / 生态闭环与连通性 / 补丁专项约束');
  } else {
    lines.push(`❌ [Kalain Data Validator] 发现 ${result.issues.length} 项数据真源错误：`);
    for (const [idx, issue] of result.issues.entries()) {
      const loc = issue.line ? `${issue.file}:${issue.line}` : issue.file;
      lines.push(`  ${idx + 1}. [${issue.category}] ${loc} (ID: ${issue.entityId})`);
      lines.push(`     原因：${issue.message}`);
    }
  }
  return lines.join('\n');
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dataDir = path.join(projectRoot, 'data');
  const result = validateDataDirectory(dataDir);
  const report = formatValidationReport(result);
  const GREEN = '\x1b[32m';
  const RED = '\x1b[31m';
  const RESET = '\x1b[0m';
  if (result.ok) {
    console.log(`${GREEN}${report}${RESET}`);
    process.exit(0);
  } else {
    console.error(`${RED}${report}${RESET}`);
    process.exit(1);
  }
}
