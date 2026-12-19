// 00-contracts/dsl-spec.js — 18 Hook 点 + 原子 Op 集合（全体模块只读）
export const HOOKS = Object.freeze([
  'ON_BATTLE_INIT',        // H00
  'ON_ROUND_START',        // H01
  'BUILD_ACTION_QUEUE',    // H02
  'ON_COMMAND',            // H03
  'RESOLVE_TARGET',        // H04
  'PRE_DAMAGE',            // H05
  'CALC_DAMAGE',           // H06
  'APPLY_SHIELD',          // H07
  'ON_HP_LOSS',            // H08
  'ON_STATUS_ATTACH',      // H09
  'ON_ELEMENT_REACTION',   // H10
  'ON_FREEZE_CONVERT',     // H11
  'ON_REFLECT',            // H12
  'ON_ACTION_DONE',        // H13
  'ON_TURN_END',           // H14
  'ON_DOWNED',             // H15
  'CHECK_WIN',             // H16
  'ON_BATTLE_END'          // H17
]);
export const OPS = Object.freeze([
  'DAMAGE', 'TRUE_DAMAGE', 'HEAL', 'SHIELD', 'BREAK_SHIELD', 'REFLECT',
  'ADD_STATUS', 'STACK_STATUS', 'REFRESH_STATUS', 'REMOVE_STATUS', 'CLEANSE',
  'GAIN_RP', 'GAIN_MP', 'GAIN_SPIRIT', 'SET_GUARD', 'MOD_STAT',
  'EXTRA_ACTION', 'FREE_ATTACK', 'SUBSTITUTE_ACTION', 'TRANSFORM_ELEMENT',
  'ADD_MARK', 'SET_FLAG', 'TAUNT', 'LIFELINK', 'REVIVE', 'SUMMON', 'EMIT_EVENT'
]);
export const PRIORITY_CLASS = Object.freeze({
  DEFENSE_IMMUNE: 3, SHIELD: 2, DAMAGE_MOD: 1, OTHER: 0
});
export const REFLECT_MAX_DEPTH = 2;
export const REACTION_MAX_PER_TARGET_PER_TURN = 1;
export const REACTION_ORDER = Object.freeze(['metal', 'water', 'wood', 'fire', 'earth']);

/**
 * 配置中 Hook 条目的标准结构：
 * { hook: 'ON_ACTION_DONE', when?: { expr?: string, side?: 'A'|'B', owner?: 'self'|'target'|'any' },
 *   oncePer?: 'battle'|'round'|'turn', priorityClass?: 'OTHER'|'DAMAGE_MOD'|'SHIELD'|'DEFENSE_IMMUNE',
 *   ops: [ { op: 'ADD_STATUS', statusId: 'burn', stacks: 1, turns: 3, chance: 0.5, expr?: '...' } ] }
 */
export const HOOK_ENTRY_KEYS = Object.freeze(['hook', 'when', 'oncePer', 'priorityClass', 'ops']);
