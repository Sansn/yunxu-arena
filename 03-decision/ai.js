// M14 03-decision/ai.js — 4.2 AI 决策（纯 ESM；只读 state，仅产出 Command）
// 唯一权威：docs/00-需求原文.md §1.2/§3.3/§3.4/§3.5/§4.2/§4.6/§5.1、
//           00-contracts/{ids,types,precedence,runtime-api}.md、01-config/index.js (CONFIG)。
// 硬红线：难度仅改决策准确率（不改任何战斗数值）；禁用宿主随机、时钟与 IO；
//         嘲讽/眩晕/冰封/混乱等硬规则全部由 M09 处理，本模块只做权重决策并产出 makeCommand 结构。
//
// cfg 缺项时启用下列「与需求原文 4.2 一致的默认表」：
//   - DEFAULT_BEHAVIOR_MATRIX：4.2 行为权重矩阵（7 类行为 × 进攻/防守/辅助 3 类局势）
//   - DEFAULT_DYNAMIC：4.2 五类动态调整 + 灵宠守护主人 +0.15 + 论道集火协同 ×2.0
// 覆盖入口（可选）：cfg.ai.behaviorMatrix / cfg.ai.dynamicAdjustments（亦兼容 cfg.aiDecision、cfg.constants.ai）。

import { UNIT_STATES, heroSkillId, petSkillId, stableGroupOrder } from '../00-contracts/ids.js';
import { makeCommand } from '../00-contracts/types.js';

const STANDING = UNIT_STATES[0];

const PHASES = Object.freeze(['offense', 'defense', 'support']);
const PHASE_CN = Object.freeze({ offense: '进攻', defense: '防守', support: '辅助' });

const BEHAVIORS = Object.freeze(['focusKill', 'control', 'aoeOrValue', 'ultimate', 'heal', 'shieldBuff', 'defend']);
const BEHAVIOR_ALIASES = Object.freeze({
  集火可击杀目标: 'focusKill', 集火: 'focusKill', focusKill: 'focusKill',
  控制威胁单位: 'control', 控制: 'control', control: 'control',
  群攻_最高性价比技能: 'aoeOrValue', 群攻: 'aoeOrValue', aoeOrValue: 'aoeOrValue',
  放大招_RP满: 'ultimate', 大招: 'ultimate', ultimate: 'ultimate',
  治疗濒死队友: 'heal', 治疗: 'heal', heal: 'heal',
  护盾_增益_守势: 'shieldBuff', 护盾增益: 'shieldBuff', shieldBuff: 'shieldBuff',
  防御_解嘲_回RP: 'defend', 防御: 'defend', defend: 'defend'
});
const OFFENSE_BEHAVIORS = new Set(['focusKill', 'control', 'aoeOrValue', 'ultimate']);
const SUPPORT_BEHAVIORS = new Set(['heal', 'shieldBuff', 'defend']);

/** 4.2 行为权重矩阵（归一化前，与需求原文逐格一致） */
export const DEFAULT_BEHAVIOR_MATRIX = Object.freeze({
  offense: Object.freeze({ focusKill: 0.40, control: 0.20, aoeOrValue: 0.25, ultimate: 0.15, heal: 0.00, shieldBuff: 0.00, defend: 0.00 }),
  defense: Object.freeze({ focusKill: 0.05, control: 0.10, aoeOrValue: 0.05, ultimate: 0.02, heal: 0.15, shieldBuff: 0.30, defend: 0.33 }),
  support: Object.freeze({ focusKill: 0.02, control: 0.05, aoeOrValue: 0.03, ultimate: 0.02, heal: 0.50, shieldBuff: 0.25, defend: 0.13 })
});

/** 4.2 五类动态调整 + 灵宠守护主人 +0.15 + 论道集火协同；数值全部取自需求原文 4.2 / 1.2 */
export const DEFAULT_DYNAMIC = Object.freeze({
  lowAllyHpWithHeal: Object.freeze({ allyHpRatioBelow: 0.35, supportMultiplier: 1.6, offenseMultiplier: 0.7 }),
  threatControl: Object.freeze({ controlMultiplier: 1.5 }),
  lethalFocus: Object.freeze({ focusMultiplier: 2.0, lock: true }),
  readyUltimate: Object.freeze({ rpAtLeast: 100, ultimateMultiplier: 1.8 }),
  lowSelfHpNoHeal: Object.freeze({ selfHpRatioBelow: 0.50, defendMultiplier: 1.4 }),
  petGuardOwnerBonus: 0.15,
  lundaoFocusCoordination: Object.freeze({ lowHpRatioBelow: 0.35, targetWeightMultiplier: 2.0 })
});

const DIFFICULTY_ALIASES = Object.freeze({ 切磋: '切磋', 进阶: '进阶', 论道: '论道', practice: '切磋', advanced: '进阶', lundao: '论道' });
const DEFAULT_ACCURACY = Object.freeze({ 切磋: 0.70, 进阶: 0.90, 论道: 1.00 });

const CONTROL_STATUSES = new Set(['stun', 'freeze', 'confusion', 'taunt']);
const NEGATIVE_STATUSES = new Set(['stun', 'freeze', 'confusion', 'vinePoison', 'burn', 'atkDown', 'defDown', 'armorBreak', 'frost', 'rockPress', 'thoughtErosion']);
const TARGET_SPEC = Object.freeze({
  敌单: 'enemySingle', enemySingle: 'enemySingle', 敌全体: 'enemyAll', enemyAll: 'enemyAll',
  友单: 'allySingle', allySingle: 'allySingle', 友全体: 'allyAll', allyAll: 'allyAll',
  自身: 'self', self: 'self', 主人: 'owner', owner: 'owner', 相邻: 'adjacent', adjacent: 'adjacent'
});
const ELEMENT_CHAIN = Object.freeze({ metal: 'wood', wood: 'earth', earth: 'water', water: 'fire', fire: 'metal' });
const AI_STREAM = 'RNG_AI';

// ---------- 纯工具 ----------
function num(v, d = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}
function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}
function hpRatio(u) {
  const max = num(u?.maxHp, 1);
  return max > 0 ? clamp(num(u?.hp, 0) / max, 0, 1) : 0;
}
function isStanding(u) {
  return Boolean(u && u.status === STANDING && num(u.hp, 0) > 0);
}
function otherSide(side) {
  return side === 'A' ? 'B' : 'A';
}
function ownerIdOf(actor) {
  if (actor?.ownerId) return actor.ownerId;
  if (actor?.kind === 'PET' && Number(actor.groupIndex) >= 5) return `${actor.side}${Number(actor.groupIndex) - 5}`;
  return null;
}
function basicAttackId(actor) {
  return actor?.kind === 'PET' ? petSkillId('common', 1) : heroSkillId('common', 1);
}
function effectiveElement(actor) {
  return actor?.elementShift?.to || actor?.combatElement || actor?.element || 'none';
}
function elementMultiplier(atkEl, defEl, cfg) {
  const fe = cfg?.constants?.fiveElements;
  const counter = num(fe?.counterMult, fe?.counterCoef, 1.25);
  const countered = num(fe?.counteredMult, fe?.counteredCoef, 0.8);
  if (!atkEl || !defEl || atkEl === 'none' || defEl === 'none' || atkEl === defEl) return 1;
  if (ELEMENT_CHAIN[atkEl] === defEl) return counter;
  if (ELEMENT_CHAIN[defEl] === atkEl) return countered;
  return 1;
}
function hasActiveStatus(unit, statusId) {
  return (Array.isArray(unit?.statuses) ? unit.statuses : []).some(s => s && s.statusId === statusId && (s.turns == null || num(s.turns) > 0));
}
function negativeStatusCount(unit) {
  return (Array.isArray(unit?.statuses) ? unit.statuses : []).filter(s => s && NEGATIVE_STATUSES.has(s.statusId) && (s.turns == null || num(s.turns) > 0)).length;
}
function targetSpec(skill) {
  return TARGET_SPEC[skill?.target] || TARGET_SPEC[skill?.targetType] || null;
}
function attachStatusIds(skill) {
  const list = skill?.attachStatus;
  if (Array.isArray(list)) return list.map(x => (typeof x === 'string' ? x : x?.statusId)).filter(Boolean);
  if (typeof list === 'string') return [list];
  return [];
}
function hasHealHook(skill) {
  return (Array.isArray(skill?.hooks) ? skill.hooks : []).some(h =>
    (Array.isArray(h?.ops) ? h.ops : []).some(op => op?.op === 'HEAL'));
}
/** 纯读：从 cfg 构建技能索引（按规范 ID 直接 get，不遍历键序） */
const skillIndexCache = new WeakMap();
function getSkillIndex(cfg) {
  if (!cfg || typeof cfg !== 'object') return new Map();
  let idx = skillIndexCache.get(cfg);
  if (idx) return idx;
  idx = new Map();
  const buckets = [cfg['hero-skills'], cfg['pet-skills'], cfg.skills, cfg.heroSkills, cfg.petSkills];
  for (const b of buckets) {
    if (!Array.isArray(b)) continue;
    for (const s of b) if (s && (s.id || s.skillId)) idx.set(s.id || s.skillId, s);
  }
  skillIndexCache.set(cfg, idx);
  return idx;
}
/** 按规范 ID 与技能名读取药瓶每局次数上限（默认每瓶 1 次） */
function potionLimit(potionId, cfg) {
  const list = Array.isArray(cfg?.potions) ? cfg.potions : [];
  const def = list.find(p => p?.id === potionId);
  return clamp(num(def?.limits?.perPotionPerBattle, def?.count, 1), 1, 99);
}

// ---------- cfg 参数读取（缺项回退内置默认表） ----------
function firstFinite(...values) {
  for (const v of values) {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}
function readAccuracy(difficulty, cfg) {
  const levels = cfg?.matchmaking?.difficultyLevels;
  const cd = cfg?.constants?.difficulty;
  const pacing = cfg?.pacing?.aiAccuracy;
  const aiAcc = cfg?.ai?.accuracy || cfg?.aiDecision?.accuracy;
  const table = {
    切磋: [levels?.['切磋'], cd?.practice, pacing?.normal, aiAcc?.['切磋'], aiAcc?.practice, DEFAULT_ACCURACY['切磋']],
    进阶: [levels?.['进阶'], cd?.advanced, pacing?.elite, aiAcc?.['进阶'], aiAcc?.advanced, DEFAULT_ACCURACY['进阶']],
    论道: [levels?.['论道'], cd?.lundao, pacing?.boss, aiAcc?.['论道'], aiAcc?.lundao, DEFAULT_ACCURACY['论道']]
  };
  return clamp(firstFinite(...(table[difficulty] || [DEFAULT_ACCURACY['进阶']])), 0, 1);
}
function readAiSection(cfg) {
  return cfg?.ai || cfg?.aiDecision || cfg?.decision || cfg?.constants?.ai || {};
}
function readMatrix(cfg) {
  const raw = readAiSection(cfg).behaviorMatrix || readAiSection(cfg)['行为权重矩阵'] || cfg?.behaviorMatrix || {};
  const out = {};
  for (const phase of PHASES) {
    const src = raw[phase] || raw[PHASE_CN[phase]] || {};
    out[phase] = {};
    for (const b of BEHAVIORS) {
      const v = firstFinite(src[b], src[BEHAVIOR_CN_KEY[b]], DEFAULT_BEHAVIOR_MATRIX[phase][b]);
      out[phase][b] = Math.max(0, num(v, 0));
    }
  }
  return out;
}
const BEHAVIOR_CN_KEY = Object.freeze({
  focusKill: '集火可击杀目标', control: '控制威胁单位', aoeOrValue: '群攻/最高性价比技能',
  ultimate: '放大招（RP 满）', heal: '治疗濒死队友', shieldBuff: '护盾/增益/守势', defend: '防御（解嘲/回 RP）'
});
function readDynamic(cfg) {
  const raw = readAiSection(cfg).dynamicAdjustments || readAiSection(cfg)['动态调整'] || {};
  const get = (en, zh) => raw[en] || raw[zh] || {};
  const merge = (def, ext) => ({ ...def, ...(ext && typeof ext === 'object' ? ext : {}) });
  return {
    lowAllyHpWithHeal: merge(DEFAULT_DYNAMIC.lowAllyHpWithHeal, get('lowAllyHpWithHeal', '己方气血<35%且有治疗')),
    threatControl: merge(DEFAULT_DYNAMIC.threatControl, get('threatControl', '敌方速度或法攻最高且有控制')),
    lethalFocus: merge(DEFAULT_DYNAMIC.lethalFocus, get('lethalFocus', '预估伤害≥目标剩余气血')),
    readyUltimate: merge(DEFAULT_DYNAMIC.readyUltimate, get('readyUltimate', 'RP≥100且有大招')),
    lowSelfHpNoHeal: merge(DEFAULT_DYNAMIC.lowSelfHpNoHeal, get('lowSelfHpNoHeal', '自身气血<50%且无治疗')),
    petGuardOwnerBonus: clamp(num(firstFinite(raw.petGuardOwnerBonus, raw['灵宠守护主人'], DEFAULT_DYNAMIC.petGuardOwnerBonus), DEFAULT_DYNAMIC.petGuardOwnerBonus), 0, 10),
    lundaoFocusCoordination: merge(DEFAULT_DYNAMIC.lundaoFocusCoordination, get('lundaoFocusCoordination', '论道集火协同'))
  };
}

// ---------- 资源约束（严格遵守 4.2 / 3.3 / 3.4 / 3.5 / 4.6） ----------
function chargingStreakOf(state, actor, params) {
  const max = clamp(num(params.maxChargingConsecutive, 2), 1, 2); // 蓄灵连续 ≤2 回合
  const explicit = firstFinite(
    actor?.chargingStreak, actor?.skillUses?.chargingStreak,
    state?.flags?.[`chargingStreak:${actor.id}`], state?.flags?.[`chargingConsecutive:${actor.id}`]
  );
  if (explicit !== undefined) return clamp(num(explicit), 0, max);
  // 只读 state.log 推断连续蓄灵回合数；任何其它行动都清零连续计数
  const logs = Array.isArray(state?.log) ? state.log : [];
  let streak = 0;
  let lastRound = -Infinity;
  for (const ev of logs) {
    if (!ev || ev.actorId !== actor.id) continue;
    const sid = ev.payload?.skillId || ev.skillKey || null;
    if (!sid) continue;
    const r = num(ev.round, 0);
    if (r > lastRound) lastRound = r;
    streak = sid === petSkillId('common', 3) || sid === '蓄灵' ? streak + 1 : 0;
    if (streak > max) streak = max;
  }
  return streak;
}
function elementShiftUsesOf(state, actor) {
  return Math.max(
    num(actor?.skillUses?.[petSkillId('common', 5)]),
    num(actor?.skillUses?.['易行']),
    num(actor?.elementShift?.uses),
    num(state?.flags?.[`elementShiftUses:${actor.id}`])
  );
}
function perTurnUsed(state, actor, skill) {
  const limit = num(skill.perTurnLimit, 0);
  if (limit <= 0) return false;
  const key = `${actor.id}:${skill.id}`;
  const used = firstFinite(
    actor?.skillUses?.[`turn:${state?.round}:${skill.id}`],
    state?.flags?.[`turnUsed:${state?.round}:${key}`]
  );
  return num(used, 0) >= limit;
}
function isCastable(state, actor, skill, params) {
  if (!skill) return false;
  if (skill.isPassive === true || skill.activeCast === false || skill.type === '被动') return false;
  const id = skill.id || skill.skillId;
  if (skill.perBattleLimit != null && num(actor?.skillUses?.[id]) >= num(skill.perBattleLimit)) return false;
  if (perTurnUsed(state, actor, skill)) return false;
  const costType = skill.costType || (actor.kind === 'PET' ? 'spirit' : 'mp');
  const cost = num(skill.cost, 0);
  const pool = costType === 'rp' ? num(actor?.rp) : costType === 'spirit' ? num(actor?.spirit) : num(actor?.mp);
  if (cost > pool) return false;
  if (costType === 'rp' && cost > 0 && num(actor?.rp) < 100) return false; // 大招满 100 RP 才可释放
  if (skill.requiresChargingStacks && num(actor?.chargingStacks) < 1) return false; // 无蓄势不可灵爆
  if (id === petSkillId('common', 3) || skill.chargingStacksGain > 0) {
    if (num(actor?.chargingStacks) >= num(skill.chargingStacksMax, 3)) return false; // 蓄势上限 3
    if (chargingStreakOf(state, actor, params) >= 2) return false; // 连续 ≤2 回合，须正常行动 1 回合
  }
  if (id === petSkillId('common', 5) || skill.transformsElement) {
    if (elementShiftUsesOf(state, actor) >= num(skill.perBattleLimit, 2)) return false; // 易行每场 2 次
  }
  return true;
}
function availablePotions(actor, cfg) {
  const ids = Array.isArray(actor?.potionIds) ? actor.potionIds : [];
  const out = [];
  for (const id of ids) {
    if (num(actor?.potionUses?.[id]) < potionLimit(id, cfg)) out.push(id); // 每瓶每局 1 次
  }
  return out;
}

// ---------- 伤害预估（纯计算，无 RNG/不改状态，用于集火与锁定判定） ----------
function isMagicalSkill(actor, skill) {
  if (skill.costType === 'rp' || skill.type === '治疗') return actor.kind !== 'PET' && actor.sectId !== 'lingxiao' && actor.sectId !== 'chiyan';
  if (actor.kind !== 'PET') return actor.sectId === 'qingteng' || actor.sectId === 'canglan';
  const text = `${skill.desc || ''}${skill.effectText || ''}`;
  return text.includes('法攻');
}
function estimateDamage(state, actor, skill, target, cfg) {
  const mult = num(skill.multiplier, 0);
  if (mult <= 0) return 0;
  const hits = Math.max(1, num(skill.hits, 1));
  const magical = isMagicalSkill(actor, skill);
  const atk = magical ? num(actor.atkMag, 0) : num(actor.atkPhys, 0);
  const def = magical ? num(target.defMag, 0) : num(target.defPhys, 0);
  let dmg = num(skill.chargeBonusPerStack, 0) > 0 ? mult + num(actor.chargingStacks) * num(skill.chargeBonusPerStack) : mult;
  const base = Math.max(1, atk * dmg * hits - def * 0.3);
  const elem = elementMultiplier(effectiveElement(actor), effectiveElement(target), cfg);
  const defRed = 1 - def / (def + 280);
  const guard = 1 - num(target.guardSlot?.value, 0);
  return Math.max(1, Math.round(base * elem * defRed * guard));
}

// ---------- 局势、目标与阶段推导（全队共享 focusTarget 由 state 纯推导，绝不写 state） ----------
function computeFocusTarget(state, side, params) {
  const enemies = standingUnits(state, otherSide(side));
  if (enemies.length === 0) return null;
  const declared = state?.flags?.focusTarget;
  if (declared) {
    const found = enemies.find(u => u.id === declared);
    if (found) return found.id;
  }
  const lowHpBelow = num(params.dynamic.lundaoFocusCoordination.lowHpRatioBelow, 0.35);
  let best = enemies[0];
  let bestScore = -Infinity;
  for (const u of enemies) { // stableGroupOrder 保证同分按编组序号升序
    const threat = clamp((num(u.speed) + num(u.atkMag)) / 200, 0, 2);
    const score = (1 - hpRatio(u)) + threat * 0.8 + (hpRatio(u) < lowHpBelow ? 0.5 : 0);
    if (score > bestScore) { bestScore = score; best = u; }
  }
  return best.id;
}
function standingUnits(state, side) {
  const units = stableGroupOrder(Array.isArray(state?.units) ? state.units : []);
  return units.filter(u => isStanding(u) && (side == null || u.side === side));
}
function analyze(state, actor, skills, cfg, params, isLundao) {
  const side = actor.side;
  const allies = standingUnits(state, side);
  const enemies = standingUnits(state, otherSide(side));
  const sumRatio = list => (list.length ? list.reduce((a, u) => a + hpRatio(u), 0) / list.length : 0);
  const allyHpRatio = sumRatio(allies);
  const selfHpRatio = hpRatio(actor);
  const byRatio = list => [...list].sort((a, b) => hpRatio(a) - hpRatio(b) || a.groupIndex - b.groupIndex);
  const lowestHpAlly = byRatio(allies)[0] || null;
  const lowestHpEnemy = byRatio(enemies)[0] || null;
  const threatEnemy = [...enemies].sort((a, b) =>
    (num(b.speed) + num(b.atkMag)) - (num(a.speed) + num(a.atkMag)) || a.groupIndex - b.groupIndex)[0] || null;
  const ownerId = ownerIdOf(actor);
  const owner = ownerId ? allies.find(u => u.id === ownerId) || null : null;

  const healSkills = skills.filter(s => classify(s).includes('heal'));
  const controlSkills = skills.filter(s => classify(s).includes('control'));
  const ultimateSkills = skills.filter(s => classify(s).includes('ultimate') && s.costType === 'rp');
  const potions = availablePotions(actor, cfg);
  const hasHeal = healSkills.length > 0 || potions.includes('huiyuan');

  // 4.2 局势判定：3 类局势（进攻/防守/辅助）
  // 口径：仅由气血压力与治疗能力判定；人数劣势/单体低血不改变局势阶段，
  // 单体低血按 4.2 动态调整「自身气血<50% 且无治疗→防御×1.4」处理，避免全队长期龟缩空转。
  let phase = 'offense';
  if (allyHpRatio < 0.5 ||
      (lowestHpAlly && hpRatio(lowestHpAlly) < num(params.dynamic.lowAllyHpWithHeal.allyHpRatioBelow, 0.35) && healSkills.length > 0)) {
    phase = 'defense';
  } else if (healSkills.length > 0 || actor.sectId === 'qingteng' ||
      skills.some(s => targetSpec(s) === 'owner' || targetSpec(s) === 'allySingle' || targetSpec(s) === 'allyAll')) {
    phase = 'support';
  }

  // 预估伤害 ≥ 目标剩余气血 → 集火锁定
  let lethalTarget = null;
  let lethalSkill = null;
  for (const t of enemies) {
    const need = num(t.hp) + num(t.shield?.amount);
    for (const s of skills) {
      if (classify(s).includes('focusKill') && estimateDamage(state, actor, s, t, cfg) >= need) {
        lethalTarget = t.id;
        lethalSkill = s.id;
        break;
      }
    }
    if (lethalTarget) break;
  }
  const focusTarget = isLundao ? computeFocusTarget(state, side, params) : null;
  const priorityTargets = new Set();
  if (isLundao) {
    if (focusTarget) priorityTargets.add(focusTarget);
    const lowBelow = num(params.dynamic.lundaoFocusCoordination.lowHpRatioBelow, 0.35);
    for (const e of enemies) {
      const isLowHp = hpRatio(e) < lowBelow;
      const isHighThreat = threatEnemy && e.id === threatEnemy.id;
      if (isLowHp || isHighThreat) priorityTargets.add(e.id);
    }
  }
  return {
    allies, enemies, allyHpRatio, selfHpRatio, lowestHpAlly, lowestHpEnemy, threatEnemy, owner, ownerId,
    hasHeal, hasControl: controlSkills.length > 0, hasUltimate: ultimateSkills.length > 0, potions,
    lethalTarget, lethalSkill, focusTarget, priorityTargets, phase
  };
}
/** 行为归类（按配置类型/目标/状态，不改任何数值） */
function classify(skill) {
  const out = [];
  const spec = targetSpec(skill);
  const type = String(skill.type || '');
  const statuses = attachStatusIds(skill);
  if (type === '大招' || skill.costType === 'rp') { out.push('ultimate'); return out; }
  if (type === '治疗' || (spec === 'allySingle' || spec === 'allyAll') && (hasHealHook(skill) || /治疗|回复/.test(`${skill.desc || ''}${skill.effectText || ''}`))) {
    out.push('heal'); return out;
  }
  if (type === '控制' || statuses.some(s => CONTROL_STATUSES.has(s))) out.push('control');
  if (spec === 'enemyAll' && num(skill.multiplier) > 0) out.push('aoeOrValue');
  if (spec === 'enemySingle' && num(skill.multiplier) > 0) out.push('focusKill', 'aoeOrValue');
  if (spec === 'self' || spec === 'owner' || spec === 'allySingle' || statuses.some(s => s === 'shield' || s === 'guard') || /护盾|守势|增益|减伤|蓄势|易行/.test(`${skill.desc || ''}${skill.effectText || ''}`)) {
    out.push('shieldBuff');
  }
  return out.length ? out : ['aoeOrValue'];
}
function pickTargetIds(behavior, skill, actor, ctx, isLundao) {
  const spec = targetSpec(skill);
  switch (spec) {
    case 'enemySingle': {
      let t = null;
      if (behavior === 'focusKill' && ctx.lethalTarget) t = ctx.lethalTarget;
      else if (behavior === 'control' && ctx.threatEnemy) t = ctx.threatEnemy.id;
      else if (isLundao && ctx.focusTarget) t = ctx.focusTarget;
      else t = ctx.lowestHpEnemy?.id || null;
      return t ? [t] : [];
    }
    case 'enemyAll': return ctx.enemies.map(u => u.id);
    case 'allySingle': return ctx.lowestHpAlly ? [ctx.lowestHpAlly.id] : [];
    case 'allyAll': return ctx.allies.map(u => u.id);
    case 'self': return [actor.id];
    case 'owner': return ctx.owner ? [ctx.owner.id] : [];
    default: return [];
  }
}

// ---------- 候选动作构造 ----------
function qualityOf(behavior, skill, actor, ctx, isBasic) {
  if (isBasic) return 0.15;
  const mult = num(skill?.multiplier, 0) * Math.max(1, num(skill?.hits, 1));
  switch (behavior) {
    case 'focusKill': return clamp(0.30 + mult * 0.30 + (skill?.id === ctx.lethalSkill ? 0.25 : 0), 0, 1);
    case 'aoeOrValue': return clamp(0.25 + mult * (targetSpec(skill) === 'enemyAll' ? 0.45 : 0.28), 0, 1);
    case 'control': return clamp(0.45 + mult * 0.15, 0, 1);
    case 'ultimate': return clamp(0.55 + mult * 0.25, 0, 1);
    case 'heal': return clamp(0.45 + (ctx.lowestHpAlly && hpRatio(ctx.lowestHpAlly) < 0.35 ? 0.30 : 0) + (skill?.type === '治疗' ? 0.15 : 0), 0, 1);
    case 'shieldBuff': return clamp(0.35 + (ctx.selfHpRatio < 0.5 ? 0.15 : 0) + (skill?.id === petSkillId('common', 7) ? 0.10 : 0), 0, 1);
    case 'defend': return 0.30;
    default: return 0.3;
  }
}
function addCandidate(list, c) {
  const key = `${c.type}:${c.skillId || ''}:${c.potionId || ''}:${c.targetIds.join(',')}:${c.behavior}:${c.choice || ''}`;
  if (!list.some(x => x.key === key) && c.targetIds.length >= (c.type === 'DEFEND' ? 0 : 1)) {
    c.key = key;
    list.push(c);
  }
}
function buildCandidates(state, actor, skills, cfg, params, ctx, isLundao) {
  const list = [];
  const basicId = basicAttackId(actor);
  const basicSkill = skills.find(s => (s.id || s.skillId) === basicId) ||
    (actor.kind === 'PET' ? { id: basicId, type: '普攻', target: '敌单', cost: 0, costType: 'spirit', multiplier: 1, hits: 1 } : null);

  // 合法技能候选
  for (const skill of skills) {
    if (!isCastable(state, actor, skill, params)) continue;
    const id = skill.id || skill.skillId;
    const behaviors = classify(skill);
    const guardOwner = (skill.target === '主人' || skill.target === 'owner' || id === petSkillId('common', 7));
    let choice = null;
    if (id === petSkillId('common', 5) || skill.transformsElement) {
      // 易行：选克制敌方最多的五行，通过 Command.choice 指定（配置 elementChoices 为 ASCII 五行）
      const choices = Array.isArray(skill.elementChoices) ? skill.elementChoices : Object.keys(ELEMENT_CHAIN);
      let bestEl = choices[0];
      let bestScore = -Infinity;
      for (const el of choices) {
        let score = 0;
        for (const e of ctx.enemies) {
          const m = elementMultiplier(el, effectiveElement(e), cfg);
          score += m > 1 ? 1 : m < 1 ? -1 : 0;
        }
        if (score > bestScore) { bestScore = score; bestEl = el; }
      }
      choice = bestEl;
    }
    for (const behavior of behaviors) {
      if (behavior === 'ultimate' && num(actor.rp) < num(skill.cost, 100)) continue;
      if (behavior === 'shieldBuff' && targetSpec(skill) === 'enemySingle') continue;
      const targetIds = pickTargetIds(behavior, skill, actor, ctx, isLundao);
      if (!targetIds.length) continue;
      addCandidate(list, {
        type: 'ACTION', actorId: actor.id, skillId: id, targetIds, potionId: null, choice,
        behavior, guardOwner, isBasic: false, quality: qualityOf(behavior, skill, actor, ctx, false),
        priorityTarget: ctx.priorityTargets.has(targetIds[0]) || targetIds.some(t => ctx.priorityTargets.has(t))
      });
    }
  }

  // 普攻合法兜底：人物由 M09 对 skillId=null 使用 basicAttackSkill(hero_common_01 普攻描述符)，灵宠使用 pet_common_01
  if (ctx.enemies.length > 0) {
    for (const behavior of ['focusKill', 'aoeOrValue']) {
      const targetIds = pickTargetIds(behavior, basicSkill || { target: '敌单' }, actor, ctx, isLundao);
      if (!targetIds.length) continue;
      addCandidate(list, {
        type: 'ACTION', actorId: actor.id, skillId: actor.kind === 'PET' ? basicId : null,
        targetIds, potionId: null, choice: null, behavior, guardOwner: false, isBasic: true,
        quality: qualityOf(behavior, null, actor, ctx, true),
        priorityTarget: targetIds.some(t => ctx.priorityTargets.has(t))
      });
    }
  }

  // 药瓶候选（每瓶每局 1 次，消耗 1 次行动，type='POTION'）
  for (const potionId of ctx.potions) {
    if (potionId === 'huiyuan' && ctx.lowestHpAlly && hpRatio(ctx.lowestHpAlly) < 0.85) {
      addCandidate(list, {
        type: 'POTION', actorId: actor.id, skillId: null, targetIds: [ctx.lowestHpAlly.id],
        potionId, choice: null, behavior: 'heal', guardOwner: false, isBasic: false,
        quality: hpRatio(ctx.lowestHpAlly) < 0.35 ? 0.85 : 0.55, priorityTarget: false
      });
    } else if (potionId === 'qingzhuo') {
      const dirty = [...ctx.allies].sort((a, b) => negativeStatusCount(b) - negativeStatusCount(a) || a.groupIndex - b.groupIndex)[0];
      if (dirty && negativeStatusCount(dirty) > 0) {
        addCandidate(list, {
          type: 'POTION', actorId: actor.id, skillId: null, targetIds: [dirty.id],
          potionId, choice: null, behavior: 'shieldBuff', guardOwner: false, isBasic: false,
          quality: 0.55, priorityTarget: false
        });
      }
    } else if (potionId === 'nuyan') {
      const charged = [...ctx.allies].sort((a, b) => num(b.rp) - num(a.rp) || a.groupIndex - b.groupIndex)[0];
      if (charged && num(charged.rp) >= 70 && num(charged.rp) < 200) {
        addCandidate(list, {
          type: 'POTION', actorId: actor.id, skillId: null, targetIds: [charged.id],
          potionId, choice: null, behavior: 'ultimate', guardOwner: false, isBasic: false,
          quality: 0.50, priorityTarget: false
        });
      }
    }
  }

  // 防御行为（解嘲/守势 30%/防御双防 +50%/受击额外 +10 RP；硬规则由 M09 裁定）
  addCandidate(list, {
    type: 'DEFEND', actorId: actor.id, skillId: null, targetIds: [], potionId: null, choice: null,
    behavior: 'defend', guardOwner: false, isBasic: false, quality: 0.30, priorityTarget: false
  });
  return list;
}

// ---------- 权重计算（行为矩阵 × 5 类动态调整 × 论道集火协同 × 灵宠护主） ----------
function behaviorMultipliers(ctx, skills, params) {
  const m = {};
  for (const b of BEHAVIORS) m[b] = 1;
  const d = params.dynamic;
  // 1) 己方气血 <35% 且有治疗 → 辅助 ×1.6 / 进攻 ×0.7
  if (ctx.allyHpRatio < num(d.lowAllyHpWithHeal.allyHpRatioBelow, 0.35) && ctx.hasHeal) {
    for (const b of SUPPORT_BEHAVIORS) m[b] *= num(d.lowAllyHpWithHeal.supportMultiplier, 1.6);
    for (const b of OFFENSE_BEHAVIORS) m[b] *= num(d.lowAllyHpWithHeal.offenseMultiplier, 0.7);
  }
  // 2) 敌方速度或法攻最高且有控制 → 控制 ×1.5
  if (ctx.threatEnemy && ctx.hasControl) m.control *= num(d.threatControl.controlMultiplier, 1.5);
  // 3) 预估伤害 ≥ 目标剩余气血 → 集火 ×2.0（触发即锁）
  if (ctx.lethalTarget) m.focusKill *= num(d.lethalFocus.focusMultiplier, 2.0);
  // 4) RP ≥100 且有大招 → 大招 ×1.8
  if (num(ctx.actorRp) >= num(d.readyUltimate.rpAtLeast, 100) && ctx.hasUltimate) {
    m.ultimate *= num(d.readyUltimate.ultimateMultiplier, 1.8);
  }
  // 5) 自身气血 <50% 且无治疗 → 防御 ×1.4
  if (ctx.selfHpRatio < num(d.lowSelfHpNoHeal.selfHpRatioBelow, 0.50) && !ctx.hasHeal) {
    m.defend *= num(d.lowSelfHpNoHeal.defendMultiplier, 1.4);
  }
  return m;
}
function scoreCandidates(list, ctx, matrix, mult, params, isLundao, actor) {
  for (const c of list) {
    let w = num(matrix[ctx.phase]?.[c.behavior], 0) * num(mult[c.behavior], 1);
    // 论道集火协同：低血/高威胁（全队共享 focusTarget）目标权重 ×2.0
    if (isLundao && OFFENSE_BEHAVIORS.has(c.behavior) && c.priorityTarget) {
      w *= num(params.dynamic.lundaoFocusCoordination.targetWeightMultiplier, 2.0);
    }
    // 灵宠任一阶段对「守护主人」+0.15
    if (actor.kind === 'PET' && c.guardOwner) w += num(params.dynamic.petGuardOwnerBonus, 0.15);
    c.weight = Math.max(0, w);
    c.locked = Boolean(params.dynamic.lethalFocus.lock && c.behavior === 'focusKill' && c.targetIds[0] === ctx.lethalTarget);
    c.rank = c.weight + (c.locked ? 1e-6 : 0);
  }
  // 稳定排序：权重（矩阵决定行为）优先，其次动作质量，最后编组/构造序
  const order = new Map(list.map((c, i) => [c.key, i]));
  return [...list].sort((a, b) => b.rank - a.rank || b.quality - a.quality || order.get(a.key) - order.get(b.key));
}
function weightedSample(candidates, rollValue) {
  const total = candidates.reduce((a, c) => a + c.weight, 0);
  if (total <= 0) return candidates[0];
  const target = clamp(num(rollValue, 0), 0, 1) * total;
  let acc = 0;
  for (const c of candidates) {
    acc += c.weight;
    if (target < acc) return c;
  }
  return candidates[candidates.length - 1];
}

// ---------- 唯一导出 ----------
/**
 * M14 `decideCommand(state, actor, cfg, rng, difficulty) -> Command`
 * - difficulty：'切磋' 0.70 / '进阶' 0.90 / '论道' 1.00；仅作用于决策准确率，绝不修改 state 或任何战斗数值。
 * - rng.roll('RNG_AI', accuracy, {reason:'AI决策准确率', difficulty, actorId}) 命中取 top-1，
 *   未命中用 RNG_AI 按权重随机抽次优候选（不含 top-1）；所有掷骰全部走 RNG_AI。
 */
export function decideCommand(state, actor, cfg, rng, difficulty) {
  const unit = actor && typeof actor === 'object' ? actor : standingUnits(state, null).find(u => u.id === actor) || null;
  const fallback = () => makeCommand({
    type: 'ACTION', actorId: unit?.id || (typeof actor === 'string' ? actor : null),
    skillId: null, targetIds: [], potionId: null, choice: null, seq: num(state?.actionSeq, 0)
  });
  if (!unit) return fallback();

  const level = DIFFICULTY_ALIASES[difficulty] || DIFFICULTY_ALIASES[state?.flags?.difficulty] || '进阶';
  const isLundao = level === '论道';
  const accuracy = readAccuracy(level, cfg);
  const skillIndex = getSkillIndex(cfg);
  const chargingCfg = skillIndex.get(petSkillId('common', 3));
  const params = {
    matrix: readMatrix(cfg), dynamic: readDynamic(cfg),
    maxChargingConsecutive: clamp(num(chargingCfg?.maxConsecutiveRounds, 2), 1, 2)
  };
  const meta = { reason: 'AI决策准确率', difficulty: level, actorId: unit.id, round: state?.round ?? null };

  // 准确率掷骰（唯一难度入口；rng 缺失时按命中处理，绝不用宿主随机）
  const accRoll = typeof rng?.roll === 'function' ? rng.roll(AI_STREAM, accuracy, meta) : { hit: true };
  const hit = accRoll?.hit !== false;

  const ids = Array.isArray(unit.skillIds) && unit.skillIds.length ? unit.skillIds : [basicAttackId(unit)];
  const skills = [];
  for (const id of ids) {
    const def = skillIndex.get(id);
    if (def) skills.push(def);
  }
  const ctx = analyze(state, unit, skills, cfg, params, isLundao);
  ctx.actorRp = num(unit.rp);
  const candidates = buildCandidates(state, unit, skills, cfg, params, ctx, isLundao);

  // 无敌人时仍产出合法兜底 Command（普攻空目标），不触发硬规则
  if (candidates.length === 0 || ctx.enemies.length === 0) return fallback();

  const mult = behaviorMultipliers(ctx, skills, params);
  const ranked = scoreCandidates(candidates, ctx, params.matrix, mult, params, isLundao, unit);
  const suboptimal = ranked.slice(1).filter(c => c.weight > 0);
  const chosen = hit || suboptimal.length === 0
    ? ranked[0]
    : weightedSample(suboptimal, typeof rng?.roll === 'function'
      ? rng.roll(AI_STREAM, 1, { reason: 'AI权重次优抽样', difficulty: level, actorId: unit.id, round: state?.round ?? null })?.roll
      : 0);

  return makeCommand({
    type: chosen.type,
    actorId: unit.id,
    skillId: chosen.skillId,
    targetIds: [...chosen.targetIds],
    potionId: chosen.potionId,
    choice: chosen.choice,
    seq: num(state?.actionSeq, 0)
  });
}
