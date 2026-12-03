import { describe, expect, it } from 'vitest';
import {
  canExecuteAction,
  COMBAT_RULES_DATA,
  createCombatState,
  createNewGameState,
  createRngState,
  dispatchCombatAction,
  EMPTY_ROLLED_MODIFIERS,
  estimateEnemyIntentDamage,
  estimatePlayerSkillOutcome,
  getCurrentEnemyIntent,
  getEffectivePlayerDef,
  getMonsterById,
  getSkillById,
  resolveCombatTurn,
  type CombatAction,
  type CombatState,
} from '../src/engine/index.ts';

function runSequence(
  initialState: CombatState,
  actions: readonly CombatAction[],
  seed: number | string,
) {
  let state = initialState;
  let rng = createRngState(seed);
  const allEvents = [];
  for (const action of actions) {
    if (state.status !== 'ONGOING') {
      break;
    }
    const step = resolveCombatTurn(state, action, rng);
    state = step.state;
    rng = step.rng;
    allEvents.push(...step.events);
  }
  return { state, rng, allEvents };
}

describe('M2 纯确定性战斗引擎（src/engine/combat）', () => {
  it('固定 Seed 与相同指令序列应产生 100% 完全一致的状态、RNG 与 FactEvent[]，且不修改原输入', () => {
    const initialA = createCombatState({
      classId: 'class_squire',
      level: 2,
      monsterId: 'mon_moss_beetle',
      equippedIds: ['equip_red_iron_longsword'],
    });
    const snapshotBefore = structuredClone(initialA);

    const actions: CombatAction[] = [
      { type: 'USE_SKILL', skillId: 'skill_shield_breaker' },
      { type: 'USE_SKILL', skillId: 'skill_diagonal_slash' },
      { type: 'USE_SKILL', skillId: 'skill_counter_stance' },
      { type: 'USE_SKILL', skillId: 'skill_shield_breaker' },
    ];

    const run1 = runSequence(initialA, actions, 'fixed-seed-42');
    const run2 = runSequence(
      createCombatState({
        classId: 'class_squire',
        level: 2,
        monsterId: 'mon_moss_beetle',
        equippedIds: ['equip_red_iron_longsword'],
      }),
      actions,
      'fixed-seed-42',
    );

    expect(initialA).toEqual(snapshotBefore);
    expect(run1.state).toEqual(run2.state);
    expect(run1.rng).toEqual(run2.rng);
    expect(run1.allEvents).toEqual(run2.allEvents);
  });

  it('[破甲] 护甲归零触发 1 回合破防（+35% 易伤），并打断敌方蓄力回血（棘角古鹿）', () => {
    // 棘角古鹿：初始 2 层护甲；意图序列 Turn 1 棘角顶刺 -> Turn 2 蓄力回血(CHARGE) -> Turn 3 星苔微光愈合(HEAL)
    const initial = createCombatState({
      classId: 'class_squire',
      level: 4,
      monsterId: 'mon_thorn_stag',
    });

    expect(initial.enemy.armorStacks).toBe(2);
    expect(initial.nextEnemyIntent?.intentId).toBe('stag_gore');

    let rng = createRngState(1001);
    // Turn 1：普通斜斩，不破甲，古鹿使出棘角顶刺，进入 Turn 2 蓄力预告
    const turn1 = resolveCombatTurn(
      initial,
      { type: 'USE_SKILL', skillId: 'skill_diagonal_slash' },
      rng,
    );
    rng = turn1.rng;
    expect(turn1.state.enemy.armorStacks).toBe(2);
    expect(turn1.state.nextEnemyIntent?.intentId).toBe('stag_charge_heal');
    expect(turn1.state.nextEnemyIntent?.type).toBe('CHARGE');
    expect(turn1.state.nextEnemyIntent?.interruptible).toBe(true);

    const stagHpBeforeTurn2 = turn1.state.enemy.hp;

    // Turn 2：见习剑士使用「破盾重击」(armorBreak: 2)，直接击碎 2 层护甲，触发破防并打断古鹿蓄力回血！
    const turn2 = resolveCombatTurn(
      turn1.state,
      { type: 'USE_SKILL', skillId: 'skill_shield_breaker' },
      rng,
    );
    rng = turn2.rng;

    expect(turn2.state.enemy.armorStacks).toBe(0);
    expect(turn2.state.enemy.brokenTurns).toBe(COMBAT_RULES_DATA.armorBreak.brokenDurationTurns);
    expect(turn2.state.enemy.isCharged).toBe(false);
    expect(turn2.events.some((e) => e.type === 'ARMOR_BROKEN')).toBe(true);
    expect(turn2.events.some((e) => e.type === 'ENEMY_CHARGE_INTERRUPTED')).toBe(true);
    expect(turn2.events.some((e) => e.type === 'HEAL_APPLIED')).toBe(false);
    // 打断蓄力后直接跳过 Turn 3 回血，回到下一循环的棘角顶刺
    expect(turn2.state.nextEnemyIntent?.intentId).toBe('stag_gore');
    expect(turn2.state.enemy.hp).toBeLessThan(stagHpBeforeTurn2);

    // Turn 3：在破防态下攻击，验证受破防易伤加成且回合末破防归零
    const turn3 = resolveCombatTurn(
      turn2.state,
      { type: 'USE_SKILL', skillId: 'skill_diagonal_slash' },
      rng,
    );
    const dmgEvent = turn3.events.find((e) => e.type === 'DAMAGE_DEALT' && e.actor === 'PLAYER');
    expect(dmgEvent?.payload['wasBroken']).toBe(true);
    expect(turn3.state.enemy.brokenTurns).toBe(0);
  });

  it('[反击] 迎击架势减伤并受物理攻击时立刻免费还击（穿铁熊重甲额外减伤 20%）', () => {
    const baseFight = createCombatState({
      classId: 'class_squire',
      level: 5,
      monsterId: 'mon_ironclad_bear',
    });
    const heavyArmorFight = createCombatState({
      classId: 'class_squire',
      level: 5,
      monsterId: 'mon_ironclad_bear',
      equippedIds: ['equip_iron_bear_heavy_armor'],
    });

    // 同 Seed 对比不架势 vs 迎击架势
    const normalTurn = resolveCombatTurn(
      baseFight,
      { type: 'USE_SKILL', skillId: 'skill_acid_blade' },
      createRngState(777),
    );
    const counterTurn = resolveCombatTurn(
      baseFight,
      { type: 'USE_SKILL', skillId: 'skill_counter_stance' },
      createRngState(777),
    );
    const heavyCounterTurn = resolveCombatTurn(
      heavyArmorFight,
      { type: 'USE_SKILL', skillId: 'skill_counter_stance' },
      createRngState(777),
    );

    const enemyDmgNormal = normalTurn.events.find(
      (e) => e.type === 'DAMAGE_DEALT' && e.actor === 'ENEMY',
    )?.payload['rawDamage'] as number;
    const enemyDmgCounter = counterTurn.events.find(
      (e) => e.type === 'DAMAGE_DEALT' && e.actor === 'ENEMY',
    )?.payload['rawDamage'] as number;
    const enemyDmgHeavyCounter = heavyCounterTurn.events.find(
      (e) => e.type === 'DAMAGE_DEALT' && e.actor === 'ENEMY',
    )?.payload['rawDamage'] as number;

    expect(enemyDmgCounter).toBeLessThan(enemyDmgNormal);
    expect(enemyDmgHeavyCounter).toBeLessThan(enemyDmgCounter);

    // 验证反击立即免费还击
    expect(counterTurn.events.some((e) => e.type === 'COUNTER_TRIGGERED')).toBe(true);
    const playerCounterHit = counterTurn.events.find(
      (e) => e.type === 'DAMAGE_DEALT' && e.actor === 'PLAYER' && e.payload['isCounter'] === true,
    );
    expect(playerCounterHit).toBeDefined();
    expect(counterTurn.state.enemy.hp).toBeLessThan(baseFight.enemy.hp);
  });

  it('[咏唱] 星素学徒「地脉聚能」蓄力 1 回合、装备星苔橡木杖获 15 护盾，且每次释放削减 2 层护甲可正面破铁甲岩熊 4 层岩甲', () => {
    const leyline = getSkillById('skill_leyline_converge');
    expect(leyline.armorBreak).toBe(2);

    let state = createCombatState({
      classId: 'class_arcanist',
      level: 5,
      monsterId: 'mon_ironclad_bear',
      equippedIds: ['equip_starmoss_oak_staff', 'equip_moss_shell_leather'],
    });
    let rng = createRngState(2026);

    expect(state.enemy.armorStacks).toBe(4);

    // Turn 1：咏唱地脉聚能（获得星苔橡木杖 15 点临时护盾），岩熊铁掌横拍
    const t1 = resolveCombatTurn(
      state,
      { type: 'USE_SKILL', skillId: 'skill_leyline_converge' },
      rng,
    );
    state = t1.state;
    rng = t1.rng;
    expect(t1.events.some((e) => e.type === 'CHANT_STARTED')).toBe(true);
    expect(t1.events.some((e) => e.type === 'SHIELD_GAINED' && e.payload['amount'] === 15)).toBe(
      true,
    );
    expect(state.player.chanting?.skillId).toBe('skill_leyline_converge');

    // Turn 2：优先释放地脉聚能 -> 削减 2 层岩甲（4 -> 2）
    const t2 = resolveCombatTurn(state, { type: 'RELEASE_CHANT' }, rng);
    state = t2.state;
    rng = t2.rng;
    expect(t2.events.some((e) => e.type === 'CHANT_RELEASED')).toBe(true);
    expect(state.enemy.armorStacks).toBe(2);
    expect(state.player.chanting).toBeNull();
    // Turn 2 岩熊蓄力地裂重拍（CHARGE）
    expect(state.enemy.isCharged).toBe(true);
    expect(state.nextEnemyIntent?.intentId).toBe('bear_seismic_slam');

    // Turn 3：再次咏唱地脉聚能（本回合岩熊重拍可能打断，先用星辉护壁或直接验证带护盾保护再释放）
    // 先施放星辉护壁获得 18 护盾抗住地裂重拍，随后在 Turn 4 咏唱 -> Turn 5 释放直接破完剩余 2 层岩甲
    const t3 = resolveCombatTurn(
      state,
      { type: 'USE_SKILL', skillId: 'skill_starlight_aegis' },
      rng,
    );
    state = t3.state;
    rng = t3.rng;
    // Turn 4 岩熊意图为赤铁凝甲（BUFF_ARMOR +2）
    // 为了验证纯 2 次地脉聚能破 4 层岩甲，直接测试不让岩熊凝甲的场景：
    const freshBear = createCombatState({
      classId: 'class_arcanist',
      level: 5,
      monsterId: 'mon_ironclad_bear',
      equippedIds: ['equip_starmoss_oak_staff'],
    });
    // 跳过第 1 次重拍干扰：Turn 1 咏唱 -> Turn 2 释放（4->2），Turn 3 岩熊刚蓄力完？不，Turn 3 岩熊重拍；
    // 这里直接验证从 2 层护甲状态下释放一次地脉聚能立刻归零破防！
    const bearWithTwoArmor: CombatState = {
      ...freshBear,
      enemy: {
        ...freshBear.enemy,
        armorStacks: 2,
      },
      player: {
        ...freshBear.player,
        chanting: {
          skillId: 'skill_leyline_converge',
          skillName: '地脉聚能',
          remainingTurns: 1,
        },
      },
    };
    const breakRelease = resolveCombatTurn(
      bearWithTwoArmor,
      { type: 'RELEASE_CHANT' },
      createRngState(99),
    );
    expect(breakRelease.state.enemy.armorStacks).toBe(0);
    expect(breakRelease.state.enemy.brokenTurns).toBe(1);
    expect(breakRelease.events.some((e) => e.type === 'ARMOR_BROKEN')).toBe(true);
  });

  it('[咏唱] 蓄力期间受到无护盾重击时按 combat_rules.json 概率可被打断', () => {
    // 灰鬃豺狼 Turn 2 为 HEAVY_ATTACK「疾袭裂伤」
    let interruptedCount = 0;
    const trials = 40;

    for (let seed = 1; seed <= trials; seed += 1) {
      let state = createCombatState({
        classId: 'class_arcanist',
        level: 3,
        monsterId: 'mon_grey_jackal',
      });
      let rng = createRngState(seed * 131);

      // Turn 1 普攻，推进豺狼到 Turn 2 重击意图
      const t1 = resolveCombatTurn(
        state,
        { type: 'USE_SKILL', skillId: 'skill_ether_bolt' },
        rng,
      );
      state = t1.state;
      rng = t1.rng;
      expect(state.nextEnemyIntent?.type).toBe('HEAVY_ATTACK');

      // Turn 2 无护盾开始咏唱，承受豺狼重击
      const t2 = resolveCombatTurn(
        state,
        { type: 'USE_SKILL', skillId: 'skill_leyline_converge' },
        rng,
      );
      if (t2.events.some((e) => e.type === 'CHANT_INTERRUPTED')) {
        interruptedCount += 1;
        expect(t2.state.player.chanting).toBeNull();
      }
    }

    // 35% 概率在 40 次确定性种子试验中必然既有打断也有未打断
    expect(interruptedCount).toBeGreaterThan(0);
    expect(interruptedCount).toBeLessThan(trials);
  });

  it('[领域] 同时仅存 1 个领域，展开新领域会互斥覆盖旧领域，且持续 3 回合生效', () => {
    const initial = createCombatState({
      classId: 'class_arcanist',
      level: 3,
      monsterId: 'mon_moss_beetle',
    });

    // 构造战场上已有「灰棘陷阵」领域的状态
    const withExistingDomain: CombatState = {
      ...initial,
      activeDomain: {
        skillId: 'skill_greythorn_snare',
        skillName: '灰棘陷阵',
        remainingTurns: 2,
        effect: { enemyActionFixedDamage: 12 },
      },
    };

    // 星素学徒施放「星辉护壁」应覆盖「灰棘陷阵」，场上仅存 1 个领域
    const t1 = resolveCombatTurn(
      withExistingDomain,
      { type: 'USE_SKILL', skillId: 'skill_starlight_aegis' },
      createRngState(55),
    );
    expect(t1.events.some((e) => e.type === 'DOMAIN_REPLACED')).toBe(true);
    expect(t1.state.activeDomain?.skillId).toBe('skill_starlight_aegis');
    // Turn 1 消耗了首回合，进入 Turn 2 时剩余 2 回合，并在 Turn 2 初再回一次 18 护盾
    expect(t1.state.activeDomain?.remainingTurns).toBe(2);
    expect(
      t1.events.some(
        (e) => e.type === 'DOMAIN_TICK' && e.payload['domainSkillId'] === 'skill_starlight_aegis',
      ),
    ).toBe(true);

    // 再过 2 回合后领域自然结束（总共 3 回合）
    const t2 = resolveCombatTurn(
      t1.state,
      { type: 'USE_SKILL', skillId: 'skill_ether_bolt' },
      t1.rng,
    );
    expect(t2.state.activeDomain?.remainingTurns).toBe(1);

    const t3 = resolveCombatTurn(
      t2.state,
      { type: 'USE_SKILL', skillId: 'skill_ether_bolt' },
      t2.rng,
    );
    if (t3.state.status === 'ONGOING') {
      expect(t3.state.activeDomain).toBeNull();
      expect(t3.events.some((e) => e.type === 'DOMAIN_EXPIRED')).toBe(true);
    }
  });

  it('[附魔] 持续 3 回合（配棘角共鸣护符 +1 回合），并可克制噬矿地鼠钻地规避', () => {
    // 1. 无附魔普攻被钻地的噬矿地鼠规避
    let moleFight = createCombatState({
      classId: 'class_squire',
      level: 3,
      monsterId: 'mon_ore_mole',
      equippedIds: ['equip_thorn_resonance_amulet'],
    });
    let rng = createRngState(303);

    // Turn 1 普攻，地鼠矿爪掘击；Turn 2 地鼠准备钻地
    const t1 = resolveCombatTurn(
      moleFight,
      { type: 'USE_SKILL', skillId: 'skill_diagonal_slash' },
      rng,
    );
    moleFight = t1.state;
    rng = t1.rng;
    expect(moleFight.nextEnemyIntent?.type).toBe('BURROW');

    // Turn 2 玩家速度高于地鼠，先使用迎击架势让地鼠完成钻地
    const t2 = resolveCombatTurn(
      moleFight,
      { type: 'USE_SKILL', skillId: 'skill_counter_stance' },
      rng,
    );
    moleFight = t2.state;
    rng = t2.rng;
    expect(moleFight.enemy.burrowed).toBe(true);

    // Turn 3 无附魔斜斩应被钻地规避
    const evadedTurn = resolveCombatTurn(
      moleFight,
      { type: 'USE_SKILL', skillId: 'skill_diagonal_slash' },
      rng,
    );
    expect(
      evadedTurn.events.some((e) => e.type === 'ATTACK_EVADED' && e.payload['reason'] === 'BURROW'),
    ).toBe(true);

    // 对比：在钻地状态下，先给武器施加「矿酸涂刃」（配棘角共鸣护符应持续 4 回合）再用普攻可克制钻地！
    const enchantTurn = resolveCombatTurn(
      {
        ...moleFight,
        enemy: { ...moleFight.enemy, burrowed: true },
        player: { ...moleFight.player, enchant: {
          skillId: 'skill_acid_blade',
          skillName: '矿酸涂刃',
          remainingTurns: 3,
          effect: { basicAttackArmorBreak: 1 },
          justApplied: false,
        } },
      },
      { type: 'USE_SKILL', skillId: 'skill_diagonal_slash' },
      rng,
    );
    expect(enchantTurn.events.some((e) => e.type === 'ATTACK_EVADED')).toBe(false);
    expect(
      enchantTurn.events.some(
        (e) => e.type === 'ENEMY_EMERGED' && e.payload['reason'] === 'ENCHANT_COUNTER',
      ),
    ).toBe(true);
    expect(
      enchantTurn.events.some((e) => e.type === 'DAMAGE_DEALT' && e.actor === 'PLAYER'),
    ).toBe(true);

    // 验证「棘角共鸣护符」令矿酸涂刃持续 4 回合
    const applyEnchant = resolveCombatTurn(
      moleFight,
      { type: 'USE_SKILL', skillId: 'skill_acid_blade' },
      rng,
    );
    expect(applyEnchant.state.player.enchant?.remainingTurns).toBe(4);
  });

  it('[领域] 林地游侠「灰棘陷阵」可对钻地噬矿地鼠造成固定真实伤害', () => {
    let state = createCombatState({
      classId: 'class_ranger',
      level: 3,
      monsterId: 'mon_ore_mole',
    });
    const hpBefore = state.enemy.hp;
    const t1 = resolveCombatTurn(
      state,
      { type: 'USE_SKILL', skillId: 'skill_greythorn_snare' },
      createRngState(404),
    );
    expect(t1.state.activeDomain?.skillId).toBe('skill_greythorn_snare');
    expect(
      t1.events.some(
        (e) =>
          e.type === 'DOMAIN_TICK' &&
          e.payload['domainSkillId'] === 'skill_greythorn_snare' &&
          e.payload['damage'] === 12,
      ),
    ).toBe(true);
    expect(t1.state.enemy.hp).toBe(hpBefore - 12);
  });

  it('长耳岩兔残血（<= 30% HP）时触发逃跑预告并可概率逃跑', () => {
    const initial = createCombatState({
      classId: 'class_squire',
      level: 1,
      monsterId: 'mon_rock_hare',
    });

    // 构造残血长耳岩兔（10 / 45 <= 30%）
    const lowHpHare: CombatState = {
      ...initial,
      enemy: {
        ...initial.enemy,
        hp: 10,
      },
    };

    let fledAtLeastOnce = false;
    for (let seed = 1; seed <= 30; seed += 1) {
      // 玩家使用非攻击技能（矿酸涂刃），让残血岩兔行动触发逃跑判定
      const step = resolveCombatTurn(
        lowHpHare,
        { type: 'USE_SKILL', skillId: 'skill_acid_blade' },
        createRngState(seed * 17),
      );
      if (step.state.status === 'ENEMY_FLED') {
        fledAtLeastOnce = true;
        expect(step.events.some((e) => e.type === 'ENEMY_FLED')).toBe(true);
        expect(step.state.defeatRescue).toBeNull();
        break;
      }
    }
    expect(fledAtLeastOnce).toBe(true);
  });

  it('赤爪岩蜥腐蚀降防生效，且穿戴「苔壳皮甲」可每场免疫 1 次腐蚀', () => {
    const bareFight = createCombatState({
      classId: 'class_squire',
      level: 3,
      monsterId: 'mon_red_claw_lizard',
    });
    const t1Bare = resolveCombatTurn(
      bareFight,
      { type: 'USE_SKILL', skillId: 'skill_diagonal_slash' },
      createRngState(88),
    );
    expect(t1Bare.state.player.corrodedTurns).toBeGreaterThan(0);
    expect(getEffectivePlayerDef(t1Bare.state.player)).toBeLessThan(t1Bare.state.player.def);

    const leatherFight = createCombatState({
      classId: 'class_squire',
      level: 3,
      monsterId: 'mon_red_claw_lizard',
      equippedIds: ['equip_moss_shell_leather'],
    });
    expect(leatherFight.player.acidResistCharges).toBe(1);

    const t1Leather = resolveCombatTurn(
      leatherFight,
      { type: 'USE_SKILL', skillId: 'skill_diagonal_slash' },
      createRngState(88),
    );
    expect(t1Leather.events.some((e) => e.type === 'DEBUFF_RESISTED')).toBe(true);
    expect(t1Leather.state.player.corrodedTurns).toBe(0);
    expect(t1Leather.state.player.acidResistCharges).toBe(0);
  });

  it('消耗品「止血草膏」与「星苔微光瓶」按 consumables.json 数值正确回复并扣减库存', () => {
    const injured = createCombatState({
      classId: 'class_arcanist',
      level: 2,
      monsterId: 'mon_moss_beetle',
      initialHp: 30,
      initialEther: 4,
      consumables: {
        cons_hemostatic_salve: 2,
        cons_starmoss_vial: 1,
      },
    });

    const t1 = resolveCombatTurn(
      injured,
      { type: 'USE_CONSUMABLE', consumableId: 'cons_hemostatic_salve' },
      createRngState(512),
    );
    const healEv = t1.events.find((e) => e.type === 'CONSUMABLE_USED');
    expect(healEv?.payload['consumableId']).toBe('cons_hemostatic_salve');
    expect(healEv?.payload['amount']).toBe(45);
    expect(t1.state.player.consumables['cons_hemostatic_salve']).toBe(1);

    const t2 = resolveCombatTurn(
      t1.state,
      { type: 'USE_CONSUMABLE', consumableId: 'cons_starmoss_vial' },
      t1.rng,
    );
    const etherEv = t2.events.find((e) => e.type === 'CONSUMABLE_USED');
    expect(etherEv?.payload['consumableId']).toBe('cons_starmoss_vial');
    expect(etherEv?.payload['amount']).toBe(12);
    expect(t2.state.player.ether).toBe(16);
    expect(t2.state.player.consumables['cons_starmoss_vial']).toBe(0);
  });

  it('战败后严格按 combat_rules.json 触发星环公会救援：回灰棘堡、扣 10% 铜币（向下取整）、不丢装备与材料', () => {
    const doomed = createCombatState({
      classId: 'class_arcanist',
      level: 1,
      monsterId: 'mon_ironclad_bear',
      initialHp: 1,
      initialCopper: 199, // 10% 向下取整应扣 19 铜币，剩余 180
    });

    const defeatTurn = resolveCombatTurn(
      doomed,
      { type: 'USE_SKILL', skillId: 'skill_ether_bolt' },
      createRngState(999),
    );

    expect(defeatTurn.state.status).toBe('DEFEAT');
    expect(defeatTurn.state.player.hp).toBe(0);
    expect(defeatTurn.state.defeatRescue).not.toBeNull();
    expect(defeatTurn.state.defeatRescue).toMatchObject({
      rescueFactionId: COMBAT_RULES_DATA.defeatPenalty.rescueFactionId,
      returnNodeId: COMBAT_RULES_DATA.defeatPenalty.returnNodeId,
      copperBefore: 199,
      copperLost: 19,
      copperAfter: 180,
      lostEquipment: false,
      lostInventoryMaterials: false,
      restoredHp: Math.floor(doomed.player.maxHp * COMBAT_RULES_DATA.defeatPenalty.restoreHpRatio),
      restoredEther: Math.floor(
        doomed.player.maxEther * COMBAT_RULES_DATA.defeatPenalty.restoreEtherRatio,
      ),
    });
    expect(defeatTurn.events.some((e) => e.type === 'COMBAT_DEFEAT_RESCUE')).toBe(true);
  });
});


describe('战斗结算审计回归', () => {
  it.each([
    ['mon_moss_beetle', 'beetle_harden'],
    ['mon_ore_mole', 'mole_burrow'],
    ['mon_frost_moth', 'moth_powder'],
  ])('%s 的 %s 在施放后完整冷却两个回合', (monsterId, intentId) => {
    const monster = getMonsterById(monsterId);
    const intentIndex = monster.intentPattern.findIndex((intent) => intent.id === intentId);
    const start = createCombatState({ classId: 'class_squire', level: 7, monsterId });
    const onIntent = (state: CombatState): CombatState => {
      const enemy = { ...state.enemy, intentIndex, armorStacks: 0 };
      return { ...state, enemy, enemies: [enemy] };
    };
    const idle: CombatAction = { type: 'USE_CONSUMABLE', consumableId: 'cons_starmoss_vial' };
    const first = resolveCombatTurn(onIntent(start), idle, createRngState(42));
    expect(first.state.enemy.intentUseCounts?.[intentId]).toBe(1);
    expect(first.state.enemy.intentCooldowns?.[intentId]).toBe(2);
    const second = resolveCombatTurn(onIntent(first.state), idle, first.rng);
    expect(second.state.enemy.intentUseCounts?.[intentId]).toBe(1);
    expect(second.state.enemy.intentCooldowns?.[intentId]).toBe(1);
    const third = resolveCombatTurn(onIntent(second.state), idle, second.rng);
    expect(third.state.enemy.intentUseCounts?.[intentId]).toBe(1);
    expect(third.state.enemy.intentCooldowns?.[intentId]).toBeUndefined();
    expect(getCurrentEnemyIntent(onIntent(third.state).enemy, monster).id).toBe(intentId);
  });

  it('绯红乱舞首击被闪避后，破甲、武器护盾和附魔只在首次命中结算', () => {
    const start = createCombatState({
      classId: 'class_crimson_blademaster', level: 5, monsterId: 'mon_frost_moth',
      equippedIds: ['equip_vanguard_starsteel_greatsword'],
    });
    const enemy = { ...start.enemy, armorStacks: 3 };
    const state: CombatState = {
      ...start, enemy, enemies: [enemy],
      player: {
        ...start.player, spd: 100,
        enchant: {
          skillId: 'skill_acid_arrow', skillName: '酸液涂箭', remainingTurns: 2, justApplied: false,
          effect: { applyDotDamage: 6, applyDotTurns: 2 },
        },
      },
    };
    const outcome = resolveCombatTurn(state, { type: 'USE_SKILL', skillId: 'skill_crimson_flurry' }, createRngState(8));
    const hitEvents = outcome.events.filter((event) =>
      event.type === 'ATTACK_EVADED' || (event.type === 'DAMAGE_DEALT' && event.actor === 'PLAYER'));
    expect(hitEvents.map((event) => event.type)).toEqual(['ATTACK_EVADED', 'DAMAGE_DEALT', 'DAMAGE_DEALT']);
    expect(hitEvents[1]?.message).toContain('第 2/3 击');
    expect(outcome.events.filter((event) => event.type === 'ARMOR_REDUCED').map((event) => event.payload.reduced)).toEqual([2]);
    expect(outcome.events.filter((event) => event.type === 'SHIELD_GAINED' && event.payload.source === 'affix_starsteel_bastion')).toHaveLength(1);
    expect(outcome.events.filter((event) => event.type === 'DEBUFF_APPLIED' && event.payload.debuff === 'ACID_DOT')).toHaveLength(1);
  });

  it('钻地规避整次疾风连射，而非仅第一支箭', () => {
    const start = createCombatState({ classId: 'class_ranger', level: 5, monsterId: 'mon_ore_mole' });
    const enemy = { ...start.enemy, burrowed: true };
    const outcome = resolveCombatTurn({ ...start, enemy, enemies: [enemy] },
      { type: 'USE_SKILL', skillId: 'skill_gale_volley' }, createRngState(9));
    expect(outcome.state.enemy.hp).toBe(enemy.hp);
    expect(outcome.state.enemy.burrowed).toBe(false);
    expect(outcome.events.filter((event) => event.type === 'ATTACK_EVADED').map((event) => event.payload.reason)).toEqual(['BURROW']);
    expect(outcome.events.some((event) => event.type === 'DAMAGE_DEALT' && event.actor === 'PLAYER')).toBe(false);
  });

  it('满状态不报 +0；仅有实际治疗时才报支援；失效同伴引用安全清空', () => {
    const start = createCombatState({ classId: 'class_squire', level: 2, monsterId: 'mon_ironclad_bear', companionId: 'comp_elara' });
    const enemy = { ...start.enemy, intentIndex: 1 }; // 蓄力，无入场伤害
    const state = { ...start, enemy, enemies: [enemy] };
    const action: CombatAction = { type: 'USE_SKILL', skillId: 'skill_diagonal_slash' };
    const rng = createRngState(22);
    const full = resolveCombatTurn(state, action, rng);
    expect(full.events.some((event) => event.type === 'COMPANION_ASSIST')).toBe(false);
    const hurt = resolveCombatTurn({ ...state, player: { ...state.player, hp: state.player.maxHp - 4 } }, action, rng);
    expect(hurt.events.find((event) => event.type === 'COMPANION_ASSIST')?.payload.notes).toEqual(['生命 +4']);
    const invalid = resolveCombatTurn({ ...state, companionId: 'comp_removed' }, action, rng);
    expect(invalid.state.turn).toBe(2);
    expect(invalid.state.companionId).toBeNull();
    expect(invalid.events.some((event) => event.type === 'COMPANION_ASSIST')).toBe(false);
  });

  it('未知消耗品失败返回，不消耗回合或 RNG', () => {
    const start = createCombatState({ classId: 'class_squire', level: 1, monsterId: 'mon_moss_beetle' });
    const action: CombatAction = { type: 'USE_CONSUMABLE', consumableId: 'missing' };
    expect(canExecuteAction(start, action)).toEqual({ ok: false, reason: '未知消耗品：missing。' });
    const state = { ...createNewGameState({ playerName: '测试', classId: 'class_squire', seed: 'unknown-consumable' }), activeCombat: start };
    const result = dispatchCombatAction(state, action);
    expect(result).toMatchObject({ ok: false, reason: '未知消耗品：missing。', events: [] });
    expect(result.state).toBe(state);
  });

  it('意图预览计入护盾被动与装备减伤上限，但不提前扣护盾值', () => {
    const start = createCombatState({ classId: 'class_vanguard_knight', level: 5, monsterId: 'mon_ironclad_bear' });
    const monster = getMonsterById('mon_ironclad_bear');
    const intent = monster.intentPattern[0]!;
    const enemy = { ...start.enemy, atk: 100 };
    const player = {
      ...start.player, def: 0, shield: 20, affixIds: ['affix_frost_veil'],
      passives: start.player.passives.map((p) => p.shieldedDamageReductionRatio ? { ...p, shieldedDamageReductionRatio: 0.8 } : p),
      rolledModifiers: { ...EMPTY_ROLLED_MODIFIERS, damageReductionRatio: 0.4 },
    };
    expect(estimateEnemyIntentDamage(player, enemy, monster, intent)).toBe(30); // 100 × (1 - .5) × (1 - .4)
    expect(estimateEnemyIntentDamage({ ...player, shield: 0 }, enemy, monster, intent)).toBe(60);
  });

  it('大魔导师的咏唱提示免疫重击打断', () => {
    const state = createCombatState({ classId: 'class_astral_archmage', level: 5, monsterId: 'mon_moss_beetle' });
    const step = resolveCombatTurn(state, { type: 'USE_SKILL', skillId: 'skill_astral_meteor' }, createRngState(3));
    const event = step.events.find((item) => item.type === 'CHANT_STARTED');
    expect(event?.message).toContain('免疫重击打断');
    expect(event?.message).not.toContain('概率');
  });

  it('目标标记为逃跑时，即便旧快照仍有血量也会切到存活对手', () => {
    const start = createCombatState({ classId: 'class_squire', level: 5, monsterId: 'mon_rock_hare', extraMonsterIds: ['mon_moss_beetle'] });
    const fled = { ...start.enemy, fled: true };
    const beetle = start.enemies![1]!;
    const outcome = resolveCombatTurn({ ...start, enemy: fled, enemies: [fled, beetle] },
      { type: 'USE_SKILL', skillId: 'skill_diagonal_slash', targetIndex: 0 }, createRngState(81));
    expect(outcome.state.enemies?.[0]?.hp).toBe(fled.hp);
    expect(outcome.state.enemies?.[1]?.hp).toBeLessThan(beetle.hp);
    expect(outcome.state.selectedTargetIndex).toBe(1);
  });

  it('技能实时预览：普攻区间与真实回合伤害一致，且回复净星素', () => {
    const start = createCombatState({
      classId: 'class_squire',
      level: 3,
      monsterId: 'mon_grey_jackal',
      equippedIds: ['equip_red_iron_longsword'],
    });
    const preview = estimatePlayerSkillOutcome(start, 'skill_diagonal_slash', false, 0);
    expect(preview.isDamageSkill).toBe(true);
    expect(preview.hitCount).toBe(1);
    expect(preview.minDamage).toBeGreaterThan(0);
    expect(preview.maxDamage).toBeGreaterThanOrEqual(preview.minDamage);
    expect(preview.etherNetDelta).toBe(3);

    const step = resolveCombatTurn(
      start,
      { type: 'USE_SKILL', skillId: 'skill_diagonal_slash', targetIndex: 0 },
      createRngState(42),
    );
    const dmgEv = step.events.find((e) => e.type === 'DAMAGE_DEALT' && e.actor === 'PLAYER');
    const actualDmg = dmgEv?.payload['damage'] as number;
    const isCrit = Boolean(dmgEv?.payload['isCrit']);
    if (isCrit) {
      expect(actualDmg).toBeGreaterThanOrEqual(preview.critMinDamage);
      expect(actualDmg).toBeLessThanOrEqual(preview.critMaxDamage);
    } else {
      expect(actualDmg).toBeGreaterThanOrEqual(preview.minDamage);
      expect(actualDmg).toBeLessThanOrEqual(preview.maxDamage);
    }
  });

  it('技能实时预览：破甲技精准预判击穿护甲触发 BREAK 与打断蓄力', () => {
    const start = createCombatState({
      classId: 'class_squire',
      level: 4,
      monsterId: 'mon_thorn_stag',
    });
    // Turn 1 后棘角古鹿处于 2 层岩甲 + 蓄力回血状态
    const t1 = resolveCombatTurn(
      start,
      { type: 'USE_SKILL', skillId: 'skill_diagonal_slash' },
      createRngState(1001),
    );
    const preview = estimatePlayerSkillOutcome(t1.state, 'skill_shield_breaker', false, 0);
    expect(preview.armorBreakDelta).toBe(2);
    expect(preview.willTriggerBreak).toBe(true);
    expect(preview.willInterruptCharge).toBe(true);
  });

  it('技能实时预览：重装破阵骑士「铁壁突进」消耗护盾转真实伤害与 2 层削甲', () => {
    const start = createCombatState({
      classId: 'class_vanguard_knight',
      level: 5,
      monsterId: 'mon_ironclad_bear',
    });
    expect(start.player.shield).toBeGreaterThan(0);
    const preview = estimatePlayerSkillOutcome(start, 'skill_ironwall_charge', false, 0);
    expect(preview.minDamage).toBe(start.player.shield);
    expect(preview.maxDamage).toBe(start.player.shield);
    expect(preview.armorBreakDelta).toBe(2);
    expect(preview.willTriggerBreak).toBe(false);
    expect(preview.etherNetDelta).toBe(-5);
  });

  it('技能实时预览：附魔技能开启试剂催化时正确豁免星素消耗', () => {
    const start = createCombatState({
      classId: 'class_squire',
      level: 2,
      monsterId: 'mon_moss_beetle',
      reagents: { mat_lizard_acid_sac: 2 },
    });
    const withoutReagent = estimatePlayerSkillOutcome(start, 'skill_acid_blade', false, 0);
    const withReagent = estimatePlayerSkillOutcome(start, 'skill_acid_blade', true, 0);
    expect(withoutReagent.isDamageSkill).toBe(false);
    expect(withoutReagent.etherNetDelta).toBe(-4);
    expect(withReagent.etherNetDelta).toBe(0);
    expect(withReagent.noteTag).toContain('试剂催化');
  });
});
