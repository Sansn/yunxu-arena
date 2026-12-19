// 00-contracts/core-services.js — 依赖倒置接口（消除内核模块循环依赖）
/**
 * 内核模块 M10(calc-damage) 与 M11(status-reactions) 禁止互相 import；
 * 二者只接收本接口对象，由唯一编排者 M16(battle-session) 注入实现。
 *
 * interface CoreServices {
 *   calcDamage(ctx, dryRun = false) -> DamageResult
 *   applyDamage(ctx, amount, meta) -> { hpDelta, absorbed, rpGain }
 *   attachStatus(ctx, statusId, stacks, turns, meta) -> StatusInstance | null
 *   resolveReactions(ctx, statusId) -> void
 *   gainFromAction(unit, amount) -> void
 *   gainFromDamage(unit, amount) -> void
 *   emit(type, payload, extra) -> BattleEvent
 * }
 */
export function assertServices(services) {
  const required = ['calcDamage', 'applyDamage', 'attachStatus', 'resolveReactions',
    'gainFromAction', 'gainFromDamage', 'emit'];
  for (const k of required) {
    if (typeof services?.[k] !== 'function') throw new Error(`CoreServices 缺少 ${k}`);
  }
  return services;
}

/** 标准结算上下文（所有内核纯函数共享的参数形状） */
export function createContext({ state, rng, config, actor, target, services, hook = null, meta = {},
  executionScope = null, attacker = null, owner = null }) {
  return { state, rng, config, actor, target: target || null, services, hook, meta,
    executionScope, attacker, owner };
}
