import { describe, expect, it } from 'vitest';
import {
  advanceWorldDays,
  buildRegionEcologySummaries,
  createCombatState,
  createNewGameState,
  createRngState,
  findShortestPath,
  gatherAtCurrentNode,
  getRegionPrimaryTradeEdgeId,
  resolveCombatTurn,
  resolveLoot,
  createPityTracker,
  type GameState,
} from '../src/engine/index.ts';

describe('E3 第三野外大区「霜星裂谷」(Lv.6-10) 地图、生态、BOSS与掉落闭环', () => {
  it('从灰棘堡可通过最短路径直达霜星古殿，且支持跨3大片荒野区域的60日生态演进', () => {
    const start = createNewGameState({
      playerName: '凛风',
      classId: 'class_ranger',
      seed: 'e3-froststar-world',
    });

    const route = findShortestPath('town_greythorn', 'frost_sanctum', start.world.edgeStatuses);
    expect(route).not.toBeNull();
    expect(route?.nodeIds).toEqual([
      'town_greythorn',
      'gorge_entrance',
      'gorge_vent',
      'frost_ridge',
      'frost_glacier',
      'frost_sanctum',
    ]);

    expect(getRegionPrimaryTradeEdgeId('region_froststar_rift')).toBe('edge_gorge_to_frost');

    const ecoSummaries = buildRegionEcologySummaries(start);
    expect(ecoSummaries).toHaveLength(3);
    expect(ecoSummaries.some((s) => s.regionId === 'region_froststar_rift')).toBe(true);

    const sim60 = advanceWorldDays(start, 60);
    expect(sim60.ok).toBe(true);
    const frostEco = sim60.state.ecology['region_froststar_rift'];
    expect(frostEco.density.prey).toBeGreaterThanOrEqual(0);
    expect(frostEco.density.prey).toBeLessThanOrEqual(100);
    expect(frostEco.density.predator).toBeGreaterThanOrEqual(0);
    expect(frostEco.density.predator).toBeLessThanOrEqual(100);
  });

  it('霜星裂谷野外采集可稳定产出极寒材料且Lv.10二转角色可击败5层护甲的霜星古殿守卫', () => {
    let state: GameState = createNewGameState({
      playerName: '艾琳娜',
      classId: 'class_arcanist',
      seed: 'e3-froststar-warden',
    });
    state = {
      ...state,
      world: { ...state.world, currentNodeId: 'frost_glacier' },
    };

    const gather = gatherAtCurrentNode(state);
    expect(gather.ok).toBe(true);

    // 挑战 Lv.10 领主「霜星古殿守卫」(5层星铁装甲)
    let combat = createCombatState({
      classId: 'class_leyline_artificer',
      level: 10,
      monsterId: 'mon_froststar_warden',
      equippedIds: ['equip_leyline_conduit_staff', 'equip_frost_silk_cloak', 'equip_froststar_astrolabe_amulet'],
      initialCopper: 500,
    });
    let rng = createRngState('e3-warden-boss-fight');

    expect(combat.enemy.armorStacks).toBe(5);

    // 部署炮台后交替地脉聚能破甲与星素飞弹
    for (let t = 0; t < 24 && combat.status === 'ONGOING'; t += 1) {
      let action;
      if (combat.player.chanting) {
        action = { type: 'RELEASE_CHANT' as const };
      } else if (!combat.activeConstruct && combat.player.ether >= 6) {
        action = { type: 'USE_SKILL' as const, skillId: 'skill_leyline_turret' };
      } else if (combat.enemy.armorStacks > 0 && combat.player.ether >= 6) {
        action = { type: 'USE_SKILL' as const, skillId: 'skill_leyline_converge' };
      } else if (combat.player.hp < combat.player.maxHp * 0.45 && (combat.player.consumables['cons_hemostatic_salve'] ?? 0) > 0) {
        action = { type: 'USE_CONSUMABLE' as const, consumableId: 'cons_hemostatic_salve' };
      } else {
        action = { type: 'USE_SKILL' as const, skillId: 'skill_ether_bolt' };
      }
      const step = resolveCombatTurn(combat, action, rng);
      combat = step.state;
      rng = step.rng;
    }

    expect(combat.status).toBe('VICTORY');

    const loot = resolveLoot(
      'mon_froststar_warden',
      { brokenKill: combat.triggeredBreakKill },
      createPityTracker(),
      rng,
      combat.turn,
    );
    expect(loot.result.drops.some((d) => d.materialId === 'mat_glacier_core')).toBe(true);
  });
});
