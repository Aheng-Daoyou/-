import type { EquipmentInstance, EquipmentRarity } from '../types.ts';

export interface MissingIngredient {
  readonly materialId: string;
  readonly materialName: string;
  readonly required: number;
  readonly owned: number;
}

export interface CraftValidationResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly missingCopper: number;
  readonly missingIngredients: readonly MissingIngredient[];
}

export interface CraftResultMeta {
  readonly recipeId: string;
  readonly recipeName: string;
  readonly craftFee: number;
  readonly outputKind: 'EQUIPMENT' | 'MATERIAL' | 'CONSUMABLE';
  readonly outputId: string;
  readonly outputName: string;
  readonly outputQty: number;
  readonly craftedInstance?: EquipmentInstance;
}

export interface SalvageResultMeta {
  readonly salvagedCount: number;
  readonly dustGained: number;
  readonly totalForgeDust: number;
  readonly salvagedInstanceIds: readonly string[];
  readonly maxRarity?: EquipmentRarity;
}
