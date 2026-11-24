import { describe, expect, it } from 'vitest';
import {
  createNewGameState,
  findShortestPath,
  STARTING_NODE_ID,
  travelShortestPathToTown,
  travelToNode,
} from '../src/engine/index.ts';

describe('M3 世界地图最短路径回城纯函数（src/engine/world）', () => {
  it('可从非直连野外节点按最短畅通道路累加耗时一键返回灰棘堡，并正确处理跨日与封路校验', () => {
    const start = createNewGameState({
      playerName: '测绘员',
      classId: 'class_ranger',
      seed: 'world-path-test-1',
    });

    // 1. 沿青苔林道深入至枯树洞穴（town_greythorn -> moss_camp -> moss_ford -> moss_hollow，共 6h）
    const s1 = travelToNode(start, 'moss_camp');
    expect(s1.ok).toBe(true);
    const s2 = travelToNode(s1.state, 'moss_ford');
    expect(s2.ok).toBe(true);
    const s3 = travelToNode(s2.state, 'moss_hollow');
    expect(s3.ok).toBe(true);
    expect(s3.state.world.currentNodeId).toBe('moss_hollow');
    expect(s3.state.world.day).toBe(1);
    expect(s3.state.world.hour).toBe(14);

    // 验证纯函数规划：枯树洞穴 -> 碎石浅滩(2h) -> 伐木营地(2h) -> 灰棘堡(2h) = 6h
    const mossPlan = findShortestPath('moss_hollow', STARTING_NODE_ID, s3.state.world.edgeStatuses);
    expect(mossPlan).toEqual({
      fromNodeId: 'moss_hollow',
      toNodeId: STARTING_NODE_ID,
      nodeIds: ['moss_hollow', 'moss_ford', 'moss_camp', 'town_greythorn'],
      edgeIds: ['edge_moss_ford_hollow', 'edge_moss_camp_ford', 'edge_greythorn_moss_camp'],
      totalHours: 6,
      steps: 3,
    });

    // 一键返回灰棘堡，验证输入不被修改、耗时精准累加 6h（14:00 -> 20:00）
    const snapshotBefore = structuredClone(s3.state);
    const returned = travelShortestPathToTown(s3.state);
    expect(s3.state).toEqual(snapshotBefore);
    expect(returned.ok).toBe(true);
    expect(returned.state.world.currentNodeId).toBe(STARTING_NODE_ID);
    expect(returned.state.world.day).toBe(1);
    expect(returned.state.world.hour).toBe(20);
    expect(returned.meta?.travelHours).toBe(6);
    expect(returned.meta?.steps).toBe(3);

    // 2. 验证赤铁矿谷最深处崩塌竖井（3+2+3 = 8h）跨日返城与封路阻断
    const gorgeShaftState = {
      ...returned.state,
      world: {
        ...returned.state.world,
        currentNodeId: 'gorge_shaft',
        day: 1,
        hour: 20,
      },
    };
    const gorgeReturn = travelShortestPathToTown(gorgeShaftState);
    expect(gorgeReturn.ok).toBe(true);
    expect(gorgeReturn.state.world.currentNodeId).toBe(STARTING_NODE_ID);
    expect(gorgeReturn.state.world.day).toBe(2);
    expect(gorgeReturn.state.world.hour).toBe(4);
    expect(gorgeReturn.meta?.travelHours).toBe(8);

    // 道路封锁时无法沿路返回
    const blockedState = {
      ...gorgeShaftState,
      world: {
        ...gorgeShaftState.world,
        edgeStatuses: {
          ...gorgeShaftState.world.edgeStatuses,
          edge_greythorn_gorge_entrance: 'BLOCKED' as const,
        },
      },
    };
    expect(findShortestPath('gorge_shaft', STARTING_NODE_ID, blockedState.world.edgeStatuses)).toBeNull();
    const blockedReturn = travelShortestPathToTown(blockedState);
    expect(blockedReturn.ok).toBe(false);
    expect(blockedReturn.state.world.currentNodeId).toBe('gorge_shaft');
  });
});
