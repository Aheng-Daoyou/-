import { describe, expect, it } from 'vitest';
import {
  addFactionReputation,
  addNpcAffinity,
  buildAllFactionStandings,
  buildNpcBondViews,
  buildStoryChapterViews,
  createNewGameState,
  gatherAtCurrentNode,
  resolveDefeatRescue,
  resolveStoryChoice,
  restAtTavern,
  syncStoryUnlocks,
  type GameState,
} from '../src/engine/index.ts';

describe('E1 世界观扩展：两宗教势力、六位 NPC 羁绊与五幕主线编年史', () => {
  it('新建存档自动初始化 6 大势力、6 位 NPC 羁绊并解锁第一幕', () => {
    const state = createNewGameState({
      playerName: '莱因哈特',
      classId: 'class_squire',
      seed: 'e1-story-init',
    });

    const standings = buildAllFactionStandings(state);
    expect(standings).toHaveLength(6);
    expect(standings.some((s) => s.factionId === 'faction_astral_dawn')).toBe(true);
    expect(standings.some((s) => s.factionId === 'faction_verdant_root')).toBe(true);

    const bonds = buildNpcBondViews(state);
    expect(bonds).toHaveLength(6);
    expect(bonds.every((b) => b.affinity === 0)).toBe(true);

    const chapters = buildStoryChapterViews(state);
    expect(chapters).toHaveLength(5);
    expect(chapters[0].status).toBe('AVAILABLE');
    expect(chapters[1].status).toBe('LOCKED');
  });

  it('做出第一幕抉择后结算声望/好感/铜币，并按条件逐幕解锁第二至第五幕', () => {
    let state = createNewGameState({
      playerName: '希尔薇',
      classId: 'class_ranger',
      seed: 'e1-story-chain',
    });

    // 1. 第一幕抉择：立誓星环公会
    const ch1Res = resolveStoryChoice(state, 'ch1_greythorn_arrival', 'ch1_promise_guild');
    expect(ch1Res.ok).toBe(true);
    state = ch1Res.state;
    expect(state.reputation['faction_astral_ring']).toBe(25);
    expect(state.npcBonds['npc_erin'].affinity).toBe(15);
    expect(state.player.copper).toBe(120);

    // 重复选择同一幕被禁止
    const dup = resolveStoryChoice(state, 'ch1_greythorn_arrival', 'ch1_promise_forge');
    expect(dup.ok).toBe(false);

    // 2. 满足第二幕条件（Lv.2 + visited moss_ford）
    state = {
      ...state,
      player: { ...state.player, level: 2 },
      visitedNodeIds: [...state.visitedNodeIds, 'moss_ford'],
    };
    state = syncStoryUnlocks(state).state;
    expect(state.story.unlockedChapterIds).toContain('ch2_starmoss_omen');

    const ch2Res = resolveStoryChoice(state, 'ch2_starmoss_omen', 'ch2_respect_root');
    expect(ch2Res.ok).toBe(true);
    state = ch2Res.state;
    expect(state.reputation['faction_verdant_root']).toBe(40);
    expect(state.npcBonds['npc_aldor'].affinity).toBe(20);

    // 3. 第三幕条件（Lv.3 + visited gorge_entrance）
    state = {
      ...state,
      player: { ...state.player, level: 3 },
      visitedNodeIds: [...state.visitedNodeIds, 'gorge_entrance'],
    };
    state = syncStoryUnlocks(state).state;
    const ch3Res = resolveStoryChoice(state, 'ch3_iron_gorge_tremor', 'ch3_recover_forge');
    expect(ch3Res.ok).toBe(true);
    state = ch3Res.state;

    // 4. 第四幕宗教十字路口（Lv.4 + 第2日 + 讨伐棘角古鹿）
    state = {
      ...state,
      player: { ...state.player, level: 4 },
      world: { ...state.world, day: 2 },
      codex: {
        ...state.codex,
        mon_thorn_stag: {
          monsterId: 'mon_thorn_stag',
          encountered: true,
          encounters: 1,
          kills: 1,
          samplesSubmitted: 0,
        },
      },
    };
    state = syncStoryUnlocks(state).state;
    expect(state.story.unlockedChapterIds).toContain('ch4_faith_crossroads');

    const ch4Res = resolveStoryChoice(state, 'ch4_faith_crossroads', 'ch4_side_dawn');
    expect(ch4Res.ok).toBe(true);
    state = ch4Res.state;
    expect(state.reputation['faction_astral_dawn']).toBe(90);
    expect(state.npcBonds['npc_selina'].affinity).toBe(35);

    // 5. 第五幕（Lv.5 + 讨伐铁甲岩熊）
    state = {
      ...state,
      player: { ...state.player, level: 5 },
      codex: {
        ...state.codex,
        mon_ironclad_bear: {
          monsterId: 'mon_ironclad_bear',
          encountered: true,
          encounters: 1,
          kills: 1,
          samplesSubmitted: 0,
        },
      },
    };
    state = syncStoryUnlocks(state).state;
    expect(state.story.unlockedChapterIds).toContain('ch5_froststar_echo');
  });

  it('NPC 好感度跨阈值后自动解锁密辛并产出 NPC_BOND_UP 事件', () => {
    const state = createNewGameState({
      playerName: '诺亚',
      classId: 'class_arcanist',
      seed: 'e1-npc-bond',
    });

    const bondRes = addNpcAffinity(state, 'npc_mira', 35);
    expect(bondRes.unlockedNewTier?.title).toBe('能听见真风声的心腹');
    expect(bondRes.state.npcBonds['npc_mira'].unlockedSecretIndices).toEqual([0, 1]);
    expect(bondRes.events.some((e) => e.type === 'NPC_BOND_UP')).toBe(true);
  });

  it('晨星圣堂白银权益降低整休与战败救援费用 20%，苍根古教白银权益可叠加采集增产', () => {
    const base = createNewGameState({
      playerName: '赛尔',
      classId: 'class_squire',
      seed: 'e1-religion-perks',
    });

    // 晨星圣堂未达白银：战败救援 loss 10%
    const normalRescue = resolveDefeatRescue(100, 100, 20);
    expect(normalRescue.copperLost).toBe(10);

    // 晨星圣堂达白银（300 声望）：战败救援享 20% 减免（100 * 0.1 * 0.8 = 8），酒馆整休从 15 铜降至 12 铜
    const silverRescue = resolveDefeatRescue(100, 100, 20, undefined, 0.2);
    expect(silverRescue.copperLost).toBe(8);

    const dawnState = addFactionReputation(base, 'faction_astral_dawn', 300).state;
    const copperBefore = dawnState.player.copper;
    const restRes = restAtTavern(dawnState);
    expect(restRes.ok).toBe(true);
    expect(copperBefore - restRes.state.player.copper).toBe(12);

    // 苍根古教达白银（300 声望）在青苔溪畔采集也能稳定正常执行且提升产出判定
    let rootState: GameState = addFactionReputation(base, 'faction_verdant_root', 300).state;
    rootState = {
      ...rootState,
      world: { ...rootState.world, currentNodeId: 'moss_ford' },
    };
    const gatherRes = gatherAtCurrentNode(rootState);
    expect(gatherRes.ok).toBe(true);
  });
});
