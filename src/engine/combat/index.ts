export {
  canExecuteAction,
  createCombatState,
  resolveCombatTurn,
  resolveDefeatRescue,
} from './engine.ts';
export {
  buildEnemyIntentPreview,
  estimateEnemyIntentDamage,
  estimatePlayerSkillOutcome,
  getCurrentEnemyIntent,
  getEffectivePlayerDef,
  isFleeWarningActive,
  isPhysicalIntent,
} from './intent.ts';
export type {
  ActionValidationResult,
  ActiveChant,
  ActiveCounterStance,
  ActiveDomain,
  ActiveDot,
  ActiveEnchant,
  CombatAction,
  CombatState,
  CombatStatus,
  CombatStepResult,
  CreateCombatConfig,
  DefeatRescueOutcome,
  EnemyCombatState,
  EnemyIntentPreview,
  PlayerCombatState,
  SkillOutcomePreview,
} from './types.ts';
