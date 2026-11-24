import { useState } from 'react';
import {
  CONSUMABLES_DATA,
  getEquipmentById,
  getMaterialById,
  getMaterialReverseInfo,
  isEquipmentAllowedForClass,
  type EquipmentData,
  type EquipmentSlot,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';

const SLOT_LABELS: Record<EquipmentSlot, string> = {
  WEAPON: '武器',
  ARMOR: '防具',
  ACCESSORY: '饰品',
};

function formatStatsBrief(eq: EquipmentData): string {
  const parts: string[] = [];
  if (eq.stats.atk) parts.push(`ATK+${eq.stats.atk}`);
  if (eq.stats.matk) parts.push(`MATK+${eq.stats.matk}`);
  if (eq.stats.def) parts.push(`DEF+${eq.stats.def}`);
  if (eq.stats.spd) parts.push(`SPD+${eq.stats.spd}`);
  if (eq.stats.maxHp) parts.push(`HP+${eq.stats.maxHp}`);
  if (eq.stats.etherRegenPerTurn) parts.push(`星素+${eq.stats.etherRegenPerTurn}/回合`);
  return parts.join(' ');
}

export default function InventoryPanel() {
  const gameState = useGameStore((s) => s.gameState);
  const equip = useGameStore((s) => s.equip);
  const unequip = useGameStore((s) => s.unequip);
  const useConsumable = useGameStore((s) => s.useConsumable);
  const [expandedMaterialId, setExpandedMaterialId] = useState<string | null>(null);

  if (!gameState) return null;

  const { player, activeCombat } = gameState;
  const inCombat = Boolean(activeCombat);

  const bagEquipment = Object.entries(player.inventory.equipment).filter(([, qty]) => qty > 0);
  const bagMaterials = Object.entries(player.inventory.materials).filter(([, qty]) => qty > 0);

  return (
    <div className="card-stack">
      {/* 1. 装备区 */}
      <div>
        <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
          ⚔️ 已穿戴装备
        </div>
        <div className="equip-slot-list" style={{ marginTop: 0 }}>
          {(['WEAPON', 'ARMOR', 'ACCESSORY'] as const).map((slot) => {
            const id = player.equipped[slot];
            const eq = id ? getEquipmentById(id) : null;
            return (
              <div key={slot} className="equip-slot-row">
                <div>
                  <span className="muted">[{SLOT_LABELS[slot]}] </span>
                  {eq ? (
                    <>
                      <strong>{eq.name}</strong>{' '}
                      <span className="muted">({formatStatsBrief(eq)})</span>
                    </>
                  ) : (
                    <span className="muted">未装备</span>
                  )}
                </div>
                {eq && (
                  <button
                    type="button"
                    className="mini-btn"
                    disabled={inCombat}
                    onClick={() => unequip(slot)}
                  >
                    卸下
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="muted" style={{ fontSize: 12, fontWeight: 700, margin: '10px 0 6px' }}>
          🎒 背包装备（{bagEquipment.reduce((acc, [, q]) => acc + q, 0)}）
        </div>
        {bagEquipment.length === 0 ? (
          <div className="muted" style={{ fontSize: 12 }}>
            暂无未穿戴装备，可在霍尔格铁匠铺锻造。
          </div>
        ) : (
          <div className="card-stack">
            {bagEquipment.map(([eqId, qty]) => {
              const eq = getEquipmentById(eqId);
              const allowed = isEquipmentAllowedForClass(eq, player.classId);
              return (
                <div key={eqId} className="item-card" style={{ padding: '8px 10px' }}>
                  <div className="item-card-head">
                    <span style={{ fontSize: 13 }}>
                      <strong>{eq.name}</strong> ×{qty}{' '}
                      <span className="muted">[{SLOT_LABELS[eq.slot]}]</span>
                    </span>
                    <button
                      type="button"
                      className="mini-btn primary"
                      disabled={inCombat || !allowed}
                      title={allowed ? eq.affix.description : '当前职业不可穿戴'}
                      onClick={() => equip(eqId)}
                    >
                      {allowed ? '装备' : '职业不符'}
                    </button>
                  </div>
                  <div className="item-card-desc">
                    {formatStatsBrief(eq)} · {eq.affix.description}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. 消耗品区 */}
      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
        <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
          🧪 补给消耗品（非战斗时可直接服用）
        </div>
        <div className="card-stack">
          {CONSUMABLES_DATA.map((cons) => {
            const qty = player.inventory.consumables[cons.id] ?? 0;
            return (
              <div key={cons.id} className="equip-slot-row">
                <div>
                  <strong>{cons.name}</strong> ×{qty}
                  <div className="muted" style={{ fontSize: 11 }}>
                    {cons.effect.type === 'HEAL_HP'
                      ? `恢复 ${cons.effect.amount} HP`
                      : `恢复 ${cons.effect.amount} 星素`}
                  </div>
                </div>
                <button
                  type="button"
                  className="mini-btn success"
                  disabled={inCombat || qty < 1}
                  onClick={() => useConsumable(cons.id)}
                >
                  使用
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. 材料区（关联 reverse_index.json） */}
      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
        <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
          🪨 生态与矿产材料（{bagMaterials.length} 种）
        </div>
        {bagMaterials.length === 0 ? (
          <div className="muted" style={{ fontSize: 12 }}>
            背包中暂无材料，前往青苔林道或赤铁矿谷狩猎采集吧。
          </div>
        ) : (
          <div className="card-stack">
            {bagMaterials.map(([matId, qty]) => {
              const mat = getMaterialById(matId);
              const rev = getMaterialReverseInfo(matId);
              const expanded = expandedMaterialId === matId;
              return (
                <div key={matId} className="item-card" style={{ padding: '7px 10px' }}>
                  <div className="item-card-head">
                    <span style={{ fontSize: 12 }}>
                      <strong>{mat.name}</strong> ×{qty}{' '}
                      <span className="muted">
                        ({mat.rarityLabel} · 基准 {mat.basePrice} 铜)
                      </span>
                    </span>
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() => setExpandedMaterialId(expanded ? null : matId)}
                    >
                      {expanded ? '收起' : '用途'}
                    </button>
                  </div>
                  {expanded && rev && (
                    <div className="item-card-desc" style={{ marginTop: 2 }}>
                      <div>产地：{rev.originRegionName}（{rev.cycle}）</div>
                      {rev.usages.recipes.length > 0 && (
                        <div>
                          配方用途：
                          {rev.usages.recipes
                            .map((r) => `${r.outputName}(×${r.qtyRequired})`)
                            .join('、')}
                        </div>
                      )}
                      {rev.usages.quests.length > 0 && (
                        <div>
                          委托用途：
                          {rev.usages.quests
                            .map((q) => `${q.questName}(×${q.qtyRequired})`)
                            .join('、')}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
