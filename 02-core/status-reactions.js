// 02-core/status-reactions.js — M11 状态附着 / DOT / 元素反应 / 冰封转化 / 反噬链
// 唯一权威：docs/00-需求原文.md 4.3 末段、4.4、4.5、附录 B.4；
// 00-contracts/core-api.md、00-contracts/precedence.md（R4/R10/R11）；
// 01-config/statuses.json、reactions.json、elements.json、constants.json。
// 铁律：只 import 00-contracts/*；跨模块能力走 ctx.services；禁 Math.random / Date.now。

import { stableGroupOrder, adjacentUnitIds } from '../00-contracts/ids.js';
import { emitEvent } from '../00-contracts/types.js';

/** 仅当调用方未注入对应配置段时使用的兜底值，数值逐项镜像 01-config/constants.json */
const FALLBACK = Object.freeze({
  statusAttachClamp: [0.05, 0.95],
  statusAttachDefaultChance: 1.0,
  statusHitBase: 0.0,
  statusResistBase: 0.0,
  statusTransformCap: 1.0,
  thoughtErosionResistPerStack: -0.05,
  waterMirrorResist: 0.10,
  reflectMaxDepth: 2,
  reflectSecondLayerScale: 0.5,
  reflectStacksFixed: 1,
  reactionMaxPerTargetPerTurn: 1,
  reactionOrder: ['metal', 'water', 'wood', 'fire', 'earth'],
  freezeConvertChance: 0.65,
  freezeConvertChanceWithSet4: 1.0,
  frostStacksForFreezeConvert: 2,
  vinePoisonPctMaxHpPerStack: 0.08,
  burnPctMaxHp: 0.08,
  defenseFactor: 0.3,
  baseDenominator: 280,
  minDamage: 1,
  statusTurnDec: 1
});

const CONTROL_STATUSES = Object.freeze(['stun', 'freeze', 'confusion', 'taunt']);

/* ------------------------------------------------------------------ 配置读取 */

function section(cfg, key) {
  if (!cfg || typeof cfg !== 'object') return null;
  const dict = (cfg.config && typeof cfg.config === 'object' && !Array.isArray(cfg.config))
    ? cfg.config : cfg;
  return dict[key] ?? dict[`${key}.json`] ?? null;
}

function listOf(cfg, key) {
  const v = section(cfg, key);
  if (Array.isArray(v)) return v;
  return v?.items || [];
}

function combatOf(cfg) {
  const c = section(cfg, 'constants')?.combat;
  return c ? { ...FALLBACK, ...c, dot: { ...FALLBACK, ...c.dot } } : FALLBACK;
}

function elementsOf(cfg) {
  return section(cfg, 'elements') || {};
}

function statusesOf(cfg) {
  return listOf(cfg, 'statuses');
}

function reactionsOf(cfg) {
  return listOf(cfg, 'reactions');
}

function findStatusCfg(cfg, statusId) {
  return statusesOf(cfg).find(s => s.id === statusId) || null;
}

function statusDuration(cfg, statusId) {
  return findStatusCfg(cfg, statusId)?.duration ?? null;
}

function num(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function isTruthy(v) {
  if (v === true || v === 1) return true;
  if (typeof v === 'number' && v > 0) return true;
  if (typeof v === 'string' && v !== 'false' && v !== '0' && v !== '') return true;
  return false;
}

/** 稳定遍历序：A0..A9、B0..B9 */
function orderedUnits(state) {
  return stableGroupOrder(state?.units || []);
}

function unitById(state, id) {
  return (state?.units || []).find(u => u.id === id) || null;
}

/* --------------------------------------------------------- 状态实例与标记读写 */

/** 一个 statusId 只有一个实例；每层独立状态用 meta.layerTurns 保存逐层剩余回合 */
function findStatusInst(unit, statusId) {
  return (unit?.statuses || []).find(s => s.statusId === statusId) || null;
}

function stacksOf(unit, statusId) {
  return (unit?.statuses || []).reduce((n, s) => n + (s.statusId === statusId ? (s.stacks || 0) : 0), 0);
}

function hasStatus(unit, statusId) {
  return stacksOf(unit, statusId) > 0;
}

function layerTurnsOf(inst, fallbackTurns = null) {
  const arr = inst?.meta?.layerTurns;
  if (Array.isArray(arr) && arr.length) return arr;
  return new Array(Math.max(0, inst?.stacks || 0)).fill(fallbackTurns);
}

function layerTurnsMax(arr) {
  const vals = arr.filter(t => t != null);
  return vals.length ? Math.max(...vals) : null;
}

/** 标记位：优先单位自身 flags，其次 state.flags 的按单位作用域，再其次全局 state.flags */
function getFlag(ctx, unit, key) {
  if (unit?.flags && Object.prototype.hasOwnProperty.call(unit.flags, key)) return unit.flags[key];
  const s = ctx?.state?.flags || {};
  const scoped = `${unit?.id}:${key}`;
  if (Object.prototype.hasOwnProperty.call(s, scoped)) return s[scoped];
  return s[key];
}

function setFlag(ctx, unit, key, value, turns = null) {
  if (!unit) return;
  if (!unit.flags || typeof unit.flags !== 'object') unit.flags = {};
  unit.flags[key] = value;
  if (turns != null && ctx?.state?.flags) {
    ctx.state.flags[`${unit.id}:flagTurns:${key}`] = { turns, value };
  }
}

function clearFlag(ctx, unit, key) {
  if (unit?.flags) delete unit.flags[key];
  if (ctx?.state?.flags) {
    delete ctx.state.flags[`${unit.id}:${key}`];
    delete ctx.state.flags[`${unit.id}:flagTurns:${key}`];
  }
}

function decTimedFlags(ctx, unit, dec) {
  const flags = ctx?.state?.flags;
  if (!flags) return;
  for (const k of Object.keys(flags)) {
    const prefix = `${unit.id}:flagTurns:`;
    if (!k.startsWith(prefix)) continue;
    const rec = flags[k];
    if (!rec || typeof rec !== 'object') continue;
    rec.turns -= dec;
    if (rec.turns <= 0) {
      delete flags[k];
      delete flags[`${unit.id}:${k.slice(prefix.length)}`];
      if (unit.flags) delete unit.flags[k.slice(prefix.length)];
    }
  }
}

/** 唯一事件出口：优先 CoreServices.emit，兜底契约 emitEvent */
function emit(ctx, type, payload, extra = {}) {
  if (ctx?.services?.emit) return ctx.services.emit(type, payload, extra);
  if (ctx?.state) return emitEvent(ctx.state, type, payload, extra);
  return null;
}

/** 每次掷骰都把骰点与阈值写入 RollLog（core-api §事件写入） */
function rollLogsOf(ctx, roll) {
  const drain = ctx?.rng?.drainLogs;
  if (typeof drain === 'function') {
    const logs = drain();
    if (logs?.length) return logs;
  }
  return roll ? [roll] : [];
}

function extraWithRolls(ctx, extra, roll = null) {
  const rollLogs = rollLogsOf(ctx, roll);
  return rollLogs.length ? { ...extra, rollLogs } : extra;
}

/* --------------------------------------------------- getStatusResistance / 命中加成 */

function sumAffixStat(unit, stat) {
  let total = 0;
  const collect = arr => {
    for (const a of arr || []) {
      if (!a || typeof a !== 'object') continue;
      if (a.stat === stat || a.key === stat || a.type === stat) {
        total += num(a.value) ?? num(a.val) ?? num(a.amount) ?? 0;
      }
    }
  };
  collect(unit?.affixes);
  for (const slot of Object.values(unit?.equipment || {})) {
    if (slot && typeof slot === 'object') collect(slot.affixes);
  }
  return total;
}

function setBonusStat(unit, stat) {
  let total = 0;
  for (const v of Object.values(unit?.setBonuses || {})) {
    if (v && typeof v === 'object' && typeof v[stat] === 'number') total += v[stat];
  }
  return total;
}

function hasWaterMirror(unit, cfg) {
  if (isTruthy(getFlag({ state: {} }, unit, 'waterMirror')) || isTruthy(getFlag({ state: {} }, unit, 'shuiJing'))) return true;
  if (Array.isArray(unit?.skillIds) && unit.skillIds.includes('pet_water_07')) return true;
  // 配置驱动：若技能配置中「水镜」的 ON_BATTLE_INIT 提供 statusResist 加成，按携带技能识别
  return false;
}

function waterMirrorValue(cfg) {
  const skill = listOf(cfg, 'pet-skills').find(s => s.id === 'pet_water_07');
  const op = skill?.hooks?.find(h => h.hook === 'ON_BATTLE_INIT')?.ops
    ?.find(o => o.op === 'MOD_STAT' && o.stat === 'statusResist');
  return num(op?.value) ?? FALLBACK.waterMirrorResist;
}

function thoughtErosionValue(cfg) {
  const st = findStatusCfg(cfg, 'thoughtErosion');
  const op = st?.hooks?.find(h => h.hook === 'ON_STATUS_ATTACH')?.ops
    ?.find(o => o.op === 'MOD_STAT' && o.stat === 'statusResist');
  if (op?.expr) {
    const m = /(-?\d+(?:\.\d+)?)\s*\*\s*stacks\(/i.exec(op.expr);
    if (m) return Number(m[1]);
  }
  return num(op?.value) ?? FALLBACK.thoughtErosionResistPerStack;
}

/**
 * 目标状态抵抗（返回小数，正值越高越难附着）：
 * 基准 + 水镜 +10% + 装备副词条 statusResist + 套装 statusResist
 * − 思潮侵蚀每层 5%。由 unit.statusResist（派生/DSL 维护的当前值）承接已结算加成；
 * 若未派生（缺省或仍为 0），则显式累加上述来源，避免重复计数。
 */
export function getStatusResistance(unit, cfg = {}) {
  const combat = combatOf(cfg);
  const live = num(unit?.statusResist);
  const base = num(unit?.statusResistBase) ?? num(live) ?? combat.statusResistBase;
  const explicit = sumAffixStat(unit, 'statusResist') + setBonusStat(unit, 'statusResist')
    + (hasWaterMirror(unit, cfg) ? waterMirrorValue(cfg) : 0)
    + (num(unit?.statusResistBonus) ?? 0);
  // statusResist 为 0 说明尚未派生装备/水镜加成；非 0 则视为已计入派生值
  const derived = live != null && live !== combat.statusResistBase;
  const resist = base + (derived ? (num(unit?.statusResistBonus) ?? 0) : explicit);
  const erosion = thoughtErosionValue(cfg) * stacksOf(unit, 'thoughtErosion');
  return resist + erosion;
}

function getStatusHit(actor, ctx, meta) {
  const base = num(meta?.statusHit) ?? num(actor?.statusHit) ?? FALLBACK.statusHitBase;
  const affix = sumAffixStat(actor, 'statusHit') + setBonusStat(actor, 'statusHit');
  const bonus = num(actor?.statusHitBonus) ?? 0;
  if (meta?.ignoreActorStatusHit) return bonus + affix;
  return base + affix + bonus;
}

/* ---------------------------------------------------------- 状态写入核心（无掷骰） */

/**
 * 将状态写入 unit.statuses，处理层叠 / 刷新 / 上限 / 逐层计时；
 * 返回实际新增层数，并通过 services.emit('STATUS_ADD', ...) 公示。
 */
function applyStatusInstance(ctx, unit, statusId, stacks, turns, meta = {}, roll = null) {
  if (!unit || !statusId) return 0;
  const cfg = ctx?.config || ctx || {};
  const stCfg = findStatusCfg(cfg, statusId);
  if (!stCfg) return 0;
  const independent = stCfg.stackUnit === '每层独立';
  const unique = stCfg.stackUnit === '唯一槽';
  const refreshable = stCfg.stackUnit === '可刷新';
  const duration = turns == null ? stCfg.duration : turns;
  const addCount = Math.max(0, Math.floor(stacks ?? 1));
  // 青萝缠心套 4 件：藤毒叠加上限 +1 层（SET_FLAG vinePoisonStacksMaxBonus=1）
  const vpMaxBonus = num(ctx?.state?.flags?.vinePoisonStacksMaxBonus, 0) + num(ctx?.state?.flags?.qingluo4pcBonusStacks, 0);
  const baseMax = meta.stacksMax ?? (statusId === 'vinePoison' ? num(stCfg.stacksMax) + vpMaxBonus : stCfg.stacksMax);
  const maxStacks = meta.allowExceedMax ? Infinity : (num(baseMax) ?? Infinity);

  let inst = findStatusInst(unit, statusId);
  let added = 0;
  const extendBy = meta.extendTurns != null ? num(meta.extendTurns, 0) : null;
  if (independent) {
    const cur = inst ? inst.stacks : 0;
    const room = Math.max(0, maxStacks - cur);
    const add = Math.min(addCount, room);
    added = add;
    if (extendBy != null && inst) {
      // 延长既有各层持续时间（REFRESH_STATUS extendTurns），不新增层数
      if (!inst.meta || typeof inst.meta !== 'object') inst.meta = {};
      let arr = Array.isArray(inst.meta.layerTurns) ? [...inst.meta.layerTurns] : layerTurnsOf(inst, stCfg.duration);
      arr = arr.map(t => (t == null ? null : t + extendBy));
      for (let i = 0; i < add; i += 1) arr.push(duration);
      inst.meta.layerTurns = arr;
      inst.stacks = arr.length;
      inst.turns = layerTurnsMax(arr);
      if (add > 0) added = add;
      return add;
    }
    if (add <= 0 && !meta.refreshAll) return 0;
    if (!inst) {
      inst = { statusId, stacks: 0, turns: null, sourceId: meta.sourceId ?? null, meta: { layerTurns: [] } };
      unit.statuses.push(inst);
    }
    if (!inst.meta || typeof inst.meta !== 'object') inst.meta = {};
    let arr = Array.isArray(inst.meta.layerTurns) ? [...inst.meta.layerTurns] : layerTurnsOf(inst, stCfg.duration);
    if (meta.refreshAll) arr = arr.map(() => duration);
    for (let i = 0; i < add; i += 1) arr.push(duration);
    inst.meta.layerTurns = arr;
    inst.stacks = arr.length;
    inst.turns = layerTurnsMax(arr);
    inst.sourceId = meta.sourceId ?? inst.sourceId;
  } else if (unique || refreshable) {
    if (maxStacks < 1 && !inst) return 0;
    if (!inst) {
      inst = { statusId, stacks: 1, turns: duration, sourceId: meta.sourceId ?? null };
      unit.statuses.push(inst);
    } else if (extendBy != null) {
      // 延长持续时间（REFRESH_STATUS extendTurns）：turns 累加而非覆盖
      inst.turns = num(inst.turns, 0) + extendBy;
      if (inst.meta && Array.isArray(inst.meta.layerTurns)) inst.meta.layerTurns = inst.meta.layerTurns.map(t => (t == null ? null : t + extendBy));
    } else {
      inst.stacks = 1;
      inst.turns = duration;
      inst.sourceId = meta.sourceId ?? inst.sourceId;
    }
  } else {
    return 0;
  }

  // 守势（R11 唯一槽取最高不叠乘）：挂载/刷新时同步写入 guardSlot，供伤害计算与回合计时读取
  if (statusId === 'guard') {
    const rawVal = num(meta.guardValue ?? meta.value, NaN);
    const prevActive = unit.guardSlot && (unit.guardSlot.turns == null || unit.guardSlot.turns > 0);
    const prevVal = prevActive ? num(unit.guardSlot.value, 0) : 0;
    if (Number.isFinite(rawVal) && rawVal > 0) {
      const useVal = Math.max(prevVal, rawVal);
      const keepTurns = prevActive && prevVal >= rawVal
        ? (unit.guardSlot.turns === 0 ? 0 : Math.max(num(unit.guardSlot.turns, 0), duration))
        : duration;
      unit.guardSlot = { value: useVal, turns: keepTurns, sourceId: meta.sourceId ?? null };
      inst.value = useVal;
    } else if (prevVal > 0) {
      unit.guardSlot = { value: prevVal, turns: Math.max(num(unit.guardSlot.turns, 0), duration), sourceId: unit.guardSlot.sourceId ?? null };
      inst.value = prevVal;
    }
  }

  if (statusId === 'shield' && meta.shieldAmount != null) {
    unit.shield = { amount: num(meta.shieldAmount) ?? 0, turns: duration, sourceId: meta.sourceId ?? null };
  }
  if (statusId === 'freeze' && meta.fromArtifact) setFlag(ctx, unit, 'freezeFromArtifact', true);
  if (statusId === 'freeze' && meta.iceCrackFreeze) setFlag(ctx, unit, 'iceCrackFreeze', true);

  emit(ctx, 'STATUS_ADD', {
    statusId,
    statusName: stCfg.name,
    actorId: meta.actorId ?? ctx?.actor?.id ?? null,
    targetId: unit.id,
    stacks: inst.stacks,
    turns: inst.turns,
    layerTurns: inst.meta?.layerTurns ? [...inst.meta.layerTurns] : null,
    source: meta.source || 'STATUS_ATTACH',
    isReflect: !!meta.isReflect
  }, extraWithRolls(ctx, { actorId: meta.actorId ?? ctx?.actor?.id ?? null, targetIds: [unit.id] }, roll));
  return independent ? added : 1;
}

function refreshStatus(ctx, unit, statusId, extendTurns = 0, setTurns = null) {
  const inst = findStatusInst(unit, statusId);
  if (!inst) return;
  if (inst.meta?.layerTurns) {
    inst.meta.layerTurns = inst.meta.layerTurns.map(t => t == null ? null : (setTurns ?? t + extendTurns));
    inst.turns = layerTurnsMax(inst.meta.layerTurns);
  } else if (inst.turns != null) {
    inst.turns = setTurns ?? inst.turns + extendTurns;
  }
}

function removeStatus(ctx, unit, statusId, mode = 'ALL', count = 1) {
  const idx = (unit?.statuses || []).findIndex(s => s.statusId === statusId);
  if (idx < 0) return;
  const inst = unit.statuses[idx];
  if (mode === 'ALL') {
    unit.statuses.splice(idx, 1);
    if (statusId === 'shield') unit.shield = null;
    if (statusId === 'guard') unit.guardSlot = null;
    return;
  }
  if (mode === 'KEEP_ONE') {
    if (inst.stacks > 1) {
      if (inst.meta?.layerTurns) inst.meta.layerTurns = inst.meta.layerTurns.slice(0, 1);
      inst.stacks = 1;
      inst.turns = inst.meta?.layerTurns ? layerTurnsMax(inst.meta.layerTurns) : inst.turns;
    }
    return;
  }
  if (mode === 'STACKS') {
    const n = Math.min(count, inst.stacks);
    if (inst.meta?.layerTurns) inst.meta.layerTurns.splice(-n, n);
    inst.stacks -= n;
    if (inst.stacks <= 0) {
      unit.statuses.splice(idx, 1);
      if (statusId === 'shield') unit.shield = null;
    } else {
      inst.turns = inst.meta?.layerTurns ? layerTurnsMax(inst.meta.layerTurns) : inst.turns;
    }
  }
}

/* --------------------------------------------------------- rollStatusAttach（4.3） */

/**
 * 附着判定在命中/闪避之后、伤害计算之前：
 * chance = 技能触发率 + 施法者状态命中% − 目标状态抵抗%，钳制 [5%,95%]；
 * 法宝控制固定成功（threshold=1 仍走 RNG_STATUS 留痕）；掷骰写 RollLog，成功公示 STATUS_ADD。
 */
export function rollStatusAttach(ctx, statusId, chance, meta = {}) {
  const combat = combatOf(ctx?.config || ctx);
  const [clampMin, clampMax] = combat.statusAttachClamp;
  const actor = meta.actor || ctx?.actor || null;
  const target = meta.target || ctx?.target || null;
  if (!target) return false;
  // 灵波 L5「纯粹五行」：禁用状态附着（含技能自带 attachStatus 与 DOT/反应附带的状态）
  const gFlags = ctx?.state?.flags || {};
  if ((gFlags.disableStatusAttach || gFlags.noStatusAttach) && meta.ignoreDisableStatus !== true) {
    emit(ctx, 'LOG', { code: 'STATUS_ATTACH_BLOCKED', statusId, targetId: target.id, source: meta.sourceId || null });
    return false;
  }
  const rawChance = num(chance) ?? combat.statusAttachDefaultChance;
  const statusHit = getStatusHit(actor, ctx, meta);
  const resistance = getStatusResistance(target, ctx?.config || ctx);
  const autoSucceed = !!meta.autoSucceed || (!!meta.fromArtifact && CONTROL_STATUSES.includes(statusId));
  const threshold = autoSucceed ? 1 : clamp(rawChance + statusHit - resistance, clampMin, clampMax);

  const roll = ctx?.rng?.roll('RNG_STATUS', threshold, {
    statusId,
    actorId: actor?.id ?? null,
    targetId: target.id,
    rawChance,
    statusHit,
    resistance,
    threshold,
    source: 'STATUS_ATTACH'
  }) || { stream: 'RNG_STATUS', threshold, roll: 0, hit: true, statusId };

  if (!roll.hit) {
    emit(ctx, 'LOG', {
      type: 'STATUS_ATTACH_MISS',
      statusId,
      actorId: actor?.id ?? null,
      targetId: target.id,
      threshold,
      roll: roll.roll
    }, extraWithRolls(ctx, { actorId: actor?.id ?? null, targetIds: [target.id] }, roll));
    return false;
  }

  const stacks = meta.stacks ?? 1;
  const turns = meta.turns ?? statusDuration(ctx?.config || ctx, statusId);
  applyStatusInstance(ctx, target, statusId, stacks, turns, {
    ...meta,
    actorId: actor?.id ?? null,
    source: meta.source || 'STATUS_ATTACH'
  }, roll);
  return true;
}

/* ------------------------------------------------------------ 伤害与护盾矩阵转发 */

/** DOT / 反应伤害统一经 CoreServices.calcDamage + applyDamage，护盾与受击 RP 由 M10 裁定 */
function dealViaServices(ctx, target, opts = {}) {
  const actor = opts.actor || ctx?.actor || target;
  const combat = combatOf(ctx?.config || ctx);
  const dmgCtx = {
    ...ctx,
    actor,
    target,
    meta: {
      ...(ctx?.meta || {}),
      ...(opts.meta || {}),
      statusId: opts.statusId,
      damageType: opts.damageType || 'physical',
      rawDamageOverride: opts.raw,
      isDot: !!opts.isDot,
      isReaction: !!opts.isReaction,
      eventType: opts.isDot ? 'DOT' : (opts.isReaction ? 'REACTION' : 'DIRECT'),
      ignoreElement: opts.ignoreElement !== false,
      ignoreFloat: opts.ignoreFloat !== false,
      ignoreDefense: !!opts.ignoreDefense,
      noCrit: true,
      noReflect: true,
      noHitRp: opts.noHitRp !== false,
      shieldAbsorb: true,
      minDamage: combat.minDamage,
      minDamageAfterAbsorb: true
    }
  };
  const result = ctx?.services?.calcDamage ? ctx.services.calcDamage(dmgCtx) : { final: Math.max(combat.minDamage, Math.round(opts.raw || 0)) };
  const amount = num(result?.final) ?? Math.max(combat.minDamage, Math.round(opts.raw || 0));
  const applied = ctx?.services?.applyDamage
    ? ctx.services.applyDamage(dmgCtx, amount, {
      isDot: !!opts.isDot, isReaction: !!opts.isReaction, noHitRp: dmgCtx.meta.noHitRp,
      noReflect: true, statusId: opts.statusId, source: opts.meta?.source || 'STATUS'
    })
    : { hpDelta: amount, absorbed: 0, rpGain: 0 };
  return { result, amount, applied };
}

/* ------------------------------------------------------------ 元素反应（4.5 / B.4） */

const REACTION_KEY = (ctx, unit, reactionId) => `reactionUsed:${unit.id}:${ctx?.state?.round ?? 0}:${reactionId}`;
const REACTION_TURN_KEY = (ctx, unit) => `reactionUsedThisTurn:${unit.id}:${ctx?.state?.round ?? 0}`;
const REACTION_COOLDOWN_KEY = (unit, reactionId) => `reactionCooldown:${unit.id}:${reactionId}`;

function reactionOrder(a, b, r4Order) {
  const idx = e => {
    const i = r4Order.indexOf(e);
    return i < 0 ? r4Order.length : i;
  };
  const ka = Math.min(idx(a.elements?.[0]), idx(a.elements?.[1]));
  const kb = Math.min(idx(b.elements?.[0]), idx(b.elements?.[1]));
  if (ka !== kb) return ka - kb;
  const ma = Math.max(idx(a.elements?.[0]), idx(a.elements?.[1]));
  const mb = Math.max(idx(b.elements?.[0]), idx(b.elements?.[1]));
  if (ma !== mb) return ma - mb;
  return (a.order ?? a.b4Order ?? 0) - (b.order ?? b.b4Order ?? 0);
}

function reactionMatches(unit, reaction) {
  const needs = reaction.needStatuses || [];
  if (needs.length !== 2) return false;
  const elems = new Set();
  for (const need of needs) {
    const layers = stacksOf(unit, need.statusId);
    if (layers < (need.layersNeeded ?? 1)) return false;
    elems.add(need.element);
  }
  return elems.size === 2 && (reaction.elements || []).every(e => elems.has(e));
}

function payReactionCost(ctx, actor, unit, reaction) {
  if (!ctx?.meta?.interactiveReaction && ctx?.meta?.payCost !== true) return true;
  const cost = reaction.cost?.[actor?.kind === 'PET' ? 'pet' : 'hero'];
  if (!cost) return true;
  if (cost.mp && (unit.mp ?? 0) < cost.mp) return false;
  if (cost.spirit && (unit.spirit ?? 0) < cost.spirit) return false;
  if (cost.mp) {
    unit.mp -= cost.mp;
    emit(ctx, 'MP_GAIN', { actorId: unit.id, targetId: unit.id, amount: -cost.mp, source: 'REACTION' },
      { actorId: unit.id, targetIds: [unit.id] });
  }
  if (cost.spirit) {
    unit.spirit -= cost.spirit;
    emit(ctx, 'LOG', { type: 'SPIRIT_COST', actorId: unit.id, amount: -cost.spirit, reason: reaction.id },
      { actorId: unit.id, targetIds: [unit.id] });
  }
  return true;
}

function executeReaction(ctx, unit, reaction) {
  const cfg = ctx?.config || ctx;
  const combat = combatOf(cfg);
  const special = reaction.special || {};
  const consumes = reaction.consumes || {};
  const actor = ctx?.actor || unit;
  const maxHp = num(unit.maxHp) || 0;
  const details = [];

  // 先扣 cost、再扣状态与结算，确保消耗与实际效果一致
  const consumeOne = (statusId, spec, fallback) => {
    if (!spec || spec.mode === 'NONE') return;
    if (spec.mode === 'ALL') removeStatus(ctx, unit, statusId, 'ALL');
    else if (spec.mode === 'STACKS') removeStatus(ctx, unit, statusId, 'STACKS', spec.stacks ?? 1);
    else if (spec.mode === 'KEEP_ONE') removeStatus(ctx, unit, statusId, 'KEEP_ONE');
    else if (spec.mode === 'REFRESH') refreshStatus(ctx, unit, statusId, 0, spec.turns ?? fallback);
  };

  // react_01 腐蚀渗甲：消耗 1 层裂甲 + 1 层藤毒，藤毒无视防御并向相邻 2 敌扩散（DOT 时执行）
  if (special.vinePoisonIgnoreDefense) {
    setFlag(ctx, unit, 'vinePoisonIgnoreDefense', true);
    consumeOne('armorBreak', consumes.armorBreak);
    consumeOne('vinePoison', consumes.vinePoison);
    details.push('vinePoisonIgnoreDefense');
  }
  // react_02 冰裂碎甲：消耗全部寒霜与裂甲，直接冰封 1 回合（跳过 65% 转化掷骰）
  if (special.directFreeze) {
    removeStatus(ctx, unit, 'frost', 'ALL');
    removeStatus(ctx, unit, 'armorBreak', 'ALL');
    applyStatusInstance(ctx, unit, 'freeze', 1, 1, {
      actorId: actor?.id, sourceId: reaction.id, source: 'REACTION', iceCrackFreeze: true
    });
    setFlag(ctx, unit, 'skipFreezeConvertRoll', true);
    details.push('directFreeze');
  }
  // react_03 熔甲爆燃：立即结算灼烧全部剩余伤害；裂甲层数翻倍可超上限、刷新 2 回合
  if (special.settleAllRemainingBurn) {
    const burn = findStatusInst(unit, 'burn');
    const turnsLeft = burn?.turns ?? 0;
    const pct = num(special.burnDotPctMaxHp) ?? combat.dot.burnPctMaxHp;
    if (burn && turnsLeft > 0) {
      dealViaServices(ctx, unit, {
        statusId: 'burn', damageType: 'physical', raw: maxHp * pct * turnsLeft,
        isReaction: true, meta: { source: reaction.id, mode: 'SETTLE_ALL_REMAINING_DOT' }
      });
    }
    removeStatus(ctx, unit, 'burn', 'ALL');
    const ab = findStatusInst(unit, 'armorBreak');
    if (ab && special.doubleArmorBreakStacks) {
      applyStatusInstance(ctx, unit, 'armorBreak', ab.stacks, special.armorBreakTurns ?? 2, {
        actorId: actor?.id, sourceId: reaction.id, source: 'REACTION', allowExceedMax: !!special.allowExceedArmorBreakMax
      });
      refreshStatus(ctx, unit, 'armorBreak', 0, special.armorBreakTurns ?? 2);
    }
    details.push('settleAllRemainingBurn');
  }
  // react_04 崩岩破防：15% 最大气血真实伤害，接下来 2 回合受伤 +25%
  if (num(special.trueDamagePctMaxHp) && reaction.id === 'react_04') {
    dealViaServices(ctx, unit, {
      statusId: 'armorBreak', damageType: 'physical', raw: maxHp * special.trueDamagePctMaxHp,
      ignoreDefense: true, isReaction: true, meta: { source: reaction.id, trueDamage: true }
    });
    removeStatus(ctx, unit, 'armorBreak', 'ALL');
    removeStatus(ctx, unit, 'rockPress', 'ALL');
    setFlag(ctx, unit, 'damageTakenUp', 1 + special.damageTakenBonus, special.damageTakenBonusTurns);
    details.push('trueDamage15');
  }
  // react_05 腐冰蚀元：保留两状态并各延长 1 回合；每回合行动前损失 15 MP
  if (num(special.mpLossBeforeAction)) {
    refreshStatus(ctx, unit, 'vinePoison', special.extendBothStatusesTurns ?? 1);
    refreshStatus(ctx, unit, 'frost', special.extendBothStatusesTurns ?? 1);
    setFlag(ctx, unit, 'corrodeFrostMpLoss', special.mpLossBeforeAction);
    details.push('mpLossBeforeAction');
  }
  // react_06 燃毒爆发：爆发所有藤毒层数总伤害（每层剩余回合的一半总伤害）
  if (special.burstFormula) {
    const vp = findStatusInst(unit, 'vinePoison');
    const layerTurns = vp ? layerTurnsOf(vp, vp.turns) : [];
    const totalLayers = layerTurns.reduce((sum, t) => sum + (t || 0), 0);
    const burst = totalLayers * maxHp * (combat.dot.vinePoisonPctMaxHpPerStack ?? 0.08) / 2;
    if (burst > 0) {
      dealViaServices(ctx, unit, {
        statusId: 'vinePoison', damageType: 'magic', raw: burst,
        isReaction: true, meta: { source: reaction.id, mode: 'BURST_HALF_REMAINING_DOT' }
      });
    }
    removeStatus(ctx, unit, 'vinePoison', 'ALL');
    refreshStatus(ctx, unit, 'burn', 0, consumes.burn?.turns ?? 3);
    setFlag(ctx, unit, 'burnDamageUp', 1 + (special.burnDamageBonus ?? 0.5));
    details.push('burstVinePoison');
  }
  // react_07 缠岩封愈：藤毒延长 2 回合，1 回合无法治疗，消耗 1 岩压 + 1 藤毒
  if (num(special.noHealTurns)) {
    removeStatus(ctx, unit, 'rockPress', 'STACKS', consumes.rockPress?.stacks ?? 1);
    removeStatus(ctx, unit, 'vinePoison', 'STACKS', consumes.vinePoison?.stacks ?? 1);
    refreshStatus(ctx, unit, 'vinePoison', special.extendVinePoisonTurns ?? 2);
    setFlag(ctx, unit, 'noHeal', true, special.noHealTurns);
    details.push('noHeal');
  }
  // react_08 蒸汽冲击：20% 最大生命真实伤害 + 混乱 1 回合，寒霜与灼烧消失
  if (special.attachStatusId === 'confusion') {
    dealViaServices(ctx, unit, {
      statusId: 'frost', damageType: 'physical', raw: maxHp * (special.trueDamagePctMaxHp ?? 0.2),
      ignoreDefense: true, isReaction: true, meta: { source: reaction.id, trueDamage: true }
    });
    applyStatusInstance(ctx, unit, 'confusion', 1, special.attachTurns ?? 1, {
      actorId: actor?.id, sourceId: reaction.id, source: 'REACTION'
    });
    removeStatus(ctx, unit, 'frost', 'ALL');
    removeStatus(ctx, unit, 'burn', 'ALL');
    details.push('confusion');
  }
  // react_09 冻土封身：速度 −50% 且必定不暴击 2 回合，消耗全部寒霜保留 1 层岩压
  if (num(special.speedMultiplier)) {
    removeStatus(ctx, unit, 'frost', 'ALL');
    removeStatus(ctx, unit, 'rockPress', 'KEEP_ONE');
    setFlag(ctx, unit, 'frozenEarth', true, special.duration ?? 2);
    details.push('frozenEarth');
  }
  // react_10 熔岩锢盾：2 回合每回合额外损失 10% 最大气血且无法获得护盾
  if (special.blockAllShields) {
    removeStatus(ctx, unit, 'burn', 'ALL');
    removeStatus(ctx, unit, 'rockPress', 'ALL');
    setFlag(ctx, unit, 'lavaShieldLock', true, special.duration ?? 2);
    details.push('lavaShieldLock');
  }

  return details;
}

/**
 * 元素反应判定与结算（4.5 / B.4 / R4 / R10）：
 * needStatuses 与层数条件匹配、消耗状态、按 R4 金→水→木→火→土 顺序、
 * 每目标每回合最多 1 次反应（专属冷却并存）、伤害走 ctx.services.calcDamage。
 */
export function resolveReactions(ctx, statusId) {
  const cfg = ctx?.config || ctx;
  const combat = combatOf(cfg);
  const r4Order = elementsOf(cfg).reactionRules?.r4Order || combat.reactionOrder;
  const allReactions = reactionsOf(cfg).slice().sort((a, b) => reactionOrder(a, b, r4Order));
  if (!allReactions.length) return false;

  const candidates = ctx?.target ? [ctx.target] : orderedUnits(ctx?.state).filter(u => u.status === 'STANDING');
  for (const unit of candidates) {
    if (!unit || unit.status !== 'STANDING') continue;
    const flags = ctx?.state?.flags || {};
    if (flags[REACTION_TURN_KEY(ctx, unit)]) continue; // 每目标每回合最多 1 次
    if (flags[REACTION_COOLDOWN_KEY(unit, 'ALL')]) continue; // R10 专属冷却并存

    for (const reaction of allReactions) {
      if (!reactionMatches(unit, reaction)) continue;
      if (flags[REACTION_COOLDOWN_KEY(unit, reaction.id)]) continue; // R10 专属冷却
      const actor = ctx?.actor || unit;
      if (!payReactionCost(ctx, actor, unit, reaction)) continue;

      flags[REACTION_TURN_KEY(ctx, unit)] = reaction.id;
      flags[REACTION_KEY(ctx, unit, reaction.id)] = true;
      const effects = executeReaction(ctx, unit, reaction);
      emit(ctx, 'REACTION', {
        reactionId: reaction.id,
        name: reaction.name,
        elements: reaction.elements,
        statusId: statusId || null,
        actorId: actor?.id ?? null,
        targetId: unit.id,
        effects,
        maxPerTargetPerTurn: combat.reactionMaxPerTargetPerTurn
      }, { actorId: actor?.id ?? null, targetIds: [unit.id] });
      return reaction; // 单回合单反应上限：结算一次即止
    }
  }
  return false;
}

/* ----------------------------------------------------- freezeConvert（4.4 / R4） */

function isHanxi4pc(ctx, unit) {
  if (isTruthy(getFlag(ctx, unit, 'hanxi4pc'))) return true;
  // 实际穿戴：挑战者（施法者）或受术者任一持有寒汐凝冰套 ≥4 件
  const has4 = u => {
    const v = u?.setCounts?.set_secret_03;
    const n = v == null ? 0 : (typeof v === 'object' ? num(v.count, 0) : num(v, 0));
    return n >= 4;
  };
  if (has4(ctx?.actor) || has4(unit)) return true;
  const sets = unit?.setPieces || unit?.sets || {};
  if (num(sets.hanxi) === 4 || num(sets.hanxi4pc) >= 4 || num(sets['寒汐凝冰']) === 4) return true;
  return false;
}

/**
 * 寒霜 ≥2 层冰封转化：默认 65%，寒汐凝冰套 4 件 100%；
 * 转化视为附着且仍受目标状态抵抗降低；掷骰在元素反应判定/结算之后（R4）。
 */
export function freezeConvert(ctx, target) {
  const unit = target || ctx?.target;
  const cfg = ctx?.config || ctx;
  const combat = combatOf(cfg);
  if (!unit || unit.status !== 'STANDING') return false;
  if (hasStatus(unit, 'freeze')) return false;
  if (isTruthy(getFlag(ctx, unit, 'skipFreezeConvertRoll'))) return false;
  if (stacksOf(unit, 'frost') < (combat.frostStacksForFreezeConvert ?? 2)) return false;

  const chance = isHanxi4pc(ctx, unit)
    ? (combat.freezeConvertChanceWithSet4 ?? 1.0)
    : (combat.freezeConvertChance ?? 0.65);
  const resistance = getStatusResistance(unit, cfg);
  const threshold = clamp(chance - resistance, combat.statusAttachClamp[0], combat.statusTransformCap ?? 1.0);
  const roll = ctx?.rng?.roll('RNG_ELEMENT', threshold, {
    statusId: 'freeze',
    source: 'FREEZE_CONVERT',
    actorId: ctx?.actor?.id ?? null,
    targetId: unit.id,
    chance,
    resistance,
    threshold
  }) || { stream: 'RNG_ELEMENT', threshold, roll: 0, hit: true };

  if (!roll.hit) {
    emit(ctx, 'LOG', {
      type: 'FREEZE_CONVERT_MISS',
      targetId: unit.id,
      chance,
      resistance,
      threshold,
      roll: roll.roll
    }, extraWithRolls(ctx, { targetIds: [unit.id] }, roll));
    return false;
  }
  applyStatusInstance(ctx, unit, 'freeze', 1, statusDuration(cfg, 'freeze') ?? 1, {
    actorId: ctx?.actor?.id ?? null,
    sourceId: 'FREEZE_CONVERT',
    source: 'FREEZE_CONVERT'
  }, roll);
  return true;
}

/* ---------------------------------------------------------- tickStatuses（4.4） */

function dotSpec(cfg, statusId) {
  const st = findStatusCfg(cfg, statusId);
  const op = st?.hooks?.find(h => h.hook === 'ON_TURN_END')?.ops?.find(o => o.op === 'DAMAGE');
  const combat = combatOf(cfg);
  if (statusId === 'vinePoison') {
    return {
      pct: num(op?.pctMaxHp) ?? combat.dot.vinePoisonPctMaxHpPerStack,
      damageType: op?.damageType || 'magic'
    };
  }
  return {
    pct: num(op?.pctMaxHp) ?? combat.dot.burnPctMaxHp,
    damageType: op?.damageType || 'physical'
  };
}

function settleDot(ctx, unit, statusId, layerIndex, mult = 1) {
  const cfg = ctx?.config || ctx;
  const spec = dotSpec(cfg, statusId);
  const ignoreDefense = isTruthy(getFlag(ctx, unit, 'vinePoisonIgnoreDefense')) && statusId === 'vinePoison';
  const ignoreFreezeReduction = statusId === 'vinePoison' && isTruthy(getFlag(ctx, unit, 'corrodeFrostMpLoss'))
    && hasStatus(unit, 'freeze');
  const raw = (num(unit.maxHp) || 0) * (spec?.pct ?? 0) * mult;
  const out = dealViaServices(ctx, unit, {
    statusId,
    damageType: spec?.damageType,
    raw,
    ignoreDefense,
    isDot: true,
    meta: {
      source: 'DOT',
      perStack: statusId === 'vinePoison',
      ignoreFreezeReduction,
      minDamageAfterAbsorb: true
    }
  });
  emit(ctx, 'STATUS_TICK', {
    statusId,
    targetId: unit.id,
    layerIndex,
    raw,
    final: out.amount,
    absorbed: out.applied?.absorbed ?? 0,
    hpDelta: out.applied?.hpDelta ?? 0,
    noCrit: true,
    noHitRp: true,
    noReflect: true,
    shieldAbsorb: true
  }, { targetIds: [unit.id] });
  return out;
}

/** 腐蚀渗甲：受影响的单位每次触发藤毒伤害时为相邻 2 个敌方单位施加 1 层藤毒 */
function spreadVinePoison(ctx, unit) {
  if (!isTruthy(getFlag(ctx, unit, 'vinePoisonIgnoreDefense'))) return;
  const reaction = reactionsOf(ctx?.config || ctx).find(r => r.id === 'react_01');
  const neighbors = adjacentUnitIds(ctx?.state || {}, unit.id);
  const spread = reaction?.special?.spreadAdjacentEnemies ?? 2;
  const statusId = reaction?.special?.spreadStatusId || 'vinePoison';
  let left = Math.min(spread, neighbors.length);
  for (const id of neighbors) {
    if (left <= 0) break;
    const ally = unitById(ctx?.state, id);
    if (!ally || ally.status !== 'STANDING') continue;
    applyStatusInstance(ctx, ally, statusId, reaction?.special?.spreadStacks ?? 1,
      statusDuration(ctx?.config || ctx, statusId), { actorId: unit.id, sourceId: 'react_01', source: 'REACTION' });
    left -= 1;
  }
}

/**
 * 回合末结算（H14）：DOT → 状态持续回合 −1 → 冰封结束保留 1 层寒霜（法宝冰封除外）
 * → 冰裂碎甲结束附加 2 层裂甲 → 寒霜≥2 层冰封转化掷骰（在反应结算之后，R4）。
 */
export function tickStatuses(ctx) {
  const cfg = ctx?.config || ctx;
  const combat = combatOf(cfg);
  const dec = combat.statusTurnDec ?? 1;
  const allUnits = orderedUnits(ctx?.state);
  // 4.1：回合末状态结算归属该单位自己的回合，不得在施法者回合末统一递减
  // （否则 1 回合眩晕/冰封尚未让目标跳过行动就被提前移除）
  const onlyId = ctx?.actor?.id ?? ctx?.meta?.unitId ?? null;
  const units = onlyId ? allUnits.filter(u => u.id === onlyId) : allUnits;

  for (const unit of units) {
    if (!Array.isArray(unit.statuses)) unit.statuses = [];
    const hadFreeze = hasStatus(unit, 'freeze');
    const flags = ctx?.state?.flags || {};

    // 1) DOT：藤毒逐层独立结算；灼烧按存在性 1 层结算
    if (unit.status === 'STANDING') {
      const vp = findStatusInst(unit, 'vinePoison');
      if (vp) {
        const layers = layerTurnsOf(vp, vp.turns);
        for (let i = 0; i < layers.length; i += 1) {
          if (layers[i] != null && layers[i] <= 0) continue;
          settleDot(ctx, unit, 'vinePoison', i);
          spreadVinePoison(ctx, unit);
        }
      }
      const burn = findStatusInst(unit, 'burn');
      if (burn) {
        const burnUp = num(getFlag(ctx, unit, 'burnDamageUp')) ?? 1;
        settleDot(ctx, unit, 'burn', 0, burnUp);
      }
      // 熔岩锢盾：每回合额外损失 10% 最大气血（反应伤害，不产 RP/不反噬）
      if (isTruthy(getFlag(ctx, unit, 'lavaShieldLock'))) {
        const reaction = reactionsOf(cfg).find(r => r.id === 'react_10');
        const pct = reaction?.special?.extraHpLossPctMaxHpPerTurn ?? 0.1;
        const out = dealViaServices(ctx, unit, {
          statusId: 'react_10', damageType: 'physical', raw: (num(unit.maxHp) || 0) * pct,
          ignoreDefense: true, isReaction: true, meta: { source: 'react_10' }
        });
        emit(ctx, 'STATUS_TICK', {
          statusId: 'react_10', targetId: unit.id, final: out.amount,
          absorbed: out.applied?.absorbed ?? 0, hpDelta: out.applied?.hpDelta ?? 0,
          noCrit: true, noHitRp: true, noReflect: true
        }, { targetIds: [unit.id] });
      }
    }

    // 2) 状态持续回合 −1；每层独立状态逐层递减并移除归零层
    for (let i = unit.statuses.length - 1; i >= 0; i -= 1) {
      const inst = unit.statuses[i];
      if (inst.turns == null) continue; // 寒霜 duration=null，靠反应消耗或净化移除
      // 眩晕/冰封的 1 回合在 M08 跳过该单位行动时消费，不在回合末提前递减
      if (inst.statusId === 'stun' || inst.statusId === 'freeze') continue;
      if (Array.isArray(inst.meta?.layerTurns)) {
        const kept = inst.meta.layerTurns
          .map(t => t == null ? null : t - dec)
          .filter(t => t == null || t > 0);
        inst.meta.layerTurns = kept;
        inst.stacks = kept.length;
        inst.turns = layerTurnsMax(kept);
        if (!kept.length) unit.statuses.splice(i, 1);
      } else {
        inst.turns -= dec;
        if (inst.turns <= 0) unit.statuses.splice(i, 1);
      }
    }
    if (unit.guardSlot?.turns != null) {
      unit.guardSlot.turns -= dec;
      if (unit.guardSlot.turns <= 0) unit.guardSlot = null;
    }
    if (unit.shield?.turns != null) {
      // bond_09 大地庇护：倒地期间护盾不衰减，复活当回合起算 turnsAfterRevive 回合
      if (unit.shield.revivePending && unit.status === 'DOWNED') {
        // 等待复活
      } else {
        if (unit.shield.revivePending) unit.shield.revivePending = false;
        unit.shield.turns -= dec;
        if (unit.shield.turns <= 0) {
          unit.shield = null;
          removeStatus(ctx, unit, 'shield', 'ALL');
        }
      }
    }
    decTimedFlags(ctx, unit, dec);

    // 3) 冰封结束：保留 1 层寒霜（法宝冰封除外）；冰裂碎甲所致冰封结束附加 2 层裂甲
    if (hadFreeze && !hasStatus(unit, 'freeze')) {
      // 冰封刚结束的当回合不再重复转化，避免同一回合内无缝续冻
      flags[`freezeConvertChecked:${unit.id}:${ctx?.state?.round ?? 0}`] = true;
      if (!isTruthy(getFlag(ctx, unit, 'freezeFromArtifact'))) {
        applyStatusInstance(ctx, unit, 'frost', 1, null, { actorId: unit.id, source: 'FREEZE_END', sourceId: 'freeze' });
      }
      clearFlag(ctx, unit, 'freezeFromArtifact');
      if (isTruthy(getFlag(ctx, unit, 'iceCrackFreeze'))) {
        const reaction = reactionsOf(cfg).find(r => r.id === 'react_02');
        applyStatusInstance(ctx, unit, 'armorBreak', reaction?.special?.afterFreezeEndArmorBreakStacks ?? 2,
          reaction?.special?.afterFreezeEndArmorBreakTurns ?? 2,
          { actorId: unit.id, sourceId: 'react_02', source: 'REACTION' });
        clearFlag(ctx, unit, 'iceCrackFreeze');
      }
      clearFlag(ctx, unit, 'skipFreezeConvertRoll');
    }

    // 4) R4：寒霜 ≥2 层转化掷骰在反应结算后执行，每目标每回合至多 1 次
    const convertKey = `freezeConvertChecked:${unit.id}:${ctx?.state?.round ?? 0}`;
    if (unit.status === 'STANDING' && !flags[convertKey] && stacksOf(unit, 'frost') >= (combat.frostStacksForFreezeConvert ?? 2)) {
      flags[convertKey] = true;
      freezeConvert(ctx, unit);
    }
  }
}

/* --------------------------------------------------------- reflectDamage（4.3 / R4） */

/**
 * 受击反弹 / 反噬链：深度 ≤2，第 2 层概率与倍率减半；仅五行异常可连锁，
 * 控制类不可由反噬附着；反噬伤害不触发法宝；顺序
 * 反噬伤害 → 附着 → 反应判定 → 反应结算 → 冰封转化掷骰 → 二次反噬。
 */
export function reflectDamage(ctx, amount, depth = 0) {
  const cfg = ctx?.config || ctx;
  const combat = combatOf(cfg);
  const reflectRules = elementsOf(cfg).reflectRules || {};
  const maxDepth = combat.reflectMaxDepth ?? reflectRules.maxDepth ?? 2;
  const scale = depth === 0 ? 1 : (combat.reflectSecondLayerScale ?? reflectRules.secondLayerChanceAndMultiplier ?? 0.5);
  if (depth >= maxDepth || (amount ?? 0) <= 0) return false;

  const reflector = ctx?.target || null;
  const attacker = ctx?.actor || null;
  if (!reflector || !attacker || reflector.id === attacker.id) return false;
  if (ctx?.meta?.noReflect || isTruthy(getFlag(ctx, reflector, 'noReflect'))) return false;

  const metaChance = ctx?.meta?.reflectChance;
  const reflChance = reflector.reflectChance;
  const baseChance = (metaChance != null && Number.isFinite(Number(metaChance))) ? Number(metaChance)
    : ((reflChance != null && Number.isFinite(Number(reflChance))) ? Number(reflChance) : 1);
  const chance = baseChance * scale;
  const roll = ctx?.rng?.roll('RNG_REFLECT', chance, {
    source: 'REFLECT',
    depth: depth + 1,
    reflectorId: reflector.id,
    actorId: attacker.id,
    chance
  }) || { stream: 'RNG_REFLECT', threshold: chance, roll: 0, hit: true };

  const noArtifact = true; // 反噬伤害不触发法宝（R4）
  const chainCtx = {
    ...ctx,
    actor: reflector,
    target: attacker,
    meta: {
      ...(ctx?.meta || {}),
      isReflect: true,
      noArtifactTrigger: noArtifact,
      noReflect: false,
      depth: depth + 1
    }
  };

  if (!roll.hit) {
    emit(chainCtx, 'REFLECT', {
      hit: false, depth: depth + 1, reflectorId: reflector.id, targetId: attacker.id,
      chance, roll: roll.roll, noArtifactTrigger: noArtifact
    }, extraWithRolls(chainCtx, { actorId: reflector.id, targetIds: [attacker.id] }, roll));
    return false;
  }

  // 1) 反噬伤害（护盾矩阵：吸收后仅掉血部分产受击 RP，允许二次反噬）
  const multiplier = (num(ctx?.meta?.reflectMultiplier) ?? num(reflector.reflectMultiplier) ?? 1) * scale;
  const reflectedRaw = amount * multiplier;
  const out = dealViaServices(chainCtx, attacker, {
    actor: reflector,
    statusId: 'reflect',
    damageType: ctx?.meta?.reflectDamageType || 'physical',
    raw: reflectedRaw,
    noHitRp: false,
    meta: { source: 'REFLECT', depth: depth + 1, isReflect: true, noArtifactTrigger: noArtifact }
  });
  emit(chainCtx, 'REFLECT', {
    hit: true,
    depth: depth + 1,
    reflectorId: reflector.id,
    targetId: attacker.id,
    amount,
    multiplier,
    final: out.amount,
    absorbed: out.applied?.absorbed ?? 0,
    hpDelta: out.applied?.hpDelta ?? 0,
    noArtifactTrigger: noArtifact
  }, extraWithRolls(chainCtx, { actorId: reflector.id, targetIds: [attacker.id] }, roll));

  // 2) 附着：仅五行异常，固定 1 层且受原上限约束；第 2 层触发概率同步减半；控制类禁止
  const allowed = reflectRules.reflectableAbnormalities || ['armorBreak', 'vinePoison', 'frost', 'burn', 'rockPress'];
  const forbidden = reflectRules.controlCannotAttach || CONTROL_STATUSES;
  const statusId = ctx?.meta?.reflectStatusId ?? reflector.reflectStatusId ?? null;
  let attached = false;
  if (statusId && !forbidden.includes(statusId) && !CONTROL_STATUSES.includes(statusId) && allowed.includes(statusId)) {
    const attachChance = (num(ctx?.meta?.reflectStatusChance) ?? 1) * scale;
    attached = rollStatusAttach(chainCtx, statusId, attachChance, {
      actor: reflector,
      target: attacker,
      stacks: combat.reflectStacksFixed ?? reflectRules.attachStacks ?? 1,
      ignoreActorStatusHit: true,
      isReflect: true,
      fromReflect: true,
      noArtifactTrigger: noArtifact,
      source: 'REFLECT',
      sourceId: ctx?.meta?.reflectSourceId ?? null
    });
  } else if (statusId && (forbidden.includes(statusId) || CONTROL_STATUSES.includes(statusId))) {
    emit(chainCtx, 'LOG', {
      type: 'REFLECT_CONTROL_FORBIDDEN',
      statusId,
      reflectorId: reflector.id,
      targetId: attacker.id
    }, extraWithRolls(chainCtx, { actorId: reflector.id, targetIds: [attacker.id] }, roll));
  }

  // 3/4) 反应判定/结算 → 冰封转化掷骰（R4 顺序）
  if (attached) resolveReactions(chainCtx, statusId);
  freezeConvert(chainCtx, attacker);

  // 5) 二次反噬：仅当受击方具备反弹能力且未达深度上限，不触发法宝
  const secondaryChance = num(ctx?.meta?.secondaryReflectChance) ?? num(attacker.reflectChance);
  const secondaryTrigger = secondaryChance != null || isTruthy(ctx?.meta?.secondaryReflect) || isTruthy(attacker.isReflect);
  if (depth + 1 < maxDepth && secondaryTrigger && attacker.status === 'STANDING') {
    reflectDamage({
      ...chainCtx,
      actor: reflector,
      target: attacker,
      meta: {
        ...chainCtx.meta,
        reflectChance: secondaryChance ?? 1,
        reflectMultiplier: num(attacker.reflectMultiplier) ?? 1,
        reflectStatusId: attacker.reflectStatusId ?? null,
        secondaryReflect: false,
        secondaryReflectChance: null,
        noArtifactTrigger: noArtifact
      }
    }, out.amount, depth + 1);
  }
  return true;
}
