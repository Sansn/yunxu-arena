// 02-core/calc-damage.js — M10 伤害结算十步、伤害预估与护盾交互矩阵
// 唯一权威：docs/00-需求原文.md 4.3 / 8 章；00-contracts/core-api.md；
//          00-contracts/precedence.md（R4/R9/R11/R15）；01-config/constants.json。
// 铁律：纯 ESM；只 import 00-contracts；无 Math.random / Date.now / IO；
//      一切规则数值取自 cfg（constants.json 等），dryRun 绝不消费 RNG、不改状态。

import { evalExpr } from '../00-contracts/expr.js';
import { ELEMENT_CN } from '../00-contracts/ids.js';

const HIT_STREAM = 'RNG_STATUS';
const ALT_HIT_STREAM = 'RNG_ACTION';
const VARIANCE_STREAM = 'RNG_VARIANCE';
const CRIT_STREAM = 'RNG_CRIT';

// 护盾交互矩阵 6 类事件的规范键 → constants.json combat.shieldMatrix 行序（结构索引，非规则数值）
const SHIELD_EVENT_INDEX = Object.freeze({
  DIRECT: 0,
  DOT: 1,
  REACTION: 2,
  REFLECT: 3,
  DOWNED_INCREMENT: 4,
  SELF_DAMAGE: 5
});
const SHIELD_EVENT_ALIASES = Object.freeze({
  direct: 0, skill_direct: 0, skill: 0, damage: 0, hit: 0,
  '技能直伤': 0, '技能直伤（命中）': 0, '直伤': 0,
  dot: 1, continuous: 1, '持续': 1, 'dot（藤毒/灼烧）': 1, '藤毒': 1, '灼烧': 1,
  reaction: 2, element_reaction: 2, '元素反应': 2, '元素反应伤害': 2, '反应': 2,
  reflect: 3, counter: 3, rebound: 3, '反噬': 3, '反弹': 3, '反震': 3, '反击': 3,
  downed: 4, negative_hp: 4, negativehp: 4, downed_increment: 4,
  '倒地自动负血递增': 4, '负血递增': 4, '负血': 4, '倒地': 4,
  self: 5, self_damage: 5, selfdamage: 5, self_inflicted: 5,
  '自损': 5, '自损（燃血/焚心）': 5
});

// 仅在未注入配置时的兜底矩阵（结构与 constants.json combat.shieldMatrix 对齐）
const DEFAULT_SHIELD_MATRIX = Object.freeze([
  { absorb: true, hitRp: '仅掉血部分', reflect: true },
  { absorb: true, hitRp: false, reflect: false },
  { absorb: true, hitRp: false, reflect: false },
  { absorb: true, hitRp: '仅掉血部分', reflect: true, reflectMaxDepth: 2 },
  { absorb: false, hitRp: false, reflect: false },
  { absorb: false, hitRp: false, reflect: false }
]);

let cachedConstants = null;

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}
function asArray(v) {
  return Array.isArray(v) ? v : (Array.isArray(v?.items) ? v.items : []);
}

/** 读取注入配置：支持 CONFIG 字典（含 constants）、constants.json 本体、或全局注入 */
function readCfg(ctx) {
  const raw = ctx?.config || ctx?.cfg
    || (typeof globalThis !== 'undefined' ? (globalThis.YUNXU_CONFIG || globalThis.__YUNXU_CONFIG__) : null)
    || cachedConstants || {};
  const constants = raw.constants || raw;
  if (constants.combat || constants.fiveElements) cachedConstants = constants;
  const combat = constants.combat || raw.combat || {};
  return {
    raw,
    constants,
    combat,
    five: constants.fiveElements || raw.fiveElements || {},
    estimate: combat.estimate || raw.estimate || {},
    downed: constants.downed || raw.downed || {},
    statuses: asArray(raw.statuses),
    waves: asArray(raw.waves),
    morale: raw.economy?.arenaPoints?.pvpBuffs?.moraleBuff || raw.matchmaking?.moraleBuff || {},
    guardValues: combat.guardSlot?.values || {}
  };
}

function statusOf(unit, statusId) {
  return (unit?.statuses || []).find(s => s.statusId === statusId) || null;
}
function stacksOf(unit, statusId) {
  const s = statusOf(unit, statusId);
  return s ? num(s.stacks, 1) : 0;
}

/** 确定技能攻击属性：法攻取法防，否则物防（4.3 步骤 3） */
function resolveDamageType(skill, meta) {
  const explicit = meta.damageType || skill?.damageType || skill?.attackType || skill?.basis || skill?.attackStat;
  if (typeof explicit === 'string') {
    if (/mag|法/i.test(explicit)) return 'magic';
    if (/phys|物/i.test(explicit)) return 'physical';
  }
  if (['wood', 'water'].includes(skill?.element) || ['qingteng', 'canglan'].includes(skill?.sectId)) {
    return 'magic';
  }
  return 'physical';
}

function resolveSkill(ctx, cfg) {
  const meta = ctx.meta || {};
  let skill = meta.skill || ctx.skill || meta.skillDef || {};
  if (typeof skill === 'string') {
    const id = skill;
    const pool = [...asArray(cfg.raw.heroSkills), ...asArray(cfg.raw.petSkills)];
    skill = pool.find(s => s.id === id) || {};
  }
  return skill;
}

/** 当前生效灵波集合（用于 P2 / P3 / L4 等 PRE_DAMAGE 配置） */
function activeWaveSet(ctx) {
  const flags = ctx.state?.flags || {};
  const raw = flags.activeWaves || flags.waveCodes || ctx.state?.waveConfig?.codes || ctx.meta?.waves || [];
  const set = new Set();
  for (const item of Array.isArray(raw) ? raw : [raw]) {
    if (typeof item === 'string') set.add(item);
    else if (item?.id) set.add(item.id);
    else if (item?.code) set.add(item.code);
  }
  return set;
}

/**
 * 收集单位身上的 CALC_DAMAGE / PRE_DAMAGE 配置化乘区。
 * 仅解释与伤害直接相关的 MOD_STAT / SET_GUARD，不做优先级仲裁（属 M13）。
 */
function collectModifiers(cfg, ctx, unit, waves, damageType) {
  const atkStat = damageType === 'magic' ? 'atkMag' : 'atkPhys';
  const defStat = damageType === 'magic' ? 'defMag' : 'defPhys';
  const mod = {
    atkMult: 1,
    defMult: 1,
    outgoingMult: 1,
    incomingMult: 1,
    critDirectMult: 1,
    critRateAdd: 0,
    critRateSet: null,
    critDamageAdd: num(unit.critDamageBonus, 0),
    critDamageTakenAdd: 0,
    ignoreDefense: 0,
    guardCandidates: [],
    ultDamageAdd: 0,
    dotReduction: 0
  };
  const unitCtx = { ...ctx, actor: unit, target: unit };
  // 灼烧目标受到暴击直伤 +20%：该状态钩子以 flag('isCritDirect') 为条件，
  // 此处对受击方的收集临时置位（incCritDirectMultiplier 只在暴击时生效，不影响非暴击）
  const flagBag = ctx.state?.flags;
  const prevCritDirect = flagBag ? flagBag.isCritDirect : undefined;
  const markCritDirect = Boolean(flagBag) && unit === ctx.target;
  if (markCritDirect) flagBag.isCritDirect = 1;
  try {
    const hooks = [];
    for (const st of cfg.statuses) {
      if (!statusOf(unit, st.id)) continue;
      for (const h of asArray(st.hooks)) {
        if (h.hook === 'CALC_DAMAGE' || h.hook === 'PRE_DAMAGE') hooks.push(h);
      }
    }
    for (const wave of cfg.waves) {
      if (!waves.has(wave.id) && !waves.has(wave.code)) continue;
      for (const h of asArray(wave.hooks)) {
        if (h.hook === 'PRE_DAMAGE') hooks.push(h);
      }
    }
    for (const h of hooks) {
      if (h.when?.expr && !evalExpr(h.when.expr, unitCtx)) continue;
      for (const op of asArray(h.ops)) {
        if (op.op === 'SET_GUARD') {
          if (num(op.value, NaN) > 0) mod.guardCandidates.push(num(op.value, 0));
          continue;
        }
        if (op.op !== 'MOD_STAT' || !op.stat) continue;
        const val = op.expr != null
          ? num(evalExpr(op.expr, unitCtx), NaN)
          : num(op.value, NaN);
        if (!Number.isFinite(val)) continue;
        const stat = op.stat;
        const isAdd = op.mode === 'add' || op.mode === 'addPerMark';
        if (stat === atkStat) mod.atkMult *= isAdd ? 1 + val : val;
        else if (stat === defStat) mod.defMult *= isAdd ? 1 + val : val;
        else if (stat === 'outgoingDamageMultiplier' || stat === 'damageMultiplier' || stat === 'damageBonus') {
          mod.outgoingMult *= (isAdd || stat === 'damageBonus') ? 1 + val : val;
        } else if (stat === 'incomingDamageMultiplier') mod.incomingMult *= val;
        else if (stat === 'damageTakenBonus' || stat === 'damageTaken') mod.incomingMult *= 1 + val;
        else if (stat === 'damageReduction') mod.incomingMult *= 1 - val;
        else if (stat === 'incomingCritDirectMultiplier') mod.critDirectMult *= val;
        else if (stat === 'ultDamage') mod.ultDamageAdd += val;
        else if (stat === 'dotDamageReduction') mod.dotReduction += val;
        else if (stat === 'critRate') {
          if (op.mode === 'set') mod.critRateSet = val;
          else mod.critRateAdd += val;
        } else if (stat === 'critDamage' || stat === 'critMult' || stat === 'critDamageBonus') {
          mod.critDamageAdd += val;
        } else if (stat === 'critDamageTaken') {
          mod.critDamageTakenAdd += val;
        } else if (stat === 'ignoreDefenseRatio' || stat === 'ignoreDefense') {
          mod.ignoreDefense = Math.max(mod.ignoreDefense, val);
        }
      }
    }
  } finally {
    if (markCritDirect) {
      if (prevCritDirect === undefined) delete flagBag.isCritDirect;
      else flagBag.isCritDirect = prevCritDirect;
    }
  }
  const applyModEntry = (stat, val, mode) => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return;
    if (stat === atkStat || stat === 'atkPhys' || stat === 'atkMag' || stat === 'atkBonus' || stat === 'atkPhysBonus' || stat === 'atkMagBonus' || stat === 'atkUp') {
      mod.atkMult *= 1 + val;
    } else if (stat === defStat || stat === 'defPhys' || stat === 'defMag') {
      mod.defMult *= 1 + val;
    } else if (stat === 'damageBonus' || stat === 'damageDealt' || stat === 'outgoingDamageMultiplier' || stat === 'damageMultiplier') {
      mod.outgoingMult *= 1 + val;
    } else if (stat === 'incomingDamageMultiplier' || stat === 'damageTaken' || stat === 'damageTakenBonus') {
      // 「受到伤害 +15%」等受击方易伤：作用于该单位的受击乘区（incomingMult），而非其造成的伤害
      mod.incomingMult *= 1 + val;
    } else if (stat === 'damageReduction') {
      mod.incomingMult *= Math.max(0, 1 - val);
    } else if (stat === 'critRate') {
      if (mode === 'set') mod.critRateSet = val;
      else mod.critRateAdd += val;
    } else if (stat === 'critDamage' || stat === 'critMult' || stat === 'critDamageBonus') {
      mod.critDamageAdd += val;
    } else if (stat === 'critDamageTaken') {
      mod.critDamageTakenAdd += val;
    } else if (stat === 'incomingCritDirectMultiplier') {
      mod.critDirectMult *= 1 + val;
    } else if (stat === 'ignoreDefense' || stat === 'ignoreDefenseRatio') {
      mod.ignoreDefense = Math.max(mod.ignoreDefense, val);
    } else if (stat === 'ultDamage') {
      mod.ultDamageAdd += val;
    } else if (stat === 'dotDamageReduction') {
      mod.dotReduction += val;
    }
  };
  // 合并本次行动 DSL（PRE_DAMAGE / CALC_DAMAGE）产生的临时伤害修正
  const pending = ctx.state?.flags?.pendingMods?.[unit.id];
  if (pending) {
    for (const [stat, val] of Object.entries(pending)) applyModEntry(stat, val, null);
  }
  // 反应标记：冻土封身（react_09）必定不暴击（崩岩破防的受伤 +25% 由 react_04 PRE_DAMAGE 钩子经 pendingMods 结算）
  if (unit.flags && unit.flags.frozenEarth) mod.critRateSet = 0;
  // 合并带持续回合的临时增益（MOD_STAT turns>0）：到期条目不生效
  const roundNow = num(ctx.state?.round, 0);
  const buffs = unit.buffs;
  if (buffs && typeof buffs === 'object') {
    for (const [stat, list] of Object.entries(buffs)) {
      if (!Array.isArray(list)) continue;
      for (const b of list) {
        if (!b || !Number.isFinite(Number(b.delta))) continue;
        const turns = num(b.turns, 0);
        const applied = num(b.appliedRound, 0);
        if (turns > 0 && roundNow > applied + turns - 1) continue;
        if (['atkPhys', 'atkMag', 'defPhys', 'defMag'].includes(stat)) {
          // buffs 中攻防属性记录的是绝对增量（如 evt_01 全体攻击 +10% 写入 delta=6.4），按当时基值折算为相对乘区
          const baseStat = Number(b.base) > 0 ? Number(b.base) : Number(unit[stat] || 0);
          const rel = baseStat > 0 ? Number(b.delta) / baseStat : 0;
          if (stat === atkStat) mod.atkMult *= 1 + rel;
          else if (stat === defStat) mod.defMult *= 1 + rel;
        } else {
          applyModEntry(stat, Number(b.delta), b.mode || null);
        }
      }
    }
  }
  return mod;
}

/** 4.3 五行修正：只取 unit.element（战斗五行），易行已改该字段；R15 支持反转 */
function computeElementMultiplier(cfg, ctx, actor, target) {
  const five = cfg.five;
  const a = actor.element || 'none';
  const d = target.element || 'none';
  const chain = asArray(five.chain);
  const invert = Boolean(ctx.state?.flags?.[five.invertFlag || 'invertFiveElements']
    || ctx.state?.flags?.invertFiveElements);
  const counter = num(invert ? five.invertAdvantage : five.advantage, 1);
  const countered = num(invert ? five.invertDisadvantage : five.disadvantage, 1);
  const neutral = num(five.neutral, 1);
  if (a === 'none' || d === 'none' || chain.length < 2) {
    return { value: neutral, label: `${ELEMENT_CN[a] || a}→${ELEMENT_CN[d] || d} 无关 ×${neutral}` };
  }
  const cycle = chain[chain.length - 1] === chain[0] ? chain.slice(0, -1) : chain;
  const ia = cycle.indexOf(a);
  const id = cycle.indexOf(d);
  if (ia < 0 || id < 0) return { value: neutral, label: `无关 ×${neutral}` };
  if (cycle[(ia + 1) % cycle.length] === d) {
    return { value: counter, label: `${ELEMENT_CN[a]}→${ELEMENT_CN[d]} 克制 ×${counter}${invert ? '（R15 反转）' : ''}` };
  }
  if (cycle[(id + 1) % cycle.length] === a) {
    return { value: countered, label: `${ELEMENT_CN[a]}→${ELEMENT_CN[d]} 被克 ×${countered}${invert ? '（R15 反转）' : ''}` };
  }
  return { value: neutral, label: `${ELEMENT_CN[a]}→${ELEMENT_CN[d]} 无关 ×${neutral}` };
}

/** R11 守势唯一槽取最高不叠乘；R9 与 P3 铜皮铁骨取最高不叠乘 */
function computeGuardMult(cfg, ctx, target, meta, targetMods) {
  const candidates = [];
  const slot = target.guardSlot;
  if (slot && num(slot.value, 0) > 0) candidates.push(num(slot.value, 0));
  for (const st of asArray(target.statuses)) {
    if (st?.statusId === 'guard' && num(st.value, 0) > 0) candidates.push(num(st.value, 0));
    if (st?.statusId === 'guard' && st.sourceId && cfg.guardValues[st.sourceId] != null) {
      candidates.push(num(cfg.guardValues[st.sourceId], 0));
    }
  }
  candidates.push(...targetMods.guardCandidates);
  if (num(meta.guardValue, 0) > 0) candidates.push(num(meta.guardValue, 0));
  const guardValue = clamp(Math.max(0, ...candidates), 0, 1);
  return { guardValue, guardMult: 1 - guardValue };
}

function rollOnce(ctx, stream, threshold, rollMeta) {
  const rng = ctx.rng;
  if (!rng || typeof rng.roll !== 'function') return null;
  return rng.roll(stream, threshold, rollMeta);
}

function eventIndex(eventType, meta) {
  if (meta?.isReflect || meta?.eventType === 'REFLECT') return SHIELD_EVENT_INDEX.REFLECT;
  if (meta?.isReaction || meta?.eventType === 'REACTION') return SHIELD_EVENT_INDEX.REACTION;
  if (meta?.isDot || meta?.eventType === 'DOT') return SHIELD_EVENT_INDEX.DOT;
  if (eventType == null) return SHIELD_EVENT_INDEX.DIRECT;
  const key = String(eventType).trim().toLowerCase().replace(/[\s\-_()（）/]/g, '');
  if (Object.prototype.hasOwnProperty.call(SHIELD_EVENT_ALIASES, key)) return SHIELD_EVENT_ALIASES[key];
  if (Object.prototype.hasOwnProperty.call(SHIELD_EVENT_ALIASES, String(eventType).trim())) {
    return SHIELD_EVENT_ALIASES[String(eventType).trim()];
  }
  return SHIELD_EVENT_INDEX[eventType] ?? SHIELD_EVENT_INDEX.DIRECT;
}

/**
 * 4.3 护盾交互矩阵（6 类事件）。
 * 护盾只吸收伤害事件；倒地自动负血递增与自损护盾不拦，且均不产受击 RP、不触发反噬。
 */
export function shieldInteraction(eventType, shield, amount) {
  const cfg = readCfg({});
  const matrix = asArray(cfg.combat.shieldMatrix);
  const rules = matrix.length ? matrix : DEFAULT_SHIELD_MATRIX;
  const idx = eventIndex(eventType, null);
  const row = rules[idx] || {};
  const total = Math.max(0, num(amount, 0));
  const absorb = row.absorb !== false && idx !== SHIELD_EVENT_INDEX.DOWNED_INCREMENT && idx !== SHIELD_EVENT_INDEX.SELF_DAMAGE;
  const shieldAmount = typeof shield === 'object' && shield !== null
    ? Math.max(0, num(shield.amount, 0))
    : Math.max(0, num(shield, 0));
  const absorbed = absorb ? Math.min(shieldAmount, total) : 0;
  const hpLoss = Math.max(0, total - absorbed);
  const hitRp = row.hitRp === '仅掉血部分' || row.hitRp === true;
  return {
    absorbed,
    hpLoss,
    absorb,
    rpBasis: hitRp ? hpLoss : 0,
    reflect: row.reflect === true,
    reflectMaxDepth: row.reflectMaxDepth != null ? num(row.reflectMaxDepth, 0) : 0,
    shieldBroken: absorb && shieldAmount > 0 && absorbed >= shieldAmount,
    minHpRemaining: idx === SHIELD_EVENT_INDEX.SELF_DAMAGE ? num(cfg.combat.minDamage, 1) : null
  };
}

/**
 * 4.3 十步伤害结算。
 * @param {object} ctx 标准结算上下文 {state,rng,config,actor,target,meta,...}
 * @param {boolean} dryRun true 时仅按期望值计算：不消费 RNG、不改状态、不暴击、不浮动
 */
export function calcDamage(ctx, dryRun = false) {
  if (!ctx || typeof ctx !== 'object') throw new Error('calcDamage 需要 ctx');
  const cfg = readCfg(ctx);
  const combat = cfg.combat;
  const actor = ctx.actor || {};
  const target = ctx.target || {};
  const meta = ctx.meta || {};
  const skill = resolveSkill(ctx, cfg);
  const breakdown = [];
  const add = (step, name, value, formula) => breakdown.push({ step, name, value, formula });

  const minDamage = num(combat.minDamage, 1);
  const defenseFactor = num(combat.defenseFactor, 0.3);
  const baseDenominator = num(combat.baseDenominator, 280);
  const dodgeRate = clamp(num(meta.dodgeRate ?? target.dodgeRate ?? combat.dodge, 0), 0, 1);
  const clampRange = asArray(combat.statusAttachClamp);
  const hitMin = num(clampRange[0], 0.05);
  const hitMax = num(clampRange[1], 0.95);
  const varianceLow = num(combat.varianceLow, 1 - num(combat.variance, 0.05));
  const varianceHigh = num(combat.varianceHigh, 1 + num(combat.variance, 0.05));
  const baseCritRate = clamp(num(meta.critRate ?? actor.critRate ?? combat.critRate, 0), 0, 1);
  const baseCritMult = num(meta.critMult ?? combat.critMult, 1);

  const waves = activeWaveSet(ctx);
  const damageType = resolveDamageType(skill, meta);
  const actorMods = collectModifiers(cfg, ctx, actor, waves, damageType);
  const targetMods = collectModifiers(cfg, ctx, target, waves, damageType);
  const multiplier = num(skill.multiplier ?? meta.multiplier, 1);
  const hits = Math.max(1, num(skill.hits ?? meta.hits, 1));
  const rollMeta = {
    phase: 'CALC_DAMAGE',
    actorId: actor.id || null,
    targetId: target.id || null,
    skillKey: skill.id || meta.skillId || null
  };

  // ① 命中 / 闪避：必中跳过；阈值钳制 [5%,95%]；分支失败不再消费后续流（5.1）
  // 4.3 步骤 1：技能带 hit（<1）时掷命中；随后再掷 3% 闪避；普攻/必中技能跳过两项（不消费 RNG）
  const rawHit = skill.hit != null ? num(skill.hit, 1) : num(meta.hit, 1);
  const forceHit = Boolean(meta.forceHit || meta.guaranteedHit || skill.guaranteedHit || skill.type === '普攻');
  let hit = true;
  let dodged = false;
  let hitRoll = null;
  let dodgeRoll = null;
  const hitThreshold = clamp(rawHit, hitMin, hitMax);
  if (!dryRun && !forceHit) {
    if (skill.hit != null && num(skill.hit, 1) < 1) {
      const hitStream = meta.hitStream || HIT_STREAM;
      let h = null;
      try { h = rollOnce(ctx, hitStream, hitThreshold, { ...rollMeta, tag: 'HIT' }); } catch (_) { /* 流未注册时回退 */ }
      if (!h && hitStream === HIT_STREAM) {
        h = rollOnce(ctx, ALT_HIT_STREAM, hitThreshold, { ...rollMeta, tag: 'HIT' });
      }
      hitRoll = h ? num(h.roll, 1) : 0.5;
      hit = h ? h.hit === true : hitRoll <= hitThreshold;
    } else {
      hitRoll = 0;
    }
    if (hit && dodgeRate > 0) {
      const d = rollOnce(ctx, HIT_STREAM, dodgeRate, { ...rollMeta, tag: 'DODGE' });
      dodgeRoll = d ? num(d.roll, 1) : 1;
      dodged = dodgeRoll < dodgeRate;
    }
  }
  const landed = hit && !dodged && multiplier > 0;
  add(1, '命中/闪避', landed ? 1 : 0, forceHit
    ? '必中：跳过命中与闪避判定（不消费 RNG）'
    : dryRun
      ? `命中阈值 ${hitThreshold}、闪避 ${dodgeRate}：dryRun 按期望命中计算`
      : `命中掷骰 ${hitRoll ?? '-'} ≤ 阈值 ${hitThreshold} → ${hit ? '命中' : '未命中'}；闪避掷骰 ${dodgeRoll ?? '-'} < ${dodgeRate} → ${dodged ? '闪避' : '未闪避'}`);

  // ② 有效攻击（4.3 步骤 2）：对应属性 ×(1−攻击下降) 或 ×(1+攻击提升)，含战意
  const baseAtk = num(damageType === 'magic' ? actor.atkMag : actor.atkPhys, 0);
  const atkUp = Math.max(0, num(meta.atkUp, 0));
  const atkDown = clamp(num(meta.atkDown, 0), 0, 1);
  const moraleKey = damageType === 'magic' ? 'atkMagBonus' : 'atkPhysBonus';
  const moraleBonus = num(actor.activeAura, 0) > 0 ? num(cfg.morale[moraleKey], 0) : 0;
  const effAtk = Math.max(0, baseAtk * actorMods.atkMult * (1 - atkDown) * (1 + atkUp + moraleBonus));
  add(2, '有效攻击力', effAtk, `基础${damageType === 'magic' ? '法攻' : '物攻'} ${baseAtk} × 属性乘区 ${actorMods.atkMult} × (1−攻击下降 ${atkDown}) × (1+攻击提升 ${atkUp}+战意 ${moraleBonus}) = ${effAtk}`);

  // ③ 攻击力 × 技能倍率 × 段数
  const raw = effAtk * multiplier * hits;
  add(3, '技能倍率与段数', multiplier * hits, `倍率 ${multiplier} × 段数 ${hits} = ${multiplier * hits}；攻击 × 倍率 = ${raw}`);

  // ④ 有效防御（4.3 步骤 3-4）：法攻取法防否则物防；裂甲/减防/防御双防 +50%；下限 0
  const baseDef = num(damageType === 'magic' ? target.defMag : target.defPhys, 0);
  const defendDefBonus = target.defendFlag ? num(combat.defendDefBonus, 0) : 0;
  const ignoreDefense = clamp(Math.max(actorMods.ignoreDefense, num(meta.ignoreDefenseRatio, 0)), 0, 1);
  const effDef = Math.max(0, baseDef * targetMods.defMult * (1 + defendDefBonus) * (1 - ignoreDefense));
  const baseValue = raw - effDef * defenseFactor;
  add(4, '有效防御与基础值', baseValue, `基础${damageType === 'magic' ? '法防' : '物防'} ${baseDef} × 防御乘区 ${targetMods.defMult} × (1+防御双防 ${defendDefBonus}) × (1−无视 ${ignoreDefense}) = 有效防御 ${effDef}；基础值 = ${raw} − ${effDef} × ${defenseFactor} = ${baseValue}`);

  // ⑤ 五行修正（4.3 步骤 5）：使用 unit.element 战斗五行
  const elem = computeElementMultiplier(cfg, ctx, actor, target);
  const elementMult = num(meta.elementMultiplier, elem.value);
  const afterElement = baseValue * elementMult;
  add(5, '五行系数', elementMult, `${elem.label}；${baseValue} × ${elementMult} = ${afterElement}`);

  // ⑥ 防御减伤（4.3 步骤 6）：×(1 − effDef/(effDef+280))
  const defReduction = baseDenominator > 0 ? 1 - effDef / (effDef + baseDenominator) : 1;
  const afterDef = afterElement * defReduction;
  add(6, '防御减伤', defReduction, `1 − ${effDef}/(${effDef}+${baseDenominator}) = ${defReduction}；${afterElement} × ${defReduction} = ${afterDef}`);

  // ⑦ 守势减伤与其余乘区（岩压/战意/冰封/倒地梯度/P2/P3，4.3 步骤 7 + R9/R11）
  const { guardValue, guardMult } = computeGuardMult(cfg, ctx, target, meta, targetMods);
  let downedMult = 1;
  if (target.status === 'DOWNED') {
    const reductions = asArray(cfg.downed.damageReduction);
    const idx = Math.min(Math.max(0, num(target.downedGain, 0)), Math.max(0, reductions.length - 1));
    downedMult = 1 - num(reductions[idx], 0);
  }
  const ultimateBonus = clamp(num(meta.ultimateBonus, 0), 0, num(cfg.combat.ultBonusMax ?? 0.3, 0.3));
  // 境界被动「化神」大招伤害 +15%（derive 写入 unit.ultDamage）与 PRE_DAMAGE 收集的 ultDamage 增量
  const isUltimateCast = Boolean(meta.isUltimate || skill?.type === '大招');
  const ultAdd = Math.max(0, actorMods.ultDamageAdd + (isUltimateCast ? num(actor.ultDamage, 0) : 0));
  // 灵宠被动「岩甲」等：自身受到 DOT 伤害减伤（dotDamageReduction 汇总）
  const dotFactor = 1 - clamp(num(targetMods.dotReduction, 0), 0, 1);
  // W4 怒气失控：大招伤害在 100–200 RP 区间随机 ±25%（RP 越高波动越大，100 时无波动）
  let ultVariance = 1;
  const ultVarFlag = ctx.state?.flags?.ultDamageRandomVariance;
  if (!dryRun && isUltimateCast && ultVarFlag != null && Number(ultVarFlag) > 0) {
    const preRp = num(meta.preUltRp, 100);
    const scale = clamp((preRp - 100) / 100, 0, 1);
    const r = rollOnce(ctx, VARIANCE_STREAM, 1, { ...rollMeta, tag: 'ULT_VARIANCE' });
    const rr = r ? num(r.roll, 0.5) : 0.5;
    ultVariance = 1 + (rr * 2 - 1) * Number(ultVarFlag) * scale;
  }
  // 灵契标记（pet_common_08）：灵宠标记目标后，其主人对该目标伤害 +10%（同名标记不叠乘）
  const spiritMark = actor.kind === 'HERO' && num(target.marks?.spiritContractMark, 0) > 0
    ? target.markOwners?.spiritContractMark : null;
  const spiritMarkMult = spiritMark && spiritMark.ownerId === actor.id
    ? 1 + num(spiritMark.bonus, 0) : 1;
  const otherMult = actorMods.outgoingMult * targetMods.incomingMult * downedMult
    * (1 + ultimateBonus + ultAdd) * dotFactor * ultVariance * spiritMarkMult;
  const afterGuard = afterDef * guardMult * otherMult;
  add(7, '守势减伤与其他乘区', guardMult, `守势唯一槽 ${guardValue} → 1−${guardValue} = ${guardMult}（R9/R11 取最高不叠乘）；其余乘区（岩压/战意/冰封/倒地梯度/大招 ${(1 + ultimateBonus + ultAdd).toFixed(2)}/DOT ${dotFactor.toFixed(2)} 等）= ${otherMult}；${afterDef} × ${guardMult} × ${otherMult} = ${afterGuard}`);

  // ⑧ 随机浮动 ±5%（4.3 步骤 8）
  let variance = 1;
  let varianceRoll = null;
  if (!dryRun && landed) {
    const v = rollOnce(ctx, VARIANCE_STREAM, 1, { ...rollMeta, tag: 'VARIANCE' });
    varianceRoll = v ? num(v.roll, 0.5) : 0.5;
    variance = varianceLow + varianceRoll * (varianceHigh - varianceLow);
  }
  const afterVariance = afterGuard * variance;
  add(8, '随机浮动', variance, dryRun
    ? `dryRun 取期望 ×${variance}（不消费 RNG；浮动区间 ${varianceLow}~${varianceHigh}）`
    : `掷骰 ${varianceRoll ?? '-'} ∈[0,1] → ${varianceLow}+${varianceRoll ?? '-'}×${varianceHigh - varianceLow} = ${variance}`);

  // ⑨ 暴击（4.3 步骤 9）：基础 5% ×1.5
  let critRate = clamp(actorMods.critRateSet != null ? actorMods.critRateSet : baseCritRate + actorMods.critRateAdd + num(meta.critRateBonus, 0), 0, 1);
  if (meta.noCrit) critRate = 0;
  if (meta.forceCrit) critRate = 1;
  let isCrit = false;
  let crit = 1;
  let critRoll = null;
  if (!dryRun && landed && critRate > 0) {
    const c = rollOnce(ctx, CRIT_STREAM, critRate, { ...rollMeta, tag: 'CRIT' });
    critRoll = c ? num(c.roll, 1) : 1;
    isCrit = c ? c.hit === true : critRoll <= critRate;
    if (isCrit) crit = clamp(baseCritMult + actorMods.critDamageAdd + num(meta.critMultBonus, 0), 0, Infinity);
  }
  const critDirectMult = isCrit
    ? targetMods.critDirectMult * (1 + targetMods.critDamageTakenAdd)
    : 1;
  const afterCrit = afterVariance * crit * critDirectMult;
  add(9, '暴击率与暴击倍率', crit, `暴击率 ${critRate}；掷骰 ${critRoll ?? '-'} ≤ ${critRate} → ${isCrit ? '暴击' : '未暴击'}；倍率 ×${crit}${critDirectMult !== 1 ? ` × 暴击直伤加成 ${critDirectMult}` : ''}（dryRun 不暴击）`);

  // ⑩ 最终伤害与护盾吸收（4.3 步骤 10 + 护盾交互矩阵）
  const final = landed ? Math.max(minDamage, Math.round(afterCrit)) : 0;
  const shield = dryRun ? null : (target.shield || null);
  const isDotHit = Boolean(meta.isDot) || meta.eventType === 'DOT' || meta.source === 'DOT';
  const isReactionHit = Boolean(meta.isReaction) || meta.eventType === 'REACTION';
  const eventType = meta.eventType || (meta.isReflect ? 'REFLECT' : isReactionHit ? 'REACTION' : isDotHit ? 'DOT' : 'DIRECT');
  const shieldResult = dryRun
    ? { absorbed: 0, hpLoss: final }
    : shieldInteraction(eventType, shield, final);
  add(10, '最终伤害与护盾吸收', final,
    `max(${minDamage}, round(${afterCrit})) = ${final}；护盾吸收 ${shieldResult.absorbed}、实际掉血 ${shieldResult.hpLoss}（吸收部分不掉血、不产受击 RP）`);

  return {
    raw: baseValue,
    elementMult,
    defReduction,
    guardMult,
    variance,
    crit,
    final,
    breakdown,
    // 附加明细，供编排层写入逐项算式日志与护盾/RP 结算
    hit,
    dodged,
    isCrit,
    critRate,
    critMult: crit,
    otherMult,
    effAtk,
    effDef,
    absorbed: shieldResult.absorbed,
    hpLoss: shieldResult.hpLoss,
    shieldBroken: Boolean(shieldResult.shieldBroken),
    rpBasis: shieldResult.rpBasis,
    dryRun
  };
}

/** 8 章伤害预估：base = max(1, 基础值 × 五行系数 × 防御减伤 × 守势系数) */
export function estimateDamage(ctx) {
  const cfg = readCfg(ctx);
  const est = cfg.estimate;
  const r = calcDamage(ctx, true);
  const baseMin = num(est.baseMin, num(cfg.combat.minDamage, 1));
  const base = Math.max(baseMin, r.raw * r.elementMult * r.defReduction * r.guardMult);
  return {
    low: Math.max(baseMin, Math.round(base * num(est.lowMult, 0.95))),
    high: Math.max(baseMin, Math.round(base * num(est.highMult, 1.05))),
    crit: Math.round(base * num(est.critMult, num(cfg.combat.critMult, 1.5))),
    mean: Math.round(base)
  };
}
