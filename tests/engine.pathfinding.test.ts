import { describe, expect, it } from 'vitest';
import {
  buildEcologyMarketRipple,
  createCombatState,
  createFixedEquipmentInstance,
  createNewGameState,
  equipItem,
  travelAlongShortestPath,
} from '../src/engine/index.ts';

describe('跨节点自动寻路行军、战后换装与生态行市涟漪', () => {
  it('沿最短古道跨多跳行军从灰棘堡直达枯树洞穴，完整推进时间与造访节点', () => {
    const start = createNewGameState({
      playerName: '行军测试',
      classId: 'class_ranger',
      seed: 'march-test-1',
    });

    const res = travelAlongShortestPath(start, 'moss_hollow');
    expect(res.ok).toBe(true);
    expect(res.meta?.completed).toBe(true);
    expect(res.meta?.stoppedReason).toBe('ARRIVED');
    expect(res.meta?.routeNodeIds).toEqual([
      'town_greythorn',
      'moss_camp',
      'moss_ford',
      'moss_hollow',
    ]);
    expect(res.meta?.totalHoursSpent).toBe(6);
    expect(res.state.world.currentNodeId).toBe('moss_hollow');
    expect(res.state.visitedNodeIds).toContain('moss_ford');
    expect(res.state.visitedNodeIds).toContain('moss_hollow');
  });

  it('途遇封锁道路时自动在封锁前一站停驻并给出阻断提示', () => {
    const start = createNewGameState({
      playerName: '封锁测试',
      classId: 'class_squire',
      seed: 'march-blocked-1',
    });
    const blockedState = {
      ...start,
      world: {
        ...start.world,
        edgeStatuses: {
          ...start.world.edgeStatuses,
          edge_moss_ford_hollow: 'BLOCKED' as const,
        },
      },
    };
    const res = travelAlongShortestPath(blockedState, 'moss_hollow');
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('受阻');
  });

  it('战后结算画面（VICTORY）允许当场调用 equipItem 换装，战斗进行中（ONGOING）严格禁止', () => {
    const base = createNewGameState({
      playerName: '战后换装',
      classId: 'class_squire',
      seed: 'post-victory-equip',
    });
    const newSword = createFixedEquipmentInstance({
      instanceId: 'eq_09999',
      templateId: 'equip_red_iron_longsword',
      rarity: 'RARE',
      source: 'DROP',
    });
    const playerWithDrop = {
      ...base.player,
      equipmentInstances: {
        ...base.player.equipmentInstances,
        [newSword.instanceId]: newSword,
      },
      bagEquipmentInstanceIds: [...base.player.bagEquipmentInstanceIds, newSword.instanceId],
    };

    const ongoingCombat = createCombatState({
      classId: 'class_squire',
      level: 2,
      monsterId: 'mon_moss_beetle',
    });
    const ongoingState = { ...base, player: playerWithDrop, activeCombat: ongoingCombat };
    const blocked = equipItem(ongoingState, newSword.instanceId);
    expect(blocked.ok).toBe(false);

    const victoryState = {
      ...ongoingState,
      activeCombat: { ...ongoingCombat, status: 'VICTORY' as const },
    };
    const allowed = equipItem(victoryState, newSword.instanceId);
    expect(allowed.ok).toBe(true);
    expect(allowed.state.player.equippedInstances.WEAPON).toBe(newSword.instanceId);
  });

  it('生态与行市涟漪：领主丰饶期与猎物跌破阈值外溢预警均能精准生成提示', () => {
    const base = createNewGameState({
      playerName: '生态观测',
      classId: 'class_arcanist',
      seed: 'eco-ripple',
    });
    const bountifulState = {
      ...base,
      ecology: {
        ...base.ecology,
        region_red_iron_gorge: {
          ...base.ecology.region_red_iron_gorge!,
          bountifulDaysLeft: 14,
        },
      },
    };
    const bountifulRipple = buildEcologyMarketRipple(bountifulState, 'region_red_iron_gorge', {
      kind: 'COMBAT',
      defeatedMonsterIds: ['mon_ironclad_bear'],
    });
    expect(bountifulRipple?.tone).toBe('bountiful');
    expect(bountifulRipple?.headline).toContain('丰饶期');

    const scarceState = {
      ...base,
      ecology: {
        ...base.ecology,
        region_moss_trail: {
          ...base.ecology.region_moss_trail!,
          density: {
            ...base.ecology.region_moss_trail!.density,
            prey: 20,
          },
        },
      },
    };
    const warnRipple = buildEcologyMarketRipple(scarceState, 'region_moss_trail', {
      kind: 'COMBAT',
      defeatedMonsterIds: ['mon_rock_hare'],
    });
    expect(warnRipple?.tone).toBe('warning');
    expect(warnRipple?.headline).toContain('外溢');
  });
});
